// Luật đua: đồng hồ, đối thủ, thứ hạng, huy chương và kỷ lục.
import { clamp, damp, lerp } from "@/engine/math.js";
import { createRandom } from "@/engine/noise.js";
import {                    KMH, NEUTRAL, Ship,                } from "@/game/ship.js";
                                                
import { START_S,             TRACK_LENGTH, ZONES, zoneIndexAt } from "@/world/track.js";

                                                 
                                                                     

export const MEDAL_TIMES                        = { gold: 86, silver: 94, bronze: 105 };
export const MEDAL_NAMES                        = { gold: "VÀNG", silver: "BẠC", bronze: "ĐỒNG" };
export const COUNTDOWN_SECONDS = 3;
const FIXED_STEP = 1 / 120;

                        
               
            
            
            
                
               
                     
                    
                 
 

                            
                     
                
               
                                
                  
                     
                   
 

                                                                                                                                                                                                      

const RIVAL_NAMES = ["KESTREL", "VANTA", "ORIOLE", "MISTRAL", "TALON"];
const RIVAL_FINISH = [85, 89, 93, 98, 104];

export class Race {
           ship = new Ship();
           rivals         ;
           stats            = { nearMisses: 0, rings: 0, hits: 0, threads: 0, slingshots: 0, topSpeed: 0 };
  phase            = "grid";
  time = 0;
  countdown = COUNTDOWN_SECONDS;
  position = 1;
  zone = 0;
           track       ;
           course        ;
          leftover = 0;
          clock = 0;

  /** Khi luyện tập thì không có đối thủ. */
  constructor(track       , course        , options                      = { rivals: true }) {
    this.track = track;
    this.course = course;
    const random = createRandom(55);
    this.rivals = (options.rivals ? RIVAL_NAMES : []).map((name, i) => ({
      name,
      s: START_S + 14 + i * 11,
      u: (i % 2 === 0 ? -1 : 1) * (9 + random() * 7),
      h: 4 + random() * 2,
      speed: 0,
      bank: 0,
      finishedAt: 0,
      boosting: false,
      livery: 0.17 + i * 0.19,
    }));
    this.position = this.rivals.length + 1;
  }

  startCountdown()       {
    this.phase = "countdown";
    this.countdown = COUNTDOWN_SECONDS;
  }

  /** Tiến mô phỏng với bước thời gian cố định để kết quả không phụ thuộc tốc độ khung hình. */
  update(input              , dt        )              {
    const events              = [];
    this.leftover = Math.min(this.leftover + dt, 0.1);
    while (this.leftover >= FIXED_STEP) {
      this.leftover -= FIXED_STEP;
      this.tick(input, FIXED_STEP, events);
    }
    return events;
  }

  /** Phần thời gian chưa mô phỏng, dùng để vẽ mượt giữa hai bước. */
  get remainder()         {
    return this.leftover;
  }

  medal()               {
    if (this.time <= MEDAL_TIMES.gold) return "gold";
    if (this.time <= MEDAL_TIMES.silver) return "silver";
    if (this.time <= MEDAL_TIMES.bronze) return "bronze";
    return null;
  }

  /** Huy chương tốt nhất còn trong tầm với và độ lệch so với nhịp của huy chương đó. */
  pace()                                  {
    const progress = clamp((this.ship.s - START_S) / (TRACK_LENGTH - START_S), 0, 1);
    const order          = ["gold", "silver", "bronze"];
    for (const medal of order) {
      const delta = this.time - paceTime(progress, MEDAL_TIMES[medal]);
      if (delta < 2.5 || medal === "bronze") return { medal, delta };
    }
    return { medal: "bronze", delta: 0 };
  }

          tick(input              , dt        , events             )       {
    this.clock += dt;
    if (this.phase === "countdown") {
      const before = Math.ceil(this.countdown);
      this.countdown -= dt;
      const after = Math.ceil(this.countdown);
      if (this.countdown <= 0) {
        this.phase = "racing";
        this.ship.engineOn = true;
        events.push({ type: "go" });
      } else if (after !== before) events.push({ type: "count", left: after });
    }

    const racing = this.phase === "racing";
    if (racing) this.time += dt;
    const control               = this.phase === "finished" ? { ...NEUTRAL, assist: 1 } : input;
    for (const event of this.ship.step(control, this.track, this.course, dt)) {
      if (event.type === "nearMiss") this.stats.nearMisses += 1;
      if (event.type === "ring") this.stats.rings += 1;
      if (event.type === "hit") this.stats.hits += 1;
      if (event.type === "thread") this.stats.threads += 1;
      if (event.type === "slingshot") this.stats.slingshots += 1;
      events.push(event);
    }
    this.stats.topSpeed = Math.max(this.stats.topSpeed, this.ship.speed * KMH);
    if (racing) this.moveRivals(dt);
    else if (this.phase === "finished") this.moveRivals(dt);

    const zone = zoneIndexAt(this.ship.s);
    if (zone !== this.zone) {
      this.zone = zone;
      if (racing) events.push({ type: "zone", index: zone });
    }
    if (racing) {
      this.updatePosition(events);
      if (this.ship.s >= TRACK_LENGTH) {
        this.phase = "finished";
        // Tắt động cơ để tàu lướt chậm dần rồi dừng lại sau vạch đích.
        this.ship.engineOn = false;
        events.push({ type: "finish" });
      }
    }
  }

          moveRivals(dt        )       {
    this.rivals.forEach((r, i) => {
      if (r.s > TRACK_LENGTH + 1200) return;
      const progress = clamp((r.s - START_S) / (TRACK_LENGTH - START_S), 0, 1);
      const expected = paceTime(progress, RIVAL_FINISH[i]);
      const behindPlan = clamp((this.time - expected) * 0.05, -0.12, 0.12);
      const wave = Math.sin(this.clock * 0.37 + i * 2.1);
      // Đối thủ chờ hoặc bám người chơi một chút để cuộc đua luôn có đối đầu.
      const rubber = clamp((this.ship.s - r.s) / 2600, -0.05, 0.05);
      const planned = ((TRACK_LENGTH - START_S) / (RIVAL_FINISH[i] - 1.6)) * (1 + behindPlan + rubber + wave * 0.03);
      r.speed = damp(r.speed, planned, 1.05, dt);
      r.boosting = wave > 0.35;
      r.s += r.speed * dt;
      if (r.s >= TRACK_LENGTH && r.finishedAt === 0) r.finishedAt = this.time;

      const lane = this.track.at(this.track.freeLane, r.s + r.speed * 0.25);
      const spread = Math.sin(this.clock * 0.6 + i * 1.7) * 2.6;
      let wanted = lane + spread;
      // Giữ khoảng cách với tàu người chơi để không xuyên vào nhau.
      const apart = r.u - this.ship.u;
      if (Math.abs(r.s - this.ship.s) < 16 && Math.abs(apart) < 9) wanted = this.ship.u + (apart >= 0 ? 9.5 : -9.5);
      const width = this.track.at(this.track.halfWidth, r.s) - 5;
      const before = r.u;
      r.u = damp(r.u, clamp(wanted, -width, width), 2.6, dt);
      r.bank = damp(r.bank, clamp((r.u - before) / dt / 45, -1, 1), 6, dt);
      const height = this.track.at(this.course.freeHeight, r.s + r.speed * 0.2) + Math.sin(this.clock * 0.9 + i) * 0.9;
      r.h = damp(r.h, height, 3.5, dt);
    });
  }

          updatePosition(events             )       {
    const ahead = this.rivals.filter((r) => r.s > this.ship.s).length + 1;
    if (ahead !== this.position) {
      if (this.time > 2) events.push({ type: "overtake", position: ahead, gained: ahead < this.position });
      this.position = ahead;
    }
  }
}

/** Thời điểm lý tưởng tới một mốc quãng đường, có tính đoạn tăng tốc ban đầu. */
export function paceTime(progress        , total        )         {
  const launch = 1.6;
  return lerp(0, total - launch, progress) + launch * (1 - Math.exp(-progress * 60));
}

export function formatTime(seconds        )         {
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  const rest = total - minutes * 60;
  return `${String(minutes).padStart(2, "0")}:${rest.toFixed(2).padStart(5, "0")}`;
}

export function zoneName(index        )         {
  return ZONES[index]?.name ?? "";
}
