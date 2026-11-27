import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';

const CHANNEL_ID = 'nexus_chat_messages_v2';
const FOREGROUND_CHANNEL_ID = 'nexus_chat_foreground_v1';
const seenNotifications = new Set<string>();

type NexusNotice = {
  id?: string;
  title?: string;
  body?: string;
  type?: string;
  is_read?: boolean;
  data?: Record<string, unknown> | null;
};

const MESSAGE_TYPES = new Set([
  'message',
  'channel_message',
  'new_message',
  'dm',
  'dm_message',
  'direct_message',
  'direct_message_received',
  'new_dm',
  'mention',
  'message_mention'
]);

function safeId(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function notificationRoute(data: Record<string, unknown> | null | undefined): string {
  const serverId = safeId(data?.server_id);
  const channelId = safeId(data?.channel_id);
  const conversationId = safeId(data?.conversation_id);

  if (serverId && channelId) return '/app/servers/' + serverId + '/channels/' + channelId;
  if (conversationId) return '/app/dm/' + conversationId;
  return '/app';
}

async function ensureChannel() {
  if (Capacitor.getPlatform() !== 'android' || !Capacitor.isNativePlatform()) return;
  try {
    // Android 8+ notification-channel sound is immutable after first creation.
    // The message channel is deliberately dedicated to the supplied MP3.
    await LocalNotifications.createChannel({
      id: CHANNEL_ID,
      name: 'Nexus messages',
      description: 'New direct messages, mentions and server messages',
      importance: 5,
      sound: 'anime_message',
      vibration: true,
      lights: true,
      lightColor: '#6366FF',
      visibility: 1
    });

    // Foreground messages already play the website's audio player. This
    // separate silent channel gives Android a banner without playing it twice.
    await LocalNotifications.createChannel({
      id: FOREGROUND_CHANNEL_ID,
      name: 'Nexus messages (while open)',
      description: 'Message banners while Nexus is open',
      importance: 3,
      vibration: false,
      lights: false,
      visibility: 1
    });

    // Android 13 (API 33)+ blocks notifications until POST_NOTIFICATIONS
    // is granted. Ask on first app launch, after the channels are created.
    let permission = await LocalNotifications.checkPermissions();
    if (permission.display !== 'granted') {
      permission = await LocalNotifications.requestPermissions();
    }
    if (permission.display !== 'granted') {
      console.warn('[Nexus] Notification permission was not granted. Enable Nexus messages in Android Settings to receive alerts.');
    } else {
      console.info('[Nexus] Notification permission granted.');
    }
    console.info('[Nexus] Message channels created; the background channel uses anime_message.');
  } catch (error) {
    // Notification setup is optional and must never prevent the main web app
    // from rendering or logging in.
    console.error('[Nexus] Could not create Android notification channels.', error);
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
      iconColor: '#6366FF',
      extra: { source: 'nexus-native-test', route: '/app' }
    }]
  });
}

async function showIncomingMessage(event: Event) {
  if (Capacitor.getPlatform() !== 'android' || !Capacitor.isNativePlatform()) return;
  const notice = (event as CustomEvent<NexusNotice>).detail;
  if (!notice || notice.is_read === true) return;

  const type = String(notice.type ?? '').toLowerCase();
  if (!MESSAGE_TYPES.has(type)) return;

  const noticeId = safeId(notice.id);
  if (noticeId && seenNotifications.has(noticeId)) return;
  if (noticeId) {
    seenNotifications.add(noticeId);
    if (seenNotifications.size > 300) {
      const first = seenNotifications.values().next().value;
      if (first) seenNotifications.delete(first);
    }
  }

  const title = typeof notice.title === 'string' && notice.title.trim()
    ? notice.title.trim().slice(0, 120)
    : 'Nexus';
  const body = typeof notice.body === 'string' && notice.body.trim()
    ? notice.body.trim().slice(0, 500)
    : 'You have a new message.';
  const foreground = document.visibilityState === 'visible';
  const channelId = foreground ? FOREGROUND_CHANNEL_ID : CHANNEL_ID;
  const route = notificationRoute(notice.data);

  try {
    await LocalNotifications.schedule({
      notifications: [{
        id: Math.max(1, Date.now() % 2147483647),
        title,
        body,
        channelId,
        ...(foreground ? {} : { sound: 'anime_message.mp3' }),
        smallIcon: 'ic_stat_nexus',
        iconColor: '#6366FF',
        extra: { source: 'nexus-message', notificationId: noticeId, route }
      }]
    });
  } catch (error) {
    console.warn('[Nexus] Could not display the native message notification.', error);
  }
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

window.addEventListener('nexus:incoming-message-notification', event => {
  void showIncomingMessage(event);
});

LocalNotifications.addListener('localNotificationActionPerformed', action => {
  const route = action.notification.extra?.route;
  if (typeof route === 'string' && route.startsWith('/') && !route.startsWith('//')) {
    window.history.pushState({}, '', route);
    window.dispatchEvent(new PopStateEvent('popstate'));
  }
});

void ensureChannel();
