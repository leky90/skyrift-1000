// Địa hình là một dải lưới trải dọc đường đua. Mỗi hàng là một mặt cắt ngang của hẻm núi, bờ sông hay bãi cát.
import { clamp, lerp, saturate, smoothstep } from "@/engine/math.js";
import { fbm3, noise1, noise3, ridged3 } from "@/engine/noise.js";
import {             terrainWeights, TRACK_LENGTH, RUNOUT, TUNNEL } from "@/world/track.js";

export const ROW_STEP = 2;
export const CHUNK_ROWS = 64;
const SIDE_COLUMNS = 52;
export const COLUMNS = SIDE_COLUMNS * 2 + 1;
export const TERRAIN_STRIDE = 28;
/** Gốc mỗi mảnh là bội số của 64 m để texture nối liền giữa các mảnh. */
const ORIGIN_SNAP = 64;

const FLOOR_END = 0.28;
const TALUS_END = 0.36;
const WALL_END = 0.8;

                               
             
             
                                   
                                   
                 
                        
 

                 
            
            
             
 

/** Mặt cắt hẻm núi. a chạy từ 0 (giữa đường) tới 1 (rìa ngoài cao nguyên). */
function canyonProfile(a        , s        , side        , width        , rift        )        {
  const lane = side * 40;
  if (a <= FLOOR_END) {
    const k = a / FLOOR_END;
    const x = width * k;
    return { x, y: noise3(s / 26, x * side / 17, 1.5) * 0.5 * k + 1.5 * k ** 5, ao: 1 - 0.28 * k ** 4 };
  }
  const height = Math.max(26, lerp(66, 104, rift) + noise1(s / 330 + lane, 11) * lerp(38, 26, rift) + noise1(s / 95 + lane, 12) * 10);
  const buttress = ridged3(s / 88, lane, 2.2, 2);
  const inset = (1 - buttress) * lerp(26, 20, rift);
  if (a <= TALUS_END) {
    const t = (a - FLOOR_END) / (TALUS_END - FLOOR_END);
    const x = width + t * (7 + inset * 0.5);
    return { x, y: 1.5 + t * t * 6 + Math.abs(noise3(s / 7, lane, t * 2)) * 2.4 * t, ao: 0.72 - 0.14 * t };
  }
  const foot = width + 7 + inset * 0.5;
  const wall = (t        )        => {
    const y = 7.5 + t * height;
    const ledges = smoothstep(0.38, 0.44, t) * 7 + smoothstep(0.7, 0.75, t) * 9;
    const lean = lerp(t * 9, -t * 5, rift * 0.8);
    // Khe nứt dọc cắt sâu vào vách, còn các lớp đá nhô ra thành gờ ngang.
    const crack = Math.pow(1 - Math.abs(noise3(s / 23, y / 160, lane + 5)), 9) * 7;
    const beds = noise1(y / 4.6 + noise1(s / 60, 14) * 1.6, 15) * 1.25;
    const rough = fbm3(s / 15, y / 13, lane, 4) * 5.2;
    const x = foot + inset * 0.5 * smoothstep(0, 0.2, t) + lean + ledges * (1 - rift * 0.5) + crack + beds + rough;
    const cavity = saturate(1 - crack * 0.11 + rough * -0.045);
    return { x: Math.max(x, width + 3), y, ao: lerp(0.52, 1, Math.sqrt(t)) * cavity };
  };
  if (a <= WALL_END) return wall((a - TALUS_END) / (WALL_END - TALUS_END));
  const t = (a - WALL_END) / (1 - WALL_END);
  const top = wall(1);
  const x = top.x + 3 + t ** 1.7 * 330;
  const mesa = smoothstep(0.02, 0.2, noise3(s / 210, x * side / 170, 7.7)) * lerp(62, 90, rift) * smoothstep(0.12, 0.42, t);
  return { x, y: top.y + noise3(s / 40, x * side / 40, 4.4) * 7 * t + mesa, ao: 1 };
}

function jungleProfile(a        , s        , side        , width        )        {
  const lane = side * 23;
  if (a <= FLOOR_END) {
    const k = a / FLOOR_END;
    const x = width * k;
    const shore = 0.68 + noise1(s / 38 + lane, 21) * 0.15;
    const y = lerp(-2.1, 1.1, smoothstep(shore - 0.24, shore + 0.2, k)) + noise3(s / 9, x * side / 8, 3.1) * 0.55;
    return { x, y, ao: 0.95 };
  }
  const t = (a - FLOOR_END) / (1 - FLOOR_END);
  const x = width + t ** 1.8 * 330 + t * 14;
  const hill = 30 * smoothstep(0, 0.45, t) * (0.75 + noise1(s / 150 + lane, 22) * 0.6);
  const karst = smoothstep(0.1, 0.24, noise3(s / 120, x * side / 90, 5.2)) * 92 * smoothstep(0.3, 0.5, t);
  const bumps = fbm3(s / 24, x * side / 22, 8.8, 4) * (3 + 16 * t);
  return { x, y: 1.1 + hill + karst + bumps * smoothstep(0, 0.08, t), ao: 0.78 };
}

function duskProfile(a        , s        , side        , width        )        {
  if (a <= FLOOR_END) {
    const k = a / FLOOR_END;
    const x = width * k;
    return { x, y: noise3(s / 34, x * side / 21, 6.2) * 0.8 * k + 1.2 * k ** 4, ao: 1 };
  }
  const t = (a - FLOOR_END) / (1 - FLOOR_END);
  const x = width + t ** 1.8 * 330 + t * 16;
  const berm = 6.5 * smoothstep(0, 0.12, t) * (0.8 + 0.7 * noise3(s / 45, side * 9, 1.1));
  const dunes = (noise3(s / 90, x * side / 60, 2.9) * 0.5 + 0.5) * 20 * t + noise3(s / 24, x * side / 24, 4.9) * 3 * smoothstep(0, 0.1, t);
  const mesa = smoothstep(0.14, 0.26, noise3(s / 190, x * side / 140, 9.3)) * (52 + 26 * noise1(s / 80, 31)) * smoothstep(0.38, 0.55, t);
  return { x, y: 1.2 + berm + dunes + mesa, ao: 0.95 };
}

function profile(column        , s        , width        , weights                                  )                                       {
  const k = column - SIDE_COLUMNS;
  const side = k < 0 ? -1 : 1;
  const a = Math.abs(k) / SIDE_COLUMNS;
  let x = 0;
  let y = 0;
  let ao = 0;
  const mix = (p       , w        )       => {
    x += p.x * w;
    y += p.y * w;
    ao += p.ao * w;
  };
  if (weights[0] > 0) mix(canyonProfile(a, s, side, width, 0), weights[0]);
  if (weights[1] > 0) mix(jungleProfile(a, s, side, width), weights[1]);
  if (weights[2] > 0) mix(duskProfile(a, s, side, width), weights[2]);
  if (weights[3] > 0) mix(canyonProfile(a, s, side, width, 1), weights[3]);
  return { x: x * side, y, ao };
}

/** Độ cao mặt đất so với đường đua tại độ lệch ngang u, dùng để đặt cây và đá lên mặt đất. */
export function groundHeight(track       , s        , u        )         {
  const width = track.at(track.halfWidth, s);
  const weights = terrainWeights(s);
  let previous = profile(SIDE_COLUMNS, s, width, weights);
  const direction = u < 0 ? -1 : 1;
  for (let k = 1; k <= SIDE_COLUMNS; k++) {
    const next = profile(SIDE_COLUMNS + k * direction, s, width, weights);
    if (Math.abs(next.x) >= Math.abs(u)) {
      const t = (Math.abs(u) - Math.abs(previous.x)) / Math.max(Math.abs(next.x) - Math.abs(previous.x), 0.01);
      return lerp(previous.y, next.y, clamp(t, 0, 1));
    }
    previous = next;
  }
  return previous.y;
}

/** Các đoạn có địa hình ngoài trời; phần trong hầm bị bỏ qua. */
export const TERRAIN_SPANS                                           = [
  [0, TUNNEL.start + 4],
  [TUNNEL.end - 4, TRACK_LENGTH + RUNOUT - 8],
];

export function terrainChunkStarts()                          {
  const starts                          = [];
  for (const [from, to] of TERRAIN_SPANS) {
    for (let s = from; s < to - 1; s += CHUNK_ROWS * ROW_STEP) starts.push([s, Math.min(ROW_STEP, (to - s) / CHUNK_ROWS)]);
  }
  return starts;
}

/** Ở khúc cua gắt, phần đất xa phía trong cua được ép lại để không vượt qua tâm cua rồi gập ngược. */
function foldGuard(x        , curvature        )         {
  if (x * curvature <= 0 || Math.abs(curvature) < 1 / 2000) return x;
  const limit = 0.9 / Math.abs(curvature);
  const knee = limit * 0.45;
  const far = Math.abs(x);
  if (far <= knee) return x;
  return Math.sign(x) * (knee + (limit - knee) * (1 - Math.exp(-(far - knee) / (limit - knee))));
}

export function buildTerrainChunk(track       , s0        , step        )               {
  const rows = CHUNK_ROWS + 3;
  const px = new Float64Array(rows * COLUMNS);
  const py = new Float64Array(rows * COLUMNS);
  const pz = new Float64Array(rows * COLUMNS);
  const shade = new Float32Array(rows * COLUMNS);
  // Dựng dư một hàng ở mỗi đầu để pháp tuyến liền mạch giữa hai mảnh.
  for (let r = 0; r < rows; r++) {
    const s = s0 + (r - 1) * step;
    const f = track.frame(s);
    const width = track.at(track.halfWidth, s);
    const weights = terrainWeights(s);
    const curvature = track.at(track.curvature, s);
    for (let c = 0; c < COLUMNS; c++) {
      const p = profile(c, s, width, weights);
      const i = r * COLUMNS + c;
      const x = foldGuard(p.x, curvature);
      px[i] = f.position[0] + f.right[0] * x;
      py[i] = f.position[1] + p.y;
      pz[i] = f.position[2] + f.right[2] * x;
      shade[i] = p.ao;
    }
  }
  const middle = track.toWorld(s0 + (CHUNK_ROWS * step) / 2, 0, 0);
  const origin                           = [
    Math.floor(middle[0] / ORIGIN_SNAP) * ORIGIN_SNAP,
    Math.floor(middle[1] / ORIGIN_SNAP) * ORIGIN_SNAP,
    Math.floor(middle[2] / ORIGIN_SNAP) * ORIGIN_SNAP,
  ];
  const vertices = new ArrayBuffer((CHUNK_ROWS + 1) * COLUMNS * TERRAIN_STRIDE);
  const f32 = new Float32Array(vertices);
  const i8 = new Int8Array(vertices);
  const u8 = new Uint8Array(vertices);
  let radius = 0;
  for (let r = 0; r <= CHUNK_ROWS; r++) {
    const s = s0 + r * step;
    const [, jungle, dusk, rift] = terrainWeights(s);
    const base = track.at(track.y, s);
    for (let c = 0; c < COLUMNS; c++) {
      const i = (r + 1) * COLUMNS + c;
      const left = c > 0 ? i - 1 : i;
      const right = c < COLUMNS - 1 ? i + 1 : i;
      const ax = px[right] - px[left];
      const ay = py[right] - py[left];
      const az = pz[right] - pz[left];
      const bx = px[i + COLUMNS] - px[i - COLUMNS];
      const by = py[i + COLUMNS] - py[i - COLUMNS];
      const bz = pz[i + COLUMNS] - pz[i - COLUMNS];
      let nx = ay * bz - az * by;
      let ny = az * bx - ax * bz;
      let nz = ax * by - ay * bx;
      const l = Math.hypot(nx, ny, nz) || 1;
      nx /= l;
      ny /= l;
      nz /= l;
      const o = (r * COLUMNS + c) * TERRAIN_STRIDE;
      f32[o / 4] = px[i] - origin[0];
      f32[o / 4 + 1] = py[i] - origin[1];
      f32[o / 4 + 2] = pz[i] - origin[2];
      i8[o + 12] = Math.round(nx * 127);
      i8[o + 13] = Math.round(ny * 127);
      i8[o + 14] = Math.round(nz * 127);
      i8[o + 15] = Math.round(saturate(shade[i]) * 127);
      u8[o + 16] = Math.round(jungle * 255);
      u8[o + 17] = Math.round(dusk * 255);
      u8[o + 18] = Math.round(rift * 255);
      u8[o + 19] = 0;
      f32[o / 4 + 5] = s;
      f32[o / 4 + 6] = base;
      radius = Math.max(radius, Math.hypot(px[i] - middle[0], py[i] - middle[1], pz[i] - middle[2]));
    }
  }
  return { s0, s1: s0 + CHUNK_ROWS * step, origin, center: middle, radius, vertices };
}

/** Chỉ số tam giác cho một mảnh; bỏ bớt hàng khi ở xa nhưng giữ nguyên cột để không hở khe. */
export function buildChunkIndices(rowSkip        )              {
  const out           = [];
  for (let r = 0; r < CHUNK_ROWS; r += rowSkip) {
    for (let c = 0; c < COLUMNS - 1; c++) {
      const a = r * COLUMNS + c;
      const b = a + 1;
      const d = a + COLUMNS * rowSkip;
      const e = d + 1;
      if ((c + r / rowSkip) & 1) out.push(a, b, d, b, e, d);
      else out.push(a, b, e, a, e, d);
    }
  }
  return new Uint16Array(out);
}

// ---------------------------------------------------------------- Đường hầm

export const TUNNEL_HALF_WIDTH = 25;
export const TUNNEL_HALF_HEIGHT = 13.5;
export const TUNNEL_CENTER = 8;
const TUNNEL_SIDES = 80;

/** Điểm trên vách hầm ở góc theta: 0 là đỉnh hầm, +-PI là giữa sàn. */
export function tunnelPoint(theta        , grow = 1)                   {
  const sin = Math.sin(theta);
  const cos = Math.cos(theta);
  let k = Math.pow(Math.pow(Math.abs(sin), 2.6) + Math.pow(Math.abs(cos), 2.6), -1 / 2.6) * grow;
  if (cos < 0) k = Math.min(k, TUNNEL_CENTER / (TUNNEL_HALF_HEIGHT * -cos));
  return [k * TUNNEL_HALF_WIDTH * sin, TUNNEL_CENTER + k * TUNNEL_HALF_HEIGHT * cos];
}

                            
                        
                       
 

/** 32 byte mỗi đỉnh: vị trí, pháp tuyến + AO, (u, h, s, theta). */
export function buildTunnel(track       )            {
  const rows = TUNNEL.end - TUNNEL.start;
  const columns = TUNNEL_SIDES + 1;
  const vertices = new ArrayBuffer((rows + 1) * columns * 32);
  const f32 = new Float32Array(vertices);
  const i8 = new Int8Array(vertices);
  for (let r = 0; r <= rows; r++) {
    const s = TUNNEL.start + r;
    const f = track.frame(s);
    const cell = Math.abs((((s / 50) % 1) + 1) % 1 - 0.5) * 50;
    const rib = cell < 2.2 ? 0.955 : 1;
    for (let c = 0; c < columns; c++) {
      const theta = (c / TUNNEL_SIDES) * Math.PI * 2 - Math.PI;
      const recess = Math.abs(Math.abs(theta) - 0.62) < 0.08 || Math.abs(Math.abs(theta) - 1.25) < 0.16 ? 1.02 : 1;
      const [u, h] = tunnelPoint(theta, rib * recess);
      const [u0, h0] = tunnelPoint(theta - 0.02);
      const [u1, h1] = tunnelPoint(theta + 0.02);
      // Pháp tuyến hướng vào trong lòng hầm.
      const l = Math.hypot(u1 - u0, h1 - h0) || 1;
      const nu = (h1 - h0) / l;
      const nh = -(u1 - u0) / l;
      const o = r * columns + c;
      const at = o * 8;
      f32[at] = f.position[0] + f.right[0] * u;
      f32[at + 1] = f.position[1] + h;
      f32[at + 2] = f.position[2] + f.right[2] * u;
      const sign = nu * -u + nh * (TUNNEL_CENTER - h) >= 0 ? 127 : -127;
      i8[o * 32 + 12] = Math.round(f.right[0] * nu * sign);
      i8[o * 32 + 13] = Math.round(nh * sign);
      i8[o * 32 + 14] = Math.round(f.right[2] * nu * sign);
      i8[o * 32 + 15] = Math.abs(Math.abs(theta) - 2.16) < 0.12 ? 70 : 127;
      f32[at + 4] = u;
      f32[at + 5] = h;
      f32[at + 6] = s;
      f32[at + 7] = theta;
    }
  }
  return { vertices, indices: gridIndices(rows, columns) };
}

export function gridIndices(rows        , columns        )              {
  const out = new Uint32Array(rows * (columns - 1) * 6);
  let k = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < columns - 1; c++) {
      const a = r * columns + c;
      const d = a + columns;
      out.set([a, a + 1, d, a + 1, d + 1, d], k);
      k += 6;
    }
  }
  return out;
}

/** Vách núi bao quanh cửa hầm: lưới toả tròn từ miệng hầm ra ngoài, dùng chung shader với địa hình. */
export function buildFacade(track       )                                                        {
  const rings = 44;
  const sides = 128;
  const columns = sides + 1;
  const f = track.frame(TUNNEL.start);
  const origin                           = [
    Math.floor(f.position[0] / ORIGIN_SNAP) * ORIGIN_SNAP,
    Math.floor(f.position[1] / ORIGIN_SNAP) * ORIGIN_SNAP,
    Math.floor(f.position[2] / ORIGIN_SNAP) * ORIGIN_SNAP,
  ];
  const points = new Float64Array((rings + 1) * columns * 3);
  for (let r = 0; r <= rings; r++) {
    const t = r / rings;
    const spread = t ** 1.7 * 300;
    for (let c = 0; c < columns; c++) {
      const theta = ((c % sides) / sides) * Math.PI * 2 - Math.PI;
      const [u0, h0] = tunnelPoint(theta);
      const u = u0 + Math.sin(theta) * spread;
      const h = h0 + Math.cos(theta) * spread * 0.82;
      const rough = fbm3(u / 34, h / 30, 3.3, 5);
      const ledge = noise1(h / 7 + rough * 2, 41) * 2.4;
      const bulge = smoothstep(0, 0.1, t) * (rough * 42 + ledge + ridged3(u / 60, h / 90, 1.2, 3) * -26 + 10);
      const back = bulge + t ** 1.4 * 70 - 6 * smoothstep(0, 0.03, t);
      const i = (r * columns + c) * 3;
      points[i] = f.position[0] + f.right[0] * u + f.forward[0] * back;
      points[i + 1] = f.position[1] + h;
      points[i + 2] = f.position[2] + f.right[2] * u + f.forward[2] * back;
    }
  }
  const vertices = new ArrayBuffer((rings + 1) * columns * TERRAIN_STRIDE);
  const f32 = new Float32Array(vertices);
  const i8 = new Int8Array(vertices);
  const u8 = new Uint8Array(vertices);
  const get = (r        , c        , k        )         => points[(clamp(r, 0, rings) * columns + ((c + sides) % sides)) * 3 + k];
  for (let r = 0; r <= rings; r++) {
    for (let c = 0; c < columns; c++) {
      const a = [0, 1, 2].map((k) => get(r, c + 1, k) - get(r, c - 1, k));
      const b = [0, 1, 2].map((k) => get(r + 1, c, k) - get(r - 1, c, k));
      let n = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
      const l = Math.hypot(n[0], n[1], n[2]) || 1;
      const facing = n[0] * f.forward[0] + n[2] * f.forward[2] < 0 ? 1 : -1;
      n = n.map((x) => (x / l) * facing);
      const o = r * columns + c;
      for (let k = 0; k < 3; k++) {
        f32[o * 7 + k] = points[o * 3 + k] - origin[k];
        i8[o * TERRAIN_STRIDE + 12 + k] = Math.round(n[k] * 127);
      }
      i8[o * TERRAIN_STRIDE + 15] = Math.round(lerp(0.6, 1, saturate(r / 10)) * 127);
      u8[o * TERRAIN_STRIDE + 16] = 215;
      f32[o * 7 + 5] = TUNNEL.start;
      f32[o * 7 + 6] = f.position[1];
    }
  }
  return { mesh: { vertices, indices: gridIndices(rings, columns) }, origin };
}

/** Mặt sông trong rừng, mỗi đỉnh chỉ có vị trí. */
export function buildWater(track       )            {
  const from = 6880;
  const to = TUNNEL.start - 2;
  const rows = Math.floor((to - from) / 8);
  const columns = 9;
  const f32 = new Float32Array((rows + 1) * columns * 3);
  for (let r = 0; r <= rows; r++) {
    const s = lerp(from, to, r / rows);
    for (let c = 0; c < columns; c++) f32.set(track.toWorld(s, (c / (columns - 1) - 0.5) * 72, -0.12), (r * columns + c) * 3);
  }
  return { vertices: f32.buffer               , indices: gridIndices(rows, columns) };
}
