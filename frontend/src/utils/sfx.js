let audioCtx = null;

function getCtx() {
  if (!audioCtx) {
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (AudioContext) audioCtx = new AudioContext();
  }
  if (audioCtx?.state === "suspended") audioCtx.resume();
  return audioCtx;
}

function playTone(freq, duration, type = "sine", startTime = 0, volume = 0.15) {
  const ctx = getCtx();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startTime);
  gain.gain.setValueAtTime(volume, ctx.currentTime + startTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startTime + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(ctx.currentTime + startTime);
  osc.stop(ctx.currentTime + startTime + duration);
}

export function playCorrect() {
  playTone(523.25, 0.14, "triangle", 0, 0.18);     // C5
  playTone(659.25, 0.22, "triangle", 0.09, 0.18);  // E5
}

export function playWrong() {
  playTone(220, 0.18, "sawtooth", 0, 0.12);
  playTone(175, 0.24, "sawtooth", 0.1, 0.12);
}

export function playVictory() {
  playTone(523.25, 0.14, "triangle", 0, 0.18);     // C5
  playTone(659.25, 0.14, "triangle", 0.11, 0.18);  // E5
  playTone(783.99, 0.14, "triangle", 0.22, 0.18);  // G5
  playTone(1046.5, 0.35, "triangle", 0.33, 0.2);   // C6
}