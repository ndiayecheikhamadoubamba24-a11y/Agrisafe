import type { ComponentProps } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import type { Advice, AdviceLine } from '../lib/advice';
import { useT } from '../store';
import { C, Icon, Listen } from './index';

const ICONS: Record<AdviceLine['kind'], ComponentProps<typeof Icon>['name']> = {
  stop: 'clock-alert', avoid: 'clock-alert-outline', noHeat: 'weather-partly-cloudy', heatUnknown: 'help-circle-outline',
  water: 'cup-water', drink: 'cup-water', rising: 'thermometer-chevron-up', rest: 'tree', reentry: 'sprout', epi: 'hand-back-left',
};

export function AdviceCard({ advice }: { advice: Advice }) {
  const t = useT();
  const text = (line: AdviceLine) => {
    if (line.kind === 'stop' || line.kind === 'avoid') return t(`tip.${line.kind}`, { from: line.from, to: line.to });
    if (line.kind === 'reentry') return t('tip.reentry', { date: line.until.toLocaleString('fr-FR', { weekday: 'long', hour: 'numeric' }) });
    if (line.kind === 'epi') return t('tip.epi', { items: line.missing.map((item) => t(`epi.${item}`).toLowerCase()).join(', ') });
    return t(`tip.${line.kind}`);
  };
  const title = t(`tip.title.${advice.day}`);
  return (
    <View style={s.card}>
      <View style={s.head}>
        <Text accessibilityRole="header" style={s.title}>{title}</Text>
        <Listen text={[title, ...advice.lines.map(text)].join('. ')} />
      </View>
      {advice.lines.map((line) => (
        <View key={line.kind} style={s.line}>
          <Icon name={ICONS[line.kind]} size={38} color={line.kind === 'stop' ? C.red : C.leaf} />
          <Text style={[s.text, line.kind === 'stop' && s.strong]}>{text(line)}</Text>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  card: { margin: 16, marginBottom: 0, padding: 16, gap: 14, borderRadius: 18, borderWidth: 2, borderColor: C.line },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  title: { flex: 1, fontSize: 23, fontWeight: '800', color: C.forest },
  line: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  text: { flex: 1, fontSize: 19, lineHeight: 26, color: C.ink },
  strong: { fontWeight: '800' },
});
