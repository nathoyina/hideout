let ctx: AudioContext | null = null;
let muted = false;

export function setMuted(next: boolean) {
  muted = next;
}

export function isMuted() {
  return muted;
}

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  ctx ??= new AudioContext();
  return ctx;
}

function tone(freq: number, duration: number, type: OscillatorType, gain = 0.04) {
  if (muted) return;
  const ac = audio();
  if (!ac) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  amp.gain.value = gain;
  osc.connect(amp);
  amp.connect(ac.destination);
  const now = ac.currentTime;
  amp.gain.setValueAtTime(gain, now);
  amp.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.start(now);
  osc.stop(now + duration);
}

export function playDisc() {
  tone(620, 0.12, "triangle", 0.035);
}

export function playCube() {
  tone(180, 0.16, "sine", 0.05);
}

export function playTurn() {
  tone(440, 0.1, "triangle", 0.03);
  setTimeout(() => tone(660, 0.12, "triangle", 0.03), 90);
}

export function playWin() {
  tone(392, 0.18, "triangle", 0.04);
  setTimeout(() => tone(523, 0.2, "triangle", 0.04), 140);
  setTimeout(() => tone(659, 0.28, "triangle", 0.045), 280);
}
