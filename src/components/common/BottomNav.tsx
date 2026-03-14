import React from 'react';
import { useAppStore } from '../../store';
import './BottomNav.css';

interface NavItem {
  id: 'camera' | 'qr-generator' | 'settings';
  icon: string;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'camera', icon: '📷', label: 'AR 扫描' },
  { id: 'qr-generator', icon: '🔲', label: '二维码' },
  { id: 'settings', icon: '⚙️', label: '设置' },
];

export const BottomNav: React.FC = () => {
  const currentView = useAppStore((s) => s.currentView);
  const setCurrentView = useAppStore((s) => s.setCurrentView);

  return (
    <nav className="bottom-nav">
      {NAV_ITEMS.map((item) => (
        <button
          key={item.id}
          className={`nav-item ${currentView === item.id ? 'active' : ''}`}
          onClick={() => setCurrentView(item.id)}
        >
          <span className="nav-icon">{item.icon}</span>
          <span className="nav-label">{item.label}</span>
        </button>
      ))}
    </nav>
  );
};
