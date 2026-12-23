// Mô hình phi thuyền dựng bằng code. Mũi tàu hướng về -z, x sang phải, y lên trên. Đơn vị là mét.
import { lerp, smoothstep,           } from "@/engine/math.js";
import {                MeshBuilder } from "@/engine/mesh.js";
import { PILOT_EYE } from "@/world/cockpit-model.js";

/** Loại bề mặt mà shader của tàu hiểu. */
const SKIN = { paint: 0, metal: 1, glass: 2 }         ;

                             
                 
                 
                 
 

/** Ba miệng phụt: một động cơ chính ở giữa và hai động cơ ở đầu cánh. */
export const ENGINES                        = [
  { position: [0, 0.12, 4.35], radius: 0.62, length: 12.5 },
  { position: [-3.15, -0.12, 3.75], radius: 0.44, length: 10.5 },
  { position: [3.15, -0.12, 3.75], radius: 0.44, length: 10.5 },
];

                   
            
            
            
            
                                                               
            
 

function sectionAt(sections           , t        )          {
  const f = Math.min(t * (sections.length - 1), sections.length - 1.0001);
  const i = Math.floor(f);
  const k = f - i;
  const smooth = k * k * (3 - 2 * k);
  const a = sections[i];
  const b = sections[i + 1];
  return { z: lerp(a.z, b.z, k), y: lerp(a.y, b.y, smooth), w: lerp(a.w, b.w, smooth), h: lerp(a.h, b.h, smooth), n: lerp(a.n, b.n, k) };
}

/** Vỏ thân trơn đi qua các mặt cắt siêu elip. */
function hull(m             , x        , sections           , sides        , rows        , from = 0, to = 1)       {
  m.grid(sides, rows, true, (i, j) => {
    const s = sectionAt(sections, j / rows);
    const angle = lerp(from, to, i / sides) * Math.PI * 2;
    const c = Math.cos(angle);
    const q = Math.sin(angle);
    const k = Math.pow(Math.abs(c) ** s.n + Math.abs(q) ** s.n, -1 / s.n);
    return [x + c * k * s.w, s.y + q * k * s.h, s.z];
  }, (i) => 0.62 + 0.38 * Math.max(0, Math.sin(lerp(from, to, i / sides) * Math.PI * 2) * 0.5 + 0.5));
}

/** Cánh dạng tấm có độ dày, nối gốc cánh với đầu cánh. Bốn góc: gốc trước, gốc sau, đầu trước, đầu sau. */
function wing(m             , rootFront      , rootBack      , tipFront      , tipBack      , rootThick        , tipThick        )       {
  const nx = 14;
  const ny = 8;
  for (const face of [1, -1]) {
    m.grid(nx, ny, false, (i, j) => {
      const u = i / nx;
      const v = j / ny;
      const p = (k        )         => lerp(lerp(rootFront[k], rootBack[k], u), lerp(tipFront[k], tipBack[k], u), v);
      // Biên dạng cánh: dày nhất ở một phần ba phía trước, mỏng dần về đuôi.
      const thick = lerp(rootThick, tipThick, v) * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.6)), 0.75);
      return [p(0), p(1) + face * thick, p(2)];
    }, () => (face > 0 ? 1 : 0.6), face > 0);
  }
}

function nozzle(m             , center      , radius        )       {
  const [x, y, z] = center;
  const sides = 28;
  const profile                          = [[-1.15, 1.12], [-0.62, 1.2], [-0.5, 1.2], [-0.46, 1.09], [-0.1, 1.05], [0, 1.0], [0, 0.88], [-0.34, 0.8], [-0.72, 0.62]];
  m.paint({ color: [0.2, 0.2, 0.22], layer: SKIN.metal, rough: 0.34, metal: 0.95, glow: 0 });
  m.grid(sides, profile.length - 1, true, (i, j) => {
    const a = (i / sides) * Math.PI * 2;
    return [x + Math.cos(a) * profile[j][1] * radius, y + Math.sin(a) * profile[j][1] * radius, z + profile[j][0] * radius];
  });
  // Vòng cánh hướng dòng bên trong và đĩa lửa phát sáng.
  m.paint({ color: [0.55, 0.75, 1], layer: SKIN.metal, rough: 0.5, metal: 0, glow: 1 });
  const middle = m.vertex([x, y, z - 0.6 * radius], [0, 0, 1]);
  const ring           = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    ring.push(m.vertex([x + Math.cos(a) * radius * 0.72, y + Math.sin(a) * radius * 0.72, z - 0.55 * radius], [0, 0, 1]));
  }
  for (let i = 0; i < sides; i++) m.triangle(middle, ring[i], ring[(i + 1) % sides]);
  m.paint({ color: [0.07, 0.07, 0.08], rough: 0.4, metal: 0.9, glow: 0 });
  for (const r of [0.34, 0.62]) {
    m.grid(sides, 2, true, (i, j) => {
      const a = (i / sides) * Math.PI * 2;
      return [x + Math.cos(a) * radius * (r + 0.02 * j), y + Math.sin(a) * radius * (r + 0.02 * j), z - (0.36 - 0.08 * (j % 2)) * radius];
    });
  }
  // Các cánh hướng dòng xếp quanh vành ngoài như nắp phụt đóng mở được.
  m.paint({ color: [0.24, 0.23, 0.24], rough: 0.36, metal: 0.95 });
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.5) / 14) * Math.PI * 2;
    const c = Math.cos(a);
    const s = Math.sin(a);
    m.box([x + c * radius * 1.0, y + s * radius * 1.0, z + 0.1 * radius], [radius * 0.045, radius * 0.17, radius * 0.24], [[c, s, 0], [-s, c, 0], [0, 0, 1]]);
  }
}

/** Thân chính: mũi nhọn thấp, phình ở buồng lái, thắt lại trước động cơ. */
const BODY            = [
  { z: -6.4, y: -0.12, w: 0.05, h: 0.04, n: 2 },
  { z: -5.2, y: -0.08, w: 0.34, h: 0.16, n: 2.2 },
  { z: -3.6, y: 0.0, w: 0.62, h: 0.32, n: 2.5 },
  { z: -1.8, y: 0.08, w: 0.92, h: 0.5, n: 2.8 },
  { z: 0.2, y: 0.14, w: 1.12, h: 0.6, n: 3 },
  { z: 2.0, y: 0.14, w: 1.0, h: 0.62, n: 2.8 },
  { z: 3.5, y: 0.12, w: 0.76, h: 0.7, n: 2.2 },
];

const painted = (m             )              => m.paint({ color: [1, 1, 1], layer: SKIN.paint, rough: 0.3, metal: 0.5, glow: 0 });

/** Cánh mũi hai nhánh bên phải, tạo dáng càng cua. */
function canard(m             )       {
  painted(m);
  wing(m, [0.35, -0.06, -4.4], [0.6, -0.04, -2.4], [1.55, -0.2, -4.7], [1.5, -0.2, -3.7], 0.07, 0.03);
  m.paint({ color: [0.4, 0.4, 0.424], layer: SKIN.metal, rough: 0.3, metal: 0.95, glow: 0 });
  m.beam([1.5, -0.2, -5.6], [1.52, -0.2, -3.6], 0.045, 0.07);
  m.paint({ color: [0.2, 0.85, 1], layer: SKIN.metal, rough: 0.5, metal: 0, glow: 0.2 });
  m.box([1.5, -0.2, -5.62], [0.05, 0.03, 0.05]);
}

/**
 * Mặt cắt mũi tàu nhìn từ ghế phi công, t = 0 ở đầu mũi. Thân thật nhìn dọc từ sau tới chỉ còn là một vòm tròn, nên ở đây
 * chiều rộng và chiều cao được tính theo góc nhìn từ mắt, để đường viền thành hình mũi nhọn thuôn đều.
 */
function noseAt(t        )          {
  const ahead = 6.15 - 4.4 * t;
  const top = PILOT_EYE[1] - (0.176 + 0.086 * t) * ahead;
  const w = (0.004 + 0.21 * t ** 0.9) * ahead;
  const h = w * 0.7 + 0.02;
  return { z: PILOT_EYE[2] - ahead, y: top - h, w, h, n: 2 + 0.6 * t };
}

/** Phần mũi tàu nhìn thấy được qua kính. Từ mặt bảng đồng hồ trở về sau thì khoang lái đã che hết. */
export function buildNose()           {
  const m = new MeshBuilder();
  const surface = (sides        , from        , to        , lift        )       => m.grid(sides, 30, from === 0 && to === 2, (i, j) => {
    const s = noseAt(j / 30);
    const angle = lerp(from, to, i / sides) * Math.PI;
    const c = Math.cos(angle);
    const q = Math.sin(angle);
    const k = Math.pow(Math.abs(c) ** s.n + Math.abs(q) ** s.n, -1 / s.n);
    return [c * k * s.w, s.y + q * k * s.h + lift, s.z];
  });
  painted(m);
  surface(36, 0, 2, 0);
  // Dải sơn đen mờ chạy giữa mũi, để nắng không hắt ngược vào mắt phi công.
  m.paint({ color: [0.016, 0.017, 0.02], layer: SKIN.metal, rough: 0.82, metal: 0.05, glow: 0 });
  surface(12, 0.33, 0.67, 0.008);
  // Que đo gió ở đầu mũi.
  m.paint({ color: [0.3, 0.3, 0.32], layer: SKIN.metal, rough: 0.35, metal: 0.95 });
  m.tube([[0, -0.05, -6.35], [0, -0.05, -7.2]], (t) => 0.02 - 0.013 * t, 10);
  const [v0, i0] = m.mark;
  canard(m);
  m.mirrorFrom(v0, i0);
  return m.build();
}

export function buildShip()           {
  const m = new MeshBuilder();
  const paint = ()              => painted(m);
  const carbon = (tone = 0.03)              => m.paint({ color: [tone, tone, tone * 1.15], layer: SKIN.metal, rough: 0.46, metal: 0.55, glow: 0 });
  const metal = (tone = 0.32)              => m.paint({ color: [tone, tone, tone * 1.06], layer: SKIN.metal, rough: 0.3, metal: 0.95, glow: 0 });
  const glow = (color      , power        )              => m.paint({ color, layer: SKIN.metal, rough: 0.5, metal: 0, glow: power });

  paint();
  hull(m, 0, BODY, 36, 44);

  // Buồng lái bằng kính sẫm và khung viền.
  m.paint({ color: [0.012, 0.016, 0.022], layer: SKIN.glass, rough: 0.06, metal: 0.1, glow: 0 });
  hull(m, 0, [
    { z: -3.3, y: 0.24, w: 0.06, h: 0.05, n: 2 },
    { z: -2.3, y: 0.46, w: 0.38, h: 0.26, n: 2 },
    { z: -1.0, y: 0.6, w: 0.52, h: 0.38, n: 2 },
    { z: 0.3, y: 0.62, w: 0.46, h: 0.33, n: 2.1 },
    { z: 1.3, y: 0.58, w: 0.2, h: 0.2, n: 2.2 },
  ], 24, 22);
  // Sống lưng chạy từ sau buồng lái tới đuôi.
  carbon(0.045);
  hull(m, 0, [
    { z: 0.6, y: 0.7, w: 0.1, h: 0.12, n: 2.4 },
    { z: 1.5, y: 0.78, w: 0.3, h: 0.26, n: 3 },
    { z: 3.0, y: 0.72, w: 0.34, h: 0.26, n: 3.2 },
    { z: 3.9, y: 0.6, w: 0.24, h: 0.16, n: 3 },
  ], 18, 14);
  // Dải đèn đuôi và khe tản nhiệt trên lưng.
  for (let i = 0; i < 6; i++) {
    carbon(0.02);
    m.box([0, 1.0 - i * 0.012, 1.55 + i * 0.27], [0.2, 0.035, 0.07]);
  }
  glow([1, 0.12, 0.06], 0.34);
  m.box([0, 0.86, 3.86], [0.15, 0.035, 0.03]);


  const [v0, i0] = m.mark;
  // Cánh chính vuốt về sau, hơi cụp xuống rồi nối vào động cơ đầu cánh.
  paint();
  wing(m, [0.7, 0.12, -1.7], [0.8, 0.1, 2.5], [3.0, -0.08, 0.3], [3.0, -0.08, 2.7], 0.2, 0.1);
  canard(m);

  // Hai vây lưng choãi ra hai bên.
  wing(m, [0.34, 0.72, 2.0], [0.34, 0.72, 3.7], [0.86, 1.55, 3.2], [0.84, 1.5, 4.0], 0.055, 0.02);
  // Cửa hút gió hai bên thân.
  carbon(0.03);
  hull(m, 1.12, [
    { z: -1.7, y: -0.02, w: 0.28, h: 0.24, n: 4 },
    { z: -0.8, y: 0.0, w: 0.34, h: 0.32, n: 4 },
    { z: 1.4, y: 0.02, w: 0.32, h: 0.32, n: 3.4 },
    { z: 2.8, y: 0.05, w: 0.16, h: 0.2, n: 2.6 },
  ], 20, 16);
  m.paint({ color: [0.004, 0.004, 0.005], layer: SKIN.metal, rough: 0.9, metal: 0, glow: 0 });
  m.box([1.12, -0.02, -1.71], [0.23, 0.18, 0.02]);

  // Vỏ động cơ đầu cánh.
  paint();
  hull(m, 3.15, [
    { z: -2.3, y: -0.14, w: 0.05, h: 0.05, n: 2 },
    { z: -1.6, y: -0.13, w: 0.3, h: 0.28, n: 2.1 },
    { z: -0.2, y: -0.12, w: 0.5, h: 0.46, n: 2.4 },
    { z: 1.6, y: -0.12, w: 0.54, h: 0.5, n: 2.5 },
    { z: 3.1, y: -0.12, w: 0.48, h: 0.46, n: 2.1 },
  ], 26, 28);
  metal(0.28);
  for (const z of [0.5, 1.9]) {
    m.grid(26, 3, true, (i, j) => {
      const a = (i / 26) * Math.PI * 2;
      const r = [0.5, 0.585, 0.585, 0.5][j];
      return [3.15 + Math.cos(a) * r, -0.12 + Math.sin(a) * r * 0.94, z + [0, 0.03, 0.13, 0.16][j]];
    });
  }
  glow([0.15, 0.8, 1], 0.17);
  m.box([3.72, -0.12, 0.9], [0.015, 0.035, 0.62]);
  // Vây đầu cánh: một chiếc vểnh lên, một chiếc cụp xuống.
  paint();
  wing(m, [3.3, 0.2, 0.7], [3.3, 0.2, 2.9], [4.25, 1.25, 2.3], [4.2, 1.2, 3.4], 0.09, 0.03);
  wing(m, [3.35, -0.4, 1.0], [3.3, -0.4, 2.8], [3.95, -0.95, 2.2], [3.9, -0.92, 3.0], 0.06, 0.025);
  glow([1, 0.14, 0.05], 0.3);
  m.box([4.23, 1.23, 3.42], [0.03, 0.05, 0.05]);
  // Ống dẫn và chi tiết cơ khí ở gốc cánh.
  metal(0.22);
  m.tube([[0.95, 0.42, 0.5], [1.35, 0.36, 1.2], [1.4, 0.3, 2.2], [0.9, 0.36, 3.1]], () => 0.055, 10);
  m.tube([[0.8, 0.5, 0.9], [1.12, 0.46, 1.5], [1.14, 0.4, 2.3], [0.75, 0.42, 3.2]], () => 0.038, 8);
  carbon(0.05);
  m.box([2.0, 0.09, 1.9], [0.42, 0.045, 0.34]);
  m.box([2.0, 0.13, 1.9], [0.3, 0.03, 0.22]);
  for (let i = 0; i < 5; i++) m.box([1.76 + i * 0.12, 0.165, 1.9], [0.022, 0.02, 0.2]);
  nozzle(m, [3.15, -0.12, 3.75], 0.44);
  m.mirrorFrom(v0, i0);

  nozzle(m, [0, 0.12, 4.35], 0.62);
  // Bụng tàu có dải đệm từ trường.
  carbon(0.025);
  m.box([0, -0.5, 0.6], [0.5, 0.06, 2.0]);
  glow([0.1, 0.5, 1], 0.12);
  m.box([0, -0.57, 0.6], [0.09, 0.015, 1.7]);
  return m.build();
}

/** Bản ít chi tiết cho phép đổ bóng nhanh vẫn dùng chung lưới, nên ở đây chỉ cần hàm bán kính thân tàu. */
export const shipBodyRadius = (z        )         => 1.1 * smoothstep(-6.4, -1, z);
