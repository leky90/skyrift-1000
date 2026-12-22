// Thư viện vật thể trang trí và chướng ngại vật. Mỗi hàm trả về một lưới đơn vị rồi được nhân bản nhiều lần.
import { add, lerp, normalize, scale,           } from "@/engine/math.js";
import {                LAYER, MeshBuilder } from "@/engine/mesh.js";
import { createRandom, fbm3, noise3, ridged3 } from "@/engine/noise.js";
import { tunnelPoint } from "@/world/terrain.js";

const TAU = Math.PI * 2;

/** Số đoạn chia của lưới ở từng mức chi tiết. Mức 0 giữ nguyên, hai mức sau thưa dần. */
const coarse = (count        , detail        , least = 3)         => (detail === 0 ? count : Math.max(least, Math.round(count / (detail === 1 ? 2 : 4))));

                               
                   
                    
 

function rock(seed        , jag        , detail        )           {
  const m = new MeshBuilder().paint({ layer: LAYER.rock, rough: 0.9 });
  m.blob([0, 0, 0], (d) => {
    const broad = noise3(d[0] * 1.3 + seed, d[1] * 1.3, d[2] * 1.3) * 0.32;
    // Các mặt cắt phẳng tạo cảm giác đá vỡ thay vì cục tròn.
    let cut = 1;
    for (let i = 0; i < 7; i++) {
      const n = normalize([noise3(i * 3.1 + seed, 0.5, 0.2), noise3(0.3, i * 2.7 + seed, 0.9), noise3(0.8, 0.1, i * 3.7 + seed)]);
      const facing = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
      if (facing > 0) cut = Math.min(cut, (0.66 + 0.1 * Math.abs(noise3(i, seed, 4))) / facing);
    }
    return Math.min(1, cut) * (1 + broad) + fbm3(d[0] * 3 + seed, d[1] * 3, d[2] * 3, 4) * jag;
  }, coarse(18, detail, 5));
  return m.build();
}

/** Trụ đá cao 1 đơn vị, bán kính 1 đơn vị; phóng theo từng trục khi đặt. */
function spire(seed        , detail        )           {
  const m = new MeshBuilder().paint({ layer: LAYER.rock, rough: 0.9 });
  const rows = coarse(40, detail);
  const path         = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows;
    return [noise3((t * 40) / 14, seed, 1) * 0.25, t * 10 - 0.6, noise3((t * 40) / 14, seed, 7) * 0.25];
  });
  m.tube(path, (t, a) => {
    const taper = lerp(1.18, 0.55, t ** 0.8) * (t > 0.94 ? 1 - (t - 0.94) * 9 : 1);
    const beds = Math.sin(t * 60 + noise3(a, seed, t * 4) * 2) * 0.05;
    return Math.max(0.05, taper * (0.86 + beds + fbm3(Math.cos(a) * 1.4 + seed, t * 7, Math.sin(a) * 1.4, 4) * 0.55));
  }, coarse(26, detail));
  return m.build();
}

/** Cổng đá tự nhiên bắc ngang hẻm núi, chân cách tâm 1 đơn vị. */
function rockArch(seed        , detail        )           {
  const m = new MeshBuilder().paint({ layer: LAYER.rock, rough: 0.9 });
  const rows = coarse(64, detail);
  const path         = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows;
    const a = Math.PI * (1.08 - 1.16 * t);
    return [Math.cos(a) * 41, Math.sin(a) * 33 + 2 + noise3((t * 64) / 11, seed, 3) * 4, noise3((t * 64) / 13, seed, 9) * 7];
  });
  m.tube(path, (t, a) => {
    const legs = Math.abs(t - 0.5) * 2;
    const base = lerp(5.2, 12.5, legs ** 2.2);
    return base * (0.8 + ridged3(Math.cos(a) * 0.9 + seed, t * 9, Math.sin(a) * 0.9, 3) * 0.3 + fbm3(Math.cos(a) * 2 + seed, t * 16, Math.sin(a) * 2, 4) * 0.55);
  }, coarse(30, detail));
  return m.build();
}

/**
 * Vách đá đứng cao 44 m, kích thước thật tính bằng mét. Mặt đá chỉ lõm vào trong so với hộp va chạm,
 * nên khe hẹp giữa hai vách luôn thoáng đúng như vùng va chạm.
 */
function rockSlab(seed        , halfX        , halfZ        , detail        )           {
  const m = new MeshBuilder().paint({ layer: LAYER.rock, rough: 0.9 });
  const height = 44;
  const sides = coarse(56, detail);
  const rows = coarse(34, detail);
  m.grid(sides, rows, true, (i, j) => {
    const a = -(i / sides) * TAU;
    const t = j / rows;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const k = Math.pow(Math.abs(c) ** 7 + Math.abs(s) ** 7, -1 / 7);
    const x = c * k * halfX;
    const z = s * k * halfZ;
    const beds = Math.max(0, Math.sin(t * 46 + noise3(x / 5, seed, z / 5) * 2.4)) * 0.28;
    const rough = Math.max(0, fbm3(x / 4 + seed, t * 9, z / 4, 4) + 0.18) * 0.95;
    const top = 6 * Math.max(0, t - 0.82) ** 1.4 * halfX * 0.55;
    const dent = Math.min(halfX * 0.92, 0.08 + beds + rough + top);
    const peak = height * (0.9 + 0.1 * noise3(x / 6, seed * 3, z / 6));
    return [x - Math.sign(x) * Math.min(Math.abs(x), dent), t * peak, z - Math.sign(z) * Math.min(Math.abs(z), dent * 1.2)];
  }, (_, j) => lerp(0.5, 1, Math.min(1, ((j / rows) * 34) / 14)));
  return m.build();
}

function crystal(seed        )           {
  const random = createRandom(seed);
  const m = new MeshBuilder();
  for (let i = 0; i < 9; i++) {
    const lean = i === 0 ? 0.06 : 0.25 + random() * 0.45;
    const turn = random() * TAU;
    const axis = normalize([Math.cos(turn) * lean, 1, Math.sin(turn) * lean]);
    const long = i === 0 ? 7.4 : 2.2 + random() * 3.4;
    const r = (i === 0 ? 0.62 : 0.24 + random() * 0.26);
    const root       = i === 0 ? [0, -0.8, 0] : [Math.cos(turn) * 0.45, -0.7, Math.sin(turn) * 0.45];
    const hue = random();
    m.paint({ color: [0.12 + hue * 0.3, 0.55, 1], layer: LAYER.concrete, rough: 0.12, metal: 0.1, glow: 0.18 + random() * 0.1 });
    const side = normalize([axis[1], -axis[0], 0.01]);
    const up       = [axis[1] * side[2] - axis[2] * side[1], axis[2] * side[0] - axis[0] * side[2], axis[0] * side[1] - axis[1] * side[0]];
    const at = (k        , along        , size        )       => add(root, add(scale(axis, along), add(scale(side, Math.cos((k / 6) * TAU) * size), scale(up, Math.sin((k / 6) * TAU) * size))));
    for (let k = 0; k < 6; k++) {
      m.quad(at(k + 1, 0, r), at(k, 0, r), at(k, long * 0.78, r * 0.92), at(k + 1, long * 0.78, r * 0.92));
      m.quad(at(k + 1, long * 0.78, r * 0.92), at(k, long * 0.78, r * 0.92), at(k, long, 0.02), at(k + 1, long, 0.02));
    }
  }
  return m.build();
}

// ---------------------------------------------------------------- Rừng

/** Tán lá là nhiều cụm thẻ hình lá; pháp tuyến toả từ tâm cụm để tán trông tròn và mềm. */
function foliageCluster(m             , center      , radius        , cards        , cell        , random              , detail        , flatten = 0.75)       {
  // Ở xa thì giữ lại một phần số thẻ và phóng to lên, để tổng diện tích lá không đổi.
  const every = [1, 2, cards < 14 ? 3 : 4][detail];
  const grow = Math.sqrt(cards / Math.ceil(cards / every));
  for (let i = 0; i < cards; i++) {
    const a = random() * TAU;
    const y = random() * 2 - 1;
    const k = Math.sqrt(1 - y * y);
    const reach = radius * (0.35 + random() * 0.6);
    // Thẻ to hơn thì đặt lùi vào trong một chút để tán không phình ra.
    const inset = reach * (1 - (grow - 1) * 0.6);
    const p       = [center[0] + Math.cos(a) * k * inset, center[1] + y * inset * flatten, center[2] + Math.sin(a) * k * inset];
    const size = radius * (0.5 + random() * 0.32) * grow;
    const yaw = random() * TAU;
    const tilt = (random() - 0.5) * 1.5;
    const right       = [Math.cos(yaw) * size, Math.sin(tilt) * size * 0.35, Math.sin(yaw) * size];
    const up       = [-Math.sin(yaw) * Math.sin(tilt) * size, Math.cos(tilt) * size, Math.cos(yaw) * Math.sin(tilt) * size];
    const tone = 0.62 + random() * 0.6;
    if (i % every !== 0) continue;
    m.paint({ color: [Math.min(1, 0.72 * tone), Math.min(1, 0.86 * tone), Math.min(1, 0.6 * tone)], sway: 0.4 });
    const depth = Math.min(1, reach / radius);
    m.card(p, right, up, (q) => normalize([q[0] - center[0], (q[1] - center[1]) * 1.2 + radius * 0.35, q[2] - center[2]]), cell, 0.32 + 0.4 * depth + 0.28 * (y * 0.5 + 0.5));
  }
}

function trunk(m             , height        , radius        , lean        , seed        , flare        , detail        )         {
  const rows = 13;
  const path         = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows;
    return [Math.sin(t * 2.2 + seed) * lean * t, t * height - 1.2, Math.cos(t * 1.7 + seed) * lean * t];
  });
  m.paint({ color: [1, 0.96, 0.88], layer: LAYER.bark, rough: 0.95, metal: 0, glow: 0, sway: 0 });
  // Lưới thưa hơn ở xa, nhưng vẫn trả về đủ 14 điểm để cành mọc đúng chỗ cũ.
  const rings = [13, 5, 2][detail];
  const spine = Array.from({ length: rings + 1 }, (_, i) => path[Math.round((i / rings) * rows)]);
  m.tube(spine, (t, a) => {
    const roots = Math.exp(-t * 14) * flare * (0.55 + 0.75 * Math.pow(Math.abs(Math.cos(a * 2.5 + seed)), 1.5));
    return radius * (lerp(1, 0.42, t) + roots + noise3(Math.cos(a) * 2, t * 8 + seed, Math.sin(a) * 2) * 0.13);
  }, [12, 6, 4][detail], false);
  return path;
}

function tree(seed        , height        , spread        , detail        )               {
  const random = createRandom(seed);
  const wood = new MeshBuilder();
  const leaves = new MeshBuilder();
  const path = trunk(wood, height, 0.62, 2.4, seed, 1.5, detail);
  const top = path.at(-1) ;
  const limbs = 8;
  for (let i = 0; i < limbs; i++) {
    const t = 0.48 + (i / limbs) * 0.5;
    const from = path[Math.floor(t * (path.length - 1))];
    const a = i * 2.4 + random();
    const long = spread * (0.65 + random() * 0.5) * (1.15 - t * 0.5);
    const to       = [from[0] + Math.cos(a) * long, from[1] + long * (0.32 + random() * 0.3), from[2] + Math.sin(a) * long];
    const bend       = [lerp(from[0], to[0], 0.5), lerp(from[1], to[1], 0.32), lerp(from[2], to[2], 0.5)];
    if (detail < 2) wood.tube([from, bend, to], (k) => lerp(0.24, 0.07, k), detail === 0 ? 7 : 3, false);
    foliageCluster(leaves, to, spread * (0.44 + random() * 0.16), 15, random() < 0.7 ? 0 : 3, random, detail);
  }
  foliageCluster(leaves, [top[0], top[1] + 0.6, top[2]], spread * 0.62, 22, 0, random, detail);
  return { solid: wood.build(), leaves: leaves.build() };
}

/** Cây khổng lồ có bạnh rễ, vừa làm cảnh vừa làm chướng ngại vật. Bán kính thân bằng 1 đơn vị. */
function giantTree(seed        , detail        )               {
  const random = createRandom(seed);
  const wood = new MeshBuilder();
  const leaves = new MeshBuilder();
  const path = trunk(wood, 15, 0.88, 0.5, seed, 0.55, detail);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.3 + random();
    const from = path[7 + (i % 3) * 2];
    const to       = [from[0] + Math.cos(a) * 4.6, from[1] + 1.6 + random() * 1.4, from[2] + Math.sin(a) * 4.6];
    wood.tube([from, [lerp(from[0], to[0], 0.5), from[1] + 0.4, lerp(from[2], to[2], 0.5)], to], (k) => lerp(0.3, 0.09, k), [8, 4, 3][detail], false);
    foliageCluster(leaves, to, 2.5, 16, 0, random, detail, 0.55);
    // Dây leo rủ xuống từ cành.
    leaves.paint({ color: [0.6, 0.72, 0.5], sway: 0.6 });
    const hang = 1.3 + random();
    leaves.card([lerp(from[0], to[0], 0.7), from[1] - hang * 0.55, lerp(from[2], to[2], 0.7)], [Math.cos(a) * 1.1, 0, Math.sin(a) * 1.1], [0, hang, 0], () => normalize([Math.sin(a), 0.5, -Math.cos(a)]), 2, 0.65);
  }
  return { solid: wood.build(), leaves: leaves.build() };
}

function fern(seed        )               {
  const random = createRandom(seed);
  const m = new MeshBuilder();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + random() * 0.5;
    const tilt = 0.35 + random() * 0.5;
    const size = 0.8 + random() * 0.5;
    const out       = [Math.cos(a), 0, Math.sin(a)];
    const up       = [out[0] * Math.sin(tilt) * size, Math.cos(tilt) * size, out[2] * Math.sin(tilt) * size];
    const right       = [-out[2] * size * 0.75, 0, out[0] * size * 0.75];
    const tone = 0.7 + random() * 0.5;
    m.paint({ color: [0.75 * tone, 0.85 * tone, 0.55 * tone], sway: 0.35 });
    m.card(add(scale(out, 0.35 * size), [0, size * 0.8, 0]), right, up, () => normalize([out[0] * 0.5, 1, out[2] * 0.5]), i % 3 === 0 ? 3 : 1, 0.75);
  }
  return { leaves: m.build() };
}

/** Bụi rậm lớn lấp khoảng trống dưới tán cây. */
function thicket(seed        , detail        )               {
  const random = createRandom(seed);
  const m = new MeshBuilder();
  for (let i = 0; i < 4; i++) foliageCluster(m, [(random() - 0.5) * 3.4, 0.9 + random() * 1.1, (random() - 0.5) * 3.4], 1.7 + random() * 0.6, 12, i % 2 === 0 ? 0 : 3, random, detail, 0.8);
  return { leaves: m.build() };
}

/** Rễ cây bện thành vòm qua sông. */
function rootArch(seed        , detail        )               {
  const random = createRandom(seed);
  const wood = new MeshBuilder().paint({ color: [1, 0.95, 0.86], layer: LAYER.bark, rough: 0.95 });
  const leaves = new MeshBuilder();
  for (let strand = 0; strand < 4; strand++) {
    const phase = random() * TAU;
    const path         = Array.from({ length: 41 }, (_, i) => {
      const a = Math.PI * (1.06 - 1.12 * (i / 40));
      return [Math.cos(a) * 34 + Math.cos(i * 0.5 + phase) * 1.6, Math.sin(a) * 27 + Math.sin(i * 0.5 + phase) * 1.7 - 1, Math.sin(i * 0.42 + phase) * 2.4];
    });
    const step = [1, 2, 4][detail];
    wood.tube(path.filter((_, i) => i % step === 0), (t, a) => lerp(1.05, 2.3, Math.abs(t - 0.5) * 2) * (0.85 + noise3(Math.cos(a), t * 24 + strand * 9, Math.sin(a)) * 0.4), coarse(11, detail), false);
    for (let i = 4; i < 38; i += 3) {
      const p = path[i];
      foliageCluster(leaves, [p[0], p[1] + 1.2, p[2]], 2.6, 6, 0, random, detail, 0.6);
      if (random() < 0.6) {
        leaves.paint({ color: [0.6, 0.72, 0.48], sway: 0.8 });
        const hang = 2 + random() * 2.6;
        leaves.card([p[0], p[1] - hang, p[2]], [1.6, 0, 0.3], [0, hang, 0], () => [0, 0.5, 0.86], 2, 0.7);
      }
    }
  }
  return { solid: wood.build(), leaves: leaves.build() };
}

function fallenLog(detail        )               {
  const wood = new MeshBuilder().paint({ color: [1, 0.95, 0.85], layer: LAYER.bark, rough: 0.95 });
  const leaves = new MeshBuilder();
  const random = createRandom(12);
  const path         = Array.from({ length: 25 }, (_, i) => [(i / 24 - 0.5) * 84, Math.sin(i * 0.4) * 0.35, Math.cos(i * 0.31) * 0.4]);
  const step = [1, 2, 4][detail];
  wood.tube(path.filter((_, i) => i % step === 0), (t, a) => 1.75 * (0.9 + noise3(Math.cos(a) * 1.5, t * 30, Math.sin(a) * 1.5) * 0.25), coarse(16, detail));
  for (let i = 1; i < 24; i++) {
    leaves.paint({ color: [0.6, 0.72, 0.45], sway: 0.7 });
    const hang = 0.8 + random() * 1.2;
    leaves.card([path[i][0], -1.2 - hang * 0.7, path[i][2]], [1.5, 0, 0], [0, hang, 0], () => [0, 0.5, 0.86], 2, 0.7);
    foliageCluster(leaves, [path[i][0], 1.7, 0], 1.3, 4, 0, random, detail, 0.5);
  }
  return { solid: wood.build(), leaves: leaves.build() };
}

// ---------------------------------------------------------------- Công trình và xác tàu

const steel = (m             )              => m.paint({ color: [0.6, 0.6, 0.62], layer: LAYER.panel, rough: 0.45, metal: 0.8, glow: 0, sway: 0 });
const rusty = (m             )              => m.paint({ color: [0.8, 0.72, 0.68], layer: LAYER.rust, rough: 0.8, metal: 0.6, glow: 0, sway: 0 });
const light = (m             , color      , glow        )              => m.paint({ color, layer: LAYER.concrete, rough: 0.6, metal: 0, glow, sway: 0 });

/** Tấm chắn trong hầm, rộng và cao 1 đơn vị nửa cạnh, có vạch cảnh báo phát sáng ở mép trong (x = -1). */
function shutter()           {
  const m = new MeshBuilder();
  steel(m).box([0, 0, 0], [1, 1, 1]);
  m.paint({ color: [0.16, 0.16, 0.18] });
  for (let i = 0; i < 5; i++) m.box([0, -0.8 + i * 0.4, 0], [0.98, 0.05, 1.16]);
  light(m, [1, 0.28, 0.04], 0.62).box([-0.985, 0, 0], [0.018, 1, 1.12]);
  for (let i = 0; i < 9; i++) light(m, [1, 0.3, 0.05], 0.34).box([-0.9, -0.88 + i * 0.22, 1.06], [0.05, 0.05, 0.12]);
  return m.build();
}

/** Hai vạch sáng màu hổ phách viền miệng khe; x = -1 và 1 là hai mép khe, cao 1 đơn vị. */
function slotLights()           {
  const m = new MeshBuilder();
  for (const x of [-1, 1]) {
    light(m, [1, 0.5, 0.04], 0.62).box([x * 1.03, 0.36, 0], [0.045, 0.36, 0.14]);
  }
  return m.build();
}

/** Thanh chắn ngang hầm; mặt sáng cho biết nên bay phía trên hay phía dưới. */
function barrier(passAbove         )           {
  const m = new MeshBuilder();
  steel(m).box([0, 0, 0], [1, 1, 1]);
  m.paint({ color: [0.14, 0.14, 0.16] });
  for (let i = 0; i < 12; i++) m.box([-0.92 + i * 0.167, 0, 0], [0.012, 0.96, 1.16]);
  const edge = passAbove ? 0.97 : -0.97;
  light(m, passAbove ? [0.1, 1, 0.75] : [1, 0.24, 0.05], 0.6).box([0, edge, 0], [1, 0.03, 1.14]);
  for (let i = 0; i < 10; i++) {
    const x = -0.9 + i * 0.2;
    const s = passAbove ? 1 : -1;
    for (const side of [-1, 1]) {
      const axis = normalize([side * 0.05, -s * 0.5, 0]);
      m.box([x + side * 0.022, s * 0.35, 1.1], [0.006, 0.26, 0.08], [[axis[1], -axis[0], 0], axis, [0, 0, 1]]);
    }
  }
  return m.build();
}

/** Khung vòm gỉ sét xếp thành dãy như trong đoạn bãi xác tàu. */
function rib()           {
  const m = new MeshBuilder();
  const steps = 26;
  const at = (i        , r        )       => {
    const a = Math.PI * (1.06 - 1.12 * (i / steps));
    return [Math.cos(a) * r * 1.14, Math.sin(a) * r * 0.86 - 1, 0];
  };
  for (let i = 0; i < steps; i++) {
    rusty(m).beam(at(i, 39), at(i + 1, 39), 1.15, 1.5);
    m.paint({ color: [0.5, 0.46, 0.44] });
    m.beam(at(i, 36.6), at(i + 1, 36.6), 1.5, 0.24);
    m.beam(at(i, 41.2), at(i + 1, 41.2), 1.7, 0.3);
    if (i % 2 === 0) m.beam([...at(i, 36)]        , [...at(i, 42.5)]        , 0.35, 1.9);
  }
  for (const i of [5, 21]) light(m, [0.35, 0.8, 1], 0.55).box(at(i, 35.9), [0.5, 0.22, 1.2]);
  return m.build();
}

/** Bồn chứa khổng lồ nằm ngang, bán kính 1 đơn vị, trục dọc theo z. */
function tank(seed        )           {
  const m = new MeshBuilder();
  const rows = 14;
  rusty(m).tube(Array.from({ length: rows + 1 }, (_, i)       => [0, 0, (i / rows - 0.5) * 3]), (t, a) => {
    const end = Math.min(1, Math.min(t, 1 - t) * 9 + 0.62);
    const dent = Math.max(0, noise3(Math.cos(a) * 1.4 + seed, t * 3, Math.sin(a) * 1.4) - 0.2) * 0.5;
    return end - dent;
  }, 30);
  m.paint({ color: [0.45, 0.42, 0.42] });
  for (let i = 0; i < 5; i++) {
    const z = -1.1 + i * 0.55;
    m.grid(30, 3, true, (k, j) => {
      const a = (k / 30) * TAU;
      const r = [0.98, 1.045, 1.045, 0.98][j];
      return [Math.cos(a) * r, Math.sin(a) * r, z + [0, 0.015, 0.075, 0.09][j]];
    });
  }
  m.box([0, 1.08, 0.3], [0.22, 0.12, 0.22]);
  m.tube([[0.75, 0.75, -1.2], [0.8, 0.8, 0], [0.7, 0.82, 1.2]], () => 0.05, 8);
  return m.build();
}

function gantry()           {
  const m = new MeshBuilder();
  const height = 27;
  const span = 45;
  rusty(m);
  for (const x of [-span, span]) {
    for (const z of [-2.2, 2.2]) m.beam([x, -2, z], [x * 0.965, height, z], 0.42);
    for (let i = 0; i < 6; i++) m.beam([x, i * 4.6, i % 2 ? -2.2 : 2.2], [x * 0.985, (i + 1) * 4.6, i % 2 ? 2.2 : -2.2], 0.2);
  }
  for (const y of [height - 3.4, height]) for (const z of [-1.8, 1.8]) m.beam([-span, y, z], [span, y, z], 0.34);
  for (let i = 0; i < 15; i++) {
    const x = -span + i * 6;
    m.beam([x, height - 3.4, i % 2 ? 1.8 : -1.8], [x + 6, height, i % 2 ? 1.8 : -1.8], 0.17);
  }
  m.beam([13, height - 3, 0], [13.6, height - 10, 0.4], 0.12);
  m.box([13.7, height - 10.8, 0.4], [1.1, 0.9, 1.1]);
  light(m, [1, 0.42, 0.1], 0.5);
  for (const x of [-30, -10, 10, 30]) m.box([x, height - 3.9, 1.9], [0.9, 0.16, 0.16]);
  return m.build();
}

function mast()           {
  const m = new MeshBuilder();
  rusty(m).tube([[0, -2, 0], [0.12, 14, 0], [0.5, 33, 0.3]], (t) => lerp(1.35, 0.55, t), 12);
  steel(m);
  for (const y of [8, 17, 26]) m.box([0.1, y, 0], [2.3, 0.22, 0.4]);
  m.beam([-2.2, 26, 0], [0.4, 32, 0.2], 0.09);
  m.beam([2.4, 26, 0], [0.5, 32, 0.2], 0.09);
  light(m, [1, 0.12, 0.05], 0.62).box([0.5, 33.6, 0.3], [0.35, 0.4, 0.35]);
  light(m, [1, 0.45, 0.1], 0.42);
  for (let i = 0; i < 4; i++) m.box([0, 3 + i * 5.2, 1.2], [0.32, 0.7, 0.08]);
  return m.build();
}

function container()           {
  const m = new MeshBuilder();
  rusty(m).box([0, 1.4, 0], [1.4, 1.4, 3.4]);
  m.paint({ color: [0.62, 0.55, 0.52] });
  for (let i = 0; i < 12; i++) for (const x of [-1.42, 1.42]) m.box([x, 1.4, -3.1 + i * 0.56], [0.06, 1.24, 0.1]);
  for (const y of [0.06, 2.76]) for (const x of [-1.42, 1.42]) m.box([x, y, 0], [0.09, 0.09, 3.46]);
  return m.build();
}

/** Mảnh thân tàu vũ trụ rơi, cắm nghiêng xuống cát, lộ khung xương bên trong. */
function wreck()           {
  const m = new MeshBuilder();
  rusty(m);
  const rows = 12;
  for (let i = 0; i < rows; i++) {
    const z = (i / (rows - 1) - 0.5) * 60;
    const r = 13 * Math.sqrt(Math.max(0.1, 1 - (z / 40) ** 2));
    const broken = 0.35 + 0.5 * Math.abs(noise3(i * 0.7, 3.1, 0.4));
    for (let k = 0; k < 18; k++) {
      const a0 = (k / 18) * TAU * (1 - broken * 0.45);
      const a1 = ((k + 1) / 18) * TAU * (1 - broken * 0.45);
      m.beam([Math.cos(a0) * r, Math.sin(a0) * r, z], [Math.cos(a1) * r, Math.sin(a1) * r, z], 0.7, 0.45);
    }
  }
  m.paint({ color: [0.72, 0.68, 0.68], layer: LAYER.panel, metal: 0.7, rough: 0.5 });
  m.grid(20, 26, false, (i, j) => {
    const z = (j / 26 - 0.5) * 62;
    const a = -0.4 + (i / 20) * 2.7 + noise3(j / 3, 1, 1) * 0.35;
    const r = 13.4 * Math.sqrt(Math.max(0.1, 1 - (z / 40) ** 2)) + noise3(i / 2, j / 2, 5) * 0.5;
    return [Math.cos(a) * r, Math.sin(a) * r, z];
  }, () => 0.9);
  return m.build();
}

function pipeline()           {
  const m = new MeshBuilder();
  rusty(m).tube([[0, 2.6, -16], [0, 2.6, 16]], () => 1.05, 18);
  for (const z of [-15.6, -5, 5, 15.6]) m.tube([[0, 2.6, z - 0.2], [0, 2.6, z + 0.2]], () => 1.32, 18);
  steel(m);
  for (const z of [-10, 0, 10]) {
    m.box([0, 0.6, z], [1.2, 0.8, 0.35]);
    m.box([0, 1.5, z], [0.5, 0.4, 0.3]);
  }
  return m.build();
}

/** Cọc đèn đánh dấu mép đường đua, giúp cảm nhận tốc độ và hướng cua. */
function beacon()           {
  const m = new MeshBuilder();
  steel(m).box([0, 0.9, 0], [0.16, 1.4, 0.16], undefined, 1);
  m.box([0, -0.2, 0], [0.42, 0.3, 0.42]);
  light(m, [1, 0.38, 0.06], 0.66).box([0, 2.5, 0], [0.13, 0.36, 0.2]);
  return m.build();
}

export const RING_MESH_RADIUS = 7.5;

function boostRing()           {
  const m = new MeshBuilder();
  const torus = (radius        , thick        )       => {
    m.grid(14, 72, true, (i, j) => {
      const a = (j / 72) * TAU;
      const b = (i / 14) * TAU;
      const r = radius + Math.cos(b) * thick;
      return [Math.cos(a) * r, Math.sin(a) * r, Math.sin(b) * thick];
    });
  };
  light(m, [0.12, 0.8, 1], 0.72);
  torus(RING_MESH_RADIUS, 0.13);
  light(m, [1, 0.25, 0.85], 0.42);
  torus(RING_MESH_RADIUS + 0.55, 0.06);
  steel(m);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.26;
    const c = Math.cos(a);
    const s = Math.sin(a);
    steel(m).box([c * (RING_MESH_RADIUS + 0.35), s * (RING_MESH_RADIUS + 0.35), 0], [0.55, 0.9, 0.38], [[c, s, 0], [-s, c, 0], [0, 0, 1]]);
    light(m, [0.2, 0.9, 1], 0.5).box([c * (RING_MESH_RADIUS - 0.24), s * (RING_MESH_RADIUS - 0.24), 0], [0.05, 0.5, 0.42], [[c, s, 0], [-s, c, 0], [0, 0, 1]]);
  }
  return m.build();
}

/** Cổng xuất phát và cổng đích. */
function raceGate(color      )           {
  const m = new MeshBuilder();
  for (const x of [-37, 37]) {
    steel(m).box([x, 11, 0], [2.6, 15, 3.4]);
    m.box([x * 0.955, 12, 0], [1.0, 12.5, 2.4]);
    light(m, color, 0.6).box([x * 0.925, 12, 0], [0.12, 11.5, 0.5]);
    steel(m).beam([x, 25, 0], [x * 0.78, 31, 0], 1.6, 2.4);
  }
  steel(m).box([0, 31.5, 0], [30, 2.6, 2.6]);
  m.paint({ color: [0.2, 0.2, 0.22] }).box([0, 31.5, 2.7], [27, 1.9, 0.25]);
  light(m, color, 0.55);
  for (let i = 0; i < 22; i++) if (i % 4 !== 3) m.box([-23 + i * 2.2, 31.5, 3.0], [0.7, 1.3, 0.08]);
  m.box([0, 28.7, 0], [29, 0.1, 1.2]);
  return m.build();
}

/** Khung thép ở miệng hầm, bám theo đúng mặt cắt của ống hầm. */
function portal()           {
  const m = new MeshBuilder();
  const steps = 72;
  for (let i = 0; i < steps; i++) {
    const a0 = (i / steps) * TAU - Math.PI;
    const a1 = ((i + 1) / steps) * TAU - Math.PI;
    if (Math.abs((a0 + a1) / 2) > 2.18) continue;
    const p = (a        , grow        , z        )       => {
      const [u, h] = tunnelPoint(a, grow);
      return [u, h, z];
    };
    steel(m).beam(p(a0, 1.09, 3), p(a1, 1.09, 3), 4.6, 1.7);
    m.beam(p(a0, 1.2, 0), p(a1, 1.2, 0), 7, 1.2);
    light(m, [0.15, 0.85, 1], 0.7).beam(p(a0, 1.03, 7.7), p(a1, 1.03, 7.7), 0.16, 0.2);
    if (i % 6 === 0) {
      steel(m).beam(p(a0, 1.04, 8), p(a0, 1.42, 1), 0.9, 0.9);
      light(m, [1, 0.4, 0.08], 0.55).box(p(a0, 1.16, 8), [0.4, 0.4, 0.3]);
    }
  }
  return m.build();
}

                      
                                                                                                   
                                                                                               
                                                        
                                                                                                                                 
                                                              

                           
                                                                                                                
                                             
                                                   
                
                       
 

const solid = (build                              ) => (detail        )               => ({ solid: build(detail) });

export const PROPS                             = {
  rockA: { geometry: solid((d) => rock(1.7, 0.16, d)), reach: 900, castsShadow: true },
  rockB: { geometry: solid((d) => rock(8.3, 0.24, d)), reach: 900, castsShadow: true },
  rockC: { geometry: solid((d) => rock(15.1, 0.12, d)), reach: 900, castsShadow: true },
  spireA: { geometry: solid((d) => spire(2.2, d)), reach: 2400, castsShadow: true },
  spireB: { geometry: solid((d) => spire(11.6, d)), reach: 2400, castsShadow: true },
  archA: { geometry: solid((d) => rockArch(3.4, d)), reach: 2600, castsShadow: true },
  archB: { geometry: solid((d) => rockArch(21.8, d)), reach: 2600, castsShadow: true },
  crystalA: { geometry: solid(() => crystal(5)), reach: 1500, castsShadow: true },
  crystalB: { geometry: solid(() => crystal(19)), reach: 1500, castsShadow: true },
  treeA: { geometry: (d) => tree(3, 21, 6.4, d), reach: 1000, castsShadow: true },
  treeB: { geometry: (d) => tree(14, 26, 7.2, d), reach: 1000, castsShadow: true },
  treeC: { geometry: (d) => tree(29, 16, 5.6, d), reach: 1000, castsShadow: true },
  giantA: { geometry: (d) => giantTree(7, d), reach: 1100, castsShadow: true },
  giantB: { geometry: (d) => giantTree(23, d), reach: 1100, castsShadow: true },
  fern: { geometry: () => fern(4), reach: 240, castsShadow: false },
  thicket: { geometry: (d) => thicket(9, d), reach: 620, castsShadow: true },
  rootArch: { geometry: (d) => rootArch(31, d), reach: 1300, castsShadow: true },
  log: { geometry: fallenLog, reach: 1200, castsShadow: true },
  finA: { geometry: solid((d) => rockSlab(2.7, 3.5, 9, d)), reach: 2200, castsShadow: true },
  finB: { geometry: solid((d) => rockSlab(13.9, 3.5, 9, d)), reach: 2200, castsShadow: true },
  cliffA: { geometry: solid((d) => rockSlab(6.1, 10, 9, d)), reach: 2400, castsShadow: true },
  cliffB: { geometry: solid((d) => rockSlab(27.3, 10, 9, d)), reach: 2400, castsShadow: true },
  slotLights: { geometry: solid(slotLights), reach: 1800, castsShadow: false },
  shutter: { geometry: solid(shutter), reach: 1800, castsShadow: false },
  barrierLow: { geometry: solid(() => barrier(true)), reach: 1800, castsShadow: false },
  barrierHigh: { geometry: solid(() => barrier(false)), reach: 1800, castsShadow: false },
  rib: { geometry: solid(rib), reach: 2200, castsShadow: true },
  tankA: { geometry: solid(() => tank(1)), reach: 1800, castsShadow: true },
  tankB: { geometry: solid(() => tank(6)), reach: 1800, castsShadow: true },
  gantry: { geometry: solid(gantry), reach: 2400, castsShadow: true },
  mast: { geometry: solid(mast), reach: 1800, castsShadow: true },
  container: { geometry: solid(container), reach: 900, castsShadow: true },
  wreck: { geometry: solid(wreck), reach: 2600, castsShadow: true },
  pipeline: { geometry: solid(pipeline), reach: 1200, castsShadow: true },
  beacon: { geometry: solid(beacon), reach: 1100, castsShadow: false },
  ring: { geometry: solid(boostRing), reach: 1500, castsShadow: false },
  startGate: { geometry: solid(() => raceGate([0.15, 0.85, 1])), reach: 2600, castsShadow: true },
  finishGate: { geometry: solid(() => raceGate([1, 0.35, 0.75])), reach: 2600, castsShadow: true },
  portal: { geometry: solid(portal), reach: 2600, castsShadow: true },
};
