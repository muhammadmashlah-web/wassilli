import type { CapacitorConfig } from '@capacitor/cli';

// Change appId / appName BEFORE the first production release:
// the appId cannot be changed after publishing to Google Play.
const config: CapacitorConfig = {
  appId: process.env.CAP_APP_ID || 'com.wassilli.delivery',
  appName: process.env.CAP_APP_NAME || 'وصّللي',
  webDir: 'dist',
  android: {
    allowMixedContent: false,
  },
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#FF6B00',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
    StatusBar: {
      style: 'LIGHT',
      backgroundColor: '#FFFFFF',
      overlaysWebView: false,
    },
  },
};

export default config;
