// Khoang lái nhìn từ ghế phi công, dựng bằng code. Dùng chung hệ trục với tàu: mũi hướng về -z, x sang phải, y lên trên.
// Mọi kích thước được phóng to khoảng gấp đôi quanh mắt. Hình nhìn thấy không đổi, mà chi tiết gần không bị cắt mất.
import { add, cross, lerp, normalize, scale, sub,           } from "@/engine/math.js";
import {                MeshBuilder } from "@/engine/mesh.js";

/** Vị trí mắt phi công so với tâm tàu. */
export const PILOT_EYE       = [0, 1.06, -0.35];

/** Loại bề mặt mà shader của khoang lái hiểu. */
const SKIN = { matte: 0, metal: 1, screen: 2, strip: 3, warning: 4, lamp: 5 }         ;

/** Ba màn hình trên mặt bảng đồng hồ. */
export const SCREEN = { road: 0, engines: 1, attitude: 2 }         ;

/** Hai thanh khung kính mỗi bên và vòm nối trên đầu, tính từ mắt. Shader cũng dùng để hắt bóng khung lên mặt bảng. */
export const FRAME_LINES                                       = [
  [[-1.47, -0.42, -1.42], [-1.24, 0.2, -1.28]], [[-1.24, 0.2, -1.28], [-0.87, 0.88, -0.98]],
  [[1.47, -0.42, -1.42], [1.24, 0.2, -1.28]], [[1.24, 0.2, -1.28], [0.87, 0.88, -0.98]],
  [[-0.87, 0.88, -0.98], [0, 0.98, -0.98]], [[0, 0.98, -0.98], [0.87, 0.88, -0.98]],
];

const HALF_WIDTH = 1.56;

/** Mép trên của bảng đồng hồ: hai đầu cong về phía phi công, ở giữa nhô lên một chút che nắng cho đồng hồ. */
function edge(x        )       {
  const k = x / HALF_WIDTH;
  return [x, -0.49 + 0.022 * Math.exp(-((x / 0.52) ** 4)) + 0.045 * k ** 4, -1.62 + 0.24 * k * k];
}

/** Điểm trên mặt bảng dựng đứng dưới mép: t = 0 ở trên, t = 1 ở dưới. */
function face(x        , t        )       {
  const [, y, z] = edge(x);
  return [x, y - 0.085 - t * 0.62, z - 0.05 + t * 0.4];
}

const local = (p      )       => add(p, PILOT_EYE);

class CockpitBuilder extends MeshBuilder {
  /** Bốn đỉnh theo thứ tự dưới trái, dưới phải, trên phải, trên trái; uv chạy từ góc dưới trái. */
  panel(center      , right      , up      , ao = 1)       {
    const at = (x        , y        )       => local(add(center, add(scale(right, x), scale(up, y))));
    this.quad(at(-1, -1), at(1, -1), at(1, 1), at(-1, 1), ao);
  }

  /** Thanh khung có mặt cắt dẹt, mặt rộng luôn quay về phía mắt nên không bị xoắn dọc đường cong. offset đẩy thanh ra xa mắt. */
  rail(path        , halfWidth        , halfDepth        , offset = 0)       {
    const last = path.length - 1;
    const rings = path.map((p, k) => {
      const along = normalize(sub(path[Math.min(k + 1, last)], path[Math.max(k - 1, 0)]));
      const side = normalize(cross(p, along));
      return { p, side, out: normalize(cross(along, side)) };
    });
    const sides = 20;
    this.grid(sides, last, true, (i, j) => {
      const { p, side, out } = rings[j];
      const angle = (i / sides) * Math.PI * 2;
      const round = (x        )         => Math.sign(x) * Math.abs(x) ** 0.6;
      return local(add(p, add(scale(side, round(Math.cos(angle)) * halfWidth), scale(out, round(Math.sin(angle)) * halfDepth + offset))));
    });
  }

  block(center      , half      , axes                     )       {
    this.box(local(center), half, axes);
  }
}

/** Màn hình có viền nổi, đặt trên mặt bảng quanh điểm (x, t). */
function screen(m                , id        , x        , t        , halfWidth        , halfHeight        )       {
  const right = normalize(sub(face(x + 0.05, t), face(x - 0.05, t)));
  const up = normalize(sub(face(x, t - 0.05), face(x, t + 0.05)));
  const out = normalize(cross(right, up));
  const center = add(face(x, t), scale(out, 0.02));
  m.paint({ color: [0.045, 0.047, 0.052], layer: SKIN.metal, rough: 0.42, metal: 0.7, glow: 0, sway: 0 });
  const rim = 0.018;
  for (const side of [-1, 1]) {
    m.block(add(center, scale(right, side * (halfWidth + rim))), [rim, halfHeight + rim * 2, 0.022], [right, up, out]);
    m.block(add(center, scale(up, side * (halfHeight + rim))), [halfWidth, rim, 0.022], [right, up, out]);
  }
  // Hàng nút bấm dưới màn hình.
  m.paint({ color: [0.12, 0.125, 0.135], layer: SKIN.matte, rough: 0.6, metal: 0.1 });
  const keys = Math.round(halfWidth / 0.042);
  for (let i = 0; i < keys; i++) m.block(add(center, add(scale(right, ((i + 0.5) / keys - 0.5) * halfWidth * 1.9), scale(up, -halfHeight - 0.062))), [0.026, 0.013, 0.016], [right, up, out]);
  m.paint({ color: [0.01, 0.014, 0.018], layer: SKIN.screen, rough: 0.12, metal: 0, sway: id / 255 });
  m.panel(center, scale(right, halfWidth), scale(up, halfHeight));
  m.paint({ sway: 0 });
}

function dashboard(m                )       {
  const columns = 56;
  const spread = (i        )         => ((i / columns) * 2 - 1) * HALF_WIDTH;
  // Mặt trên bọc da tối màu để không hắt nắng vào mắt.
  const hood                          = [[-0.34, -1.0], [-0.09, -0.42], [-0.012, -0.12], [0, -0.035], [-0.004, 0.0], [-0.022, 0.02], [-0.05, 0.012], [-0.07, -0.03], [-0.085, -0.055]];
  m.paint({ color: [0.026, 0.027, 0.03], layer: SKIN.matte, rough: 0.86, metal: 0, glow: 0 });
  m.grid(columns, hood.length - 1, false, (i, j) => {
    const [x, y, z] = edge(spread(i));
    return local([x, y + hood[j][0], z + hood[j][1]]);
  }, (_, j) => (j < 6 ? 1 : 0.5));
  // Đường chỉ khâu chạy dọc mép.
  m.paint({ color: [0.3, 0.13, 0.05], layer: SKIN.matte, rough: 0.8 });
  for (let i = 0; i < 74; i++) {
    const x = ((i + 0.5) / 74 - 0.5) * 2 * (HALF_WIDTH - 0.1);
    const [, y, z] = edge(x);
    m.block([x, y - 0.0125, z + 0.0165], [0.0105, 0.0022, 0.0022]);
  }
  // Mặt bảng đồng hồ, tối dần khi xuống dưới.
  m.paint({ color: [0.05, 0.053, 0.06], layer: SKIN.metal, rough: 0.55, metal: 0.45 });
  m.grid(columns, 6, false, (i, j) => local(face(spread(i), (j / 6) * 1.25)), (_, j) => 0.62 - 0.07 * j);

  // Dải đèn năng lượng chạy trên mép, u = 0 ở đầu trái và 1 ở đầu phải.
  m.paint({ color: [1, 1, 1], layer: SKIN.strip, rough: 0.4, metal: 0 });
  m.grid(80, 1, false, (i, j) => {
    const x = ((i / 80) * 2 - 1) * (HALF_WIDTH - 0.2);
    const [, y, z] = edge(x);
    return local([x, y - 0.026 - j * 0.014, z + 0.0235 - j * 0.001]);
  });

  screen(m, SCREEN.road, 0, 0.24, 0.35, 0.105);
  screen(m, SCREEN.engines, -0.7, 0.26, 0.2, 0.105);
  screen(m, SCREEN.attitude, 0.7, 0.26, 0.2, 0.105);

  for (const side of [-1, 1]) {
    // Đèn cảnh báo vỏ tàu và đèn phanh cánh, đặt ngay dưới mép che nắng.
    const x = side * 0.445;
    const right = normalize(sub(face(x + 0.05, 0.1), face(x - 0.05, 0.1)));
    const up = normalize(sub(face(x, 0), face(x, 0.2)));
    const out = normalize(cross(right, up));
    const at = (t        )       => add(face(x, t), scale(out, 0.012));
    m.paint({ color: [0.05, 0.05, 0.055], layer: SKIN.metal, rough: 0.4, metal: 0.7, glow: 0 });
    m.block(at(0.17), [0.044, 0.034, 0.016], [right, up, out]);
    m.block(at(0.31), [0.044, 0.034, 0.016], [right, up, out]);
    m.paint({ color: [1, 0.06, 0.03], layer: SKIN.warning, rough: 0.3, metal: 0, sway: 0 });
    m.panel(add(at(0.17), scale(out, 0.018)), scale(right, 0.036), scale(up, 0.026));
    // sway của đèn phanh: 1 là cánh trái, 2 là cánh phải.
    m.paint({ color: [1, 0.42, 0.05], sway: (side < 0 ? 1 : 2) / 255 });
    m.panel(add(at(0.31), scale(out, 0.018)), scale(right, 0.036), scale(up, 0.026));
    m.paint({ sway: 0 });

    // Khe gió và hàng công tắc gạt ở hai đầu bảng.
    m.paint({ color: [0.02, 0.02, 0.023], layer: SKIN.metal, rough: 0.5, metal: 0.6 });
    for (let i = 0; i < 5; i++) m.block(add(face(side * 1.2, 0.1 + i * 0.05), [0, 0, 0.012]), [0.15, 0.006, 0.02]);
    for (let i = 0; i < 5; i++) {
      const p = face(side * (1.02 + i * 0.09), 0.52);
      m.paint({ color: [0.09, 0.092, 0.1], layer: SKIN.metal, rough: 0.35, metal: 0.9 });
      m.block(add(p, [0, 0, 0.01]), [0.024, 0.024, 0.012]);
      m.beam(local(add(p, [0, 0, 0.015])), local(add(p, [0, i % 2 ? 0.034 : -0.03, 0.075])), 0.0075);
      m.paint({ color: i === 2 ? [1, 0.5, 0.1] : [0.15, 0.85, 1], layer: SKIN.lamp, rough: 0.4, metal: 0, glow: 0.3 });
      m.block(add(face(side * (1.02 + i * 0.09), 0.44), [0, 0, 0.012]), [0.009, 0.006, 0.008]);
      m.paint({ glow: 0 });
    }
  }
}

/** Khung kính: thanh dẹt có gờ, bên trong lót da tối. */
function canopy(m                )       {
  for (const side of [-1, 1]) {
    const at = (x        , y        , z        )       => [side * x, y, z];
    const path = [at(1.56, -0.62, -1.46), at(1.47, -0.42, -1.42), at(1.38, -0.12, -1.36), at(1.24, 0.2, -1.28), at(1.07, 0.54, -1.15), at(0.87, 0.88, -0.98), at(0.6, 1.1, -0.68), at(0.42, 1.18, -0.2), at(0.4, 1.18, 0.5)];
    m.paint({ color: [0.075, 0.078, 0.086], layer: SKIN.metal, rough: 0.48, metal: 0.55, glow: 0 });
    m.rail(path, 0.052, 0.034);
    // Gioăng cao su bám dọc mặt ngoài.
    m.paint({ color: [0.012, 0.012, 0.013], layer: SKIN.matte, rough: 0.9, metal: 0 });
    m.rail(path, 0.066, 0.016, 0.042);
    // Đinh ốc trên khung.
    m.paint({ color: [0.1, 0.1, 0.105], layer: SKIN.metal, rough: 0.4, metal: 0.9 });
    for (let i = 1; i < 5; i++) {
      for (const k of [0.25, 0.75]) {
        const p       = [0, 1, 2].map((a) => lerp(path[i][a], path[i + 1][a], k))        ;
        m.block(add(p, scale(normalize(p), -0.034)), [0.0036, 0.0036, 0.0045]);
      }
    }
    // Bậu cửa chạy về phía sau.
    m.paint({ color: [0.06, 0.062, 0.068], layer: SKIN.metal, rough: 0.5, metal: 0.5 });
    m.rail([at(1.5, -0.46, -1.42), at(1.56, -0.42, -1.0), at(1.6, -0.4, -0.4), at(1.6, -0.4, 0.6)], 0.066, 0.05);
  }
  // Vòm nối hai khung phía trên đầu, chỉ thấy khi góc nhìn mở rộng.
  m.paint({ color: [0.075, 0.078, 0.086], layer: SKIN.metal, rough: 0.48, metal: 0.55 });
  m.rail([-0.87, -0.45, 0, 0.45, 0.87].map((x)       => [x, 0.88 + 0.1 * (1 - (x / 0.87) ** 2), -0.98]), 0.05, 0.034);
}

/** Vách khoang và bệ điều khiển hai bên ghế. */
function consoles(m                )       {
  for (const side of [-1, 1]) {
    const at = (x        , y        , z        )       => local([side * x, y, z]);
    m.paint({ color: [0.036, 0.037, 0.041], layer: SKIN.matte, rough: 0.8, metal: 0, glow: 0 });
    // Vách nghiêng từ bậu cửa xuống sàn.
    m.grid(10, 5, false, (i, j) => {
      const z = lerp(-1.62, 0.7, i / 10);
      const k = j / 5;
      return at(lerp(1.6, 1.28, k * k), lerp(-0.4, -1.5, k), z);
    }, (_, j) => 0.75 - 0.1 * j, side < 0);
    m.paint({ color: [0.02, 0.021, 0.024], layer: SKIN.matte, rough: 0.82, metal: 0 });
    m.box(at(1.17, -0.86, -0.55), [0.25, 0.09, 0.86]);
    // Hai nẹp kim loại dọc bệ và các tấm bảng điều khiển ghép.
    m.paint({ color: [0.07, 0.072, 0.08], layer: SKIN.metal, rough: 0.5, metal: 0.6 });
    for (const x of [0.945, 1.395]) m.box(at(x, -0.768, -0.55), [0.012, 0.006, 0.86]);
    for (let i = 0; i < 4; i++) m.box(at(1.17, -0.7685, -1.12 + i * 0.32), [0.195, 0.0045, 0.142]);
    // Núm xoay và đèn trên bệ.
    for (let i = 0; i < 6; i++) {
      const z = -1.2 + i * 0.16;
      m.paint({ color: [0.11, 0.112, 0.12], layer: SKIN.metal, rough: 0.3, metal: 0.9 });
      m.tube([at(1.09, -0.77, z), at(1.09, -0.725, z)], () => 0.03, 14);
      m.paint({ color: i % 3 === 0 ? [1, 0.5, 0.12] : [0.12, 0.8, 1], layer: SKIN.lamp, rough: 0.4, metal: 0, glow: 0.26 });
      m.box(at(1.25, -0.765, z), [0.034, 0.006, 0.018]);
      m.paint({ glow: 0 });
    }
  }
  // Sàn khoang tối, chặn mọi khe hở nhìn xuống bụng tàu.
  m.paint({ color: [0.012, 0.012, 0.014], layer: SKIN.matte, rough: 0.95, metal: 0 });
  m.grid(4, 4, false, (i, j) => local([lerp(-1.7, 1.7, i / 4), -1.12 - 0.2 * (j / 4), lerp(-1.75, 0.8, j / 4)]), () => 0.15, true);
}

export function buildCockpit()           {
  const m = new CockpitBuilder();
  dashboard(m);
  canopy(m);
  consoles(m);
  return m.build();
}

/** Tấm kính cong trước mặt, vẽ sau cùng thành một lớp phản chiếu mỏng. */
export function buildWindshield()           {
  const m = new MeshBuilder();
  m.paint({ color: [1, 1, 1], layer: 0, rough: 0.05, metal: 0, glow: 0 });
  m.grid(36, 18, false, (i, j) => {
    const across = lerp(-1.25, 1.25, i / 36);
    const lift = lerp(-0.34, 1.2, j / 18);
    // Kính phải nằm hẳn bên ngoài khung ở mọi chỗ, nếu không khung sẽ bị cắt thành hai màu.
    const radius = 2.22 - 0.42 * Math.sin(Math.max(0, lift));
    return local([Math.sin(across) * Math.cos(lift) * radius, Math.sin(lift) * radius, -Math.cos(across) * Math.cos(lift) * radius]);
  });
  return m.build();
}
