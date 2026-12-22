// Nhạc nền tự sinh ở nhịp 172 BPM: trống breakbeat, bass, arpeggio và pad, thay đổi theo từng chặng.
import { clamp } from "@/engine/math.js";

const TEMPO = 172;
const STEP = 60 / TEMPO / 4;
const LOOKAHEAD = 0.14;

const midi = (note        )         => 440 * 2 ** ((note - 69) / 12);

                   
                                
                  
                                          
                  
                
                                    
                 
 

// Mỗi chặng một màu: hẻm núi rộn ràng, rừng sâu, hầm dồn dập, hoàng hôn u tối, khe cuối cao trào.
const SECTIONS            = [
  { roots: [38, 38, 34, 36], chord: [0, 7, 12, 15], arp: [0, 7, 12, 15, 12, 7, 19, 15], drums: "full", bright: 0.75 },
  { roots: [36, 43, 39, 34], chord: [0, 7, 14, 15], arp: [0, 14, 7, 15, 19, 14, 12, 7], drums: "half", bright: 0.55 },
  { roots: [33, 33, 33, 36], chord: [0, 7, 10, 12], arp: [0, 12, 0, 10, 0, 12, 7, 10], drums: "tunnel", bright: 0.95 },
  { roots: [37, 33, 40, 35], chord: [0, 7, 12, 16], arp: [0, 7, 12, 16, 19, 16, 12, 7], drums: "full", bright: 0.65 },
  { roots: [38, 34, 41, 36], chord: [0, 7, 12, 16], arp: [12, 7, 16, 12, 19, 16, 24, 19], drums: "full", bright: 1 },
];

export class Music {
                   c                  ;
                   out                  ;
                   duck          ;
                   drums          ;
                   echo          ;
                   noise             ;
          playing = false;
          step = 0;
          nextTime = 0;
          zone = 0;
          intensity = 0.4;

  constructor(context                  , bus           , noise             ) {
    const c = (this.c = context);
    this.noise = noise;
    this.out = c.createBiquadFilter();
    this.out.type = "lowpass";
    this.out.frequency.value = 18000;
    this.out.connect(bus);
    // Mọi thứ trừ trống bị ép nhỏ mỗi khi trống cái đánh, tạo cảm giác nhịp thở.
    this.duck = c.createGain();
    this.duck.connect(this.out);
    this.drums = c.createGain();
    this.drums.gain.value = 0.9;
    this.drums.connect(this.out);
    this.echo = c.createGain();
    this.echo.gain.value = 0.34;
    const delay = c.createDelay(1);
    delay.delayTime.value = STEP * 3;
    const feedback = c.createGain();
    feedback.gain.value = 0.42;
    const tone = c.createBiquadFilter();
    tone.type = "highpass";
    tone.frequency.value = 500;
    this.echo.connect(delay).connect(tone).connect(feedback).connect(delay);
    tone.connect(this.duck);
  }

  start()       {
    if (this.playing) return;
    this.playing = true;
    this.step = 0;
    this.nextTime = this.c.currentTime + 0.06;
  }

  stop()       {
    this.playing = false;
  }

  steer(state                                                       )       {
    this.zone = clamp(state.zone, 0, SECTIONS.length - 1);
    this.intensity += (state.intensity - this.intensity) * 0.04;
    const open = state.muffled ? 620 : 2600 + this.intensity * 15000;
    this.out.frequency.setTargetAtTime(Math.min(open, 19000), this.c.currentTime, 0.25);
  }

  /** Xếp lịch các nốt sắp tới. Gọi đều đặn mỗi khung hình. */
  tick()       {
    if (!this.playing) return;
    const now = this.c.currentTime;
    // Trang bị ẩn lâu thì bỏ qua phần nhạc đã lỡ thay vì phát dồn một lúc.
    if (this.nextTime < now - 0.3) this.nextTime = now + 0.05;
    this.scheduleUntil(now + LOOKAHEAD);
  }

  scheduleUntil(until        )       {
    let guard = 0;
    while (this.nextTime < until && guard++ < 100_000) {
      this.schedule(this.step, this.nextTime);
      this.nextTime += STEP;
      this.step = (this.step + 1) % 256;
    }
  }

          schedule(step        , t        )       {
    const section = SECTIONS[this.zone];
    const beat = step % 16;
    const bar = Math.floor(step / 16) % 16;
    const root = section.roots[Math.floor(bar / 2) % 4];
    const energy = this.intensity;

    // Trống.
    const kicks = section.drums === "tunnel" ? [0, 4, 8, 12] : section.drums === "half" ? [0, 10] : [0, 10, bar % 4 === 3 ? 7 : 99];
    const snares = section.drums === "half" ? [8] : [4, 12];
    if (kicks.includes(beat)) this.kick(t);
    if (snares.includes(beat)) this.snare(t, 0.5);
    if (section.drums === "full" && energy > 0.5 && (beat === 7 || beat === 9) && bar % 2 === 1) this.snare(t, 0.13);
    if (bar % 8 === 7 && beat >= 12) this.snare(t, 0.16 + (beat - 12) * 0.08);
    if (beat % 2 === 0) this.hat(t, beat % 4 === 2 ? 0.16 : 0.08, beat % 8 === 6 ? 0.11 : 0.035);
    else if (energy > 0.62) this.hat(t, 0.05, 0.025);

    // Bass gầm hai sóng lệch nhau.
    const pattern = section.drums === "tunnel" ? [0, 2, 3, 6, 8, 10, 11, 14] : [0, 3, 6, 10, 13];
    if (pattern.includes(beat)) this.bass(t, root + (beat === 13 || beat === 14 ? 12 : 0), STEP * (beat % 3 === 0 ? 2.6 : 1.6), 0.24 + energy * 0.1, 260 + energy * 900 * section.bright);

    // Arpeggio, dày dần khi bay nhanh.
    if (beat % 2 === 0 || energy > 0.66) {
      const note = root + 24 + section.arp[(step + (bar % 2) * 3) % section.arp.length];
      this.pluck(t, note, 0.045 + energy * 0.05, 900 + energy * 3600 * section.bright);
    }

    // Pad đổi hợp âm mỗi hai ô nhịp.
    if (beat === 0 && bar % 2 === 0) this.pad(t, section.chord.map((i) => root + 12 + i), STEP * 32, 0.045);
    // Giai điệu chính chỉ vào ở nửa sau của mỗi vòng tám ô nhịp.
    if (bar % 8 >= 4 && energy > 0.45) {
      const melody                         = { 0: 15, 6: 14, 10: 12, 14: 7 };
      const interval = melody[beat];
      if (interval !== undefined && (bar % 2 === 0 || beat < 8)) this.lead(t, root + 24 + interval, STEP * 5, 0.05 + energy * 0.025);
    }
  }

          envelope(t        , attack        , length        , volume        , bus           )           {
    const g = this.c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(volume, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0004, t + length);
    g.connect(bus);
    return g;
  }

          oscillator(type                , frequency        , t        , length        , to           , detune = 0)                 {
    const o = this.c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(frequency, t);
    o.detune.value = detune;
    o.connect(to);
    o.start(t);
    o.stop(t + length + 0.02);
    return o;
  }

          hiss(t        , length        , type                  , frequency        , to           )       {
    const s = this.c.createBufferSource();
    s.buffer = this.noise;
    const f = this.c.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    s.connect(f).connect(to);
    s.start(t, Math.random() * 2, length + 0.02);
  }

          kick(t        )       {
    const g = this.envelope(t, 0.002, 0.24, 0.95, this.drums);
    const o = this.oscillator("sine", 165, t, 0.24, g);
    o.frequency.exponentialRampToValueAtTime(44, t + 0.09);
    this.hiss(t, 0.012, "highpass", 2500, this.envelope(t, 0.001, 0.014, 0.25, this.drums));
    this.duck.gain.cancelScheduledValues(t);
    this.duck.gain.setValueAtTime(0.38, t);
    this.duck.gain.linearRampToValueAtTime(1, t + 0.2);
  }

          snare(t        , volume        )       {
    this.hiss(t, 0.17, "bandpass", 2100, this.envelope(t, 0.001, 0.17, volume * 1.1, this.drums));
    this.hiss(t, 0.08, "highpass", 6000, this.envelope(t, 0.001, 0.08, volume * 0.5, this.drums));
    this.oscillator("triangle", 205, t, 0.1, this.envelope(t, 0.001, 0.1, volume * 0.7, this.drums)).frequency.exponentialRampToValueAtTime(150, t + 0.08);
  }

          hat(t        , volume        , length        )       {
    this.hiss(t, length, "highpass", 8200, this.envelope(t, 0.001, length, volume, this.drums));
  }

          bass(t        , note        , length        , volume        , cutoff        )       {
    const f = this.c.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 6;
    f.frequency.setValueAtTime(cutoff * 1.6, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(90, cutoff * 0.35), t + length);
    f.connect(this.envelope(t, 0.004, length, volume, this.duck));
    const hz = midi(note);
    this.oscillator("sawtooth", hz, t, length, f, -11);
    this.oscillator("sawtooth", hz, t, length, f, 12);
    this.oscillator("sine", hz / 1, t, length, this.envelope(t, 0.004, length, volume * 0.9, this.duck));
  }

          pluck(t        , note        , volume        , cutoff        )       {
    const f = this.c.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 3;
    f.frequency.setValueAtTime(cutoff, t);
    f.frequency.exponentialRampToValueAtTime(cutoff * 0.25, t + 0.16);
    const g = this.envelope(t, 0.002, 0.19, volume, this.duck);
    g.connect(this.echo);
    f.connect(g);
    this.oscillator("square", midi(note), t, 0.2, f, 4);
    this.oscillator("sawtooth", midi(note), t, 0.2, f, -6);
  }

          pad(t        , notes          , length        , volume        )       {
    const f = this.c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(500, t);
    f.frequency.linearRampToValueAtTime(900 + this.intensity * 2200, t + length * 0.6);
    const g = this.c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(volume, t + length * 0.25);
    g.gain.setValueAtTime(volume, t + length * 0.75);
    g.gain.linearRampToValueAtTime(0.0001, t + length * 1.08);
    f.connect(g).connect(this.duck);
    for (const note of notes) for (const detune of [-9, 8]) this.oscillator("sawtooth", midi(note), t, length * 1.08, f, detune);
  }

          lead(t        , note        , length        , volume        )       {
    const g = this.envelope(t, 0.012, length, volume, this.duck);
    g.connect(this.echo);
    const f = this.c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = 3800;
    f.connect(g);
    for (const detune of [-8, 0, 9]) this.oscillator("sawtooth", midi(note), t, length, f, detune);
  }
}
