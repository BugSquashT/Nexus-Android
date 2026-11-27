import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const CHANNEL_ID = 'nexus_chat_messages_v2';

async function ensureChannel() {
  if (Capacitor.getPlatform() !== 'android' || !Capacitor.isNativePlatform()) return;
  try {
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Nexus messages',
      description: 'New direct messages and server messages',
      importance: 5,
      sound: 'anime_message',
      vibration: true,
      lights: true,
      lightColor: '#6366FF',
      visibility: 1
    });
    // Android 13 (API 33)+ blocks notifications until POST_NOTIFICATIONS
    // is granted. Ask on first app launch, after creating the sound channel.
    let permission = await LocalNotifications.checkPermissions();
    if (permission.display !== 'granted') {
      permission = await LocalNotifications.requestPermissions();
    }
    if (permission.display !== 'granted') {
      console.warn('[Nexus] Notification permission was not granted. Enable Nexus messages in Android Settings to receive alerts.');
    } else {
      console.info('[Nexus] Notification permission granted.');
    }
    console.info('[Nexus] Custom message notification channel created with anime_message sound.');
  } catch (error) {
    console.error('[Nexus] Could not create the custom notification channel.', error);
  }
}

async function requestPermission() {
  let result = await LocalNotifications.checkPermissions();
  if (result.display !== 'granted') result = await LocalNotifications.requestPermissions();
  return result.display === 'granted';
}

async function sendNotification(title: string, body: string) {
  if (Capacitor.getPlatform() !== 'android' || !Capacitor.isNativePlatform()) {
    throw new Error('Native Android notifications are available only in the Nexus Android app.');
  }
  if (!(await requestPermission())) throw new Error('Android notification permission was not granted.');
  await ensureChannel();
  await LocalNotifications.schedule({
    notifications: [{
      id: Math.max(1, Date.now() % 2147483647),
      title,
      body,
      channelId: CHANNEL_ID,
      sound: 'anime_message.mp3',
      smallIcon: 'ic_stat_nexus',
      iconColor: '#6366F1',
      extra: { source: 'nexus-native-test' }
    }]
  });
}

declare global {
  interface Window {
    NexusNativeNotifications?: {
      testSound: () => Promise<void>;
      show: (title: string, body: string) => Promise<void>;
      channelId: string;
    };
  }
}

window.NexusNativeNotifications = {
  testSound: () => sendNotification('Nexus notification test', 'Your custom anime-message sound is configured.'),
  show: sendNotification,
  channelId: CHANNEL_ID
};

void ensureChannel();
