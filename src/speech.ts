import { prefs } from './prefs';

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

export function speechSupported(): boolean {
  return !!synth && typeof SpeechSynthesisUtterance !== 'undefined';
}

/** English voices, en-IN first. Voices load asynchronously on some browsers. */
export function getVoices(): Promise<SpeechSynthesisVoice[]> {
  if (!speechSupported()) return Promise.resolve([]);
  const pick = () => sortVoices(synth!.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en')));
  const now = pick();
  if (now.length) return Promise.resolve(now);
  return new Promise((resolve) => {
    const done = () => resolve(pick());
    synth!.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1500);
  });
}

function sortVoices(vs: SpeechSynthesisVoice[]): SpeechSynthesisVoice[] {
  const rank = (v: SpeechSynthesisVoice) => (v.lang.toLowerCase().replace('_', '-') === 'en-in' ? 0 : 1);
  return vs.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

export async function speak(word: string): Promise<void> {
  if (!speechSupported()) return;
  const voices = await getVoices();
  const p = prefs.get();
  const u = new SpeechSynthesisUtterance(word);
  const v = voices.find((x) => x.voiceURI === p.voiceURI) ?? voices[0];
  if (v) { u.voice = v; u.lang = v.lang; }
  u.rate = p.rate;
  synth!.cancel();
  synth!.speak(u);
}
