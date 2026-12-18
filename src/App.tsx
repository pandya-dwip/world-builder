import React, { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { AppHeader } from './components/AppHeader';
import { AssetLibrary } from './components/AssetLibrary';
import { EditorSettings } from './components/EditorSettings';
import { InspectorPanel } from './components/InspectorPanel';
import { ToolDock } from './components/ToolDock';
import { WorldManagerModal } from './components/WorldManagerModal';
import { persistenceController } from './persistence/persistenceController';
import { PhaserCanvas } from './phaser/PhaserCanvas';
import { useEditorStore } from './store/editorStore';

export const App: React.FC = () => {
  const recoveryMessage = useEditorStore((s) => s.recoveryMessage);
  const clearRecoveryMessage = useEditorStore((s) => s.clearRecoveryMessage);

  useEffect(() => {
    persistenceController.start();
    void persistenceController.initializeOnStartup();

    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void persistenceController.saveNow();
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => {
      window.removeEventListener('keydown', handleGlobalKeyDown);
      persistenceController.stop();
    };
  }, []);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#111518]">
      <AppHeader />

      <main className="flex min-h-0 flex-1 overflow-hidden">
        <section
          aria-label="World Canvas"
          className="relative min-w-0 flex-1 overflow-hidden bg-[#111518]"
        >
          <PhaserCanvas />

          {recoveryMessage && (
            <div
              role="status"
              className="pointer-events-auto absolute top-4 left-1/2 z-30 flex max-w-lg -translate-x-1/2 items-start gap-2.5 rounded-lg border border-amber-500/40 bg-[#221c12] px-4 py-2.5 text-xs text-amber-100 shadow-xl"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span className="flex-1 leading-relaxed">{recoveryMessage}</span>
              <button
                type="button"
                onClick={clearRecoveryMessage}
                aria-label="Dismiss notice"
                className="rounded p-0.5 text-amber-300 hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <ToolDock />
          <AssetLibrary />
        </section>

        <InspectorPanel />
      </main>

      <EditorSettings />
      <WorldManagerModal />
    </div>
  );
};

export default App;
