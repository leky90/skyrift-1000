// Bố trí chướng ngại vật và vòng tăng lực dọc đường đua.
import { clamp, lerp, smoothstep } from "@/engine/math.js";
import { createRandom } from "@/engine/noise.js";
import { SLOT_SITES, STEP, TRACK_LENGTH,             TUNNEL, ZIGZAGS, ZONES, zoneIndexAt,            } from "@/world/track.js";

                          
                                                                                                                            
                                 

/** Khe hẹp giữa hai vách. Bay ngang thì không lọt, dựng cánh thì lọt. */
                       
            
                
                                        
            
                
                                           
               
 

                           
                     
            
            
            
                                                                               
                
                
                
                 
               
                                                        
              
 

                            
            
            
            
 

export const SHIP_HALF_WIDTH = 3;
export const SHIP_HALF_HEIGHT = 0.8;
export const RING_RADIUS = 7.5;
const CRUISE_HEIGHT = 5;
/** Khoảng cách từ tâm lối rộng tới vách ngăn khe; tàu lệch 8 m khỏi tâm vẫn chưa chạm vách. */
const BYPASS_HALF = 11;
const SLOT_SEGMENT = 16;

/** Nửa bề ngang và nửa bề cao của thân tàu khi nghiêng cánh một góc roll. */
export function shipExtent(roll        )                                   {
  const c = Math.abs(Math.cos(roll));
  const s = Math.abs(Math.sin(roll));
  return { halfU: SHIP_HALF_WIDTH * c + SHIP_HALF_HEIGHT * s, halfH: SHIP_HALF_WIDTH * s + SHIP_HALF_HEIGHT * c };
}

                   
                     
                 
 

const PATTERNS                           = {
  canyon: [{ kind: "spire", weight: 4 }, { kind: "boulder", weight: 4 }, { kind: "floater", weight: 2 }],
  jungle: [{ kind: "trunk", weight: 5 }, { kind: "log", weight: 2 }, { kind: "boulder", weight: 1 }],
  tunnel: [{ kind: "panel", weight: 1 }],
  dusk: [{ kind: "tank", weight: 3 }, { kind: "mast", weight: 4 }, { kind: "boulder", weight: 1 }],
  rift: [{ kind: "spire", weight: 3 }, { kind: "crystal", weight: 4 }, { kind: "floater", weight: 2 }],
};

/** Thanh chắn trong hầm được đặt xen kẽ giữa các khe: lách khe, vượt lên, lách khe, chui xuống. */
const BARRIERS                                                   = [
  { s: 14760, kind: "lowBarrier" }, { s: 15800, kind: "highBarrier" }, { s: 16860, kind: "lowBarrier" },
];

export class Course {
           obstacles             = [];
           rings              = [];
           slots         = [];
  /** Đường bay của tay lái giỏi: giống đường thoáng nhưng rẽ vào các khe hẹp. */
           fastLane              ;
  /** Độ cao an toàn đi kèm đường bay thoáng. */
           freeHeight              ;
                   track       ;

  constructor(track       ) {
    this.track = track;
    this.freeHeight = new Float32Array(track.count).fill(CRUISE_HEIGHT);
    this.fastLane = track.freeLane.slice();
    this.placeSlots();
    this.placeObstacles();
    this.smoothFreeHeight();
    this.placeRings();
  }

  /** Khoảng trống giữa thân tàu và vật cản khi tàu ở vị trí (u, h) và nghiêng góc roll. Số không dương nghĩa là va chạm. */
  static gap(o          , u        , h        , roll = 0)         {
    const { halfU, halfH } = shipExtent(roll);
    if (o.round) {
      const du = Math.max(Math.abs(u - o.u) - halfU, 0);
      const dh = Math.max(Math.abs(h - o.h) - halfH, 0);
      return Math.hypot(du, dh) - o.halfU;
    }
    const du = Math.max(Math.abs(u - o.u) - o.halfU - halfU, 0);
    const dh = Math.max(Math.abs(h - o.h) - o.halfH - halfH, 0);
    return Math.hypot(du, dh);
  }

  /** Khe gần nhất mà đuôi khe vẫn còn ở phía trước. */
  nextSlot(s        )              {
    for (const slot of this.slots) if (slot.s + slot.halfS > s) return slot;
    return null;
  }

  /** Chỉ số của vật đầu tiên có mép sau nằm ngoài s. Danh sách đã sắp theo s. */
  firstObstacleFrom(s        )         {
    let lo = 0;
    let hi = this.obstacles.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.obstacles[mid].s < s) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /** Mỗi khe gồm một vách liền với sườn núi, khoảng hở, rồi một vách mỏng ngăn khe với lối rộng. */
          placeSlots()       {
    const random = createRandom(90210);
    for (const site of SLOT_SITES) {
      const biome = ZONES[zoneIndexAt(site.s)].biome;
      const metal = biome === "tunnel" || biome === "dusk";
      const lane = this.lane(site.s);
      const side = Math.abs(lane) < 1.5 ? (random() < 0.5 ? -1 : 1) : -Math.sign(lane);
      const thick = biome === "tunnel" ? 3.4 : metal ? 4.6 : 7;
      const halfU = biome === "tunnel" ? 2.1 : 2.2;
      const slot       = { s: site.s, halfS: site.length / 2, u: lane + side * (BYPASS_HALF + thick + halfU), halfU, lane };
      this.slots.push(slot);

      const inner = slot.u + side * halfU;
      const outer = side * (biome === "tunnel" ? 27 : this.track.at(this.track.halfWidth, site.s) + 7);
      const h = biome === "tunnel" ? 9 : metal ? 15 : 20;
      const halfH = biome === "tunnel" ? 12 : metal ? 17 : 22;
      for (let k = 0; k < site.length / SLOT_SEGMENT; k++) {
        const s = site.s - slot.halfS + SLOT_SEGMENT * (k + 0.5);
        const halfS = metal ? 1.4 : SLOT_SEGMENT / 2;
        const base = { s, h, halfS, halfH, round: false, slot };
        this.obstacles.push({ ...base, kind: metal ? "bulkhead" : "fin", u: slot.u - side * (halfU + thick / 2), halfU: thick / 2, seed: random() });
        this.obstacles.push({ ...base, kind: metal ? "bulkhead" : "cliff", u: (inner + outer) / 2, halfU: Math.abs(outer - inner) / 2, seed: random() });
      }

      // Đường tắt rời đường thoáng trước khe hơn một giây rồi nhập lại sau khe.
      const from = site.s - slot.halfS;
      const to = site.s + slot.halfS;
      for (let i = Math.floor((from - 380) / STEP); i <= (to + 260) / STEP; i++) {
        const s = i * STEP;
        const weight = smoothstep(from - 360, from - 110, s) * (1 - smoothstep(to + 25, to + 250, s));
        this.fastLane[i] = lerp(this.fastLane[i], slot.u, weight);
      }
    }
  }

  /** Vùng quanh khe và trong đoạn zic zắc không đặt thêm vật cản, để người chơi tập trung vào thử thách chính. */
          reserved(s        )          {
    return this.slots.some((x) => s > x.s - x.halfS - 330 && s < x.s + x.halfS + 280) || ZIGZAGS.some((z) => s > z.start - 60 && s < z.end + 90) || BARRIERS.some((b) => Math.abs(s - b.s) < 110);
  }

          placeObstacles()       {
    const random = createRandom(4417);
    for (const barrier of BARRIERS) this.place(barrier.kind, barrier.s, 1, random);
    let s = 1150;
    while (s < TRACK_LENGTH - 500) {
      const biome = ZONES[zoneIndexAt(s)].biome;
      const nearPortal = Math.abs(s - TUNNEL.start) < 260 || Math.abs(s - TUNNEL.end) < 300;
      const progress = s / TRACK_LENGTH;
      if (!nearPortal && !this.reserved(s) && !this.reserved(s + 60)) {
        const kind = pick(PATTERNS[biome], random());
        this.place(kind, s, random() < 0.5 ? -1 : 1, random);
        // Càng về cuối càng hay gặp cặp chướng ngại vật kẹp hai bên.
        const pairs = kind !== "lowBarrier" && kind !== "highBarrier" && kind !== "log";
        if (pairs && random() < 0.2 + progress * 0.35) {
          const last = this.obstacles.at(-1) ;
          this.place(pick(PATTERNS[biome].slice(0, 1), 0), s + 26 + random() * 40, last.u > this.lane(s) ? -1 : 1, random);
        }
      }
      s += lerp(340, 205, progress) * (0.8 + random() * 0.45);
    }
    this.obstacles.sort((a, b) => a.s - b.s);
  }

          lane(s        )         {
    return this.track.at(this.track.freeLane, s);
  }

          place(kind              , s        , side        , random              )       {
    const width = this.track.at(this.track.halfWidth, s);
    const seed = random();
    const beside = (radius        , slack        )         => {
      const reach = radius + SHIP_HALF_WIDTH + 4.8 + random() * slack;
      const u = this.lane(s) + side * reach;
      // Nếu phía này hết chỗ thì chuyển sang phía kia của đường thoáng.
      return Math.abs(u) + radius * 0.4 > width ? this.lane(s) - side * reach : u;
    };
    const push = (u        , h        , halfS        , halfU        , halfH        , round         )       => {
      this.obstacles.push({ kind, s, u, h, halfS, halfU, halfH, round, seed });
    };
    switch (kind) {
      case "spire": {
        const r = 3.6 + random() * 2.6;
        push(beside(r, 7), 20, r, r, 22, false);
        break;
      }
      case "crystal": {
        const r = 2.6 + random() * 1.8;
        push(beside(r, 7), 9, r, r, 11, false);
        break;
      }
      case "boulder": {
        const r = 4 + random() * 3;
        push(beside(r, 7), r * 0.45, r, r, r, true);
        break;
      }
      case "floater": {
        const r = 3.6 + random() * 2.4;
        push(beside(r, 4), 9 + random() * 6, r, r, r, true);
        break;
      }
      case "trunk": {
        const r = 2.4 + random() * 1.5;
        push(beside(r, 7), 20, r, r, 24, false);
        break;
      }
      case "tank": {
        const r = 5.5 + random() * 2;
        push(beside(r, 6), r * 0.8, 9, r, r, true);
        break;
      }
      case "mast":
        push(beside(1.6, 7), 16, 1.6, 1.6, 18, false);
        break;
      case "log":
        push(0, 13.5, 2, width + 6, 1.9, false);
        break;
      case "panel": {
        const edge = this.lane(s) + side * (SHIP_HALF_WIDTH + 6.5 + random() * 3);
        const outer = side * (width + 4);
        push((edge + outer) / 2, 9, 1.2, Math.abs(outer - edge) / 2, 12, false);
        break;
      }
      case "lowBarrier":
        push(0, 2.6, 1.2, width + 4, 3.4, false);
        this.setFreeHeight(s, 11);
        break;
      case "highBarrier":
        push(0, 14.5, 1.2, width + 4, 6, false);
        this.setFreeHeight(s, 4.2);
        break;
    }
  }

          setFreeHeight(s        , height        )       {
    const from = Math.floor((s - 150) / STEP);
    const to = Math.ceil((s + 40) / STEP);
    for (let i = from; i <= to; i++) this.freeHeight[i] = height;
  }

  /** Làm mềm độ cao để tàu tự lái và vòng tăng lực đổi độ cao từ từ. */
          smoothFreeHeight()       {
    const reach = 18;
    const source = this.freeHeight.slice();
    let sum = 0;
    const count = source.length;
    const at = (i        )         => source[clamp(i, 0, count - 1)];
    for (let i = -reach; i <= reach; i++) sum += at(i);
    for (let i = 0; i < count; i++) {
      this.freeHeight[i] = sum / (reach * 2 + 1);
      sum += at(i + reach + 1) - at(i - reach);
    }
  }

          placeRings()       {
    const random = createRandom(771);
    for (let s = 620; s < TRACK_LENGTH - 350; s += 560 + random() * 260) {
      if (Math.abs(s - TUNNEL.start) < 90 || Math.abs(s - TUNNEL.end) < 90) continue;
      if (this.slots.some((x) => s > x.s - x.halfS - 260 && s < x.s + x.halfS + 60)) continue;
      const blocked = this.obstacles.some((o) => Math.abs(o.s - s) < 45);
      const at = blocked ? s + 70 : s;
      const base = this.track.at(this.freeHeight, at);
      const lift = zoneIndexAt(at) === 2 ? 0 : random() * 6 * smoothstep(800, 3000, at);
      this.rings.push({ s: at, u: this.lane(at), h: base + 1 + lift });
    }
  }
}

function pick(patterns           , roll        )               {
  let left = roll * patterns.reduce((sum, p) => sum + p.weight, 0);
  for (const p of patterns) {
    left -= p.weight;
    if (left <= 0) return p.kind;
  }
  return patterns[0].kind;
}
