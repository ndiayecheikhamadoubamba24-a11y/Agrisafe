import type { Consent } from '@shared/api';
import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Text, View } from 'react-native';
import { actions, useStore, useT } from '../store';
import { Button, C, Icon, LEVEL, P, Screen } from './index';

/** Une demande d'accord : un seul sujet, lisible à voix haute, avec deux réponses de même taille. */
export function ConsentStep({ purpose, onAnswer, onBack, intro }: { purpose: Consent; onAnswer: (granted: boolean) => void; onBack?: () => void; intro?: string }) {
  const t = useT();
  const title = t(`consent.${purpose}.title`);
  const body = t(`consent.${purpose}.body`);
  const icon = { collecte: '☀️', sante: '🤕', partage: '👥' }[purpose];
  return (
    <Screen title={title} listen={`${title}. ${body} ${t('consent.change')}`} onBack={onBack}
      footer={<><Button label={t('consent.accept')} icon="check" onPress={() => onAnswer(true)} /><Button kind="quiet" label={t('consent.refuse')} icon="close" onPress={() => onAnswer(false)} /></>}>
      <Text style={{ fontSize: 96, textAlign: 'center' }}>{icon}</Text>
      {intro && <P strong>{intro}</P>}
      <P>{body}</P>
      <P muted>{t('consent.change')}</P>
    </Screen>
  );
}

/** Demande l'accord manquant juste avant la saisie, puis affiche l'écran demandé. */
export function NeedsConsent({ purpose, children }: { purpose: 'collecte' | 'sante'; children: ReactNode }) {
  const t = useT();
  const person = useStore((s) => s.subject ?? s.profile);
  if (person.consents.includes(purpose)) return <>{children}</>;
  return <ConsentStep purpose={purpose} intro={t(purpose === 'collecte' ? 'consent.needCollecte' : 'consent.needSante')}
    onAnswer={(granted) => { if (granted) void actions.setConsent(purpose, true); else router.back(); }} />;
}

/** Confirmation après chaque saisie : enregistré sur le téléphone, puis envoyé. */
export function Saved({ advice }: { advice?: string }) {
  const t = useT();
  const { pending, score, subject } = useStore();
  const [first] = useState(pending);
  const sent = pending === 0 || pending < first;
  const level = score?.level ?? 'green';
  const message = score?.severe ? t('advice.severe') : advice ?? t(`advice.${level}`);
  const title = subject ? t('home.for', { name: subject.name }) : t(`level.${level}`);
  return (
    <Screen title={title} listen={`${t(`level.${level}`)}. ${message}. ${t('saved.phone')}`} onBack={() => router.dismissTo('/')}
      footer={<Button label={t('common.close')} onPress={() => router.dismissTo('/')} />}>
      <View style={{ backgroundColor: LEVEL[level].bg, borderRadius: 20, padding: 24, gap: 12, alignItems: 'center' }}>
        <Icon name={LEVEL[level].icon} size={72} color={LEVEL[level].fg} />
        <Text style={{ color: LEVEL[level].fg, fontSize: 24, lineHeight: 31, fontWeight: '700', textAlign: 'center' }}>{message}</Text>
      </View>
      {score?.severe && <Button kind="danger" icon="phone" label={t('home.urgent')} onPress={() => router.replace('/urgent')} />}
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Icon name={sent ? 'cloud-check' : 'cellphone-check'} size={40} color={C.leaf} />
        <View style={{ flex: 1 }}>
          <P strong>{t(sent ? 'saved.sent' : 'saved.phone')}</P>
          {!sent && <P muted>{t('saved.later')}</P>}
        </View>
      </View>
      <P muted>{t('app.disclaimer')}</P>
    </Screen>
  );
}
