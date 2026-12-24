import type { Emoji } from '@krikbuzz/shared';

/*
 * The noise of a full stadium, made on the spot out of filtered noise and a few oscillators. There
 * is no sound file to download, and none that belongs to somebody else.
 */

/** What a crowd says, as the two or three pitches that make up a vowel. */
const VOWELS = {
  aah: [730, 1180, 2600],
  ooh: [340, 720, 2250],
  boo: [300, 590, 2100],
} as const;

interface Roar {
  vowel: keyof typeof VOWELS;
  loud: number;
  /** Seconds until it is as loud as it gets, how long it stays there, and how long it fades. */
  rise: number;
  hold: number;
  fade: number;
}

const ROARS = {
  six: { vowel: 'aah', loud: 1, rise: 0.25, hold: 1.1, fade: 2.2 },
  four: { vowel: 'aah', loud: 0.75, rise: 0.25, hold: 0.7, fade: 1.8 },
  wicket: { vowel: 'aah', loud: 0.95, rise: 0.12, hold: 1, fade: 2.2 },
  gasp: { vowel: 'ooh', loud: 0.6, rise: 0.12, hold: 0.3, fade: 1 },
  murmur: { vowel: 'aah', loud: 0.28, rise: 0.3, hold: 0.3, fade: 1 },
} satisfies Record<string, Roar>;

const SPEAKING = 0.38;

/** Two seconds of noise. Played in a loop at different speeds, nobody hears where it begins. */
function noise(context: AudioContext, seconds = 2): AudioBuffer {
  const length = Math.floor(context.sampleRate * seconds);
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const samples = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    // A little darker than white noise, like many voices and not like a radio.
    last = last * 0.72 + (Math.random() * 2 - 1) * 0.28;
    samples[i] = last * 2.4;
  }
  return buffer;
}

export class StadiumSound {
  private readonly context = new AudioContext();
  private readonly noise = noise(this.context);
  private readonly master: GainNode;
  /** Everything the crowd does. It steps back while the commentator is talking. */
  private readonly crowd: GainNode;

  constructor() {
    const { context } = this;
    const limiter = context.createDynamicsCompressor();
    limiter.connect(context.destination);
    this.master = context.createGain();
    this.master.gain.setValueAtTime(0, context.currentTime);
    this.master.gain.linearRampToValueAtTime(0.8, context.currentTime + 0.8);
    this.master.connect(limiter);
    this.crowd = context.createGain();
    this.crowd.connect(this.master);
    this.startMurmur();
  }

  /** Browsers only let a page make a sound after a tap, and stop it again when a call comes in. */
  resume(): void {
    if (this.context.state !== 'running') void this.context.resume().catch(() => {});
  }

  pause(): void {
    void this.context.suspend().catch(() => {});
  }

  stop(): void {
    const { context, master } = this;
    master.gain.setTargetAtTime(0, context.currentTime, 0.08);
    setTimeout(() => void context.close().catch(() => {}), 400);
  }

  /** Quieter while somebody is speaking, and louder for whoever sits in the middle of it. */
  mix(isSpeaking: boolean, isInTheStands: boolean): void {
    const level = (isSpeaking ? SPEAKING : 1) * (isInTheStands ? 1.25 : 0.9);
    this.crowd.gain.setTargetAtTime(level, this.context.currentTime, 0.12);
  }

  hit(isHard: boolean): void {
    this.knock(isHard ? 1250 : 850, isHard ? 1 : 0.45, 0.07);
    this.thump(isHard ? 210 : 170, 90, isHard ? 0.7 : 0.35, 0.09);
  }

  /** Three stumps, and the bails that light up when they fly. */
  stumps(): void {
    for (const [delay, pitch] of [
      [0, 1700],
      [0.035, 1350],
      [0.08, 1950],
    ] as const)
      this.knock(pitch, 0.9, 0.06, delay);
    this.beep(1560, 0.12, 0.05);
    this.beep(2080, 0.16, 0.13);
  }

  roar(kind: keyof typeof ROARS): void {
    const { vowel, loud, rise, hold, fade }: Roar = ROARS[kind];
    this.voices(vowel, loud, rise, hold, fade);
    if (loud > 0.7) {
      this.applause(2.6, 0.5);
      for (let i = 0; i < 3; i++) if (Math.random() < 0.7) this.whistle(0.3 + Math.random() * 1.4);
    }
  }

  /** Low voices going down, for a wide too many or the wrong decision. */
  boo(loud = 0.5): void {
    const { context } = this;
    const now = context.currentTime;
    const out = this.envelope(loud * 3, 0.25, 0.7, 0.7, now);
    const mouth = this.mouth('boo', out);
    for (let i = 0; i < 9; i++) {
      const voice = context.createOscillator();
      voice.type = 'sawtooth';
      const pitch = 95 + Math.random() * 90;
      voice.frequency.setValueAtTime(pitch * 1.08, now);
      voice.frequency.linearRampToValueAtTime(pitch * 0.88, now + 1.7);
      const quiet = context.createGain();
      quiet.gain.value = 0.05;
      voice.connect(quiet).connect(mouth);
      voice.start(now + Math.random() * 0.12);
      voice.stop(now + 1.8);
    }
  }

  applause(seconds: number, loud: number): void {
    const { context } = this;
    const count = Math.round(seconds * 34);
    for (let i = 0; i < count; i++) {
      const at = Math.random() * seconds;
      const quieter = 1 - (at / seconds) ** 2;
      this.clap(context.currentTime + at, 0.24 * loud * quieter * (0.4 + Math.random()));
    }
  }

  /** Two bars on the dhol. It goes with every six and every wicket. */
  drums(): void {
    const beat = 0.155;
    for (const [i, hit] of [...'D.t.DDt.D.t.DDt.'].entries()) {
      if (hit === 'D') this.thump(130, 52, 0.95, 0.2, 0.25 + i * beat);
      else if (hit === 't') this.knock(620, 0.5, 0.05, 0.25 + i * beat);
    }
  }

  /** A short tune of our own for a fifty, a hundred, or the end of a match. */
  fanfare(): void {
    const notes = [392, 523, 659, 784, 659, 784, 1047];
    let at = 0.1;
    for (const [i, pitch] of notes.entries()) {
      const long = i === 3 || i === 6 ? 0.34 : 0.14;
      this.brass(pitch, at, long);
      at += long + 0.02;
    }
  }

  /** The others in the stands do what a fan taps. */
  react(emoji: Emoji): void {
    if (emoji === '😡') this.boo(0.3);
    else if (emoji === '😮') this.voices('ooh', 0.25, 0.1, 0.2, 0.6);
    else if (emoji === '😭') this.voices('ooh', 0.2, 0.2, 0.3, 0.8);
    else this.applause(0.7, 0.8);
  }

  private startMurmur(): void {
    const { context } = this;
    for (const [pitch, loud, speed] of [
      [420, 0.085, 0.83],
      [900, 0.035, 1.07],
    ] as const) {
      const source = this.loop(speed);
      const filter = context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = pitch;
      filter.Q.value = 0.7;
      const level = context.createGain();
      level.gain.value = loud;
      // Swells and sinks all the time, never quite in step with the other layer.
      const swell = context.createOscillator();
      swell.frequency.value = 0.11 * speed;
      const depth = context.createGain();
      depth.gain.value = loud * 0.3;
      swell.connect(depth).connect(level.gain);
      source.connect(filter).connect(level).connect(this.crowd);
      source.start();
      swell.start();
    }
  }

  private loop(speed: number): AudioBufferSourceNode {
    const source = this.context.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    source.playbackRate.value = speed;
    return source;
  }

  /** Thousands of people shouting the same vowel. */
  private voices(
    vowel: keyof typeof VOWELS,
    loud: number,
    rise: number,
    hold: number,
    fade: number,
  ): void {
    const now = this.context.currentTime;
    const source = this.loop(0.92 + Math.random() * 0.2);
    source.connect(this.mouth(vowel, this.envelope(loud * 1.5, rise, hold, fade, now)));
    source.start(now, Math.random());
    source.stop(now + rise + hold + fade * 1.6);
  }

  private mouth(vowel: keyof typeof VOWELS, out: AudioNode): AudioNode {
    const into = this.context.createGain();
    for (const [i, pitch] of VOWELS[vowel].entries()) {
      const filter = this.context.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = pitch;
      filter.Q.value = 2.2 + i;
      const level = this.context.createGain();
      level.gain.value = [1, 0.62, 0.22][i]!;
      into.connect(filter).connect(level).connect(out);
    }
    return into;
  }

  private envelope(loud: number, rise: number, hold: number, fade: number, now: number): GainNode {
    const { gain } = this.connected(this.crowd);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(loud, now + rise);
    gain.gain.setValueAtTime(loud, now + rise + hold);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + rise + hold + fade * 1.5);
    return gain;
  }

  private connected(to: AudioNode): { gain: GainNode } {
    const gain = this.context.createGain();
    gain.connect(to);
    return { gain };
  }

  /** Something hard hits something hard. */
  private knock(pitch: number, loud: number, seconds: number, delay = 0): void {
    const { context } = this;
    const now = context.currentTime + delay;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = pitch;
    filter.Q.value = 6;
    const { gain } = this.connected(this.master);
    gain.gain.setValueAtTime(loud * 3, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    source.connect(filter).connect(gain);
    source.start(now, Math.random(), seconds + 0.02);
  }

  private thump(from: number, to: number, loud: number, seconds: number, delay = 0): void {
    const { context } = this;
    const now = context.currentTime + delay;
    const drum = context.createOscillator();
    drum.frequency.setValueAtTime(from, now);
    drum.frequency.exponentialRampToValueAtTime(to, now + seconds * 0.7);
    const { gain } = this.connected(this.master);
    gain.gain.setValueAtTime(loud * 0.6, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    drum.connect(gain);
    drum.start(now);
    drum.stop(now + seconds);
  }

  private clap(at: number, loud: number): void {
    const { context } = this;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100 + Math.random() * 1300;
    filter.Q.value = 1.4;
    const { gain } = this.connected(this.crowd);
    gain.gain.setValueAtTime(Math.max(0.001, loud * 2.4), at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.045);
    source.connect(filter).connect(gain);
    source.start(at, Math.random() * 1.8, 0.06);
  }

  private whistle(delay: number): void {
    const { context } = this;
    const now = context.currentTime + delay;
    const tone = context.createOscillator();
    const pitch = 2100 + Math.random() * 700;
    tone.frequency.setValueAtTime(pitch * 0.8, now);
    tone.frequency.linearRampToValueAtTime(pitch * 1.15, now + 0.14);
    tone.frequency.linearRampToValueAtTime(pitch, now + 0.42);
    const { gain } = this.connected(this.crowd);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.035, now + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.45);
    tone.connect(gain);
    tone.start(now);
    tone.stop(now + 0.5);
  }

  private beep(pitch: number, seconds: number, delay: number): void {
    const { context } = this;
    const now = context.currentTime + delay;
    const tone = context.createOscillator();
    tone.type = 'triangle';
    tone.frequency.value = pitch;
    const { gain } = this.connected(this.master);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + seconds);
    tone.connect(gain);
    tone.start(now);
    tone.stop(now + seconds);
  }

  private brass(pitch: number, delay: number, seconds: number): void {
    const { context } = this;
    const now = context.currentTime + delay;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(pitch * 1.5, now);
    filter.frequency.linearRampToValueAtTime(pitch * 4.5, now + 0.05);
    const { gain } = this.connected(this.master);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.12, now + 0.025);
    gain.gain.setValueAtTime(0.12, now + seconds * 0.7);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + seconds + 0.12);
    filter.connect(gain);
    for (const detune of [-6, 6]) {
      const horn = context.createOscillator();
      horn.type = 'sawtooth';
      horn.frequency.value = pitch;
      horn.detune.value = detune;
      horn.connect(filter);
      horn.start(now);
      horn.stop(now + seconds + 0.15);
    }
  }
}
