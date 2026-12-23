import { router } from 'expo-router';
import { useState } from 'react';
import { TextInput } from 'react-native';
import { actions, useStore, useT } from '@/store';
import { Button, C, Note, Screen } from '@/ui';
import { input } from '@/ui/styles';

export default function Login() {
  const t = useT();
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    if (step === 'phone') {
      const result = await actions.requestCode(phone);
      if (result.error) setError(result.error);
      else { setCode(result.code ?? ''); setStep('code'); } // code prérempli en développement seulement
    } else {
      const failure = await actions.verifyCode(phone, code);
      if (failure) setError(failure);
      // Première connexion : le village est nécessaire pour la météo et les alertes.
      else { if (useStore.getState().profile.zone_id) router.dismissTo('/'); else router.replace('/profile'); };
    }
    setBusy(false);
  };
  const isPhone = step === 'phone';
  return (
    <Screen title={t(isPhone ? 'login.phone' : 'login.code')} onBack={isPhone ? undefined : () => setStep('phone')}
      footer={<Button label={t(isPhone ? 'login.send' : 'login.enter')} disabled={busy || (isPhone ? phone.replace(/\D/g, '').length < 9 : code.length !== 6)} onPress={() => void submit()} />}>
      {isPhone
        ? <TextInput key="phone" accessibilityLabel={t('login.phone')} style={input} keyboardType="phone-pad" autoComplete="tel" autoFocus value={phone} onChangeText={setPhone} />
        : <TextInput key="code" accessibilityLabel={t('login.code')} style={[input, { fontSize: 36, letterSpacing: 8, textAlign: 'center' }]} keyboardType="number-pad" autoComplete="sms-otp" maxLength={6} autoFocus value={code} onChangeText={setCode} />}
      {error && <Note color={C.red}>{error}</Note>}
    </Screen>
  );
}
