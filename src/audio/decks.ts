/** A deck plays one loaded track. Both kinds share this interface so the player doesn't care which it has. */
export interface Deck {
  readonly duration: number;
  play(): Promise<void>;
  pause(): void;
  seek(time: number): void;
  time(): number;
  setRate(rate: number): void;
  setVolume(volume: number): void;
  /** `null` plays straight through. */
  setLoop(loop: { a: number; b: number } | null): void;
  /** Current loudness, 0-1. */
  level(): number;
  dispose(): void;
}

export interface DeckEvents {
  onEnded(): void;
  onError(message: string): void;
  onDuration?(duration: number): void;
}

type Loop = { a: number; b: number } | null;

/**
 * Plays decoded audio through the Web Audio API. The audio thread does the looping,
 * so A-B loops are sample-accurate and gapless, even in a background tab.
 */
export class BufferDeck implements Deck {
  private source: AudioBufferSourceNode | null = null;
  private readonly gain: GainNode;
  private readonly analyser: AnalyserNode;
  private readonly samples: Float32Array<ArrayBuffer>;
  private loop: Loop = null;
  private rate = 1;
  /** Track position at `anchorClock` on the audio clock. */
  private anchor = 0;
  private anchorClock = 0;

  constructor(
    private readonly ctx: AudioContext,
    private readonly buffer: AudioBuffer,
    private readonly events: DeckEvents,
  ) {
    this.gain = ctx.createGain();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.samples = new Float32Array(this.analyser.fftSize);
    this.analyser.connect(this.gain).connect(ctx.destination);
  }

  get duration() {
    return this.buffer.duration;
  }

  time() {
    if (!this.source) return this.anchor;
    const t = this.anchor + (this.ctx.currentTime - this.anchorClock) * this.rate;
    if (this.loop && t >= this.loop.b) return this.loop.a + ((t - this.loop.a) % (this.loop.b - this.loop.a));
    return Math.min(t, this.duration);
  }

  async play() {
    if (this.source) return;
    await this.ctx.resume();
    this.start();
  }

  pause() {
    this.anchor = this.time();
    this.stop();
  }

  seek(time: number) {
    const playing = this.source !== null;
    this.stop();
    this.anchor = Math.min(Math.max(0, time), Math.max(0, this.duration - 0.02));
    if (playing) this.start();
  }

  setRate(rate: number) {
    this.reanchor();
    this.rate = rate;
    if (this.source) this.source.playbackRate.value = rate;
  }

  setVolume(volume: number) {
    this.gain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.01);
  }

  setLoop(loop: Loop) {
    this.reanchor();
    this.loop = loop;
    if (loop && this.anchor >= loop.b) this.seek(loop.a);
    else if (this.source) this.applyLoop(this.source);
  }

  level() {
    if (!this.source) return 0;
    this.analyser.getFloatTimeDomainData(this.samples);
    let sum = 0;
    for (const v of this.samples) sum += v * v;
    return Math.min(1, Math.sqrt(sum / this.samples.length) * 2.5);
  }

  dispose() {
    this.stop();
    this.analyser.disconnect();
    this.gain.disconnect();
  }

  private reanchor() {
    this.anchor = this.time();
    this.anchorClock = this.ctx.currentTime;
  }

  private applyLoop(source: AudioBufferSourceNode) {
    source.loop = this.loop !== null;
    if (this.loop) {
      source.loopStart = this.loop.a;
      source.loopEnd = this.loop.b;
    }
  }

  private start() {
    this.stop();
    if (this.loop && this.anchor >= this.loop.b) this.anchor = this.loop.a;
    const source = this.ctx.createBufferSource();
    source.buffer = this.buffer;
    source.playbackRate.value = this.rate;
    this.applyLoop(source);
    source.connect(this.analyser);
    source.onended = () => {
      if (this.source !== source) return;
      this.source = null;
      this.anchor = 0;
      this.events.onEnded();
    };
    this.anchorClock = this.ctx.currentTime;
    source.start(0, this.anchor);
    this.source = source;
  }

  private stop() {
    const source = this.source;
    this.source = null;
    if (!source) return;
    source.onended = null;
    source.stop();
    source.disconnect();
  }
}

const MEDIA_ERRORS: Record<number, string> = {
  2: 'The connection dropped while loading this audio.',
  3: 'This audio is damaged or uses a format your browser can’t play.',
  4: 'No playable audio was found there. The link may be broken, private, or a web page instead of an audio file.',
};

/**
 * Streams through an <audio> element. Used for audio that can't be decoded up front:
 * links whose server blocks cross-site reads, live streams and very long files.
 */
export class ElementDeck implements Deck {
  private readonly el = new Audio();
  private loop: Loop = null;
  private frame = 0;
  private disposed = false;

  private constructor(private readonly events: DeckEvents) {
    this.el.preload = 'auto';
    // Match BufferDeck: changing speed changes pitch, like a turntable.
    this.el.preservesPitch = false;
    this.el.addEventListener('ended', () => {
      if (this.loop) {
        this.el.currentTime = this.loop.a;
        void this.el.play();
      } else this.events.onEnded();
    });
    this.el.addEventListener('timeupdate', this.checkLoop);
  }

  /** Resolves once the audio is ready to play, and rejects with a readable message when it can't be. */
  static load(src: string, events: DeckEvents, signal: AbortSignal): Promise<ElementDeck> {
    const deck = new ElementDeck(events);
    const { el } = deck;
    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => fail('This link took too long to answer.'), 20000);
      const fail = (message: string) => {
        window.clearTimeout(timer);
        deck.dispose();
        reject(new Error(message));
      };
      signal.addEventListener('abort', () => fail('Cancelled'), { once: true });
      const onLoadError = () => fail(MEDIA_ERRORS[el.error?.code ?? 4] ?? MEDIA_ERRORS[4]);
      el.addEventListener('error', onLoadError);
      el.addEventListener(
        'loadedmetadata',
        () => {
          window.clearTimeout(timer);
          el.removeEventListener('error', onLoadError);
          el.addEventListener('error', () => {
            if (!deck.disposed) events.onError(MEDIA_ERRORS[el.error?.code ?? 4] ?? MEDIA_ERRORS[4]);
          });
          el.addEventListener('durationchange', () => events.onDuration?.(deck.duration));
          resolve(deck);
        },
        { once: true },
      );
      el.src = src;
    });
  }

  get duration() {
    return Number.isFinite(this.el.duration) ? this.el.duration : 0;
  }

  time() {
    return this.el.currentTime;
  }

  async play() {
    await this.el.play();
    cancelAnimationFrame(this.frame);
    this.tick();
  }

  pause() {
    this.el.pause();
    cancelAnimationFrame(this.frame);
  }

  seek(time: number) {
    this.el.currentTime = Math.max(0, this.duration ? Math.min(time, this.duration) : time);
  }

  setRate(rate: number) {
    this.el.playbackRate = rate;
  }

  setVolume(volume: number) {
    this.el.volume = volume;
  }

  setLoop(loop: Loop) {
    this.loop = loop;
    this.checkLoop();
  }

  level() {
    return 0;
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frame);
    this.el.pause();
    this.el.removeAttribute('src');
    this.el.load();
  }

  private readonly checkLoop = () => {
    if (this.loop && this.el.currentTime >= this.loop.b) this.el.currentTime = this.loop.a;
  };

  private readonly tick = () => {
    this.checkLoop();
    this.frame = requestAnimationFrame(this.tick);
  };
}
