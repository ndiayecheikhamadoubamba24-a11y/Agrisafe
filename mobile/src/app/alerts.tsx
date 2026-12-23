import { Text, View } from 'react-native';
import { alertBody } from '@/i18n';
import { useStore, useT } from '@/store';
import { Icon, LEVEL, Listen, P, Screen } from '@/ui';

export default function Alerts() {
  const t = useT();
  const { alerts, signedIn, profile } = useStore();
  return (
    <Screen title={t('home.alerts')}>
      {alerts.length === 0 && <P>{t(signedIn && profile.zone_id ? 'alerts.none' : 'alerts.needAccount')}</P>}
      {alerts.map((a) => {
        const past = Date.parse(a.valid_to) < Date.now();
        const look = LEVEL[a.level];
        const title = t(`alerts.${a.level}.title`);
        const body = alertBody(profile.lang, a);
        const date = new Date(a.valid_from).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
        return (
          <View key={a.id} style={{ backgroundColor: look.bg, opacity: past ? 0.55 : 1, borderRadius: 18, padding: 18, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Icon name={look.icon} size={44} color={look.fg} />
              <Text style={{ flex: 1, color: look.fg, fontSize: 23, fontWeight: '800' }}>{title}</Text>
              <Listen color={look.fg} text={`${date}. ${title}. ${body}`} />
            </View>
            <Text style={{ color: look.fg, fontSize: 18, fontWeight: '700' }}>{date}{past ? ` : ${t('alerts.past').toLowerCase()}` : ''}</Text>
            <Text style={{ color: look.fg, fontSize: 19, lineHeight: 27 }}>{body}</Text>
            {a.stale && <Text style={{ color: look.fg, fontSize: 17 }}>{t('alerts.stale')}</Text>}
          </View>
        );
      })}
    </Screen>
  );
}
