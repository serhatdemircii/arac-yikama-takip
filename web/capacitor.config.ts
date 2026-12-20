import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.yikamatakip.tablet',
  appName: 'Vakıf Katılım Yıkama Takip',
  webDir: 'dist',
  android: { allowMixedContent: false },
  plugins: {
    LocalNotifications: { smallIcon: 'ic_stat_drop', iconColor: '#174f93' },
    PushNotifications: { presentationOptions: ['alert', 'sound'] },
  },
};

export default config;
