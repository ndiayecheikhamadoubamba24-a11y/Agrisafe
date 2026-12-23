import { EPI, type EpiItem } from '@shared/risk';
import { router } from 'expo-router';
import { useState } from 'react';
import { currentPlace } from '@/lib/location';
import { actions, EPI_ICONS, useStore, useT } from '@/store';
import { Button, Choice, Grid, P, Screen, Stepper } from '@/ui';
import { NeedsConsent, Saved } from '@/ui/flows';

export default function Declare() {
  return <NeedsConsent purpose="collecte"><Steps /></NeedsConsent>;
}

type Step = 'sun' | 'peak' | 'used' | 'which' | 'epi' | 'waited' | 'done';

function Steps() {
  const t = useT();
  const products = useStore((s) => s.products);
  const [step, setStep] = useState<Step>('sun');
  const [sun, setSun] = useState(4);
  const [peak, setPeak] = useState(1);
  // null dans la liste = « Je ne sais pas »
  const [chosen, setChosen] = useState<(number | null)[]>([]);
  const [epi, setEpi] = useState<EpiItem[]>([]);
  const [busy, setBusy] = useState(false);
  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);

  const save = async (waited: boolean | null, used = true) => {
    setBusy(true);
    const location = await currentPlace();
    await actions.declare({
      sun_hours: sun, peak_sun_hours: peak, ...(location ? { location } : {}),
      products: used ? chosen.map((product_id) => ({ product_id, epi, reentry_respected: waited })) : [],
    });
    setStep('done');
  };

  switch (step) {
    case 'sun':
      return <Screen title={t('declare.sun')} footer={<Button label={t('common.next')} onPress={() => { setPeak(Math.min(peak, sun, 5)); setStep(sun === 0 ? 'used' : 'peak'); }} />}>
        <P muted>☀️</P><Stepper value={sun} onChange={setSun} max={14} />
      </Screen>;
    case 'peak':
      return <Screen title={t('declare.peak')} onBack={() => setStep('sun')} footer={<Button label={t('common.next')} onPress={() => setStep('used')} />}>
        <P muted>☀️☀️☀️</P><Stepper value={peak} onChange={setPeak} max={Math.min(5, sun)} step={0.5} />
      </Screen>;
    case 'used':
      return <Screen title={t('declare.used')} onBack={() => setStep('sun')}>
        <Grid>
          <Choice icon="🌿" label={t('common.yes')} onPress={() => !busy && setStep('which')} />
          <Choice icon="🚫" label={t('common.no')} onPress={() => !busy && void save(null, false)} />
        </Grid>
        {busy && <P muted>{t('app.loading')}</P>}
      </Screen>;
    case 'which':
      return <Screen title={t('declare.which')} onBack={() => setStep('used')} footer={<Button label={t('common.next')} disabled={chosen.length === 0} onPress={() => setStep('epi')} />}>
        <Choice wide icon="❓" label={t('common.unknown')} selected={chosen.includes(null)} onPress={() => setChosen(toggle(chosen, null))} />
        {products.map((p) => <Choice key={p.id} wide label={p.name} selected={chosen.includes(p.id)} onPress={() => setChosen(toggle(chosen, p.id))} />)}
      </Screen>;
    case 'epi':
      return <Screen title={t('declare.epi')} listen={`${t('declare.epi')} ${t('declare.epiHint')}`} onBack={() => setStep('which')} footer={<Button label={epi.length ? t('common.next') : t('common.none')} onPress={() => setStep('waited')} />}>
        <P muted>{t('declare.epiHint')}</P>
        <Grid>{EPI.map((e) => <Choice key={e} icon={EPI_ICONS[e]} label={t(`epi.${e}`)} selected={epi.includes(e)} onPress={() => setEpi(toggle(epi, e))} />)}</Grid>
      </Screen>;
    case 'waited':
      return <Screen title={t('declare.waited')} onBack={() => setStep('epi')}>
        {([['✅', 'common.yes', true], ['❌', 'common.no', false], ['❓', 'common.unknown', null]] as const).map(([icon, label, value]) =>
          <Choice key={label} wide icon={icon} label={t(label)} onPress={() => !busy && void save(value)} />)}
        {busy && <P muted>{t('app.loading')}</P>}
      </Screen>;
    case 'done':
      return <Saved />;
    default:
      router.back();
      return null;
  }
}
