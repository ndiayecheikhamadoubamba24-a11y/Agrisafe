import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { downloadAudio, hasAudio } from '@/lib/audio';
import { actions, useStore, useT } from '@/store';
import { Button, Listen, P, Screen } from '@/ui';

export default function Module() {
  const t = useT();
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const module = useStore((s) => s.modules.find((m) => m.slug === slug));
  const lang = useStore((s) => s.profile.lang);
  const [index, setIndex] = useState(0);
  const [audioState, setAudioState] = useState<'idle' | 'busy' | 'error'>('idle');
  const slide = module?.slides[index];
  if (!module || !slide) return <Screen title={t('home.training')}>{null}</Screen>;

  const last = index === module.slides.length - 1;
  const audio = module.audios.find((a) => a.lang === lang);
  const downloaded = audio ? hasAudio(module.slug, audio) : false;
  const download = async () => {
    if (!audio) return;
    setAudioState('busy');
    try { await downloadAudio(module.slug, audio); setAudioState('idle'); } catch { setAudioState('error'); }
  };
  const next = async () => {
    if (!last) { setIndex(index + 1); return; }
    await actions.completeModule(module.slug);
    router.back();
  };

  return (
    <Screen title={module.title} listen={slide.text} onBack={() => (index ? setIndex(index - 1) : router.back())}
      footer={<Button label={t(last ? 'training.finish' : 'common.next')} icon={last ? 'check' : undefined} onPress={() => void next()} />}>
      <Text style={{ fontSize: 120, textAlign: 'center', marginTop: 12 }}>{slide.icon}</Text>
      <Text style={{ fontSize: 27, lineHeight: 37, fontWeight: '600', textAlign: 'center' }}>{slide.text}</Text>
      <P muted>{t('training.slide', { n: index + 1, total: module.slides.length })}</P>
      {audio && downloaded && index === 0 && <View style={{ alignItems: 'center' }}><Listen text="" recording={{ slug: module.slug, audio }} /></View>}
      {audio && !downloaded && index === 0 && <Button kind="quiet" icon="download" disabled={audioState === 'busy'} label={t('training.download', { size: Math.ceil(audio.size_bytes / 1024) })} onPress={() => void download()} />}
      {audioState === 'error' && <P>{t('training.audioError')}</P>}
    </Screen>
  );
}
