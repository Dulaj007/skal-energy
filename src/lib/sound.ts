/** Small sounds made on the spot, so there is nothing to download. Off until somebody asks. */
class Sound {
  private context: AudioContext | null = null;
  private out: GainNode | null = null;
  private hiss: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  on = false;

  async toggle(on: boolean) {
    this.on = on;
    if (on && !this.context) this.build();
    if (!this.context || !this.out) return;
    if (on) await this.context.resume();
    this.out.gain.setTargetAtTime(on ? 0.5 : 0, this.context.currentTime, 0.05);
    if (on) this.pop();
  }

  private build() {
    const context = new AudioContext();
    this.context = context;
    this.out = new GainNode(context, { gain: 0 });
    this.out.connect(context.destination);
    this.noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    // A quiet, steady fizz. The page turns it up while a peel comes off.
    const source = new AudioBufferSourceNode(context, { buffer: this.noise, loop: true });
    const filter = new BiquadFilterNode(context, { type: "bandpass", frequency: 5200, Q: 0.6 });
    this.hiss = new GainNode(context, { gain: 0 });
    source.connect(filter).connect(this.hiss).connect(this.out);
    source.start();
  }

  /** 0..1 */
  fizz(amount: number) {
    if (this.on && this.context && this.hiss) this.hiss.gain.setTargetAtTime(amount * 0.12, this.context.currentTime, 0.08);
  }

  /** A drop falling into a full glass. */
  pop() {
    if (!this.on || !this.context || !this.out) return;
    const now = this.context.currentTime;
    const tone = new OscillatorNode(this.context, { type: "sine", frequency: 420 });
    const gain = new GainNode(this.context, { gain: 0 });
    tone.frequency.exponentialRampToValueAtTime(980, now + 0.07);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    tone.connect(gain).connect(this.out);
    tone.start(now);
    tone.stop(now + 0.2);
  }

  /** The can: a click of metal, then the gas. */
  crack() {
    if (!this.on || !this.context || !this.out || !this.noise) return;
    const now = this.context.currentTime;
    for (const [at, frequency, length, volume] of [
      [0, 2600, 0.05, 0.9],
      [0.05, 6800, 0.9, 0.45],
    ] as const) {
      const source = new AudioBufferSourceNode(this.context, { buffer: this.noise });
      const filter = new BiquadFilterNode(this.context, { type: "bandpass", frequency, Q: 0.8 });
      const gain = new GainNode(this.context, { gain: volume });
      gain.gain.setValueAtTime(volume, now + at);
      gain.gain.exponentialRampToValueAtTime(0.001, now + at + length);
      source.connect(filter).connect(gain).connect(this.out);
      source.start(now + at);
      source.stop(now + at + length + 0.05);
    }
  }
}

export const sound = new Sound();
