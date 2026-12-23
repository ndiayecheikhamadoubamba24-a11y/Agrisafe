import type { Consent } from '@shared/api';
import { useState } from 'react';
import { LANGS } from '@/i18n';
import { actions, useStore, useT } from '@/store';
import { Button, Choice, P, Screen } from '@/ui';
import { ConsentStep } from '@/ui/flows';

const PURPOSES: Consent[] = ['collecte', 'sante', 'partage'];

export default function Onboarding() {
  const t = useT();
  const lang = useStore((s) => s.profile.lang);
  const [step, setStep] = useState(0);
  const purpose = PURPOSES[step - 1];

  if (purpose) {
    return <ConsentStep key={purpose} purpose={purpose} onBack={() => setStep(step - 1)} onAnswer={async (granted) => {
      await actions.setConsent(purpose, granted);
      if (step === PURPOSES.length) await actions.finishOnboarding();
      else setStep(step + 1);
    }} />;
  }
  return (
    <Screen title={t('onboarding.lang')} onBack={null} footer={<Button label={t('common.next')} onPress={() => setStep(1)} />}>
      {LANGS.map((l) => <Choice key={l.code} wide label={l.name} selected={lang === l.code} onPress={() => void actions.setLang(l.code)} />)}
      {lang !== 'fr' && <P muted>{t('onboarding.langHint')}</P>}
    </Screen>
  );
}
