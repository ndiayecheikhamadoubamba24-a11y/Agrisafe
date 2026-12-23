import { useState } from 'react';
import { Linking, View } from 'react-native';
import { currentPlace } from '@/lib/location';
import { actions, useStore, useT } from '@/store';
import { Button, C, Choice, Grid, Icon, Note, P, Screen } from '@/ui';

// Numéros nationaux vérifiés dans la presse en décembre 2026 ; à confirmer sur place avant le pilote.
const NUMBERS = [['1515', 'urgent.samu'], ['18', 'urgent.fire'], ['112', 'urgent.all']] as const;
const INCIDENTS = [['poisoning', '🤢'], ['malaise', '😵'], ['accident', '🤕']] as const;

export default function Urgent() {
  const t = useT();
  const { facilities, profile, subject } = useStore();
  const [step, setStep] = useState<'main' | 'report'>('main');
  const [reported, setReported] = useState(false);
  const canReport = (subject ?? profile).consents.includes('sante');
  const call = (number: string) => void Linking.openURL(`tel:${number}`);

  if (step === 'report') return (
    <Screen title={t('urgent.report')} listen={`${t('urgent.report')}. ${t('urgent.reportHint')}`} onBack={() => setStep('main')}>
      <Note color={C.red}>{t('urgent.reportHint')}</Note>
      <Grid>{INCIDENTS.map(([type, icon]) => <Choice key={type} icon={icon} label={t(`incident.${type}`)} onPress={async () => {
        setStep('main');
        setReported(true);
        await actions.incident(type, await currentPlace());
      }} />)}</Grid>
    </Screen>
  );
  return (
    <Screen title={t('home.urgent')} listen={NUMBERS.map(([n, label]) => `${t(label)} : ${n}`).join('. ')}>
      {NUMBERS.map(([number, label]) => (
        <View key={number} style={{ gap: 6 }}>
          <P strong>{t(label)}</P>
          <Button kind="danger" icon="phone" label={`${t('urgent.call')} ${number}`} onPress={() => call(number)} />
        </View>
      ))}
      {facilities.length > 0 && <P strong>{t('urgent.centers')}</P>}
      {facilities.map((f) => (
        <View key={f.id} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
          <Icon name="hospital-building" size={36} color={C.leaf} />
          <View style={{ flex: 1 }}><P>{f.name}</P>{!f.phone && <P muted>{t('urgent.noPhone')}</P>}</View>
          {f.phone && <Button kind="quiet" icon="phone" label={t('urgent.call')} onPress={() => call(f.phone!)} />}
        </View>
      ))}
      {reported ? <Note color={C.leaf}>{t('urgent.reported')}. {t('saved.phone')}.</Note>
        : canReport && <Button kind="quiet" icon="flag" label={t('urgent.report')} onPress={() => setStep('report')} />}
    </Screen>
  );
}
