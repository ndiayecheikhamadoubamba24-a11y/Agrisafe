import { topFactors } from '@shared/risk';
import { router } from 'expo-router';
import type { ComponentProps } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore, useT } from '@/store';
import { AdviceCard } from '@/ui/advice';
import { C, Icon, LEVEL, Listen, P } from '@/ui';

export default function Home() {
  const t = useT();
  const insets = useSafeAreaInsets();
  const { score, advice: daily, subject, pending, signedIn, syncing, alerts, treatments, profile } = useStore();
  if (!score) return null;
  const look = LEVEL[score.level];
  // Le motif le plus parlant de chacun des deux facteurs qui pèsent le plus.
  const reasons = topFactors(score.factors).flatMap((f) => f.reasons.slice(0, 1)).map((r) => t(`reason.${r}`));
  const advice = score.severe ? t('advice.severe') : t(`advice.${score.level}`);
  const weather = score.heatUnknown ? t('home.heatUnknown') : score.heatStale ? t('home.heatStale') : null;
  const current = alerts.filter((a) => Date.parse(a.valid_to) > Date.now());
  // Une alerte rouge en cours passe devant tout, même si le score personnel est faible.
  const redAlert = current.find((a) => a.level === 'red');
  const danger = treatments.some((x) => x.until.getTime() > Date.now());

  return (
    <ScrollView style={{ backgroundColor: C.white }} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
      <View style={[s.hero, { backgroundColor: look.bg, paddingTop: insets.top + 16 }]}>
        <View style={s.row}>
          <Text style={[s.small, { color: look.fg }]}>{subject ? t('home.for', { name: subject.name }) : t('home.today')}</Text>
          <Listen color={look.fg} text={[t(`level.${score.level}`), ...reasons, advice, weather].filter(Boolean).join('. ')} />
        </View>
        <View style={s.level}>
          <Icon name={look.icon} size={64} color={look.fg} />
          <Text accessibilityRole="header" style={[s.levelText, { color: look.fg }]}>{t(`level.${score.level}`)}</Text>
        </View>
        {reasons.length > 0 && <Text style={[s.reasons, { color: look.fg }]}>{reasons.join('  •  ')}</Text>}
        <Text style={[s.advice, { color: look.fg }]}>{advice}</Text>
        {weather && <Text style={[s.small, { color: look.fg }]}>{weather}</Text>}
      </View>

      {redAlert && <Pressable accessibilityRole="button" accessibilityLabel={t('alerts.red.title')} onPress={() => router.push('/alerts')} style={s.banner}>
        <Icon name="weather-sunny-alert" size={40} color={C.white} />
        <Text style={s.bannerText}>{t('alerts.red.title')}</Text>
        <Icon name="chevron-right" size={32} color={C.white} />
      </Pressable>}
      {/* Avec un symptôme grave, une seule consigne : aller au centre de santé. */}
      {daily && !score.severe && <AdviceCard advice={daily} />}
      <View style={s.tiles}>
        <Tile icon="white-balance-sunny" label={t('home.declare')} to="/declare" main />
        <Tile icon="emoticon-sad-outline" label={t('home.symptoms')} to="/symptoms" main />
        <Tile icon="bell-outline" label={t('home.alerts')} to="/alerts" badge={current.length} />
        <Tile icon="book-open-variant" label={t('home.training')} to="/training" />
        <Tile icon="sprout" label={t('home.treatments')} to="/treatments" badge={danger ? '!' : 0} />
        <Tile icon="phone-alert" label={t('home.urgent')} to="/urgent" danger />
        <Tile icon="account" label={t('home.profile')} to="/profile" />
        {profile.role === 'facilitator' && <Tile icon="account-group" label={t('home.group')} to="/group" />}
      </View>

      <Pressable accessibilityRole="button" style={s.sync} onPress={() => router.push(signedIn ? '/sync' : '/login')}>
        <Icon name={!signedIn ? 'account-arrow-right' : pending ? 'cloud-upload' : 'cloud-check'} size={32} color={C.leaf} />
        <View style={{ flex: 1 }}>
          <P strong>{syncing ? t('sync.running') : !signedIn ? t('sync.signIn') : pending ? t('sync.pending', { n: pending }) : t('sync.allSent')}</P>
        </View>
        <Icon name="chevron-right" size={32} color={C.muted} />
      </Pressable>
      <Text style={s.disclaimer}>{t('app.disclaimer')}</Text>
    </ScrollView>
  );
}

function Tile({ icon, label, to, main, danger, badge }: {
  icon: ComponentProps<typeof Icon>['name']; label: string; to: Parameters<typeof router.push>[0]; main?: boolean; danger?: boolean; badge?: number | string;
}) {
  const color = main || danger ? C.white : C.forest;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push(to)}
      style={({ pressed }) => [s.tile, main && { backgroundColor: C.forest }, danger && { backgroundColor: C.red }, pressed && { opacity: 0.6 }]}>
      <Icon name={icon} size={48} color={color} />
      <Text style={[s.tileText, { color }]}>{label}</Text>
      {!!badge && <View style={s.badge}><Text style={s.badgeText}>{badge}</Text></View>}
    </Pressable>
  );
}

const s = StyleSheet.create({
  hero: { paddingHorizontal: 20, paddingBottom: 28, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  small: { fontSize: 18, fontWeight: '600', flexShrink: 1 },
  level: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  levelText: { fontSize: 38, lineHeight: 44, fontWeight: '800', flexShrink: 1 },
  reasons: { fontSize: 20, fontWeight: '700' },
  advice: { fontSize: 21, lineHeight: 29 },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.red, borderTopWidth: 3, borderColor: C.white, paddingHorizontal: 20, paddingVertical: 16 },
  bannerText: { flex: 1, color: C.white, fontSize: 21, fontWeight: '800' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, padding: 16 },
  tile: { flexBasis: '46%', flexGrow: 1, minHeight: 124, borderRadius: 18, backgroundColor: C.mist, alignItems: 'center', justifyContent: 'center', gap: 6, padding: 10 },
  tileText: { fontSize: 19, fontWeight: '700', textAlign: 'center' },
  badge: { position: 'absolute', top: 10, right: 10, minWidth: 32, height: 32, borderRadius: 16, backgroundColor: C.amber, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontSize: 18, fontWeight: '800', color: C.ink },
  sync: { flexDirection: 'row', alignItems: 'center', gap: 14, marginHorizontal: 16, padding: 16, borderRadius: 14, borderWidth: 2, borderColor: C.line },
  disclaimer: { fontSize: 15, color: C.muted, textAlign: 'center', padding: 20 },
});
