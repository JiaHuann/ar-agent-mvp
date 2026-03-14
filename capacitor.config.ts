import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ar.agent.mvp',
  appName: 'AR-Claw',
  webDir: 'dist',

  // 🔥 核心修复：WebView 中 fetch() 受 CORS 限制无法访问外部 API
  // CapacitorHttp 会将所有 fetch/XHR 请求桥接到原生层，绕过 CORS
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
  },

  server: {
    // 使用 https scheme 避免混合内容限制
    androidScheme: 'https',
    // 允许访问的外部域名
    allowNavigation: [
      'dashscope.aliyuncs.com',
      '*.aliyuncs.com',
    ],
  },

  android: {
    // 允许混合内容（HTTP + HTTPS）
    allowMixedContent: true,
    // 开启 WebView 调试（方便排查问题）
    webContentsDebuggingEnabled: true,
  },
};

export default config;
