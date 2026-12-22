// Rải vật thể dọc đường đua. Kết quả là các mảng dữ liệu nhân bản, sắp theo s để vẽ đúng phần đang nhìn thấy.
import { lerp,           } from "@/engine/math.js";
import { createRandom, noise1 } from "@/engine/noise.js";
                                                
import { PROPS,               } from "@/world/props.js";
import { groundHeight } from "@/world/terrain.js";
import {             TRACK_LENGTH, TUNNEL } from "@/world/track.js";

export const INSTANCE_FLOATS = 16;

                              
                     
                                         
                  
 

/** Vật bắc ngang đường đua; mỗi lần bay qua sẽ phát ra một tiếng gió. */
                         
            
               
 

                          
                                        
                     
 

                     
            
                   
 

const CANYON_TINT       = [0.96, 0.5, 0.27];
const JUNGLE_TINT       = [0.36, 0.4, 0.3];
const DUSK_TINT       = [0.6, 0.35, 0.26];
const RIFT_TINT       = [0.36, 0.23, 0.32];
const WHITE       = [1, 1, 1];

export function scatterProps(track       , course        )          {
  const lists = new Map                       ();
  const whooshes           = [];
  for (const name of Object.keys(PROPS)              ) lists.set(name, []);
  const random = createRandom(2024);
  const between = (a        , b        )         => lerp(a, b, random());
  const either =    (...items     )    => items[Math.floor(random() * items.length)];

  const place = (name          , s        , u        , h        , size               , tint       = WHITE, yaw = 0, pitch = 0, roll = 0)       => {
    const [sx, sy, sz] = typeof size === "number" ? [size, size, size] : size;
    const heading = track.at(track.yaw, s) + yaw;
    const cy = Math.cos(heading);
    const sy0 = Math.sin(heading);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    // Trục mô hình: x sang phải, y lên trên, z về phía sau; lần lượt nghiêng, ngẩng rồi quay theo hướng đường.
    const local         = [
      [cr, sr * cp, sr * sp],
      [-sr, cr * cp, cr * sp],
      [0, -sp, cp],
    ];
    const world = local.map(([x, y, z])       => [cy * x - sy0 * z, y, sy0 * x + cy * z]);
    const [px, py, pz] = track.toWorld(s, u, h);
    lists.get(name) .push({
      s,
      matrix: [
        world[0][0] * sx, world[1][0] * sy, world[2][0] * sz, px,
        world[0][1] * sx, world[1][1] * sy, world[2][1] * sz, py,
        world[0][2] * sx, world[1][2] * sy, world[2][2] * sz, pz,
        tint[0], tint[1], tint[2], s,
      ],
    });
  };
  const width = (s        )         => track.at(track.halfWidth, s);
  const vary = (tint      , amount = 0.18)       => {
    const k = 1 + (random() - 0.5) * 2 * amount;
    return [tint[0] * k, tint[1] * k, tint[2] * k];
  };
  const onGround = (name          , s        , u        , sink        , size               , tint      , tilt = 0)       => {
    place(name, s, u, groundHeight(track, s, u) - sink, size, tint, random() * 6.283, (random() - 0.5) * tilt, (random() - 0.5) * tilt);
  };
  const rubble = (from        , to        , gap        , tint      )       => {
    for (let s = from; s < to; s += gap * between(0.6, 1.4)) {
      for (const side of [-1, 1]) {
        const big = random() < 0.22;
        const size = big ? between(3, 6.5) : between(0.5, 2.2);
        const u = side * (width(s) + (big ? between(size * 0.8 + 1, 13) : between(-1.5, 9)));
        onGround(either("rockA", "rockB", "rockC"), s, u, size * 0.35, [size * between(0.8, 1.3), size * between(0.6, 1), size * between(0.8, 1.3)], vary(tint), 0.7);
      }
    }
  };

  // ------------------------------------------------ Cổng xuất phát, cổng đích, cửa hầm, cọc đèn
  place("startGate", 130, 0, 0, 1);
  place("finishGate", TRACK_LENGTH, 0, 0, 1);
  place("portal", TUNNEL.start - 2, 0, 0, 1);
  place("portal", TUNNEL.end + 2, 0, 0, 1, WHITE, Math.PI);
  for (const s of [130, TRACK_LENGTH, TUNNEL.start, TUNNEL.end]) whooshes.push({ s, size: 1 });
  for (let s = 180; s < TRACK_LENGTH + 700; s += 58) {
    if (s > TUNNEL.start - 30 && s < TUNNEL.end + 30) continue;
    for (const side of [-1, 1]) {
      const u = side * (width(s) - 0.4);
      place("beacon", s, u, Math.max(groundHeight(track, s, u), -0.3), 1);
    }
  }

  // ------------------------------------------------ Hẻm đỏ
  rubble(10, 6900, 9, CANYON_TINT);
  for (const [i, s] of [980, 1720, 2540, 3380, 4110, 5020, 5760, 6420].entries()) {
    const fit = (width(s) + 11) / 41;
    place(i % 2 ? "archA" : "archB", s, 0, 0, [fit, between(0.85, 1.12), between(0.9, 1.4)], vary(CANYON_TINT, 0.1), between(-0.25, 0.25));
    whooshes.push({ s, size: 0.9 });
  }
  for (let s = 300; s < 6700; s += between(130, 260)) {
    const side = either(-1, 1);
    const u = side * (width(s) + between(60, 170));
    onGround(either("spireA", "spireB"), s, u, 6, [between(6, 13), between(4, 8), between(6, 13)], vary(CANYON_TINT));
  }
  for (let s = 200; s < 6900; s += between(16, 44)) onGround("thicket", s, either(-1, 1) * (width(s) + between(1, 8)), 0.4, between(0.35, 0.8), [1.5, 0.95, 0.5]);

  // ------------------------------------------------ Rừng sông mù
  rubble(7000, TUNNEL.start - 40, 13, JUNGLE_TINT);
  for (let s = 6860; s < TUNNEL.start - 26; s += 7.5) {
    const density = Math.min(1, (s - 6800) / 420);
    for (const side of [-1, 1]) {
      const bands                                  = [[3, 10, 0.75], [11, 30, 0.95], [30, 62, 0.95], [62, 130, 0.8]];
      for (const [near, far, chance] of bands) {
        if (random() > chance * density) continue;
        const at = s + between(-3.5, 3.5);
        const u = side * (width(at) + between(near, far));
        const size = between(0.8, 1.35);
        const warm = noise1(at / 160 + side * 9, 51) * 0.22;
        onGround(either("treeA", "treeB", "treeC"), at, u, 0.4, [size, size * between(0.9, 1.25), size], [0.95 + warm, 1, 0.8 - warm * 0.4], 0.12);
      }
      if (random() < density) onGround("thicket", s, side * (width(s) + between(-1, 7)), 0.6, between(0.8, 1.5), vary([0.92, 1, 0.8]));
      if (random() < density) onGround("thicket", s + 3, side * (width(s) + between(8, 26)), 0.6, between(1, 1.9), vary([0.88, 0.98, 0.76]));
      for (let k = 0; k < 3; k++) if (random() < density) onGround("fern", s + between(0, 7), side * (width(s) + between(-6, 5)), 0.15, between(0.7, 1.5), vary([1, 1.05, 0.8]));
    }
  }
  for (let s = 7300; s < TUNNEL.start - 160; s += between(110, 210)) {
    const side = either(-1, 1);
    const size = between(2.8, 4.4);
    onGround(either("giantA", "giantB"), s, side * (width(s) + between(2, 9) + size), 1, [size, between(2.6, 3.4), size], vary([1, 1, 0.86]));
  }
  for (const s of [7900, 8850, 9900, 10900, 12050, 12900]) {
    place("rootArch", s, 0, 0, [(width(s) + 6) / 34, between(0.9, 1.1), 1.2], vary([1, 1, 0.85]), between(-0.2, 0.2));
    whooshes.push({ s, size: 0.8 });
  }

  // ------------------------------------------------ Bãi xác tàu
  rubble(TUNNEL.end + 40, 22700, 15, DUSK_TINT);
  for (const [from, count] of [[17860, 9], [19300, 16], [21150, 18]]         ) {
    for (let i = 0; i < count; i++) {
      const s = from + i * 30;
      place("rib", s, 0, 0, [(width(s) + 7) / 44, between(0.92, 1.05), 1], vary(WHITE, 0.15), between(-0.05, 0.05), 0, between(-0.04, 0.04));
      whooshes.push({ s, size: 0.6 });
    }
  }
  for (const s of [18420, 19020, 20180, 20760, 22080, 22560]) {
    place("gantry", s, 0, 0, [(width(s) + 5) / 45, 1, 1], WHITE, between(-0.12, 0.12));
    whooshes.push({ s, size: 0.55 });
  }
  for (let s = TUNNEL.end + 90; s < 22700; s += between(38, 84)) {
    const side = either(-1, 1);
    const roll = random();
    const u = side * (width(s) + between(9, 34));
    if (roll < 0.34) {
      const r = between(5, 11);
      place(either("tankA", "tankB"), s, side * (width(s) + r + between(3, 26)), groundHeight(track, s, u) + r * 0.72, [r, r, r * between(0.9, 1.6)], vary(either      ([1, 0.95, 0.9], [1.25, 0.72, 0.5], [0.8, 0.9, 1.05])), between(-0.9, 0.9), between(-0.12, 0.12));
    } else if (roll < 0.62) {
      const stack = 1 + Math.floor(random() * 3);
      const turn = between(-0.7, 0.7);
      const base = groundHeight(track, s, u) - 0.3;
      for (let k = 0; k < stack; k++) place("container", s + between(-1, 1), u + between(-0.8, 0.8), base + k * 3.6, 1.28, vary(either      ([1.2, 0.62, 0.45], [0.62, 0.85, 1], [1, 0.95, 0.82]), 0.2), turn + between(-0.15, 0.15));
    } else if (roll < 0.8) place("pipeline", s, side * (width(s) + between(7, 12)), groundHeight(track, s, side * (width(s) + 9)) - 0.5, 1.15, vary(WHITE), between(-0.12, 0.12));
    else place("mast", s, side * (width(s) + between(5, 24)), groundHeight(track, s, u) - 1, between(0.85, 1.5), WHITE, between(0, 6), between(-0.1, 0.1), between(-0.12, 0.12));
  }
  for (const [i, s] of [18150, 18900, 19980, 20520, 21800, 22420].entries()) {
    const side = i % 2 ? 1 : -1;
    place("wreck", s, side * (width(s) + between(34, 58)), 5, between(1, 1.7), vary(WHITE), between(-0.7, 0.7), between(-0.2, 0.2), between(-0.6, 0.6));
  }

  // ------------------------------------------------ Khe chạng vạng
  rubble(22850, TRACK_LENGTH + 1200, 10, RIFT_TINT);
  for (const [i, s] of [23260, 23950, 24600, 25180, 25900, 26420].entries()) {
    place(i % 2 ? "archB" : "archA", s, 0, 0, [(width(s) + 10) / 41, between(0.9, 1.2), between(0.9, 1.5)], vary(RIFT_TINT, 0.1), between(-0.25, 0.25));
    whooshes.push({ s, size: 0.9 });
  }
  for (let s = 22950; s < TRACK_LENGTH + 1100; s += between(22, 60)) {
    const side = either(-1, 1);
    const size = between(0.7, 2.6);
    onGround(either("crystalA", "crystalB"), s, side * (width(s) + between(2, 9)), 0.3, size, WHITE, 0.6);
  }
  for (let s = 23000; s < TRACK_LENGTH + 900; s += between(150, 280)) {
    const side = either(-1, 1);
    onGround(either("spireA", "spireB"), s, side * (width(s) + between(50, 150)), 6, [between(6, 12), between(5, 9), between(6, 12)], vary(RIFT_TINT));
  }

  // ------------------------------------------------ Chướng ngại vật, khớp với vùng va chạm trong course.ts
  for (const o of course.obstacles) {
    const spin = o.seed * 6.283;
    const alt = o.seed < 0.5;
    switch (o.kind) {
      case "spire":
        place(alt ? "spireA" : "spireB", o.s, o.u, -1, [o.halfU * 1.02, 4.3, o.halfU * 1.02], o.s < 10000 ? CANYON_TINT : RIFT_TINT, spin);
        break;
      case "crystal":
        place(alt ? "crystalA" : "crystalB", o.s, o.u, -0.5, [o.halfU / 1.5, 2.6, o.halfU / 1.5], WHITE, spin);
        break;
      case "boulder":
      case "floater":
        place(alt ? "rockA" : "rockC", o.s, o.u, o.h, o.halfU * 1.12, o.s < 7000 ? CANYON_TINT : o.s < 14000 ? JUNGLE_TINT : o.s < 22800 ? DUSK_TINT : RIFT_TINT, spin, o.seed * 2);
        break;
      case "trunk":
        place(alt ? "giantA" : "giantB", o.s, o.u, -1.5, [o.halfU * 1.12, 3.1, o.halfU * 1.12], [1, 1, 0.86], spin);
        break;
      case "log":
        place("log", o.s, 0, o.h, [1, 1, 1], [1, 1, 0.86], (o.seed - 0.5) * 0.12);
        whooshes.push({ s: o.s, size: 0.7 });
        break;
      case "tank":
        place(alt ? "tankA" : "tankB", o.s, o.u, o.h, [o.halfU, o.halfU, 6], [1.15, 0.8, 0.62]);
        break;
      case "mast":
        place("mast", o.s, o.u, 0, 1, WHITE, spin * 0.1);
        break;
      case "panel": {
        const onRight = o.u > track.at(track.freeLane, o.s);
        place("shutter", o.s, o.u, o.h, [o.halfU, o.halfH, o.halfS], WHITE, onRight ? 0 : Math.PI);
        whooshes.push({ s: o.s, size: 0.5 });
        break;
      }
      case "fin":
      case "cliff": {
        const name = o.kind === "fin" ? (alt ? "finA" : "finB") : alt ? "cliffA" : "cliffB";
        const tint = o.s < 7000 ? CANYON_TINT : o.s < 14000 ? JUNGLE_TINT : RIFT_TINT;
        place(name, o.s, o.u, o.h - o.halfH, [o.halfU / (o.kind === "fin" ? 3.5 : 10), between(0.88, 1.08), 1], vary(tint, 0.06), o.seed > 0.25 && o.seed < 0.75 ? Math.PI : 0);
        break;
      }
      case "bulkhead": {
        const dusk = o.s > TUNNEL.end;
        place("shutter", o.s, o.u, o.h, [o.halfU, o.halfH, o.halfS], dusk ? [1.15, 0.74, 0.52] : WHITE, o.u > o.slot .u ? 0 : Math.PI);
        break;
      }
      case "lowBarrier":
        place("barrierLow", o.s, 0, o.h, [o.halfU, o.halfH, o.halfS]);
        whooshes.push({ s: o.s, size: 0.7 });
        break;
      case "highBarrier":
        place("barrierHigh", o.s, 0, o.h, [o.halfU, o.halfH, o.halfS]);
        whooshes.push({ s: o.s, size: 0.7 });
        break;
    }
  }
  for (const slot of course.slots) {
    const front = slot.s - slot.halfS;
    const height = slot.s > TUNNEL.start && slot.s < TUNNEL.end ? 18 : 30;
    // Khe dài được viền đèn lặp lại để người chơi thấy khe còn kéo dài tới đâu.
    for (let s = front - 0.6; s < front + slot.halfS * 2; s += 48) place("slotLights", s, slot.u, 0, [slot.halfU, height, 1]);
    for (let s = front; s < front + slot.halfS * 2; s += 32) whooshes.push({ s, size: s === front ? 0.85 : 0.4 });
  }
  for (const ring of course.rings) place("ring", ring.s, ring.u, ring.h, 1);

  const instances = new Map                       ();
  for (const [name, list] of lists) {
    list.sort((a, b) => a.s - b.s);
    const data = new Float32Array(list.length * INSTANCE_FLOATS);
    const s = new Float32Array(list.length);
    list.forEach((item, i) => {
      data.set(item.matrix, i * INSTANCE_FLOATS);
      s[i] = item.s;
    });
    instances.set(name, { data, s });
  }
  whooshes.sort((a, b) => a.s - b.s);
  return { instances, whooshes };
}
