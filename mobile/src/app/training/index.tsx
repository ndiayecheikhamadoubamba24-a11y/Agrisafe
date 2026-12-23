import { router } from 'expo-router';
import { useStore, useT } from '@/store';
import { Choice, Screen } from '@/ui';

export default function Training() {
  const t = useT();
  const { modules, completed } = useStore();
  return (
    <Screen title={t('home.training')}>
      {modules.map((m) => <Choice key={m.slug} wide icon={m.icon} selected={completed.includes(m.slug)}
        label={completed.includes(m.slug) ? `${m.title} : ${t('training.done').toLowerCase()}` : m.title}
        onPress={() => router.push({ pathname: '/training/[slug]', params: { slug: m.slug } })} />)}
    </Screen>
  );
}
