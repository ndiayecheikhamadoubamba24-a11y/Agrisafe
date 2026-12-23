import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { translate } from '../i18n';
import { services } from '../store';
import { api } from '../sync/client';

const CHANNEL = 'alertes';

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/** Demande l'autorisation puis enregistre le téléphone pour les alertes push. Sans effet si déjà fait. */
export async function registerForAlerts() {
  if (Platform.OS === 'web') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Alertes chaleur', importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 400, 200, 400],
  });
  const { granted } = await Notifications.requestPermissionsAsync();
  const projectId: unknown = Constants.expoConfig?.extra?.eas?.projectId;
  if (!granted || typeof projectId !== 'string') return; // sans projet Expo, seules les notifications locales marchent
  const { repo } = await services();
  const token = await repo.get('token');
  if (!token) return;
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    if (data === (await repo.get('push_token'))) return;
    await api.pushToken(token, data);
    await repo.set('push_token', data);
  } catch { /* pas de réseau : nouvel essai à la prochaine ouverture */ }
}

/** Si le push n'est pas actif, prévient quand une synchronisation (même en tâche de fond) apporte une alerte. */
export async function notifyNewAlerts() {
  if (Platform.OS === 'web') return;
  const { repo } = await services();
  const [alerts, notified, pushToken, profile] = await Promise.all([repo.alerts(), repo.get('notified'), repo.get('push_token'), repo.get('profile')]);
  const fresh = alerts.filter((a) => !notified.includes(a.id) && Date.parse(a.valid_to) > Date.now());
  if (fresh.length === 0) return;
  await repo.set('notified', [...notified, ...fresh.map((a) => a.id)].slice(-50));
  if (pushToken) return;
  for (const alert of fresh) {
    await Notifications.scheduleNotificationAsync({
      content: { title: translate(profile.lang, `alerts.${alert.level}.title`), body: translate(profile.lang, `alerts.${alert.level}.body`) },
      trigger: { channelId: CHANNEL },
    });
  }
}
