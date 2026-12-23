import type { TrainingModule } from '@shared/api';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { Directory, File, Paths } from 'expo-file-system';
import * as Speech from 'expo-speech';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { services } from '../store';

let player: AudioPlayer | null = null;
let current: { stopped: () => void } | null = null;

export function stopAudio() {
  void Speech.stop();
  player?.remove();
  player = null;
  current?.stopped();
  current = null;
}

type Audio = TrainingModule['audios'][number];
/** Le nom contient la date de mise à jour : un audio remplacé est téléchargé à nouveau. */
const audioFile = (slug: string, audio: Audio) =>
  new File(Paths.document, 'audio', `${slug}-${audio.lang}-${Date.parse(audio.updated_at)}`);

export const hasAudio = (slug: string, audio: Audio) => Platform.OS !== 'web' && audioFile(slug, audio).exists;

export async function downloadAudio(slug: string, audio: Audio) {
  const { repo } = await services();
  new Directory(Paths.document, 'audio').create({ intermediates: true, idempotent: true });
  const partial = new File(Paths.cache, `${slug}-${audio.lang}.part`);
  await File.downloadFileAsync(audio.url, partial, { headers: { Authorization: `Bearer ${await repo.get('token')}` }, idempotent: true });
  // Déplacé seulement une fois complet : une coupure ne laisse pas un fichier abîmé.
  await partial.move(audioFile(slug, audio));
}

/**
 * Bouton haut-parleur. Joue l'enregistrement s'il est sur le téléphone, sinon lit le texte avec la voix
 * française du téléphone, qui fonctionne sans réseau quand elle est installée.
 */
export function useListen(text: string, recording?: { slug: string; audio: Audio }) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => stopAudio, [text]);
  const toggle = async () => {
    if (playing) { stopAudio(); return; }
    stopAudio();
    const session = { stopped: () => setPlaying(false) };
    current = session;
    setPlaying(true);
    const done = () => { if (current === session) stopAudio(); };
    if (recording && hasAudio(recording.slug, recording.audio)) {
      await setAudioModeAsync({ playsInSilentMode: true });
      player = createAudioPlayer(audioFile(recording.slug, recording.audio).uri);
      player.addListener('playbackStatusUpdate', (status) => { if (status.didJustFinish) done(); });
      player.play();
    } else {
      Speech.speak(text, { language: 'fr-FR', rate: 0.9, onDone: done, onError: done, onStopped: () => undefined });
    }
  };
  return { playing, toggle };
}
