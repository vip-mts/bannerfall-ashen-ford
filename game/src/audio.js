// Tiny WebAudio synth: no audio files, everything is generated on the fly.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (ctx || muted) return ctx;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
  } catch { ctx = null; }
  return ctx;
}

function tone(freq, dur, type = 'sine', gain = 0.12, slideTo = null, delay = 0) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, gain = 0.08, delay = 0, low = 400) {
  const ac = ensure();
  if (!ac || muted) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = low;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, 'triangle', 0.06); },
  step() { noise(0.05, 0.03, 0, 500); },
  swing() { noise(0.14, 0.07, 0, 2400); tone(320, 0.12, 'sawtooth', 0.02, 90); },
  bow() { tone(180, 0.1, 'triangle', 0.08, 60); noise(0.08, 0.04, 0.02, 3000); },
  hit() { noise(0.16, 0.14, 0, 700); tone(110, 0.16, 'square', 0.07, 55); },
  crit() { tone(880, 0.18, 'square', 0.06, 1760); noise(0.2, 0.12, 0, 1200); },
  miss() { noise(0.18, 0.05, 0, 3200); },
  fire() { noise(0.35, 0.12, 0, 900); tone(140, 0.3, 'sawtooth', 0.05, 40); },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, 'sine', 0.07, null, i * 0.09)); },
  shield() { tone(392, 0.25, 'triangle', 0.09); tone(587, 0.3, 'triangle', 0.07, null, 0.08); },
  death() { tone(220, 0.45, 'triangle', 0.1, 55); noise(0.3, 0.06, 0, 400); },
  turn() { tone(440, 0.14, 'triangle', 0.08); tone(554, 0.18, 'triangle', 0.08, null, 0.12); },
  enemyTurn() { tone(196, 0.2, 'sawtooth', 0.05); tone(147, 0.28, 'sawtooth', 0.05, null, 0.14); },
  victory() { [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.4, 'triangle', 0.1, null, i * 0.14)); },
  defeat() { [392, 370, 330, 262].forEach((f, i) => tone(f, 0.45, 'triangle', 0.09, null, i * 0.2)); },
};
