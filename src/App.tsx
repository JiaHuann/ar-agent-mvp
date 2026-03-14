import React from 'react';
import { useAppStore } from './store';
import { CameraView } from './pages/CameraView';
import { QRGenerator } from './pages/QRGenerator';
import { Settings } from './pages/Settings';
import { BottomNav } from './components/common/BottomNav';
import './App.css';

const App: React.FC = () => {
  const currentView = useAppStore((s) => s.currentView);

  return (
    <div className="app">
      {/* 页面内容 */}
      <main className="app-content">
        {currentView === 'camera' && <CameraView />}
        {currentView === 'qr-generator' && <QRGenerator />}
        {currentView === 'settings' && <Settings />}
      </main>

      {/* 底部导航 */}
      <BottomNav />
    </div>
  );
};

export default App;
