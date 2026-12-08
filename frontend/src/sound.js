class RetroSoundEngine {
  constructor() {
    this.ctx = null;
    this.enabled = JSON.parse(localStorage.getItem('tarz_sound') ?? 'true');
    this.lastTick = 0;
  }

  init() {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) this.ctx = new AudioCtx();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  setEnabled(val) {
    this.enabled = val;
    localStorage.setItem('tarz_sound', JSON.stringify(val));
  }

  tone(freq, duration = 0.06, type = 'square', volume = 0.05, delay = 0) {
    if (!this.enabled) return;
    this.init();
    if (!this.ctx) return;

    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(this.ctx.destination);

    osc.start(now);
    osc.stop(now + duration);
  }

  playClick() {
    this.tone(660, 0.04, 'square', 0.04);
  }

  playToggle() {
    this.tone(520, 0.04, 'square', 0.04, 0);
    this.tone(780, 0.05, 'square', 0.04, 0.04);
  }

  playSend() {
    this.tone(440, 0.05, 'square', 0.05, 0);
    this.tone(880, 0.08, 'square', 0.05, 0.05);
  }

  playType() {
    const now = performance.now();
    if (now - this.lastTick < 65) return; // Throttle during fast streaming
    this.lastTick = now;
    const pitch = 300 + Math.floor(Math.random() * 140);
    this.tone(pitch, 0.02, 'triangle', 0.025);
  }

  playSuccess() {
    this.tone(523.25, 0.06, 'square', 0.045, 0);     // C5
    this.tone(659.25, 0.06, 'square', 0.045, 0.06);  // E5
    this.tone(783.99, 0.11, 'square', 0.045, 0.12);  // G5
  }
}

export const sfx = new RetroSoundEngine();