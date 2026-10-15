// Äänitehosteet: Web Audio -syntetisoitu lyhyt ääni (ei ulkoisia tiedostoja). Asetus "Äänet" tallentuu localStorageen
// (oletuksena päällä; arvo '0' = pois).

import { useSyncExternalStore } from 'react';

export const SOUND_KEY = 'korttipeli.sounds';
const EVENT = 'korttipeli-flag';

export function soundEnabled(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== '0';
  } catch {
    return true;
  }
}

export function setSoundEnabled(v: boolean): void {
  localStorage.setItem(SOUND_KEY, v ? '1' : '0');
  window.dispatchEvent(new Event(EVENT));
}

/** [päällä, aseta] – oletuksena päällä. */
export function useSoundEnabled(): [boolean, (v: boolean) => void] {
  const subscribe = (fn: () => void): (() => void) => {
    window.addEventListener('storage', fn);
    window.addEventListener(EVENT, fn);
    return () => {
      window.removeEventListener('storage', fn);
      window.removeEventListener(EVENT, fn);
    };
  };
  const value = useSyncExternalStore(subscribe, soundEnabled);
  return [value, setSoundEnabled];
}

type Ctor = typeof AudioContext;
let ctx: AudioContext | null = null;

function context(): AudioContext | null {
  if (ctx) return ctx;
  const w = window as unknown as { AudioContext?: Ctor; webkitAudioContext?: Ctor };
  const C = w.AudioContext ?? w.webkitAudioContext;
  if (!C) return null;
  ctx = new C();
  return ctx;
}

/** Kaadon ääni: matala "whoosh" (suodatettu kohina) + laskeva sävel. Ei tee mitään, jos äänet ovat pois tai Web Audio puuttuu. */
export function playBurnSound(): void {
  if (!soundEnabled()) return;
  try {
    const ac = context();
    if (!ac) return;
    if (ac.state === 'suspended') void ac.resume();
    const t0 = ac.currentTime;
    const master = ac.createGain();
    master.gain.setValueAtTime(0.0001, t0);
    master.gain.exponentialRampToValueAtTime(0.5, t0 + 0.03);
    master.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.9);
    master.connect(ac.destination);
    // Kohina
    const len = Math.floor(ac.sampleRate * 0.9);
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const noise = ac.createBufferSource();
    noise.buffer = buf;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(1800, t0);
    filter.frequency.exponentialRampToValueAtTime(300, t0 + 0.8);
    noise.connect(filter);
    filter.connect(master);
    noise.start(t0);
    // Laskeva sävel
    const osc = ac.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(520, t0);
    osc.frequency.exponentialRampToValueAtTime(70, t0 + 0.7);
    const og = ac.createGain();
    og.gain.value = 0.35;
    osc.connect(og);
    og.connect(master);
    osc.start(t0);
    osc.stop(t0 + 0.9);
  } catch {
    // ääni ei ole välttämätön
  }
}
