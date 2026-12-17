import React from 'react';
import { AssetLibraryPanel } from './components/AssetLibraryPanel';
import { BottomContextBar } from './components/BottomContextBar';
import { LeftToolbar } from './components/LeftToolbar';
import { SettingsModal } from './components/SettingsModal';
import { TopNavBar } from './components/TopNavBar';
import { PhaserCanvas } from './phaser/PhaserCanvas';

export const App: React.FC = () => {
  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#131a16]">
      <TopNavBar />

      <main className="relative min-h-0 flex-1 overflow-hidden">
        <PhaserCanvas />
        <LeftToolbar />
        <AssetLibraryPanel />
        <BottomContextBar />
      </main>

      <SettingsModal />
    </div>
  );
};

export default App;
