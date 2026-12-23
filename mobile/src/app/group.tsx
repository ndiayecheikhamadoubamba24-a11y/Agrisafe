import type { Consent } from '@shared/api';
import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput } from 'react-native';
import { actions, useStore, useT } from '@/store';
import { Button, Choice, Note, P, Screen } from '@/ui';
import { ConsentStep } from '@/ui/flows';
import { input } from '@/ui/styles';

const PURPOSES: Consent[] = ['collecte', 'sante', 'partage'];

/** Mode assisté : l'animateur saisit pour une personne qui a donné son accord. */
export default function Group() {
  const t = useT();
  const { group, subject } = useStore();
  const [step, setStep] = useState<'list' | 'name' | number>('list');
  const [name, setName] = useState('');
  const [granted, setGranted] = useState<Consent[]>([]);
  const [refused, setRefused] = useState(false);
  const pick = async (member: typeof subject) => { await actions.selectSubject(member); router.dismissTo('/'); };

  if (typeof step === 'number') {
    const purpose = PURPOSES[step]!;
    return <ConsentStep key={purpose} purpose={purpose} intro={t('group.read')} onBack={() => setStep(step ? step - 1 : 'name')} onAnswer={async (yes) => {
      if (purpose === 'collecte' && !yes) { setRefused(true); setStep('list'); return; }
      const next = [...granted.filter((c) => c !== purpose), ...(yes ? [purpose] : [])];
      setGranted(next);
      if (step < PURPOSES.length - 1) { setStep(step + 1); return; }
      await actions.addMember(name.trim(), next);
      router.dismissTo('/');
    }} />;
  }
  if (step === 'name') return (
    <Screen title={t('group.name')} onBack={() => setStep('list')} footer={<Button label={t('common.next')} disabled={!name.trim()} onPress={() => { setGranted([]); setStep(0); }} />}>
      <TextInput accessibilityLabel={t('group.name')} style={input} maxLength={80} autoFocus value={name} onChangeText={setName} />
    </Screen>
  );
  return (
    <Screen title={t('home.group')} listen={t('group.hint')} footer={<Button icon="account-plus" label={t('group.add')} onPress={() => { setName(''); setRefused(false); setStep('name'); }} />}>
      <P muted>{t('group.hint')}</P>
      {refused && <Note>{t('group.stop')}</Note>}
      <Choice wide icon="🙂" label={t('group.me')} selected={!subject} onPress={() => void pick(null)} />
      {group.map((m) => <Choice key={m.uuid} wide icon="👤" label={m.name} selected={subject?.uuid === m.uuid} onPress={() => void pick(m)} />)}
    </Screen>
  );
}
