import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.nexus.talk',
  appName: 'Nexus Beta',
  webDir: 'www',
  backgroundColor: '#090a10',
  plugins: {
    LocalNotifications: {
      smallIcon: 'ic_stat_nexus',
      iconColor: '#6366FF',
      sound: 'anime_message.mp3'
    }
  },
  android: {
    allowMixedContent: false
  }
};

export default config;
