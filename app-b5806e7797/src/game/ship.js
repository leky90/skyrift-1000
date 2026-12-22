// Vật lý của phi thuyền trong toạ độ đường đua. Không phụ thuộc trình duyệt nên kiểm thử được bằng Node.
import { clamp, damp, lerp, saturate, smoothstep } from "@/engine/math.js";
import { Course, RING_RADIUS, shipExtent,                          } from "@/world/course.js";
import { START_S,            } from "@/world/track.js";

                               
                                                       
                
                                               
               
                                                                                                 
                
                 
                                                                                   
                   
                                                         
                 
                                                                     
                     
 

export const NEUTRAL               = { steer: 0, lift: 0, knife: 0, boost: false, airbrake: 0, assist: 0 };

                       
                                                       
                                    
                                                         
                                   
                                
                                  
                                        
                         
                        

export const KMH = 3.6;
export const CRUISE_SPEED = 905 / KMH;
export const BOOST_SPEED = 1150 / KMH;
/** Phanh lệch chỉ ghì tàu xuống mức này, đủ để ôm cua mà không mất nhịp đua. */
export const AIRBRAKE_SPEED = 785 / KMH;
export const MIN_HEIGHT = 2.1;
const KNIFE_MIN_HEIGHT = 4.9;
/** Chỉ khoá vào khe khi còn cách miệng khe chừng này giây và lệch ngang không quá chừng này mét. */
export const LOCK_SECONDS = 1.1;
export const LOCK_REACH = 9.5;
const NEAR_MISS_GAP = 4.6;
const RESPAWN_TIME = 1.9;
const THREAD_ENERGY = 0.3;
const THREAD_SURGE = 30;
/** Phải ôm cua ít nhất chừng này (0 tới 1) thì cú bật cua mới có tác dụng. */
export const SLING_MIN = 0.4;
const SLING_SURGE = 30;

export class Ship {
  s = START_S;
  u = 0;
  h = 5;
  speed = 0;
  sideSpeed = 0;
  climbSpeed = 0;
  /** Góc nghiêng cánh, dương là đổ sang phải. Dùng cho cả hình vẽ lẫn vùng va chạm. */
  roll = 0;
  hull = 1;
  energy = 0.55;
  surge = 0;
  boosting = false;
  /** Lực phanh lệch hiện tại, từ -1 (cánh trái) tới 1 (cánh phải). */
  airbrake = 0;
  /** Lực tích được khi ôm cua bằng phanh lệch, từ 0 tới 1. */
  charge = 0;
  /** Mức nghiêng cánh thuận theo khúc cua, từ 0 tới 1. */
  carving = 0;
  /** Khe mà tàu đang khoá vào. */
  locked              = null;
  /** Thời gian còn lại của trạng thái miễn nhiễm sau va chạm. */
  shield = 0;
  wrecked = 0;
  engineOn = false;
  steer = 0;
                   passing = new Map                                         ();
          nextRing = 0;
          failedSlot              = null;
  /** Sau khi ra khỏi khe, tàu bay thẳng thêm một chút để người chơi kịp đưa tay về. */
          settle = 0;

  step(input              , track       , course        , dt        )              {
    const events              = [];
    if (this.wrecked > 0) {
      this.wrecked -= dt;
      this.speed = damp(this.speed, 0, 3, dt);
      if (this.wrecked <= 0) this.respawn(track, course, events);
      return events;
    }

    const width = track.at(track.halfWidth, this.s);
    const ceiling = track.at(track.ceiling, this.s);
    this.updateSpeed(input, track, dt, events);
    this.updateRoll(input, track, dt);
    this.updateLock(input, course, events);
    this.moveSideways(input, track, course, dt);
    this.moveVertically(input, track, course, ceiling, dt);

    const from = this.s;
    this.s += this.speed * dt;
    this.u += this.sideSpeed * dt;
    this.h = clamp(this.h + this.climbSpeed * dt, this.lowest, ceiling);
    this.shield = Math.max(0, this.shield - dt);
    // Vỏ tàu tự vá chậm khi không va chạm.
    if (this.engineOn && this.shield <= 0) this.hull = Math.min(1, this.hull + 0.009 * dt);

    this.resolveWalls(width, dt, events);
    this.resolveObstacles(from, course, events);
    this.resolveSlot(from, course, events);
    this.resolveRings(from, course, events);
    if (this.hull <= 0) {
      this.hull = 0;
      this.wrecked = RESPAWN_TIME;
      this.boosting = false;
      this.locked = null;
      events.push({ type: "destroyed" });
    }
    return events;
  }

  /** Độ cao thấp nhất để đầu cánh không cắm xuống đất ở góc nghiêng hiện tại. */
  get lowest()         {
    return lerp(MIN_HEIGHT, KNIFE_MIN_HEIGHT, Math.abs(Math.sin(this.roll)));
  }

  /** Tốc độ bị văng ra ngoài khúc cua, tính bằng m/s. Nghiêng cánh vào trong cua thì bám đường hơn. */
  outwardDrift(track       , s = this.s)         {
    const curvature = track.at(track.curvature, s);
    const lean = saturate(Math.sin(this.roll) * Math.sign(curvature));
    return -curvature * this.speed * this.speed * 0.2 * (1 - 0.75 * lean);
  }

          updateSpeed(input              , track       , dt        , events             )       {
    const wasBoosting = this.boosting;
    // Cần ít nhất 8% năng lượng mới bắt đầu tăng lực, để động cơ không chập chờn khi bình gần cạn.
    this.boosting = this.engineOn && input.boost && this.energy > (this.boosting ? 0 : 0.08);
    this.airbrake = damp(this.airbrake, this.engineOn && !input.boost ? clamp(input.airbrake, -1, 1) : 0, 9, dt);
    const braking = Math.abs(this.airbrake);

    const curvature = track.at(track.curvature, this.s);
    const bend = smoothstep(1 / 1500, 1 / 420, Math.abs(curvature));
    this.carving = bend * smoothstep(0.35, 0.95, Math.sin(this.roll) * Math.sign(curvature));
    if (braking > 0.5) {
      // Chỉ tích lực khi thật sự đang ôm cua hoặc dạt ngang, nên phanh trên đường thẳng không có lợi.
      const work = Math.max(bend, saturate(Math.abs(this.sideSpeed) / 55));
      this.charge = Math.min(1, this.charge + (work * dt) / 0.8);
    } else if (!input.boost) this.charge = Math.max(0, this.charge - dt / 0.7);

    if (this.boosting && !wasBoosting) {
      if (this.charge >= SLING_MIN) {
        this.surge = Math.max(this.surge, SLING_SURGE * this.charge);
        events.push({ type: "slingshot", power: this.charge });
      }
      this.charge = 0;
    }

    if (this.boosting) this.energy = Math.max(0, this.energy - 0.17 * dt);
    else if (this.engineOn) this.energy = Math.min(1, this.energy + (0.035 + 0.07 * this.carving + 0.14 * braking * bend) * dt);
    this.surge = damp(this.surge, 0, 0.9, dt);

    const slope = -track.at(track.pitch, this.s) * 110;
    const cruise = lerp(CRUISE_SPEED, AIRBRAKE_SPEED, braking);
    const target = this.engineOn ? (this.boosting ? BOOST_SPEED : cruise) + slope + this.surge : 0;
    const rate = this.speed < target ? (this.boosting ? 1.5 : 0.95) : lerp(0.7, 1.25, braking);
    this.speed = damp(this.speed, target, rate, dt);
  }

          updateRoll(input              , track       , dt        )       {
    const lean = clamp(this.steer * 1.12 + track.at(track.curvature, this.s) * 130, -1.25, 1.25);
    const wanted = input.knife !== 0 ? Math.sign(input.knife) * (Math.PI / 2) : lean;
    this.roll = damp(this.roll, wanted, input.knife !== 0 ? 12 : 8.5, dt);
  }

          updateLock(input              , course        , events             )       {
    const before = this.locked;
    this.locked = null;
    if (input.knife === 0) return;
    const slot = course.nextSlot(this.s);
    if (!slot || slot === this.failedSlot) return;
    const seconds = (slot.s - slot.halfS - this.s) / Math.max(this.speed, 60);
    if (seconds > LOCK_SECONDS) return;
    // Đã khoá thì cho phép lệch thêm một chút trước khi nhả ra.
    if (Math.abs(this.u - slot.u) > LOCK_REACH + (before === slot ? 3 : 0)) return;
    this.locked = slot;
    if (before !== slot) events.push({ type: "lock", slot });
  }

          moveSideways(input              , track       , course        , dt        )       {
    this.settle = Math.max(0, this.settle - dt);
    if (this.locked) {
      // Còn càng ít thời gian thì chỉnh càng nhanh, để luôn vào giữa khe trước khi tới miệng khe.
      const seconds = Math.max(0, (this.locked.s - this.locked.halfS - this.s) / Math.max(this.speed, 60));
      const wanted = clamp((this.locked.u - this.u) / Math.max(0.1, seconds * 0.42), -80, 80);
      this.sideSpeed = damp(this.sideSpeed, wanted, 20, dt);
      this.steer = damp(this.steer, 0, 6, dt);
      this.settle = 0.4;
      return;
    }

    // Trợ lái kéo nhẹ về đường thoáng khi người chơi không bẻ lái mạnh.
    const line = input.shortcut ? course.fastLane : track.freeLane;
    const lookAhead = this.s + this.speed * 0.24;
    const lane = track.at(line, this.s);
    // Tốc độ dạt ngang của chính đường thoáng; cộng trước vào lệnh lái để tàu không bị trễ nhịp.
    const laneSpeed = ((track.at(line, lookAhead + 10) - track.at(line, lookAhead - 10)) / 20) * this.speed;
    const pull = clamp((lane - this.u) / 9 + laneSpeed / 50, -1, 1);
    const handling = input.steer * (this.settle > 0 && input.knife !== 0 ? 0.12 : 1);
    const weight = input.assist >= 1 ? 1 : input.assist * (1 - saturate(Math.abs(input.steer) + Math.abs(input.airbrake) * 0.5) * 0.85);
    this.steer = damp(this.steer, clamp(lerp(handling, handling + pull, weight), -1, 1), 12, dt);

    // Phanh một cánh làm mũi tàu xoay về phía đó: tự nó đã bẻ hướng, và cộng dồn khi rẽ cùng bên.
    const command = clamp(this.steer + this.airbrake * 0.5, -1, 1);
    const together = saturate(this.airbrake * Math.sign(command));
    const edge = input.assist >= 1 ? 0 : smoothstep(1.1, 1.5, Math.abs(this.roll));
    const top = 50 + 28 * together + 14 * edge;
    // Trợ lái cũng tự bù một phần lực văng ở khúc cua.
    const drift = this.outwardDrift(track) * (1 - Math.min(1, input.assist));
    const wanted = command * top * saturate(this.speed / 60) + drift;
    this.sideSpeed = damp(this.sideSpeed, wanted, 6 + 3.5 * together + 3 * edge, dt);
  }

          moveVertically(input              , track       , course        , ceiling        , dt        )       {
    const laneHeight = track.at(course.freeHeight, this.s + this.speed * 0.24);
    const manualHeight = input.lift >= 0 ? lerp(5, ceiling - 2, input.lift) : lerp(5, MIN_HEIGHT, -input.lift);
    // Trợ lái đưa tàu qua các thanh chắn ngang khi người chơi không chủ động đổi độ cao.
    // Phải nâng dư ra, vì cánh đang nghiêng thì đầu cánh thấp hơn thân tàu vài mét.
    const help = Math.min(1, input.assist * 2.2) * (1 - Math.min(1, Math.abs(input.lift) * 1.6));
    const height = input.assist >= 1 ? laneHeight : lerp(manualHeight, laneHeight, help);
    const wantedClimb = clamp((Math.max(height, this.lowest) - this.h) * 4.2, -34, 34);
    this.climbSpeed = damp(this.climbSpeed, wantedClimb, 9, dt);
  }

          resolveWalls(width        , dt        , events             )       {
    // Dựng cánh thì bay sát vách được hơn vì thân tàu hẹp lại.
    const limit = width - 0.2 - shipExtent(this.roll).halfU;
    if (Math.abs(this.u) <= limit) return;
    const side = Math.sign(this.u);
    this.u = side * limit;
    if (this.sideSpeed * side > 0) this.sideSpeed = -side * Math.min(9, Math.abs(this.sideSpeed) * 0.35);
    this.speed *= Math.exp(-0.85 * dt);
    if (this.shield <= 0) this.hull -= 0.1 * dt;
    events.push({ type: "scrape", side });
  }

          resolveObstacles(from        , course        , events             )       {
    for (let i = course.firstObstacleFrom(from - 14); i < course.obstacles.length; i++) {
      const o = course.obstacles[i];
      if (o.s - o.halfS > this.s + 3) break;
      if (o.s + o.halfS < from - 3) {
        this.finishPass(o, events);
        continue;
      }
      const record = this.passing.get(o) ?? { gap: Infinity, hit: false };
      record.gap = Math.min(record.gap, Course.gap(o, this.u, this.h, this.roll));
      this.passing.set(o, record);
      if (record.gap <= 0 && !record.hit) {
        record.hit = true;
        if (o.slot) this.failedSlot = o.slot;
        if (this.shield <= 0) this.crash(o, events);
      }
    }
  }

          finishPass(o          , events             )       {
    const record = this.passing.get(o);
    if (!record) return;
    this.passing.delete(o);
    // Vách khe có phần thưởng riêng nên không tính thêm là lướt sát.
    if (o.slot || record.hit || record.gap > NEAR_MISS_GAP) return;
    this.energy = Math.min(1, this.energy + 0.15);
    events.push({ type: "nearMiss", obstacle: o, gap: record.gap });
  }

          crash(o          , events             )       {
    const damage = 0.16 + 0.14 * smoothstep(120, 320, this.speed);
    this.hull -= damage;
    this.speed *= 0.5;
    this.surge = 0;
    this.shield = 1.3;
    this.locked = null;
    const away = Math.sign(this.u - o.u) || 1;
    // Va vào vách khe thì bị hất sang lối rộng, thay vì kẹt lại trong khe.
    if (o.slot) this.sideSpeed = clamp((o.slot.lane - this.u) * 4.5, -75, 75);
    else if (o.halfU < 14) this.sideSpeed = away * 26;
    else this.climbSpeed = (this.h > o.h ? 1 : -1) * 22;
    events.push({ type: "hit", obstacle: o, damage });
  }

  /** Thưởng khi vừa ra khỏi đuôi khe mà không chạm vách. */
          resolveSlot(from        , course        , events             )       {
    const slot = course.nextSlot(from);
    if (!slot || slot.s + slot.halfS > this.s || slot === this.failedSlot) return;
    if (Math.abs(this.u - slot.u) > slot.halfU) return;
    this.energy = Math.min(1, this.energy + THREAD_ENERGY);
    this.surge = Math.max(this.surge, THREAD_SURGE);
    this.hull = Math.min(1, this.hull + 0.05);
    events.push({ type: "thread", slot });
  }

          resolveRings(from        , course        , events             )       {
    while (this.nextRing < course.rings.length && course.rings[this.nextRing].s <= this.s) {
      const ring = course.rings[this.nextRing];
      if (ring.s > from - 1 && Math.hypot(ring.u - this.u, ring.h - this.h) < RING_RADIUS + 1.5) {
        this.energy = Math.min(1, this.energy + 0.22);
        this.surge = 34;
        this.hull = Math.min(1, this.hull + 0.06);
        events.push({ type: "ring", index: this.nextRing });
      }
      this.nextRing += 1;
    }
  }

          respawn(track       , course        , events             )       {
    this.wrecked = 0;
    this.hull = 0.6;
    this.speed = 90;
    this.u = track.at(track.freeLane, this.s);
    this.h = track.at(course.freeHeight, this.s) + 3;
    this.sideSpeed = 0;
    this.climbSpeed = 0;
    this.roll = 0;
    this.airbrake = 0;
    this.charge = 0;
    this.shield = 2.5;
    this.passing.clear();
    events.push({ type: "respawn" });
  }
}
