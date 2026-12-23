import { View } from 'react-native';
import { sync, useStore, useT } from '@/store';
import { Button, C, Icon, Note, P, Screen } from '@/ui';

export default function Sync() {
  const t = useT();
  const { pending, rejected, syncing, outcome, lastSync } = useStore();
  const date = lastSync && new Date(lastSync).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const status = pending ? t('sync.pending', { n: pending }) : t('sync.allSent');
  return (
    <Screen title={t('sync.title')} listen={status} footer={<Button icon="cloud-upload" label={t(syncing ? 'sync.running' : 'sync.now')} disabled={syncing} onPress={() => void sync(true)} />}>
      <View style={{ alignItems: 'center', gap: 8, paddingVertical: 24 }}>
        <Icon name={pending ? 'cloud-upload' : 'cloud-check'} size={96} color={pending ? C.amber : C.leaf} />
        <P strong>{status}</P>
        <P muted>{date ? t('sync.last', { date }) : t('sync.never')}</P>
      </View>
      {!syncing && outcome === 'offline' && <Note>{t('sync.offline')}</Note>}
      {!syncing && outcome === 'error' && <Note color={C.red}>{t('sync.error')}</Note>}
      {rejected.length > 0 && <P strong>{t('sync.rejected')}</P>}
      {rejected.map((r) => <Note key={r.seq} color={C.red}>{t(`entity.${r.entity}`)} : {r.reason}</Note>)}
    </Screen>
  );
}
