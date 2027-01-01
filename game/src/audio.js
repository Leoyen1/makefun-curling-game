// Synthesised rink sounds with WebAudio — no audio files. A low ice
// rumble follows the sliding stone, granite clacks on contact, brooms
// swish while sweeping, and a soft chime marks a scored end.

let ctx = null;
let master = null;
let rumbleGain = null;
let muted = false;

export function initAudio() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  // Looping filtered noise for the stone-on-ice rumble.
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.04 * white) / 1.04;
    data[i] = last * 3.2;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = 320;
  rumbleGain = ctx.createGain();
  rumbleGain.gain.value = 0;
  src.connect(filter).connect(rumbleGain).connect(master);
  src.start();
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.5;
}

export function isMuted() { return muted; }

// speed in m/s; 0 silences the rumble.
export function slideSound(speed) {
  if (!ctx || !rumbleGain) return;
  const target = Math.min(0.5, speed * 0.09);
  rumbleGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
}

function blip(freq, dur, type, gain, slideTo) {
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(
    slideTo, ctx.currentTime + dur);
  g.gain.setValueAtTime(gain, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  osc.connect(g).connect(master);
  osc.start();
  osc.stop(ctx.currentTime + dur);
}

// Granite on granite; strength 0..1 from the closing speed.
export function clack(strength) {
  if (!ctx) return;
  const s = Math.min(1, Math.max(0.08, strength));
  blip(1900 + Math.random() * 500, 0.07, "triangle", 0.25 * s, 900);
  blip(420, 0.1, "sine", 0.3 * s, 180);
  // A short granite crack on top of the pitched knock.
  const len = Math.floor(ctx.sampleRate * 0.045);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "highpass";
  filter.frequency.value = 1800;
  const g = ctx.createGain();
  g.gain.value = 0.16 * s;
  src.connect(filter).connect(g).connect(master);
  src.start();
}

export function sweepSwish(speed = 1) {
  if (!ctx) return;
  const len = ctx.sampleRate * 0.16;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 2200 + Math.min(1400, speed * 420);
  const g = ctx.createGain();
  g.gain.value = 0.07 + Math.min(0.09, speed * 0.025);
  src.connect(filter).connect(g).connect(master);
  src.start();
}

export function releaseSound() { blip(300, 0.18, "sine", 0.12, 150); }
export function scoreChime() {
  blip(660, 0.35, "sine", 0.14);
  setTimeout(() => blip(880, 0.45, "sine", 0.14), 140);
}
export function uiClick() { blip(1200, 0.05, "square", 0.05); }
