import Phaser from 'phaser';
import { getAssetById } from '../data/assetCatalog';
import { classifyAssetLivingFeatures, computeLightingState } from '../engine/environmentSystem';
import { getAssetAnchorWorld, getRotatedFootprint } from '../engine/isoMath';
import { useEditorStore } from '../store/editorStore';
import type { EnvironmentSettings, WorldConfig, WorldObject } from '../types/world';

export interface RenderSpriteEntry {
  sprite: Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
  signature: string;
}

const DEPTH_SHADOWS = 5500;
const DEPTH_FX_WATER = 5800;
const DEPTH_FX_ABOVE_OBJECTS = 93000;
const DEPTH_AMBIENT_MULTIPLY = 94000;
const DEPTH_ATMOSPHERE_WASH = 94100;
const DEPTH_FX_LIGHTS = 94200;
const DEPTH_WEATHER_FOG = 94300;
const DEPTH_WEATHER_PARTICLES = 94500;

const TEX_WHITE = '__fx_white_1x1';
const TEX_SHADOW = '__fx_shadow_oval';
const TEX_GLOW = '__fx_soft_glow';
const TEX_RAIN = '__fx_rain_drop';
const TEX_SNOW = '__fx_snow_flake';
const TEX_SMOKE = '__fx_smoke_puff';
const TEX_FOG = '__fx_fog_cloud';
const TEX_RIPPLE = '__fx_water_ripple';
const TEX_BIRD = '__fx_bird';
const TEX_BUTTERFLY = '__fx_butterfly';

interface SwayDescriptor {
  objectId: string;
  phase: number;
  amplitude: number;
  speed: number;
}

interface LightDescriptor {
  objectId: string;
  x: number;
  y: number;
  kind: 'lantern' | 'window';
  radius: number;
  color: number;
  phase: number;
  sprite: Phaser.GameObjects.Image;
  secondarySprite?: Phaser.GameObjects.Image;
}

interface SmokeSource {
  x: number;
  y: number;
  phase: number;
  cooldown: number;
}

interface WaterSource {
  x: number;
  y: number;
  kind: 'waterfall' | 'river' | 'pond';
  span: number;
  phase: number;
  cooldown: number;
}

interface ActivePuff {
  sprite: Phaser.GameObjects.Image;
  vx: number;
  vy: number;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  baseAlpha: number;
}

interface BirdAgent {
  sprite: Phaser.GameObjects.Image;
  x: number;
  y: number;
  vx: number;
  vy: number;
  phase: number;
  active: boolean;
}

interface ButterflyAgent {
  sprite: Phaser.GameObjects.Image;
  anchorX: number;
  anchorY: number;
  phase: number;
  orbitRadius: number;
  tint: number;
}

/**
 * Manages Phaser runtime day/night lighting, shadows, weather particles/fog,
 * wind sway, chimney smoke, water highlights, night lights, and birds/butterflies.
 */
export class LivingWorldController {
  private scene: Phaser.Scene;
  private isDestroyed = false;

  // Screen-space atmospheric overlays
  private multiplyOverlay: Phaser.GameObjects.Image;
  private washOverlay: Phaser.GameObjects.Image;
  private wetSheenOverlay: Phaser.GameObjects.Image;

  // Fog banks (screen-space)
  private fogSprites: Array<{ sprite: Phaser.GameObjects.Image; u: number; v: number; speed: number; scale: number }> = [];

  // Weather particle emitters (viewport-anchored, zoom-compensated)
  private rainEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private snowEmitter: Phaser.GameObjects.Particles.ParticleEmitter;
  private lastRainStateKey = '';
  private lastSnowStateKey = '';

  // Object-bound descriptors & pools
  private shadowSprites = new Map<string, { sprite: Phaser.GameObjects.Image; w: number; h: number; x: number; y: number }>();
  private swayList: SwayDescriptor[] = [];
  private lightList: LightDescriptor[] = [];
  private smokeSources: SmokeSource[] = [];
  private waterSources: WaterSource[] = [];
  private flowerAnchors: Array<{ x: number; y: number }> = [];

  // Pooled animated puffs (smoke + waterfall mist/ripples)
  private smokePool: ActivePuff[] = [];
  private waterPool: ActivePuff[] = [];
  private birds: BirdAgent[] = [];
  private butterflies: ButterflyAgent[] = [];

  private elapsed = 0;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.ensureEffectTextures();

    this.multiplyOverlay = scene.add
      .image(0, 0, TEX_WHITE)
      .setScrollFactor(0)
      .setDepth(DEPTH_AMBIENT_MULTIPLY)
      .setBlendMode(Phaser.BlendModes.MULTIPLY);

    this.washOverlay = scene.add
      .image(0, 0, TEX_WHITE)
      .setScrollFactor(0)
      .setDepth(DEPTH_ATMOSPHERE_WASH)
      .setAlpha(0);

    this.wetSheenOverlay = scene.add
      .image(0, 0, TEX_WHITE)
      .setScrollFactor(0)
      .setDepth(DEPTH_FX_WATER)
      .setTint(0x88b4dc)
      .setAlpha(0);

    this.initFogBanks();
    this.rainEmitter = this.createRainEmitter();
    this.snowEmitter = this.createSnowEmitter();
    this.initAmbientCreatures();
  }

  /**
   * Rebuilds lightweight effect descriptors ONLY when world.objects changes.
   */
  syncWorldObjects(
    objects: readonly WorldObject[],
    objectSprites: ReadonlyMap<string, RenderSpriteEntry>,
    config: WorldConfig = useEditorStore.getState().world.config
  ): void {
    if (this.isDestroyed) return;

    this.swayList = [];
    this.smokeSources = [];
    this.waterSources = [];
    this.flowerAnchors = [];

    // Rebuild light & shadow maps differentially
    const activeLightIds = new Set<string>();
    const activeShadowIds = new Set<string>();
    const lightMap = new Map(this.lightList.map((l) => [l.objectId, l]));
    const nextLightList: LightDescriptor[] = [];

    for (const obj of objects) {
      const asset = getAssetById(obj.assetId);
      if (!asset) continue;

      const fp = getRotatedFootprint(asset.footprint, obj.rotation);
      const anchorWorld = getAssetAnchorWorld(obj.position, fp, asset.anchorMode ?? 'bottom', config);
      const spriteEntry = objectSprites.get(obj.id);
      const baseScale = (asset.renderScale ?? 1) * (obj.scale ?? 1);
      const visualH = asset.spriteSize.height * baseScale;
      const features = classifyAssetLivingFeatures(asset);

      // 1. Dynamic Shadows (for standing non-ground objects)
      if (asset.surfaceLayer !== 'ground') {
        activeShadowIds.add(obj.id);
        const sw = Math.max(22, fp.width * 34 * (obj.scale ?? 1));
        const sh = Math.max(12, fp.height * 18 * (obj.scale ?? 1));
        let shadowEntry = this.shadowSprites.get(obj.id);
        if (!shadowEntry) {
          const s = this.scene.add
            .image(anchorWorld.x, anchorWorld.y, TEX_SHADOW)
            .setDepth(DEPTH_SHADOWS)
            .setOrigin(0.5, 0.5)
            .setDisplaySize(sw, sh);
          shadowEntry = { sprite: s, w: sw, h: sh, x: anchorWorld.x, y: anchorWorld.y };
          this.shadowSprites.set(obj.id, shadowEntry);
        } else {
          shadowEntry.w = sw;
          shadowEntry.h = sh;
          shadowEntry.x = anchorWorld.x;
          shadowEntry.y = anchorWorld.y;
          shadowEntry.sprite.setDisplaySize(sw, sh);
        }
      }

      // 2. Vegetation Wind Sway
      if (features.vegetationKind) {
        const ampMap = {
          flower: 0.022,
          bush: 0.015,
          tree: 0.01,
          cluster: 0.006,
        } as const;
        const speedMap = {
          flower: 2.8,
          bush: 2.1,
          tree: 1.5,
          cluster: 1.2,
        } as const;
        this.swayList.push({
          objectId: obj.id,
          phase: (obj.position.gx * 0.73 + obj.position.gy * 1.19) % (Math.PI * 2),
          amplitude: ampMap[features.vegetationKind],
          speed: speedMap[features.vegetationKind],
        });
      }

      // Preserve anchor rotation 0 whenever an object is no longer swaying
      if (!features.vegetationKind && spriteEntry) {
        spriteEntry.sprite.setRotation(0);
      }

      // 3. Flower / Garden anchors for butterflies
      if (features.vegetationKind === 'flower' || asset.tags?.includes('garden')) {
        this.flowerAnchors.push({ x: anchorWorld.x, y: anchorWorld.y - visualH * 0.25 });
      }

      // 4. Chimney Smoke sources
      if (features.hasChimney) {
        this.smokeSources.push({
          x: anchorWorld.x + (obj.flipX ? -8 : 8),
          y: anchorWorld.y - visualH * 0.68,
          phase: (obj.position.gx * 0.5 + obj.position.gy * 0.9) % 3.14,
          cooldown: ((obj.position.gx + obj.position.gy) % 5) * 0.22,
        });
      }

      // 5. Water animation sources
      if (features.waterKind) {
        this.waterSources.push({
          x: anchorWorld.x,
          y: anchorWorld.y - (features.waterKind === 'waterfall' ? visualH * 0.15 : 0),
          kind: features.waterKind,
          span: Math.max(24, fp.width * 24),
          phase: (obj.position.gx * 0.8 + obj.position.gy * 0.6) % 3.14,
          cooldown: ((obj.position.gx + obj.position.gy) % 4) * 0.18,
        });
      }

      // 6. Nighttime Lights & Illuminated Windows
      if (features.hasLanternLight || features.hasLitWindows) {
        activeLightIds.add(obj.id);
        const kind = features.hasLanternLight ? 'lantern' : 'window';
        const lx = anchorWorld.x;
        const ly = kind === 'lantern' ? anchorWorld.y - visualH * 0.52 : anchorWorld.y - visualH * 0.22;
        const radius =
          kind === 'lantern'
            ? Math.max(46, visualH * 1.15)
            : Math.max(54, fp.width * 28 * (obj.scale ?? 1));
        const color = kind === 'lantern' ? 0xffb347 : 0xffcc6e;

        const existingLight = lightMap.get(obj.id);
        if (existingLight) {
          existingLight.x = lx;
          existingLight.y = ly;
          existingLight.kind = kind;
          existingLight.radius = radius;
          existingLight.color = color;
          existingLight.sprite.setPosition(lx, ly).setDisplaySize(radius, radius * 0.72).setTint(color);
          if (existingLight.secondarySprite) {
            existingLight.secondarySprite
              .setPosition(lx + radius * 0.22, ly - 4)
              .setDisplaySize(radius * 0.65, radius * 0.48);
          }
          nextLightList.push(existingLight);
        } else {
          const glow = this.scene.add
            .image(lx, ly, TEX_GLOW)
            .setDepth(DEPTH_FX_LIGHTS)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setTint(color)
            .setDisplaySize(radius, radius * 0.72)
            .setAlpha(0);

          let secondarySprite: Phaser.GameObjects.Image | undefined;
          if (kind === 'window' && fp.width >= 2) {
            secondarySprite = this.scene.add
              .image(lx + radius * 0.22, ly - 4, TEX_GLOW)
              .setDepth(DEPTH_FX_LIGHTS)
              .setBlendMode(Phaser.BlendModes.ADD)
              .setTint(0xffda8a)
              .setDisplaySize(radius * 0.65, radius * 0.48)
              .setAlpha(0);
          }

          nextLightList.push({
            objectId: obj.id,
            x: lx,
            y: ly,
            kind,
            radius,
            color,
            phase: (obj.position.gx * 1.1 + obj.position.gy * 0.7) % (Math.PI * 2),
            sprite: glow,
            secondarySprite,
          });
        }
      }
    }

    for (const [id, shadow] of this.shadowSprites.entries()) {
      if (!activeShadowIds.has(id)) {
        shadow.sprite.destroy();
        this.shadowSprites.delete(id);
      }
    }

    for (const old of this.lightList) {
      if (!activeLightIds.has(old.objectId)) {
        old.sprite.destroy();
        old.secondarySprite?.destroy();
      }
    }
    this.lightList = nextLightList;
  }

  /**
   * Frame update driven by Phaser's delta time. Updates overlays, weather particles,
   * visible vegetation sway, water highlights, smoke, night lights, and ambient creatures.
   */
  update(
    env: EnvironmentSettings,
    dtSeconds: number,
    objectSprites: ReadonlyMap<string, RenderSpriteEntry>
  ): void {
    if (this.isDestroyed) return;
    const cam = this.scene.cameras?.main;
    if (!cam) return;

    const dt = Math.min(Math.max(dtSeconds, 0), 0.1);
    this.elapsed += dt;

    const lighting = computeLightingState(env);
    const fxEnabled = env.effects.enabled;
    const view = cam.worldView;
    const pad = 220;
    const minVx = view.x - pad;
    const maxVx = view.right + pad;
    const minVy = view.y - pad;
    const maxVy = view.bottom + pad;

    // 1. Update full-viewport zoom-compensated Day/Night & Weather overlays
    this.updateViewportOverlays(cam, lighting);

    // 2. Update directional ground shadows for visible objects
    for (const shadow of this.shadowSprites.values()) {
      const visible =
        shadow.x >= minVx && shadow.x <= maxVx && shadow.y >= minVy && shadow.y <= maxVy;
      shadow.sprite.setVisible(visible);
      if (visible) {
        shadow.sprite
          .setPosition(
            shadow.x + lighting.shadowOffsetX * 16,
            shadow.y + lighting.shadowOffsetY * 6
          )
          .setAlpha(lighting.shadowAlpha);
      }
    }

    // 3. Weather particles & Fog banks
    this.updateWeatherEmitters(cam, env, fxEnabled);
    this.updateFogBanks(cam, env, lighting.fogAlpha, fxEnabled, dt);

    // 4. Wind sway on visible vegetation (preserving ground anchor)
    const windStrength = fxEnabled && env.effects.vegetationWind ? env.windIntensity : 0;
    for (const item of this.swayList) {
      const entry = objectSprites.get(item.objectId);
      if (!entry) continue;
      const s = entry.sprite;
      if (this.scene.tweens.isTweening(s)) continue;
      const baseScaleX = (s.getData('baseScaleX') as number | undefined) ?? s.scaleX;
      const baseScaleY = (s.getData('baseScaleY') as number | undefined) ?? s.scaleY;

      if (
        windStrength <= 0.01 ||
        s.x < minVx ||
        s.x > maxVx ||
        s.y < minVy ||
        s.y > maxVy
      ) {
        if (s.rotation !== 0) s.setRotation(0);
        if (s.scaleX !== baseScaleX || s.scaleY !== baseScaleY) {
          s.setScale(baseScaleX, baseScaleY);
        }
        continue;
      }

      const breezeMultiplier =
        env.weatherType === 'rainy' || env.weatherType === 'snowy' ? 1.28 : 1.0;
      const angle =
        Math.sin(this.elapsed * item.speed * (0.7 + windStrength * 0.7) + item.phase) *
        item.amplitude *
        (0.25 + windStrength * 1.15) *
        breezeMultiplier;
      const breath =
        1 +
        Math.sin(this.elapsed * item.speed * 1.3 + item.phase * 1.7) *
          0.012 *
          windStrength;
      s.setRotation(angle);
      s.setScale(baseScaleX * breath, baseScaleY);
    }

    // 5. Nighttime Lanterns & Illuminated Windows
    const nightAlpha = fxEnabled && env.effects.nightLights ? lighting.nightLightFactor : 0;
    for (const light of this.lightList) {
      const inView =
        nightAlpha > 0.02 &&
        light.x >= minVx &&
        light.x <= maxVx &&
        light.y >= minVy &&
        light.y <= maxVy;
      if (!inView) {
        light.sprite.setAlpha(0);
        light.secondarySprite?.setAlpha(0);
        continue;
      }

      const flicker =
        light.kind === 'lantern'
          ? 0.85 + 0.15 * Math.sin(this.elapsed * 6.5 + light.phase)
          : 0.96 + 0.04 * Math.sin(this.elapsed * 1.7 + light.phase);
      const baseStrength = light.kind === 'lantern' ? 0.56 : 0.34;
      light.sprite.setAlpha(nightAlpha * baseStrength * flicker);
      if (light.secondarySprite) {
        light.secondarySprite.setAlpha(nightAlpha * 0.24 * flicker);
      }
    }

    // 6. Chimney Smoke puffs (pooled)
    this.updateSmokePool(dt, env, fxEnabled, minVx, maxVx, minVy, maxVy);

    // 7. Animated Water ripples & waterfall mist (pooled)
    this.updateWaterPool(dt, fxEnabled, minVx, maxVx, minVy, maxVy);

    // 8. Birds & Butterflies (pooled)
    this.updateCreatures(dt, env, lighting.period, fxEnabled, view);
  }

  destroy(): void {
    this.isDestroyed = true;

    this.multiplyOverlay?.destroy();
    this.washOverlay?.destroy();
    this.wetSheenOverlay?.destroy();
    this.rainEmitter?.destroy();
    this.snowEmitter?.destroy();

    for (const fog of this.fogSprites) fog.sprite.destroy();
    this.fogSprites = [];

    for (const shadow of this.shadowSprites.values()) shadow.sprite.destroy();
    this.shadowSprites.clear();

    for (const light of this.lightList) {
      light.sprite.destroy();
      light.secondarySprite?.destroy();
    }
    this.lightList = [];

    for (const p of this.smokePool) p.sprite.destroy();
    this.smokePool = [];

    for (const p of this.waterPool) p.sprite.destroy();
    this.waterPool = [];

    for (const b of this.birds) b.sprite.destroy();
    this.birds = [];

    for (const bf of this.butterflies) bf.sprite.destroy();
    this.butterflies = [];
  }

  private updateViewportOverlays(
    cam: Phaser.Cameras.Scene2D.Camera,
    lighting: ReturnType<typeof computeLightingState>
  ): void {
    const cx = cam.width / 2;
    const cy = cam.height / 2;
    const invW = cam.width / Math.max(cam.zoom, 0.2) + 16;
    const invH = cam.height / Math.max(cam.zoom, 0.2) + 16;

    this.multiplyOverlay
      .setPosition(cx, cy)
      .setDisplaySize(invW, invH)
      .setTint(lighting.multiplyColor);

    this.washOverlay
      .setPosition(cx, cy)
      .setDisplaySize(invW, invH)
      .setTint(lighting.washColor)
      .setAlpha(lighting.washAlpha);

    this.wetSheenOverlay
      .setPosition(cx, cy)
      .setDisplaySize(invW, invH)
      .setAlpha(lighting.wetSheenAlpha);
  }

  private initFogBanks(): void {
    for (let i = 0; i < 6; i++) {
      const sprite = this.scene.add
        .image(0, 0, TEX_FOG)
        .setScrollFactor(0)
        .setDepth(DEPTH_WEATHER_FOG)
        .setAlpha(0);
      this.fogSprites.push({
        sprite,
        u: (i * 0.23) % 1.2 - 0.1,
        v: 0.15 + ((i * 0.17) % 0.7),
        speed: 0.015 + (i % 3) * 0.008,
        scale: 1.5 + (i % 3) * 0.5,
      });
    }
  }

  private updateFogBanks(
    cam: Phaser.Cameras.Scene2D.Camera,
    env: EnvironmentSettings,
    fogAlpha: number,
    fxEnabled: boolean,
    dt: number
  ): void {
    if (fogAlpha <= 0.01) {
      for (const bank of this.fogSprites) bank.sprite.setAlpha(0);
      return;
    }

    const invZoom = 1 / Math.max(cam.zoom, 0.2);
    const windMove = fxEnabled ? 0.4 + env.windIntensity * 1.4 : 0;

    for (const bank of this.fogSprites) {
      bank.u += bank.speed * windMove * dt;
      if (bank.u > 1.25) bank.u = -0.25;
      const sx = bank.u * cam.width;
      const sy = bank.v * cam.height;
      // Map screen coord through inverse zoom relative to viewport center
      const ox = cam.width / 2 + (sx - cam.width / 2) * invZoom;
      const oy = cam.height / 2 + (sy - cam.height / 2) * invZoom;
      bank.sprite
        .setPosition(ox, oy)
        .setScale(bank.scale * invZoom)
        .setAlpha(fogAlpha * 0.55);
    }
  }

  private createRainEmitter(): Phaser.GameObjects.Particles.ParticleEmitter {
    const emitter = this.scene.add.particles(0, 0, TEX_RAIN, {
      x: { min: -900, max: 900 },
      y: { min: -600, max: -480 },
      speedY: { min: 520, max: 720 },
      speedX: { min: -140, max: -100 },
      lifespan: { min: 1300, max: 1800 },
      scale: { min: 0.75, max: 1.15 },
      alpha: { start: 0.55, end: 0.15 },
      frequency: 16,
      quantity: 3,
      emitting: false,
    });
    emitter.setScrollFactor(0).setDepth(DEPTH_WEATHER_PARTICLES);
    return emitter;
  }

  private createSnowEmitter(): Phaser.GameObjects.Particles.ParticleEmitter {
    const emitter = this.scene.add.particles(0, 0, TEX_SNOW, {
      x: { min: -900, max: 900 },
      y: { min: -600, max: -480 },
      speedY: { min: 55, max: 105 },
      speedX: { min: -45, max: 15 },
      lifespan: { min: 7500, max: 11000 },
      scale: { min: 0.45, max: 1.1 },
      alpha: { start: 0.85, end: 0.1 },
      frequency: 60,
      quantity: 2,
      emitting: false,
    });
    emitter.setScrollFactor(0).setDepth(DEPTH_WEATHER_PARTICLES);
    return emitter;
  }

  private updateWeatherEmitters(
    cam: Phaser.Cameras.Scene2D.Camera,
    env: EnvironmentSettings,
    fxEnabled: boolean
  ): void {
    const invZoom = 1 / Math.max(cam.zoom, 0.2);
    const cx = cam.width / 2;
    const cy = cam.height / 2;

    const showRain = fxEnabled && env.weatherType === 'rainy';
    this.rainEmitter.setPosition(cx, cy).setScale(invZoom);
    if (showRain) {
      const windPush = -60 - env.windIntensity * 260;
      const qty = Math.max(1, Math.round(1 + env.weatherIntensity * 5));
      const key = `${qty}|${Math.round(windPush)}|${Math.round(cam.width)}`;
      if (key !== this.lastRainStateKey) {
        this.lastRainStateKey = key;
        const angleRad = Math.atan2(-windPush, 620);
        this.rainEmitter.updateConfig({
          x: { min: -cam.width * 0.75, max: cam.width * 0.85 },
          y: { min: -cam.height * 0.65, max: -cam.height * 0.5 },
          speedX: { min: windPush - 30, max: windPush + 30 },
          rotate: Phaser.Math.RadToDeg(angleRad),
          quantity: qty,
          frequency: Math.max(12, Math.round(28 - env.weatherIntensity * 16)),
        });
      }
      if (!this.rainEmitter.emitting) {
        this.rainEmitter.start();
        this.rainEmitter.fastForward(1200, 40);
      }
    } else if (this.rainEmitter.emitting) {
      this.rainEmitter.stop();
    }

    const showSnow = fxEnabled && env.weatherType === 'snowy';
    this.snowEmitter.setPosition(cx, cy).setScale(invZoom);
    if (showSnow) {
      const windPush = -15 - env.windIntensity * 115;
      const qty = Math.max(1, Math.round(1 + env.weatherIntensity * 3));
      const key = `${qty}|${Math.round(windPush)}|${Math.round(cam.width)}`;
      if (key !== this.lastSnowStateKey) {
        this.lastSnowStateKey = key;
        this.snowEmitter.updateConfig({
          x: { min: -cam.width * 0.75, max: cam.width * 0.85 },
          y: { min: -cam.height * 0.65, max: -cam.height * 0.5 },
          speedX: { min: windPush - 25, max: windPush + 25 },
          quantity: qty,
          frequency: Math.max(30, Math.round(90 - env.weatherIntensity * 55)),
        });
      }
      if (!this.snowEmitter.emitting) {
        this.snowEmitter.start();
        this.snowEmitter.fastForward(7500, 60);
      }
    } else if (this.snowEmitter.emitting) {
      this.snowEmitter.stop();
    }
  }

  private updateSmokePool(
    dt: number,
    env: EnvironmentSettings,
    fxEnabled: boolean,
    minVx: number,
    maxVx: number,
    minVy: number,
    maxVy: number
  ): void {
    const active = fxEnabled && env.effects.chimneySmoke;
    if (active) {
      for (const src of this.smokeSources) {
        if (src.x < minVx || src.x > maxVx || src.y < minVy || src.y > maxVy) {
          continue;
        }
        src.cooldown -= dt;
        if (src.cooldown <= 0 && this.smokePool.length < 48) {
          src.cooldown = 0.42 + ((src.phase * 0.17) % 0.25);
          const puff = this.scene.add
            .image(src.x, src.y, TEX_SMOKE)
            .setDepth(DEPTH_FX_ABOVE_OBJECTS)
            .setScale(0.32)
            .setAlpha(0.45);
          this.smokePool.push({
            sprite: puff,
            vx: -10 - env.windIntensity * 28,
            vy: -20 - (src.phase % 6),
            age: 0,
            life: 2.3,
            startScale: 0.28,
            endScale: 1.05,
            baseAlpha: 0.42,
          });
        }
      }
    }

    for (let i = this.smokePool.length - 1; i >= 0; i--) {
      const p = this.smokePool[i]!;
      p.age += dt;
      if (p.age >= p.life) {
        p.sprite.destroy();
        this.smokePool.splice(i, 1);
        continue;
      }
      const progress = p.age / p.life;
      p.sprite.x += p.vx * dt;
      p.sprite.y += p.vy * dt;
      p.sprite.setScale(p.startScale + (p.endScale - p.startScale) * progress);
      p.sprite.setAlpha(p.baseAlpha * (1 - progress) * Math.min(1, progress * 5));
    }
  }

  private updateWaterPool(
    dt: number,
    fxEnabled: boolean,
    minVx: number,
    maxVx: number,
    minVy: number,
    maxVy: number
  ): void {
    if (fxEnabled) {
      for (const src of this.waterSources) {
        const allowWater = src.kind === 'waterfall' || true; // controlled by waterAnimation below
        if (!allowWater) continue;
        if (src.x < minVx || src.x > maxVx || src.y < minVy || src.y > maxVy) {
          continue;
        }
        src.cooldown -= dt;
        if (src.cooldown <= 0 && this.waterPool.length < 44) {
          if (src.kind === 'waterfall') {
            src.cooldown = 0.24;
            const offset = Math.sin(this.elapsed * 3.1 + src.phase) * (src.span * 0.28);
            const mist = this.scene.add
              .image(src.x + offset, src.y, TEX_SMOKE)
              .setDepth(DEPTH_FX_ABOVE_OBJECTS)
              .setTint(0xe0f2fe)
              .setScale(0.35)
              .setAlpha(0.5);
            this.waterPool.push({
              sprite: mist,
              vx: offset * 0.2,
              vy: -14,
              age: 0,
              life: 1.4,
              startScale: 0.35,
              endScale: 1.15,
              baseAlpha: 0.45,
            });
          } else {
            src.cooldown = 0.65;
            const ox = Math.sin(this.elapsed * 1.9 + src.phase) * (src.span * 0.25);
            const oy = Math.cos(this.elapsed * 1.4 + src.phase) * 6;
            const ripple = this.scene.add
              .image(src.x + ox, src.y + oy, TEX_RIPPLE)
              .setDepth(DEPTH_FX_ABOVE_OBJECTS)
              .setScale(0.6)
              .setAlpha(0.42);
            this.waterPool.push({
              sprite: ripple,
              vx: src.kind === 'river' ? 12 : 0,
              vy: src.kind === 'river' ? 6 : 0,
              age: 0,
              life: 1.35,
              startScale: 0.55,
              endScale: 1.15,
              baseAlpha: 0.4,
            });
          }
        }
      }
    }

    const env = useEditorStore.getState().world.environment;
    const waterEnabled = fxEnabled && (env?.effects.waterAnimation ?? true);
    for (let i = this.waterPool.length - 1; i >= 0; i--) {
      const p = this.waterPool[i]!;
      p.age += dt;
      if (!waterEnabled || p.age >= p.life) {
        p.sprite.destroy();
        this.waterPool.splice(i, 1);
        continue;
      }
      const progress = p.age / p.life;
      p.sprite.x += p.vx * dt;
      p.sprite.y += p.vy * dt;
      p.sprite.setScale(p.startScale + (p.endScale - p.startScale) * progress);
      p.sprite.setAlpha(p.baseAlpha * Math.sin(progress * Math.PI));
    }
  }

  private initAmbientCreatures(): void {
    for (let i = 0; i < 4; i++) {
      const sprite = this.scene.add
        .image(0, 0, TEX_BIRD)
        .setDepth(DEPTH_FX_ABOVE_OBJECTS + 10)
        .setAlpha(0);
      this.birds.push({
        sprite,
        x: 0,
        y: 0,
        vx: 42 + i * 7,
        vy: -14 + (i % 2) * 8,
        phase: i * 1.4,
        active: false,
      });
    }

    const tints = [0xfef08a, 0xfbcfe8, 0xbae6fd, 0xfed7aa];
    for (let i = 0; i < 6; i++) {
      const tint = tints[i % tints.length]!;
      const sprite = this.scene.add
        .image(0, 0, TEX_BUTTERFLY)
        .setDepth(DEPTH_FX_ABOVE_OBJECTS + 5)
        .setTint(tint)
        .setAlpha(0);
      this.butterflies.push({
        sprite,
        anchorX: 0,
        anchorY: 0,
        phase: i * 1.1,
        orbitRadius: 18 + (i % 3) * 10,
        tint,
      });
    }
  }

  private updateCreatures(
    dt: number,
    env: EnvironmentSettings,
    period: 'morning' | 'day' | 'evening' | 'night',
    fxEnabled: boolean,
    view: Phaser.Geom.Rectangle
  ): void {
    const showBirds =
      fxEnabled &&
      env.effects.birdsAndButterflies &&
      period !== 'night' &&
      env.weatherType !== 'rainy' &&
      env.weatherType !== 'snowy';

    for (let i = 0; i < this.birds.length; i++) {
      const bird = this.birds[i]!;
      if (!showBirds) {
        bird.active = false;
        bird.sprite.setAlpha(0);
        continue;
      }

      if (!bird.active || bird.x > view.right + 160 || bird.y < view.y - 160 || bird.y > view.bottom + 160) {
        bird.x = view.x - 100 - i * 90;
        bird.y = view.y + view.height * (0.2 + ((i * 0.21) % 0.6));
        bird.active = true;
      }

      bird.x += bird.vx * dt;
      bird.y += (bird.vy + Math.sin(this.elapsed * 2 + bird.phase) * 10) * dt;
      const wingFlap = 0.7 + 0.35 * Math.abs(Math.sin(this.elapsed * 8 + bird.phase));
      bird.sprite
        .setPosition(bird.x, bird.y)
        .setScale(1, wingFlap)
        .setAlpha(0.72);
    }

    const showButterflies =
      showBirds &&
      period !== 'evening' &&
      this.flowerAnchors.length > 0 &&
      env.weatherType !== 'foggy';

    for (let i = 0; i < this.butterflies.length; i++) {
      const bf = this.butterflies[i]!;
      if (!showButterflies) {
        bf.sprite.setAlpha(0);
        continue;
      }
      const anchor = this.flowerAnchors[i % this.flowerAnchors.length]!;
      bf.anchorX = anchor.x;
      bf.anchorY = anchor.y;
      const bx =
        bf.anchorX + Math.sin(this.elapsed * 1.4 + bf.phase) * bf.orbitRadius;
      const by =
        bf.anchorY +
        Math.cos(this.elapsed * 2.1 + bf.phase * 1.3) * (bf.orbitRadius * 0.5) -
        8;
      const flapX = 0.55 + 0.45 * Math.abs(Math.sin(this.elapsed * 12 + bf.phase));
      bf.sprite
        .setPosition(bx, by)
        .setScale(flapX, 1)
        .setAlpha(0.88);
    }
  }

  private ensureEffectTextures(): void {
    this.createCanvasTex(TEX_WHITE, 4, 4, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 4, 4);
    });

    this.createCanvasTex(TEX_SHADOW, 64, 32, (ctx) => {
      const g = ctx.createRadialGradient(32, 16, 4, 32, 16, 30);
      g.addColorStop(0, 'rgba(10, 16, 14, 0.72)');
      g.addColorStop(0.65, 'rgba(10, 16, 14, 0.36)');
      g.addColorStop(1, 'rgba(10, 16, 14, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(32, 16, 30, 15, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    this.createCanvasTex(TEX_GLOW, 64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      g.addColorStop(0.35, 'rgba(255, 240, 200, 0.52)');
      g.addColorStop(0.75, 'rgba(255, 210, 140, 0.14)');
      g.addColorStop(1, 'rgba(255, 200, 120, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
    });

    this.createCanvasTex(TEX_RAIN, 4, 24, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 24);
      g.addColorStop(0, 'rgba(210, 232, 255, 0)');
      g.addColorStop(0.6, 'rgba(210, 232, 255, 0.75)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0.9)');
      ctx.fillStyle = g;
      ctx.fillRect(1, 0, 2, 24);
    });

    this.createCanvasTex(TEX_SNOW, 12, 12, (ctx) => {
      const g = ctx.createRadialGradient(6, 6, 1, 6, 6, 5.5);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
      g.addColorStop(0.6, 'rgba(235, 245, 255, 0.65)');
      g.addColorStop(1, 'rgba(235, 245, 255, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 12, 12);
    });

    this.createCanvasTex(TEX_SMOKE, 28, 28, (ctx) => {
      const g = ctx.createRadialGradient(14, 14, 2, 14, 14, 13);
      g.addColorStop(0, 'rgba(245, 248, 250, 0.72)');
      g.addColorStop(0.6, 'rgba(225, 232, 238, 0.35)');
      g.addColorStop(1, 'rgba(225, 232, 238, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 28, 28);
    });

    this.createCanvasTex(TEX_FOG, 384, 192, (ctx) => {
      const g = ctx.createRadialGradient(192, 96, 8, 192, 96, 175);
      g.addColorStop(0, 'rgba(232, 240, 246, 0.36)');
      g.addColorStop(0.45, 'rgba(224, 232, 240, 0.16)');
      g.addColorStop(0.82, 'rgba(220, 230, 238, 0.03)');
      g.addColorStop(1, 'rgba(220, 230, 238, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 384, 192);
    });

    this.createCanvasTex(TEX_RIPPLE, 32, 16, (ctx) => {
      ctx.strokeStyle = 'rgba(235, 248, 255, 0.78)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(16, 8, 12, 5, 0, 0, Math.PI * 2);
      ctx.stroke();
    });

    this.createCanvasTex(TEX_BIRD, 16, 10, (ctx) => {
      ctx.strokeStyle = 'rgba(28, 36, 48, 0.85)';
      ctx.lineWidth = 1.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(2, 6);
      ctx.quadraticCurveTo(5, 2, 8, 6);
      ctx.quadraticCurveTo(11, 2, 14, 6);
      ctx.stroke();
    });

    this.createCanvasTex(TEX_BUTTERFLY, 10, 8, (ctx) => {
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(3, 4, 2.5, 3, -0.3, 0, Math.PI * 2);
      ctx.ellipse(7, 4, 2.5, 3, 0.3, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  private createCanvasTex(
    key: string,
    width: number,
    height: number,
    draw: (ctx: CanvasRenderingContext2D) => void
  ): void {
    if (this.scene.textures.exists(key)) return;
    const canvasTex = this.scene.textures.createCanvas(key, width, height);
    if (!canvasTex) return;
    const ctx = canvasTex.getContext();
    ctx.clearRect(0, 0, width, height);
    draw(ctx);
    canvasTex.refresh();
  }
}
