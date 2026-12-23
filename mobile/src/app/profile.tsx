import type { Consent } from '@shared/api';
import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Switch, View } from 'react-native';
import { CROPS, LANGS } from '@/i18n';
import { actions, useStore, useT } from '@/store';
import { Button, C, Choice, Note, P, Screen } from '@/ui';

const PURPOSES: Consent[] = ['collecte', 'sante', 'partage'];

export default function ProfileScreen() {
  const t = useT();
  const { profile, subject, zones, signedIn, pending } = useStore();
  const [confirm, setConfirm] = useState<'logout' | 'delete' | null>(null);
  const [failed, setFailed] = useState(false);
  const consents = (subject ?? profile).consents;

  if (confirm) {
    const text = confirm === 'delete' ? t('profile.deleteConfirm') : pending ? t('profile.logoutPending', { n: pending }) : t('profile.logoutConfirm');
    const label = t(confirm === 'delete' ? 'profile.delete' : 'profile.logout');
    return (
      <Screen title={label} listen={text} onBack={() => setConfirm(null)} footer={<>
        <Button kind="danger" label={label} onPress={async () => { if (!(await actions.logout(confirm === 'delete'))) setFailed(true); }} />
        <Button kind="quiet" label={t('common.cancel')} onPress={() => { setConfirm(null); setFailed(false); }} />
      </>}>
        <Note color={C.red}>{text}</Note>
        {failed && <Note>{t('profile.deleteFailed')}</Note>}
      </Screen>
    );
  }
  return (
    <Screen title={subject ? t('home.for', { name: subject.name }) : t('home.profile')}>
      {!subject && <>
        <Picker title={t('profile.village')} empty={signedIn ? undefined : t('profile.villageLater')} value={profile.zone_id}
          options={zones.map((z) => ({ value: z.id, label: z.name }))} onPick={(zone_id) => void actions.updateProfile({ zone_id })} />
        <Picker title={t('profile.crop')} value={profile.crop} options={CROPS.map((c) => ({ value: c as string, label: t(`crop.${c}`) }))} onPick={(crop) => void actions.updateProfile({ crop })} />
        {(profile.role === 'worker' || profile.role === 'producer') && <Picker title={t('profile.role')} value={profile.role}
          options={[{ value: 'worker', label: t('profile.worker') }, { value: 'producer', label: t('profile.producer') }]} onPick={(role) => void actions.updateProfile({ role })} />}
        <Picker title={t('profile.lang')} value={profile.lang} options={LANGS.map((l) => ({ value: l.code, label: l.name }))} onPick={(lang) => void actions.updateProfile({ lang })} />
      </>}
      <P strong>{t('profile.consents')}</P>
      {PURPOSES.map((p) => (
        <View key={p} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56 }}>
          <View style={{ flex: 1 }}><P>{t(`consent.${p}.title`)}</P><P muted>{t(`consent.${p}.body`)}</P></View>
          <Switch accessibilityLabel={t(`consent.${p}.title`)} value={consents.includes(p)} onValueChange={(v) => void actions.setConsent(p, v)} trackColor={{ true: C.leaf, false: C.line }} thumbColor={C.white} />
        </View>
      ))}
      {!subject && (signedIn
        ? <><Button kind="quiet" icon="logout" label={t('profile.logout')} onPress={() => setConfirm('logout')} />
          <Button kind="quiet" icon="delete" label={t('profile.delete')} onPress={() => setConfirm('delete')} /></>
        : <Button icon="login" label={t('login.title')} onPress={() => router.push('/login')} />)}
      <P muted>{t('app.disclaimer')}</P>
    </Screen>
  );
}

function Picker<T extends string | number>({ title, value, options, onPick, empty }: {
  title: string; value: T | null; options: { value: T; label: string }[]; onPick: (value: T) => void; empty?: ReactNode;
}) {
  const [open, setOpen] = useState(value === null && options.length > 0);
  const current = options.find((o) => o.value === value);
  if (options.length === 0) return empty ? <Note>{empty}</Note> : null;
  return (
    <View style={{ gap: 8 }}>
      <P strong>{title}</P>
      {open || !current
        ? options.map((o) => <Choice key={o.value} wide label={o.label} selected={o.value === value} onPress={() => { onPick(o.value); setOpen(false); }} />)
        : <Choice wide icon="✏️" label={current.label} onPress={() => setOpen(true)} />}
    </View>
  );
}
