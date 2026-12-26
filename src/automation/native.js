import { Platform } from 'react-native';
import { isRunningInExpoGo } from 'expo';
const { namespace } = require('./rules');

let native;
export function notifications() {
  if (Platform.OS !== 'android' || isRunningInExpoGo()) return null;
  try { return native ??= require('expo-notifications'); } catch { return null; }
}

let preparation;
export function prepare(api) {
  preparation ??= initialize(api).catch(error => {
    preparation = null;
    throw error;
  });
  return preparation;
}

async function initialize(api) {
  const channels = [['formfit-reminders', 'Fitness reminders', false, false]];
  for (const sound of [true, false]) {
    for (const vibrate of [true, false]) {
      channels.push([`rest-${sound ? 'audible' : 'silent'}-${vibrate ? 'vibrate' : 'still'}`,
        `Workout rest · ${sound ? 'audible' : 'silent'} · ${vibrate ? 'vibration' : 'no vibration'}`, sound, vibrate]);
    }
  }
  for (const [id, name, sound, vibrate] of channels) {
    await api.setNotificationChannelAsync(id, { name, importance: api.AndroidImportance.DEFAULT,
      lockscreenVisibility: api.AndroidNotificationVisibility.PRIVATE, ...(sound ? {} : { sound: null }),
      enableVibrate: vibrate });
  }
  await api.setNotificationCategoryAsync('formfit-reminder', [
    { identifier: 'formfit-snooze', buttonTitle: 'Snooze 15 min', options: { opensAppToForeground: true } },
  ]);
  api.setNotificationHandler({ handleNotification: async notification => ({
    shouldShowBanner: notification.request.content.data?.kind !== 'rest',
    shouldShowList: notification.request.content.data?.kind !== 'rest',
    shouldPlaySound: notification.request.content.data?.kind === 'rest' && notification.request.content.data?.audible === true,
    shouldSetBadge: false,
  }) });
}

export const adapter = api => ({
  list: () => api.getAllScheduledNotificationsAsync(),
  cancel: identifier => api.cancelScheduledNotificationAsync(identifier),
  add: event => api.scheduleNotificationAsync({
    identifier: event.id,
    content: { title: event.title, body: event.body,
      ...(!['rest','training'].includes(event.kind) && { categoryIdentifier: 'formfit-reminder' }),
      sound: event.channel.startsWith('rest-audible'),
      data: { namespace, profile: event.profile, kind: event.kind, route: event.route, audible: event.channel.startsWith('rest-audible'), signature: JSON.stringify(event) } },
    trigger: { type: api.SchedulableTriggerInputTypes.DATE, date: new Date(event.at), channelId: event.channel },
  }),
});
