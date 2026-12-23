import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import type { TrainingModule } from '@shared/api';
import type { Level } from '@shared/risk';
import { router } from 'expo-router';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useListen } from '../lib/audio';
import { useT } from '../store';

export const C = {
  leaf: '#1F6B45', forest: '#124A2F', amber: '#D9922B', red: '#B3261E', ink: '#17231C', muted: '#55645B', line: '#D8E0DA', mist: '#EEF4F0', white: '#FFFFFF',
};
/** Fond et texte de chaque niveau, avec un contraste lisible en plein soleil. */
export const LEVEL: Record<Level, { bg: string; fg: string; icon: ComponentProps<typeof MaterialCommunityIcons>['name'] }> = {
  green: { bg: C.leaf, fg: C.white, icon: 'check-circle' },
  orange: { bg: C.amber, fg: C.ink, icon: 'alert' },
  red: { bg: C.red, fg: C.white, icon: 'alert-octagon' },
};
export const Icon = MaterialCommunityIcons;

/** Un écran = un titre à écouter, un contenu, un bouton principal toujours visible en bas. */
export function Screen({ title, listen, children, footer, onBack }: {
  title: string; listen?: string; children: ReactNode; footer?: ReactNode; /** null : premier écran, pas de retour possible. */ onBack?: (() => void) | null;
}) {
  const insets = useSafeAreaInsets();
  const t = useT();
  return (
    <View style={[s.screen, { paddingTop: insets.top }]}>
      <View style={s.header}>
        {onBack !== null && <Pressable accessibilityRole="button" accessibilityLabel={t('common.back')} style={s.round}
          onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.dismissTo('/')))}>
          <Icon name="arrow-left" size={30} color={C.forest} />
        </Pressable>}
        <View style={{ flex: 1 }} />
        <Listen text={listen ?? title} />
      </View>
      <ScrollView contentContainerStyle={s.body} keyboardShouldPersistTaps="handled">
        <Text accessibilityRole="header" style={s.title}>{title}</Text>
        {children}
      </ScrollView>
      {footer && <View style={[s.footer, { paddingBottom: insets.bottom + 12 }]}>{footer}</View>}
    </View>
  );
}

export function Listen({ text, color = C.forest, recording }: {
  text: string; color?: string; recording?: { slug: string; audio: TrainingModule['audios'][number] };
}) {
  const t = useT();
  const { playing, toggle } = useListen(text, recording);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={t(playing ? 'common.stop' : 'common.listen')} onPress={toggle} style={[s.round, { borderColor: color, borderWidth: 2 }]}>
      <Icon name={playing ? 'stop' : 'volume-high'} size={30} color={color} />
    </Pressable>
  );
}

export function Button({ label, onPress, kind = 'main', disabled, icon }: {
  label: string; onPress: () => void; kind?: 'main' | 'quiet' | 'danger'; disabled?: boolean; icon?: ComponentProps<typeof Icon>['name'];
}) {
  const color = kind === 'quiet' ? C.forest : C.white;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [s.button, kind === 'quiet' && s.quiet, kind === 'danger' && { backgroundColor: C.red }, (pressed || disabled) && { opacity: 0.5 }]}>
      {icon && <Icon name={icon} size={28} color={color} />}
      <Text style={[s.buttonText, { color }]}>{label}</Text>
    </Pressable>
  );
}

/** Grande case à pictogramme ; l'état choisi se voit par le contour, la coche et la couleur. */
export function Choice({ icon, label, selected, onPress, wide }: { icon?: string; label: string; selected?: boolean; onPress: () => void; wide?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }} onPress={onPress}
      style={[s.choice, wide && s.wide, selected && s.selected]}>
      {icon && <Text style={{ fontSize: wide ? 34 : 52 }}>{icon}</Text>}
      <Text style={[s.choiceText, wide && { flex: 1, textAlign: 'left' }]}>{label}</Text>
      {selected && <Icon name="check-circle" size={28} color={C.leaf} style={!wide && s.check} />}
    </Pressable>
  );
}

export const Grid = ({ children }: { children: ReactNode }) => <View style={s.grid}>{children}</View>;

export function Stepper({ value, onChange, min = 0, max, step = 1 }: { value: number; onChange: (n: number) => void; min?: number; max: number; step?: number }) {
  const t = useT();
  const button = (delta: number, icon: 'minus' | 'plus') => {
    const next = value + delta;
    const disabled = next < min || next > max;
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={t(delta > 0 ? 'common.more' : 'common.less')} disabled={disabled} onPress={() => onChange(next)}
        style={[s.step, disabled && { opacity: 0.3 }]}><Icon name={icon} size={48} color={C.white} /></Pressable>
    );
  };
  return (
    <View style={s.stepper}>
      {button(-step, 'minus')}
      <Text accessibilityLiveRegion="polite" style={s.stepValue}>{t('common.hours', { n: String(value).replace('.', ',') })}</Text>
      {button(step, 'plus')}
    </View>
  );
}

export const P = ({ children, muted, strong }: { children: ReactNode; muted?: boolean; strong?: boolean }) =>
  <Text style={[s.p, muted && { color: C.muted }, strong && { fontWeight: '700' }]}>{children}</Text>;

export const Note = ({ children, color = C.amber }: { children: ReactNode; color?: string }) =>
  <View style={[s.note, { backgroundColor: `${color}26` }]}><Text style={s.p}>{children}</Text></View>;

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.white },
  header: { flexDirection: 'row', paddingHorizontal: 12, paddingVertical: 8 },
  round: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 20, paddingBottom: 32, gap: 16 },
  title: { fontSize: 28, lineHeight: 34, fontWeight: '800', color: C.forest },
  footer: { paddingHorizontal: 20, paddingTop: 12, gap: 10, borderTopWidth: 1, borderColor: C.line, backgroundColor: C.white },
  button: { minHeight: 64, borderRadius: 14, backgroundColor: C.leaf, flexDirection: 'row', gap: 12, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  quiet: { backgroundColor: C.white, borderWidth: 2, borderColor: C.leaf },
  buttonText: { fontSize: 20, fontWeight: '700', flexShrink: 1, textAlign: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  choice: { flexBasis: '46%', flexGrow: 1, minHeight: 136, borderRadius: 16, borderWidth: 2, borderColor: C.line, alignItems: 'center', justifyContent: 'center', padding: 12, gap: 6 },
  wide: { flexBasis: 'auto', flexGrow: 0, width: '100%', minHeight: 72, flexDirection: 'row', justifyContent: 'flex-start', gap: 14, paddingHorizontal: 18 },
  selected: { borderColor: C.leaf, borderWidth: 4, backgroundColor: C.mist },
  check: { position: 'absolute', top: 8, right: 8 },
  choiceText: { fontSize: 19, fontWeight: '600', color: C.ink, textAlign: 'center' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 24 },
  step: { width: 88, height: 88, borderRadius: 44, backgroundColor: C.leaf, alignItems: 'center', justifyContent: 'center' },
  stepValue: { fontSize: 52, fontWeight: '800', color: C.ink },
  p: { fontSize: 19, lineHeight: 27, color: C.ink },
  note: { borderRadius: 12, padding: 16 },
});
