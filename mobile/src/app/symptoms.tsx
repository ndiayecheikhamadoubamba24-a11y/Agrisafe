import type { Severity } from '@shared/risk';
import { useState } from 'react';
import { actions, useT } from '@/store';
import { Button, Choice, Grid, Screen } from '@/ui';
import { NeedsConsent, Saved } from '@/ui/flows';

const SYMPTOMS = [['headache', '🤕'], ['dizziness', '😵'], ['nausea', '🤢'], ['skin', '✋'], ['eyes', '👁️']] as const;
type Symptom = (typeof SYMPTOMS)[number][0];
const SEVERITIES = [[1, '😐'], [2, '😣'], [3, '😭']] as const;

export default function Symptoms() {
  return <NeedsConsent purpose="sante"><Steps /></NeedsConsent>;
}

function Steps() {
  const t = useT();
  const [chosen, setChosen] = useState<Symptom[]>([]);
  const [answers, setAnswers] = useState<{ symptom: Symptom; severity: Severity }[]>([]);
  const [step, setStep] = useState<'which' | 'how' | 'done'>('which');

  if (step === 'done') return <Saved advice={t('symptoms.advice')} />;
  const current = chosen[answers.length];
  if (step === 'how' && current) {
    const name = t(`symptom.${current}`);
    return (
      <Screen title={`${name} : ${t('symptoms.how').toLowerCase()}`} onBack={() => (answers.length ? setAnswers(answers.slice(0, -1)) : setStep('which'))}>
        {SEVERITIES.map(([severity, icon]) => <Choice key={severity} wide icon={icon} label={t(`severity.${severity}`)} onPress={async () => {
          const next = [...answers, { symptom: current, severity }];
          if (next.length < chosen.length) { setAnswers(next); return; }
          await actions.symptoms(next);
          setStep('done');
        }} />)}
      </Screen>
    );
  }
  return (
    <Screen title={t('symptoms.which')} footer={<Button label={t('common.next')} disabled={chosen.length === 0} onPress={() => { setAnswers([]); setStep('how'); }} />}>
      <Grid>{SYMPTOMS.map(([key, icon]) => <Choice key={key} icon={icon} label={t(`symptom.${key}`)} selected={chosen.includes(key)}
        onPress={() => setChosen(chosen.includes(key) ? chosen.filter((c) => c !== key) : [...chosen, key])} />)}</Grid>
    </Screen>
  );
}
