// Toàn bộ âm thanh được tổng hợp trực tiếp bằng Web Audio, không dùng file thu sẵn nào.
import { clamp, lerp, saturate } from "@/engine/math.js";
import { Music } from "@/audio/music.js";

                              
                                         
               
                 
                    
                                                             
                   
                                   
                
                
                 
                  
                    
               
               
                   
                  
 

                        
                 
                         
                        
                                
                        
                         
                      
                        
                    
                         
                     
                         
                     
                        
                       
                          
                      
                             
 

/** Tần số cao nhất còn nghe rõ khi ở ngoài trời và khi ngồi trong khoang lái, tính bằng Hz. */
const OPEN_AIR = 20_000;
const CABIN_AIR = 1400;

export class Sound {
           context                  ;
           music       ;
                   master          ;
                   effects          ;
                   musicBus          ;
                   wet          ;
  /** Mọi tiếng từ bên ngoài đi qua đây, để nghe ù đi khi ngồi trong khoang kín. */
                   cabin                  ;
          inCabin = false;
                   noise             ;
                   brown             ;
                   engine              ;
          wasBoosting = false;
          alarmAt = 0;
          lastScrape = 0;

  constructor(context                  ) {
    this.context = context;
    const c = context;
    this.master = c.createGain();
    // Bộ nén rồi bộ chặn đỉnh, để nhiều tiếng cùng lúc không làm vỡ loa.
    const glue = c.createDynamicsCompressor();
    glue.threshold.value = -17;
    glue.ratio.value = 3.2;
    glue.attack.value = 0.006;
    glue.release.value = 0.18;
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -4;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.08;
    const trim = c.createGain();
    trim.gain.value = 0.8;
    this.master.connect(glue).connect(limiter).connect(trim).connect(c.destination);

    this.effects = c.createGain();
    this.effects.connect(this.master);
    this.musicBus = c.createGain();
    this.musicBus.connect(this.master);
    this.noise = makeNoise(c, 2.5, false);
    this.brown = makeNoise(c, 4, true);

    // Tiếng vang của đường hầm.
    const hall = c.createConvolver();
    hall.buffer = makeImpulse(c, 2.1);
    this.wet = c.createGain();
    this.wet.gain.value = 0;
    this.effects.connect(this.wet);
    this.wet.connect(hall).connect(this.master);

    this.cabin = c.createBiquadFilter();
    this.cabin.type = "lowpass";
    this.cabin.frequency.value = OPEN_AIR;
    this.cabin.Q.value = 0.4;
    this.cabin.connect(this.effects);
    this.engine = this.buildEngine();
    this.music = new Music(c, this.musicBus, this.noise);
  }

  setVolumes(effects        , music        )       {
    const t = this.context.currentTime;
    this.effects.gain.setTargetAtTime(effects, t, 0.05);
    this.musicBus.gain.setTargetAtTime(music * 1.25, t, 0.05);
  }

  setCabin(inside         )       {
    if (inside === this.inCabin) return;
    this.inCabin = inside;
    this.cabin.frequency.setTargetAtTime(inside ? CABIN_AIR : OPEN_AIR, this.context.currentTime, 0.08);
  }

          loop(buffer             , rate = 1)                        {
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.playbackRate.value = rate;
    source.start();
    return source;
  }

          buildEngine()               {
    const c = this.context;
    const node =                      (n   , setup                )    => {
      setup(n);
      return n;
    };
    const gain = node(c.createGain(), (n) => (n.gain.value = 0));
    const pan = c.createStereoPanner();
    // Cắt phần siêu trầm chỉ làm loa rung mà không nghe thấy.
    const floor = node(c.createBiquadFilter(), (n) => {
      n.type = "highpass";
      n.frequency.value = 42;
    });
    gain.connect(floor).connect(pan).connect(this.cabin);

    const rumble = node(c.createOscillator(), (n) => {
      n.type = "triangle";
      n.frequency.value = 38;
      n.start();
    });
    rumble.connect(node(c.createGain(), (n) => (n.gain.value = 0.26))).connect(gain);

    const growl = node(c.createOscillator(), (n) => {
      n.type = "sawtooth";
      n.frequency.value = 58;
      n.start();
    });
    const growlFilter = node(c.createBiquadFilter(), (n) => {
      n.type = "lowpass";
      n.frequency.value = 240;
      n.Q.value = 4;
    });
    const drive = c.createWaveShaper();
    drive.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh(((i - 128) / 128) * 3));
    growl.connect(growlFilter).connect(drive).connect(node(c.createGain(), (n) => (n.gain.value = 0.11))).connect(gain);

    // Tiếng rít tua-bin: hai sóng lệch nhau vài hertz nên có độ rung kim loại.
    const whineGain = node(c.createGain(), (n) => (n.gain.value = 0));
    const whine = node(c.createOscillator(), (n) => {
      n.type = "sine";
      n.start();
    });
    const whine2 = node(c.createOscillator(), (n) => {
      n.type = "triangle";
      n.start();
    });
    whine.connect(whineGain);
    whine2.connect(node(c.createGain(), (n) => (n.gain.value = 0.35))).connect(whineGain);
    whineGain.connect(gain);

    const jet = node(c.createBiquadFilter(), (n) => {
      n.type = "bandpass";
      n.Q.value = 0.55;
    });
    const jetGain = node(c.createGain(), (n) => (n.gain.value = 0));
    this.loop(this.brown).connect(jet).connect(jetGain).connect(gain);

    const burn = node(c.createBiquadFilter(), (n) => {
      n.type = "bandpass";
      n.frequency.value = 900;
      n.Q.value = 0.7;
    });
    const burnGain = node(c.createGain(), (n) => (n.gain.value = 0));
    // Lửa đốt sau có nhịp lập bập: nhiễu chậm điều khiển âm lượng của nhiễu nhanh.
    const flutter = node(c.createGain(), (n) => (n.gain.value = 0.7));
    const flutterDepth = node(c.createGain(), (n) => (n.gain.value = 1.6));
    this.loop(this.brown, 0.13).connect(flutterDepth).connect(flutter.gain);
    this.loop(this.noise, 0.8).connect(burn).connect(flutter).connect(burnGain).connect(gain);

    const wind = node(c.createBiquadFilter(), (n) => {
      n.type = "bandpass";
      n.Q.value = 0.9;
    });
    const windGain = node(c.createGain(), (n) => (n.gain.value = 0));
    this.loop(this.noise, 0.62).connect(wind).connect(windGain).connect(this.cabin);

    const scrape = node(c.createBiquadFilter(), (n) => {
      n.type = "bandpass";
      n.frequency.value = 2300;
      n.Q.value = 3.5;
    });
    const scrapeGain = node(c.createGain(), (n) => (n.gain.value = 0));
    this.loop(this.noise, 0.5).connect(scrape).connect(scrapeGain).connect(this.cabin);

    // Tiếng khí xé qua tấm phanh, chỉ nghe ở bên cánh đang phanh.
    const brake = node(c.createBiquadFilter(), (n) => {
      n.type = "bandpass";
      n.frequency.value = 1500;
      n.Q.value = 1.3;
    });
    const brakeGain = node(c.createGain(), (n) => (n.gain.value = 0));
    const brakePan = c.createStereoPanner();
    this.loop(this.noise, 0.72).connect(brake).connect(brakeGain).connect(brakePan).connect(this.cabin);

    return { brake, brakeGain, brakePan, gain, rumble, growl, growlFilter, whine, whine2, whineGain, jet, jetGain, burn, burnGain, wind, windGain, pan, scrapeGain };
  }

  /** Gọi mỗi khung hình để tiếng động cơ và gió bám theo chuyến bay. */
  fly(f             )       {
    const e = this.engine;
    const t = this.context.currentTime;
    const set = (p            , v        , slow = 0.06)       => {
      p.setTargetAtTime(v, t, slow);
    };
    const pace = clamp(f.pace, 0, 1.6);
    set(e.gain.gain, f.active ? 0.62 : 0, f.active ? 0.12 : 0.3);
    set(e.rumble.frequency, 34 + pace * 17 + (f.boosting ? 9 : 0));
    set(e.growl.frequency, 48 + pace * 46 + f.thrust * 14);
    set(e.growlFilter.frequency, 150 + pace * 420 + (f.boosting ? 520 : 0));
    const whine = 420 + pace * 1250 + (f.boosting ? 380 : 0) + Math.abs(f.steer) * 70;
    set(e.whine.frequency, whine, 0.1);
    set(e.whine2.frequency, whine * 1.503 + 7, 0.1);
    set(e.whineGain.gain, 0.012 + pace * 0.024);
    set(e.jet.frequency, 130 + pace * 420 + (f.boosting ? 260 : 0));
    set(e.jetGain.gain, 0.1 + f.thrust * 0.62);
    set(e.burn.frequency, f.boosting ? 1250 : 700, 0.15);
    set(e.burnGain.gain, f.boosting ? 0.5 : lerp(0.06, 0.02, Math.abs(f.airbrake)), f.boosting ? 0.05 : 0.2);
    const brake = Math.abs(f.airbrake) * saturate(pace);
    set(e.brakeGain.gain, f.active ? brake * 0.42 : 0, 0.05);
    set(e.brake.frequency, 1100 + 900 * brake, 0.12);
    set(e.brakePan.pan, clamp(f.airbrake * 0.85, -0.85, 0.85), 0.04);
    // Dựng cánh thì gió rít cao và sắc hơn vì thân tàu cắt ngang luồng khí.
    set(e.wind.frequency, 380 + pace * pace * 1500 + f.knife * 1300);
    set(e.windGain.gain, f.active ? (0.05 * pace + 0.2 * pace ** 3) * (1 + f.knife * 0.5) : 0, 0.1);
    set(e.pan.pan, clamp(f.steer * 0.32, -0.4, 0.4), 0.12);
    set(e.scrapeGain.gain, f.scraping && f.active ? 0.5 : 0, 0.03);
    set(this.wet.gain, f.tunnel ? 0.55 : 0.05, 0.12);
    if (f.scraping && f.active && t - this.lastScrape > 0.13) {
      this.lastScrape = t;
      this.clang(0.12, 900 + Math.random() * 900);
    }
    if (f.boosting && !this.wasBoosting && f.active) this.boostStart();
    if (!f.boosting && this.wasBoosting && f.active) this.boostEnd();
    this.wasBoosting = f.boosting;
    if (f.active && f.hull < 0.28 && t > this.alarmAt) {
      this.alarmAt = t + 0.62;
      this.tone(880, 0.09, 0.09, "square", 880);
      this.tone(660, 0.09, 0.09, "square", 660, 0.13);
    }
    this.music.steer({ zone: f.zone, intensity: saturate(0.35 + pace * 0.35 + (f.boosting ? 0.3 : 0) + f.progress * 0.15), muffled: !f.active });
  }

  // ---------------------------------------------------------------- Tiếng rời

          tone(from        , length        , volume        , type                , to = from, delay = 0, bus            = this.effects)       {
    const c = this.context;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + length);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(volume, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0004, t + length);
    o.connect(g).connect(bus);
    o.start(t);
    o.stop(t + length + 0.02);
  }

          burst(options                                                                                                                                                            )       {
    const c = this.context;
    const t = c.currentTime + (options.delay ?? 0);
    const source = c.createBufferSource();
    source.buffer = this.noise;
    source.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = options.type ?? "bandpass";
    filter.Q.value = options.q ?? 1;
    filter.frequency.setValueAtTime(options.from, t);
    filter.frequency.exponentialRampToValueAtTime(options.to, t + options.length);
    const g = c.createGain();
    const attack = options.attack ?? 0.01;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(options.volume, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0004, t + options.length);
    const pan = c.createStereoPanner();
    const [a, b] = options.pan ?? [0, 0];
    pan.pan.setValueAtTime(a, t);
    pan.pan.linearRampToValueAtTime(b, t + options.length);
    source.connect(filter).connect(g).connect(pan).connect(this.effects);
    source.start(t, Math.random() * 1.5);
    source.stop(t + options.length + 0.02);
  }

          clang(volume        , pitch        )       {
    for (const [ratio, level] of [[1, 1], [1.47, 0.6], [2.09, 0.45], [2.83, 0.3]]) this.tone(pitch * ratio, 0.16 + Math.random() * 0.12, volume * level, "triangle", pitch * ratio * 0.94);
  }

          boostStart()       {
    this.burst({ from: 260, to: 2600, length: 0.62, volume: 0.75, q: 0.8, attack: 0.04 });
    this.tone(92, 0.5, 0.7, "sine", 36);
    this.tone(280, 0.5, 0.1, "sawtooth", 1500);
  }

          boostEnd()       {
    this.burst({ from: 1900, to: 240, length: 0.5, volume: 0.3, q: 0.9 });
  }

  /** Tiếng vật thể vụt qua bên cạnh; pan chạy từ trước ra sau tai. */
  whoosh(size        , side        , pace        )       {
    const long = clamp(0.34 / Math.max(pace, 0.4), 0.18, 0.6);
    this.burst({ from: 1500 * pace + 300, to: 210, length: long + 0.12, volume: 0.42 * size * saturate(pace), q: 1.1, attack: 0.035, pan: [side * 0.25, side * 0.95] });
    this.tone(150 + 60 * size, long, 0.2 * size * saturate(pace), "sine", 52);
  }

  nearMiss(side        )       {
    this.burst({ from: 3600, to: 420, length: 0.36, volume: 0.65, q: 1.6, attack: 0.02, pan: [side * 0.4, side] });
    this.tone(1320, 0.12, 0.09, "sine", 1760, 0.05);
    this.tone(1980, 0.2, 0.08, "sine", 2637, 0.12);
  }

  /** Tiếng tàu lật cánh, chạy từ bên này sang bên kia. */
  flip(side        )       {
    this.burst({ from: 520, to: 3400, length: 0.26, volume: 0.34, q: 1.5, attack: 0.05, pan: [-side * 0.5, side * 0.7] });
    this.tone(210, 0.2, 0.16, "triangle", 420);
  }

  /** Nhịp đếm trước một động tác khi luyện tập, và tiếng báo đúng lúc phải ra tay. Bên phải nghe cao hơn bên trái. */
  cue(now         , side        )       {
    const pitch = side > 0 ? 988 : 659;
    if (now) this.tone(pitch, 0.22, 0.2, "square", pitch);
    else this.tone(pitch, 0.06, 0.09, "sine", pitch);
  }

  /** Kết quả của một động tác: hai nốt đi lên là đạt, một nốt trầm là chưa đạt. */
  verdict(passed         )       {
    if (passed) [1319, 1976].forEach((f, i) => this.tone(f, 0.16, 0.09, "triangle", f, i * 0.07));
    else this.tone(196, 0.3, 0.2, "sawtooth", 130);
  }

  slotLock()       {
    this.tone(1175, 0.07, 0.13, "square", 1175);
    this.tone(1760, 0.12, 0.13, "square", 1760, 0.08);
  }

  /** Vút qua khe: hai vách dội gió về hai tai rồi mở ra thành hợp âm. */
  thread()       {
    for (const side of [-1, 1]) this.burst({ from: 4200, to: 300, length: 0.5, volume: 0.6, q: 1.2, attack: 0.012, pan: [side, side * 0.3], delay: side > 0 ? 0.03 : 0 });
    this.tone(64, 0.5, 0.6, "sine", 38);
    [784, 1175, 1568, 2349].forEach((f, i) => this.tone(f, 0.5, 0.1, "triangle", f, 0.06 + i * 0.05));
  }

  slingshot(power        )       {
    this.burst({ from: 180, to: 4800, length: 0.5, volume: 0.5 + 0.4 * power, q: 0.9, attack: 0.03 });
    this.tone(330, 0.36, 0.2, "sawtooth", 1320);
    this.tone(80, 0.45, 0.6, "sine", 34);
  }

  ring()       {
    [659, 988, 1319, 1976].forEach((f, i) => this.tone(f, 0.42, 0.12, "triangle", f, i * 0.045));
    this.burst({ from: 700, to: 6500, length: 0.45, volume: 0.3, q: 1.4, attack: 0.06 });
    this.tone(70, 0.4, 0.5, "sine", 44);
  }

  hit()       {
    this.burst({ from: 2400, to: 130, length: 0.5, volume: 1.1, q: 0.5, attack: 0.003, type: "lowpass" });
    this.tone(120, 0.42, 1, "sine", 32);
    this.clang(0.24, 420);
  }

  explosion()       {
    this.burst({ from: 4200, to: 60, length: 1.9, volume: 1.4, q: 0.3, attack: 0.004, type: "lowpass" });
    this.burst({ from: 900, to: 90, length: 1.2, volume: 0.7, q: 0.6, delay: 0.12 });
    this.tone(95, 1.1, 1.2, "sine", 22);
  }

  count(final         )       {
    this.tone(final ? 1047 : 523, final ? 0.7 : 0.2, 0.26, "square", final ? 1047 : 523);
    this.tone(final ? 1568 : 262, final ? 0.7 : 0.2, 0.18, "triangle");
    if (final) this.boostStart();
  }

  zone()       {
    this.tone(196, 1.1, 0.2, "sawtooth", 196);
    this.tone(294, 1.1, 0.14, "sawtooth", 294, 0.05);
    this.burst({ from: 300, to: 3800, length: 0.9, volume: 0.25, q: 0.7, attack: 0.5 });
  }

  overtake(gained         )       {
    this.tone(gained ? 784 : 392, 0.12, 0.12, "triangle");
    this.tone(gained ? 1175 : 294, 0.2, 0.12, "triangle", undefined, 0.09);
  }

  finish()       {
    [523, 659, 784, 1047, 1319].forEach((f, i) => {
      this.tone(f, 1.2, 0.16, "sawtooth", f, i * 0.11);
      this.tone(f / 2, 1.2, 0.14, "triangle", f / 2, i * 0.11);
    });
  }

  hover()       {
    this.tone(1400, 0.04, 0.05, "sine", 1700);
  }

  press()       {
    this.tone(520, 0.1, 0.14, "triangle", 1040);
    this.burst({ from: 1200, to: 4200, length: 0.14, volume: 0.1, q: 2 });
  }

  lock(progress        )       {
    this.tone(500 + progress * 700, 0.05, 0.05, "sine");
  }
}

function makeNoise(c                  , seconds        , brown         )              {
  const buffer = c.createBuffer(1, Math.floor(c.sampleRate * seconds), c.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    last = (last + 0.02 * white) / 1.02;
    data[i] = brown ? last * 3.5 : white;
  }
  // Nối mềm điểm cuối với điểm đầu để vòng lặp không có tiếng lách tách.
  const blend = Math.floor(c.sampleRate * 0.05);
  for (let i = 0; i < blend; i++) {
    const k = i / blend;
    data[data.length - blend + i] = data[data.length - blend + i] * (1 - k) + data[i] * k;
  }
  return buffer;
}

function makeImpulse(c                  , seconds        )              {
  const length = Math.floor(c.sampleRate * seconds);
  const buffer = c.createBuffer(2, length, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    let low = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const white = (Math.random() * 2 - 1) * (1 - t) ** 3.2;
      // Âm vang tối dần theo thời gian như trong ống bê tông dài.
      low += (white - low) * (0.75 - 0.6 * t);
      data[i] = low;
    }
    for (const [delay, level] of [[0.013, 0.7], [0.029, 0.55], [0.047, 0.4], [0.071, 0.3]]) data[Math.floor((delay + ch * 0.004) * c.sampleRate)] += level;
  }
  return buffer;
}
