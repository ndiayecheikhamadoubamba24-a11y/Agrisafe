import * as Network from 'expo-network';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, Text, View } from 'react-native';
import { notifyNewAlerts, registerForAlerts } from '@/lib/notifications';
import { refresh, sync, useStore, useT } from '@/store';
import { registerBackgroundSync } from '@/sync/background';
import { C } from '@/ui';

void SplashScreen.preventAutoHideAsync();

const syncAndNotify = (force = false) => sync(force).then(notifyNewAlerts).catch(() => undefined);

export default function Layout() {
  const { ready, failed, onboarded, signedIn } = useStore();
  const t = useT();

  useEffect(() => {
    refresh().then(() => syncAndNotify(), () => useStore.setState({ failed: true })).finally(() => void SplashScreen.hideAsync());
    void registerBackgroundSync();
    // Déclencheurs du cahier technique : ouverture de l'application et retour du réseau.
    const app = AppState.addEventListener('change', (state) => { if (state === 'active' && useStore.getState().ready) void refresh().then(() => syncAndNotify()); });
    let online = true;
    const network = Network.addNetworkStateListener(({ isInternetReachable, isConnected }) => {
      const now = Boolean(isInternetReachable ?? isConnected);
      if (now && !online && useStore.getState().ready) void syncAndNotify(true);
      online = now;
    });
    return () => { app.remove(); network.remove(); };
  }, []);

  useEffect(() => { if (onboarded && signedIn) void registerForAlerts(); }, [onboarded, signedIn]);

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: C.forest, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
      <Text style={{ color: C.white, fontSize: 20, textAlign: 'center' }}>{t(failed ? 'app.dbError' : 'app.loading')}</Text>
    </View>;
  }
  return (
    <>
      <StatusBar style="auto" />
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }}>
        <Stack.Protected guard={!onboarded}><Stack.Screen name="onboarding" /></Stack.Protected>
        <Stack.Protected guard={onboarded}>
          {['index', 'declare', 'symptoms', 'alerts', 'training/index', 'training/[slug]', 'treatments', 'urgent', 'profile', 'login', 'sync', 'group'].map((name) => <Stack.Screen key={name} name={name} />)}
        </Stack.Protected>
      </Stack>
    </>
  );
}
