const KEY = 'sg.notify';

let audio = null;

export const notifyEnabled = () => {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
};

// Browsers only allow sound after the person has interacted with the page.
export function unlockSound() {
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') audio.resume();
  } catch { /* no Web Audio here */ }
}

export function beep() {
  try {
    unlockSound();
    for (const t of [0, 0.25, 0.5]) {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      const start = audio.currentTime + t;
      osc.frequency.value = 880;
      gain.gain.setValueAtTime(0.15, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.2);
      osc.connect(gain).connect(audio.destination);
      osc.start(start);
      osc.stop(start + 0.2);
    }
  } catch { /* sound is a bonus; the on-screen alert still shows */ }
}

export async function enableNotify() {
  try { localStorage.setItem(KEY, '1'); } catch { /* remembered for this tab only */ }
  beep();
  try { if ('Notification' in window) await Notification.requestPermission(); } catch { /* not supported */ }
}

export function alarm(title, body) {
  if (!notifyEnabled()) return;
  beep();
  try {
    if ('Notification' in window && Notification.permission === 'granted' && document.visibilityState !== 'visible') {
      new Notification(title, { body, tag: body });
    }
  } catch { /* not supported here */ }
}
