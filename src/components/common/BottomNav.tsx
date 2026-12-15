import React from 'react';
import { useAppStore } from '../../store';
import './BottomNav.css';

interface NavItem {
  id: 'camera' | 'qr-generator' | 'settings';
  icon: string;
  label: string;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'camera', icon: 'M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4 M3 12h18', label: 'AR 扫描' },
  { id: 'qr-generator', icon: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h3v3h4m-7 4h3m4 0v-1', label: '二维码' },
  { id: 'settings', icon: 'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7zM13 15h4v4h-4z', label: '设置' },
];

export const BottomNav: React.FC = () => {
  const currentView = useAppStore((s) => s.currentView);
  const setCurrentView = useAppStore((s) => s.setCurrentView);

  return (
    <nav className="bottom-nav">
      {NAV_ITEMS.map((item) => (
        <button
          key={item.id}
          aria-current={currentView === item.id ? "page" : undefined}
          className={`nav-item ${currentView === item.id ? 'active' : ''}`}
          onClick={() => setCurrentView(item.id)}
        >
          <svg className="nav-icon" width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d={item.icon} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <span className="nav-label">{item.label}</span>
        </button>
      ))}
    </nav>
  );
};
