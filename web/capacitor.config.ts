import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.yikamatakip.tablet',
  appName: 'Yıkama Takip',
  webDir: 'dist',
  android: { allowMixedContent: false },
  plugins: {
    LocalNotifications: { smallIcon: 'ic_stat_drop', iconColor: '#0b6bcb' },
    PushNotifications: { presentationOptions: ['alert', 'sound'] },
  },
};

export default config;
