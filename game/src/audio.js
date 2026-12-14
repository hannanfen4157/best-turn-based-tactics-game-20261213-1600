// Synthesized WebAudio sound effects — no audio assets, everything is
// oscillators and filtered noise shaped by envelopes.
let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensure() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', gain = 0.12, slide = 0, delay = 0 } = {}) {
  const ac = ensure(); if (!ac) return;
  const t0 = ac.currentTime + delay;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  amp.gain.setValueAtTime(0, t0);
  amp.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(amp).connect(ac.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.05);
}

function noise(dur, { gain = 0.1, freq = 1200, delay = 0, q = 0.8 } = {}) {
  const ac = ensure(); if (!ac) return;
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buffer = ac.createBuffer(1, len, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buffer;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass'; filter.frequency.value = freq; filter.Q.value = q;
  const amp = ac.createGain();
  amp.gain.setValueAtTime(gain, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(amp).connect(ac.destination);
  src.start(t0);
}

export const sfx = {
  select() { tone(660, 0.07, { type: 'triangle', gain: 0.06 }); },
  move() { noise(0.12, { gain: 0.05, freq: 500 }); tone(220, 0.1, { type: 'triangle', gain: 0.04, slide: 60 }); },
  sword() { noise(0.16, { gain: 0.14, freq: 2600, q: 2 }); tone(180, 0.14, { type: 'square', gain: 0.05, slide: -90 }); },
  bow() { noise(0.2, { gain: 0.1, freq: 1800, q: 3 }); tone(880, 0.18, { type: 'sine', gain: 0.05, slide: -500 }); },
  nova() {
    noise(0.5, { gain: 0.2, freq: 300, q: 0.5 });
    tone(90, 0.5, { type: 'sawtooth', gain: 0.1, slide: -40 });
    tone(520, 0.35, { type: 'triangle', gain: 0.06, slide: 300, delay: 0.05 });
  },
  heal() { [523, 659, 784].forEach((f, i) => tone(f, 0.22, { type: 'sine', gain: 0.07, delay: i * 0.09 })); },
  stun() { tone(1400, 0.12, { type: 'square', gain: 0.05 }); tone(1050, 0.16, { type: 'square', gain: 0.05, delay: 0.1 }); },
  death() { tone(320, 0.45, { type: 'triangle', gain: 0.1, slide: -240 }); noise(0.3, { gain: 0.07, freq: 400 }); },
  turn() { tone(440, 0.09, { type: 'triangle', gain: 0.05 }); tone(587, 0.12, { type: 'triangle', gain: 0.05, delay: 0.08 }); },
  victory() { [392, 523, 659, 784].forEach((f, i) => tone(f, 0.4, { type: 'triangle', gain: 0.09, delay: i * 0.14 })); },
  defeat() { [392, 370, 349, 311].forEach((f, i) => tone(f, 0.45, { type: 'triangle', gain: 0.09, delay: i * 0.18 })); },
  denied() { tone(160, 0.14, { type: 'square', gain: 0.06 }); },
};
