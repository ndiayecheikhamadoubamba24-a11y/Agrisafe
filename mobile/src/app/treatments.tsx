import { useState } from 'react';
import { TextInput, View } from 'react-native';
import { actions, useStore, useT } from '@/store';
import { Button, C, Choice, Icon, Note, P, Screen, Stepper } from '@/ui';
import { NeedsConsent } from '@/ui/flows';
import { input } from '@/ui/styles';

export default function Treatments() {
  return <NeedsConsent purpose="collecte"><Content /></NeedsConsent>;
}

function Content() {
  const t = useT();
  const { treatments, products, reentryHours } = useStore();
  const [step, setStep] = useState<'list' | 'product' | 'hours'>('list');
  const [product, setProduct] = useState<number | null>(null);
  const [hours, setHours] = useState(reentryHours);
  const [field, setField] = useState('');

  const choose = (id: number | null) => {
    setProduct(id);
    setHours(products.find((p) => p.id === id)?.reentry_hours ?? reentryHours);
    setField('');
    setStep('hours');
  };
  if (step === 'product') return (
    <Screen title={t('treatments.product')} onBack={() => setStep('list')}>
      <Choice wide icon="❓" label={t('common.unknown')} onPress={() => choose(null)} />
      {products.map((p) => <Choice key={p.id} wide label={p.name} onPress={() => choose(p.id)} />)}
    </Screen>
  );
  if (step === 'hours') {
    const hint = t('treatments.hoursHint', { n: reentryHours });
    return (
      <Screen title={t('treatments.hours')} listen={`${t('treatments.hours')} ${hint}`} onBack={() => setStep('product')}
        footer={<Button label={t('common.save')} onPress={async () => { await actions.treatment({ product_id: product, field_name: field.trim() || null, reentry_hours: hours }); setStep('list'); }} />}>
        <P>🏷️ {hint}</P>
        <Stepper value={hours} onChange={setHours} min={0} max={720} step={hours >= 24 ? 12 : 4} />
        <P strong>{t('treatments.field')}</P>
        <TextInput accessibilityLabel={t('treatments.field')} style={input} maxLength={80} value={field} onChangeText={setField} />
        <P muted>{t('treatments.now')}</P>
      </Screen>
    );
  }
  return (
    <Screen title={t('home.treatments')} footer={<Button icon="plus" label={t('treatments.add')} onPress={() => setStep('product')} />}>
      {treatments.length === 0 && <P>{t('treatments.none')}</P>}
      {treatments.map((x) => {
        const waiting = x.until.getTime() > Date.now();
        const date = x.until.toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
        return (
          <Note key={x.uuid} color={waiting ? C.red : C.leaf}>
            <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
              <Icon name={waiting ? 'close-octagon' : 'check-circle'} size={40} color={waiting ? C.red : C.leaf} />
              <View style={{ flex: 1 }}>
                <P strong>{waiting ? t('treatments.wait', { date }) : t('treatments.ok')}</P>
                <P muted>{[x.field, x.product ?? t('common.unknown')].filter(Boolean).join(', ')}</P>
              </View>
            </View>
          </Note>
        );
      })}
    </Screen>
  );
}
