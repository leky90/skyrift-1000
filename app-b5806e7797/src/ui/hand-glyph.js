// Bàn tay mẫu vẽ bằng nét: dùng cho hologram khi lái bằng bàn phím và cho bảng hướng dẫn luyện tập.
import { lerp } from "@/engine/math.js";
import { BONES } from "@/hands/types.js";
                                             

/** Khung bàn tay phải mẫu, đơn vị là chiều dài lòng bàn tay. */
const OPEN_HAND                                           = [
  [0, 0.62], [-0.34, 0.36], [-0.62, 0.08], [-0.82, -0.18], [-0.98, -0.4],
  [-0.3, -0.32], [-0.36, -0.74], [-0.39, -1.0], [-0.41, -1.22], [-0.06, -0.38], [-0.07, -0.86], [-0.07, -1.15], [-0.07, -1.4],
  [0.17, -0.33], [0.21, -0.77], [0.24, -1.04], [0.26, -1.27], [0.38, -0.2], [0.48, -0.53], [0.54, -0.74], [0.59, -0.94],
];
const CLOSED_HAND                                           = [
  [0, 0.62], [-0.34, 0.36], [-0.5, 0.1], [-0.38, -0.12], [-0.1, -0.1],
  [-0.3, -0.32], [-0.34, -0.56], [-0.28, -0.3], [-0.24, -0.08], [-0.06, -0.38], [-0.07, -0.63], [-0.05, -0.32], [-0.03, -0.06],
  [0.17, -0.33], [0.18, -0.55], [0.17, -0.28], [0.15, -0.04], [0.38, -0.2], [0.4, -0.42], [0.35, -0.2], [0.3, 0],
];

/** Vị trí một khớp khi bàn tay khép lại một phần: close bằng 0 là xoè, bằng 1 là nắm. side bằng -1 là tay trái. */
export function poseJoint(index        , close        , side        , size        )                   {
  const [ox, oy] = OPEN_HAND[index];
  const [fx, fy] = CLOSED_HAND[index];
  return [lerp(ox, fx, close) * side * size, lerp(oy, fy, close) * size];
}

export function drawHandGlyph(pen     , x        , y        , size        , side        , close        , ink     , alpha        )       {
  const { c } = pen;
  const joints = OPEN_HAND.map((_, i) => poseJoint(i, close, side, size));
  pen.fill(() => pen.polygon([0, 1, 5, 9, 13, 17].map((i) => [x + joints[i][0], y + joints[i][1]]         )), ink, 0.3 * alpha);
  c.lineCap = "round";
  pen.stroke(() => {
    for (const [a, b] of BONES) {
      c.moveTo(x + joints[a][0], y + joints[a][1]);
      c.lineTo(x + joints[b][0], y + joints[b][1]);
    }
  }, ink, alpha, 2.3 * pen.unit, 0);
  c.lineCap = "butt";
}
