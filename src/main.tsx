import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { useAppStore } from './store';

// 🧪 开发/测试模式：暴露 store 到 window，供 Playwright E2E 测试使用
if (import.meta.env.DEV || import.meta.env.VITE_E2E_TEST) {
  (window as any).__appStore = useAppStore;
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
