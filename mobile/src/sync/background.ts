import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import { Platform } from 'react-native';
import { notifyNewAlerts } from '../lib/notifications';
import { services } from '../store';

const TASK = 'agrisafe-sync';

// Doit être défini au chargement du fichier : Android peut lancer la tâche sans ouvrir l'écran.
if (Platform.OS !== 'web') {
  TaskManager.defineTask(TASK, async () => {
    try {
      const outcome = await (await services()).engine.sync();
      await notifyNewAlerts();
      return outcome === 'error' ? BackgroundTask.BackgroundTaskResult.Failed : BackgroundTask.BackgroundTaskResult.Success;
    } catch {
      return BackgroundTask.BackgroundTaskResult.Failed;
    }
  });
}

/** Toutes les 30 minutes environ ; Android décide du moment exact pour économiser la batterie. */
export async function registerBackgroundSync() {
  if (Platform.OS === 'web') return;
  try { await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 30 }); } catch { /* refusé par le téléphone : envoi à l'ouverture */ }
}
