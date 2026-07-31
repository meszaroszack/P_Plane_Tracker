/**
 * Notification sound generated on the fly with the Web Audio API. No mp3/wav
 * asset needed. A short two-note "chirp" that says "a plane just entered your
 * radius" without being obnoxious for a TV that's on all day.
 *
 * Browsers require a user gesture before AudioContext can play. We lazily
 * create the context and unlock it on the first click/keydown anywhere in the
 * page. That's automatic for anyone using the dashboard.
 */

let ctx: AudioContext | null = null;
let unlocked = false;

function ensureContext(): AudioContext {
  if (!ctx) {
    const Ctor: typeof AudioContext =
      (window as any).AudioContext || (window as any).webkitAudioContext;
    ctx = new Ctor();
  }
  return ctx;
}

export function unlockAudio() {
  if (unlocked) return;
  try {
    const c = ensureContext();
    if (c.state === 'suspended') c.resume();
    // Play a silent buffer to fully unlock iOS Safari.
    const b = c.createBuffer(1, 1, 22050);
    const src = c.createBufferSource();
    src.buffer = b;
    src.connect(c.destination);
    src.start(0);
    unlocked = true;
  } catch {
    // Ignore.
  }
}

export function installAudioUnlockOnce() {
  const handler = () => {
    unlockAudio();
    window.removeEventListener('click', handler);
    window.removeEventListener('keydown', handler);
    window.removeEventListener('touchstart', handler);
  };
  window.addEventListener('click', handler);
  window.addEventListener('keydown', handler);
  window.addEventListener('touchstart', handler);
}

/** Two-note ping. Frequencies were chosen to be present but not shrill. */
export function playPing(volume = 0.25) {
  try {
    const c = ensureContext();
    if (c.state === 'suspended') c.resume();
    const now = c.currentTime;

    const gain = c.createGain();
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    gain.connect(c.destination);

    const o1 = c.createOscillator();
    o1.type = 'sine';
    o1.frequency.setValueAtTime(880, now);
    o1.frequency.exponentialRampToValueAtTime(1320, now + 0.18);
    o1.connect(gain);
    o1.start(now);
    o1.stop(now + 0.42);
  } catch {
    // No audio available (headless, muted, etc.) — silently ignore.
  }
}
