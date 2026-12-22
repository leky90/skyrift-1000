// Bộ đồ phi công vẽ lên người chơi trong hình camera: áo liền quần, dây đai, găng tay và mũ có kính mở hoặc đóng.
// Mọi thứ được vẽ bằng code. File này chạy trong worker nên không dùng alias "@/...".
import { BODY_CONFIDENCE, BODY_JOINTS,                } from "./body.js";

export const SUITS = ["off", "open", "closed"]         ;
                                          

export const SUIT_NAMES                       = { off: "không mặc", open: "mở kính mũ", closed: "đóng kính mũ" };

export const nextSuit = (now      )       => SUITS[(SUITS.indexOf(now) + 1) % SUITS.length];

                                                 
                             

/** Đầu người chơi trong khung hình chưa lật gương, tính bằng điểm ảnh. */
                           
            
            
                          
               
               
                                                                                     
               
 

const joint = (body                   , name           , w        , h        , sure = BODY_CONFIDENCE)              => {
  const i = BODY_JOINTS.indexOf(name) * 3;
  return body[i + 2] > sure ? [body[i] * w, body[i + 1] * h] : null;
};
const gap = (a      , b      )         => Math.hypot(a[0] - b[0], a[1] - b[1]);
const middle = (a      , b      )       => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const limit = (x        , low        , high        )         => Math.min(high, Math.max(low, x));

/** Suy ra vị trí, cỡ và hướng của đầu từ mắt, tai, mũi và vai. */
export function readHead(body                          , w        , h        )                  {
  if (!body || body.length !== BODY_JOINTS.length * 3) return null;
  const [left, right, nose, leftEar, rightEar, leftShoulder, rightShoulder] = (["leftEye", "rightEye", "nose", "leftEar", "rightEar", "leftShoulder", "rightShoulder"]         ).map((name) => joint(body, name, w, h));
  if (!left || !right) return null;
  // Khi quay mặt, khoảng cách giữa hai mắt ngắn lại. Lấy số lớn nhất trong ba cách ước lượng để mũ không bị teo.
  const size = Math.max(gap(left, right) * 2.4, leftEar && rightEar ? gap(leftEar, rightEar) * 1.02 : 0, leftShoulder && rightShoulder ? gap(leftShoulder, rightShoulder) * 0.33 : 0);
  if (size < 8) return null;
  const eyes = middle(left, right);
  const center = leftEar && rightEar ? middle(leftEar, rightEar) : eyes;
  const roll = Math.atan2(left[1] - right[1], left[0] - right[0]);
  const across = (p      )         => (p[0] - center[0]) * Math.cos(roll) + (p[1] - center[1]) * Math.sin(roll);
  const drop = size * 0.08;
  return {
    x: (eyes[0] + center[0]) / 2 - Math.sin(roll) * drop,
    y: eyes[1] + Math.cos(roll) * drop,
    size,
    roll,
    turn: nose ? limit(across(nose) / (size * 0.42), -1, 1) : 0,
  };
}

const HOLD_SECONDS = 1.2;

/** Làm mượt vị trí đầu, và giữ nguyên một lúc khi camera mất dấu. */
export class HeadTracker {
          head                  = null;
          lost = 0;

  update(found                 , seconds        )                  {
    if (!found) {
      this.lost += seconds;
      if (this.lost > HOLD_SECONDS) this.head = null;
      return this.head;
    }
    this.lost = 0;
    const old = this.head;
    if (!old) return (this.head = found);
    const jump = Math.hypot(found.x - old.x, found.y - old.y) / found.size;
    const follow = limit(0.4 + jump * 4, 0, 1);
    const blend = (a        , b        , k        )         => a + (b - a) * k;
    this.head = { x: blend(old.x, found.x, follow), y: blend(old.y, found.y, follow), size: blend(old.size, found.size, 0.3), roll: blend(old.roll, found.roll, 0.45), turn: blend(old.turn, found.turn, 0.4) };
    return this.head;
  }
}

                            
               
               
                    
 

/** Hình bàn tay từ 21 khớp, dùng để vẽ găng và để giữ bàn tay không bị mờ khi tách nền. */
export function handShape(p                   , w        , h        )                   {
  if (p.length !== 63) return null;
  const at = (i        )       => [p[i * 3] * w, p[i * 3 + 1] * h];
  return {
    size: gap(at(0), at(9)),
    palm: [0, 1, 5, 9, 13, 17].map(at),
    fingers: [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]].map((ids) => ids.map(at)),
  };
}

/** Tô kín hình bàn tay. thickness là bề dày ngón tay, tính theo chiều dài lòng bàn tay. */
export function fillHands(c         , hands                     , w        , h        , thickness        , color        )       {
  c.fillStyle = c.strokeStyle = color;
  c.lineCap = c.lineJoin = "round";
  for (const p of hands) {
    const shape = handShape(p, w, h);
    if (!shape) continue;
    c.lineWidth = shape.size * thickness;
    line(c, shape.palm, true);
    c.fill();
    c.stroke();
    for (const finger of shape.fingers) {
      line(c, finger);
      c.stroke();
    }
  }
}

function line(c         , points                 , closed = false)       {
  c.beginPath();
  points.forEach((p, i) => (i ? c.lineTo(...p) : c.moveTo(...p)));
  if (closed) c.closePath();
}

/** Tay chân phải thấy khá rõ thì mới vẽ sọc, để sọc không chạy lạc khi khớp bị đoán sai. */
const LIMB_CONFIDENCE = 0.5;
const FABRIC = ["#ee7d36", "#c9571f"]         ;
const PANEL = "#27313d";
const STRAP = "#141a22";
const GLOVE = "#2b3643";
const LIGHT = "#78e2ff";

/** Tô màu vải, dây đai, sọc tay áo và găng lên cả khung hình. Phần thừa ngoài dáng người sẽ được cắt đi sau. */
export function paintFabric(c         , body                          , hands                     , head                 , w        , h        )       {
  const cloth = c.createLinearGradient(0, h * 0.25, 0, h);
  cloth.addColorStop(0, FABRIC[0]);
  cloth.addColorStop(1, FABRIC[1]);
  c.fillStyle = cloth;
  c.fillRect(0, 0, w, h);
  const seen = (name           )              => (body && body.length === BODY_JOINTS.length * 3 ? joint(body, name, w, h, LIMB_CONFIDENCE) : null);
  if (head) {
    const k = head.size;
    const left = seen("leftShoulder") ?? [head.x + k * 1.25, head.y + k * 1.5];
    const right = seen("rightShoulder") ?? [head.x - k * 1.25, head.y + k * 1.5];
    const chest = middle(left, right);
    const leftHip = seen("leftHip") ?? [chest[0] + (left[0] - chest[0]) * 0.72, chest[1] + k * 3.1];
    const rightHip = seen("rightHip") ?? [chest[0] + (right[0] - chest[0]) * 0.72, chest[1] + k * 3.1];
    const waist = middle(leftHip, rightHip);
    const mix = (a      , b      , t        )       => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    c.lineCap = c.lineJoin = "round";
    // Tấm giáp ngực.
    c.fillStyle = PANEL;
    line(c, [mix(chest, left, 0.52), mix(chest, right, 0.52), mix(mix(right, rightHip, 0.55), chest, 0.42), mix(chest, waist, 0.62), mix(mix(left, leftHip, 0.55), chest, 0.42)], true);
    c.fill();
    // Sọc dọc tay áo và ống quần.
    for (const [a, b, d] of [["leftShoulder", "leftElbow", "leftWrist"], ["rightShoulder", "rightElbow", "rightWrist"], ["leftHip", "leftKnee", "leftAnkle"], ["rightHip", "rightKnee", "rightAnkle"]]         ) {
      const path = [seen(a), seen(b), seen(d)].filter((p) => p !== null);
      if (path.length < 2) continue;
      c.strokeStyle = PANEL;
      c.lineWidth = k * 0.2;
      line(c, path);
      c.stroke();
      c.strokeStyle = LIGHT;
      c.lineWidth = k * 0.035;
      line(c, path);
      c.stroke();
    }
    // Hai dây đai chéo xuống khoá ở giữa ngực, rồi xuống hông.
    const buckle = mix(chest, waist, 0.4);
    for (const [shoulder, hip] of [[left, leftHip], [right, rightHip]]         ) {
      const path = [mix(chest, shoulder, 0.62), buckle, mix(waist, hip, 0.8)];
      c.strokeStyle = STRAP;
      c.lineWidth = k * 0.24;
      line(c, path);
      c.stroke();
      c.strokeStyle = "#566577";
      c.lineWidth = k * 0.03;
      line(c, path);
      c.stroke();
    }
    c.fillStyle = "#c9d3dc";
    c.beginPath();
    c.arc(buckle[0], buckle[1], k * 0.2, 0, 7);
    c.fill();
    c.fillStyle = LIGHT;
    c.beginPath();
    c.arc(buckle[0], buckle[1], k * 0.09, 0, 7);
    c.fill();
    // Phù hiệu trên ngực trái.
    const badge = mix(mix(chest, left, 0.72), leftHip, 0.2);
    c.fillStyle = "#f3f7fa";
    c.beginPath();
    c.arc(badge[0], badge[1], k * 0.17, 0, 7);
    c.fill();
    c.fillStyle = "#c2352b";
    line(c, [[badge[0], badge[1] - k * 0.12], [badge[0] + k * 0.1, badge[1] + k * 0.09], [badge[0] - k * 0.1, badge[1] + k * 0.09]], true);
    c.fill();
  }
  fillHands(c, hands, w, h, 0.5, GLOVE);
}

/** Vòng cổ kim loại nối áo với mũ. Vẽ trước mũ để phần trên nằm khuất phía sau. */
export function drawCollar(c         , head          )       {
  inHeadSpace(c, head, () => {
    c.fillStyle = "#0e141b";
    ellipse(c, 0, 0.9, 0.66, 0.24);
    const metal = c.createLinearGradient(-0.8, 0, 0.8, 0);
    for (const [at, color] of [[0, "#4b5866"], [0.25, "#e4ebf0"], [0.5, "#8896a3"], [0.78, "#dfe7ec"], [1, "#45515e"]]         ) metal.addColorStop(at, color);
    c.strokeStyle = metal;
    c.lineWidth = 0.15;
    c.beginPath();
    c.ellipse(0, 0.92, 0.72, 0.25, 0, 0, 7);
    c.stroke();
    c.fillStyle = LIGHT;
    for (const x of [-0.42, 0, 0.42]) c.fillRect(x - 0.05, 1.152 - Math.abs(x) * 0.1, 0.1, 0.035);
  });
}

/**
 * Mũ phi công. Khi mở kính, face được vẽ trong ô kính; khi đóng kính, ô kính là một mặt đặc nên không thấy mặt.
 * face phải là hình người đã tách nền, để ô kính không làm lộ căn phòng phía sau.
 */
export function drawHelmet(c         , head          , closed         , face                 )       {
  const look = head.turn * 0.17;
  inHeadSpace(c, head, () => {
    // Vỏ mũ.
    shellPath(c);
    const shell = c.createRadialGradient(-0.28, -0.62, 0.05, 0, -0.05, 1.25);
    for (const [at, color] of [[0, "#ffffff"], [0.35, "#e6ecf1"], [0.7, "#aeb9c4"], [1, "#56626f"]]         ) shell.addColorStop(at, color);
    c.fillStyle = shell;
    c.fill();
    c.save();
    shellPath(c);
    c.clip();
    // Dải màu chạy qua đỉnh mũ, và phần cằm sẫm màu.
    c.fillStyle = FABRIC[0];
    c.beginPath();
    c.moveTo(look * 0.7 - 0.17, -1.1);
    c.quadraticCurveTo(look - 0.13, -0.7, look - 0.2, -0.3);
    c.lineTo(look + 0.2, -0.3);
    c.quadraticCurveTo(look + 0.13, -0.7, look * 0.7 + 0.17, -1.1);
    c.fill();
    c.fillStyle = PANEL;
    c.beginPath();
    c.moveTo(-0.9, 0.62);
    c.quadraticCurveTo(look, 0.95, 0.9, 0.62);
    c.lineTo(0.9, 1.2);
    c.lineTo(-0.9, 1.2);
    c.fill();
    c.restore();
    // Ốp tai có đèn.
    for (const side of [-1, 1]) {
      const x = side * 0.79 + look * 0.35;
      c.fillStyle = "#1a222c";
      ellipse(c, x, 0.14, 0.13, 0.23);
      c.strokeStyle = LIGHT;
      c.lineWidth = 0.03;
      c.beginPath();
      c.ellipse(x, 0.14, 0.075, 0.15, 0, 0, 7);
      c.stroke();
    }
    // Viền ô kính.
    visorPath(c, look, 0.07);
    c.fillStyle = "#161d26";
    c.fill();
  });
  if (closed) inHeadSpace(c, head, () => drawGlass(c, look));
  else {
    c.save();
    const { x, y, size, roll } = head;
    c.translate(x, y);
    c.rotate(roll);
    c.scale(size, size);
    visorPath(c, look, 0);
    c.clip();
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(face, 0, 0);
    c.restore();
    inHeadSpace(c, head, () => drawOpenVisor(c, look));
  }
}

/** Kính đóng: mặt kính đặc màu tối, ánh hoàng hôn và đường chân trời phản chiếu trên đó. */
function drawGlass(c         , look        )       {
  visorPath(c, look, 0);
  const glass = c.createLinearGradient(0, -0.5, 0, 0.66);
  for (const [at, color] of [[0, "#0b1a33"], [0.42, "#23406d"], [0.56, "#c8703f"], [0.61, "#ffc87a"], [0.66, "#5b2f2a"], [1, "#150f18"]]         ) glass.addColorStop(at, color);
  c.fillStyle = glass;
  c.fill();
  c.save();
  visorPath(c, look, 0);
  c.clip();
  // Đường đua phản chiếu, hội tụ về giữa kính.
  c.strokeStyle = "rgb(255 214 150 / 0.5)";
  c.lineWidth = 0.014;
  for (const x of [-0.6, -0.26, 0.26, 0.6]) {
    c.beginPath();
    c.moveTo(look + x * 0.08, 0.19);
    c.quadraticCurveTo(look + x * 0.5, 0.36, look + x, 0.7);
    c.stroke();
  }
  // Hai vệt sáng cong ở mép trên.
  c.lineCap = "round";
  for (const [radius, width, alpha] of [[0.5, 0.075, 0.5], [0.4, 0.028, 0.32]]         ) {
    c.strokeStyle = `rgb(232 246 255 / ${alpha})`;
    c.lineWidth = width;
    c.beginPath();
    c.ellipse(look, 0.08, radius, radius * 0.86, 0, Math.PI * 1.08, Math.PI * 1.42);
    c.stroke();
  }
  c.restore();
}

/** Kính mở: tấm kính gạt lên trán, bóng đổ ở mép trong và cần micro. */
function drawOpenVisor(c         , look        )       {
  c.save();
  visorPath(c, look, 0);
  c.clip();
  const shade = c.createRadialGradient(look, 0.12, 0.45, look, 0.1, 0.68);
  shade.addColorStop(0, "rgb(6 12 20 / 0)");
  shade.addColorStop(1, "rgb(6 12 20 / 0.62)");
  c.fillStyle = shade;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
  const glass = c.createLinearGradient(0, -0.86, 0, -0.34);
  for (const [at, color] of [[0, "#0d1c36"], [0.5, "#35598c"], [0.8, "#d98247"], [1, "#2a1a20"]]         ) glass.addColorStop(at, color);
  c.fillStyle = glass;
  c.beginPath();
  c.moveTo(look - 0.7, -0.36);
  c.bezierCurveTo(look - 0.62, -0.95, look + 0.62, -0.95, look + 0.7, -0.36);
  c.bezierCurveTo(look + 0.42, -0.56, look - 0.42, -0.56, look - 0.7, -0.36);
  c.fill();
  c.strokeStyle = "#161d26";
  c.lineWidth = 0.035;
  c.stroke();
  c.lineCap = "round";
  c.strokeStyle = "rgb(236 248 255 / 0.55)";
  c.lineWidth = 0.03;
  c.beginPath();
  c.ellipse(look, -0.28, 0.5, 0.45, 0, Math.PI * 1.2, Math.PI * 1.45);
  c.stroke();
  c.strokeStyle = "#10161e";
  c.lineWidth = 0.05;
  c.beginPath();
  c.moveTo(look - 0.55, 0.34);
  c.quadraticCurveTo(look - 0.46, 0.6, look - 0.2, 0.57);
  c.stroke();
  c.fillStyle = "#10161e";
  ellipse(c, look - 0.17, 0.56, 0.075, 0.05);
}

function inHeadSpace(c         , head          , draw            )       {
  c.save();
  c.translate(head.x, head.y);
  c.rotate(head.roll);
  c.scale(head.size, head.size);
  draw();
  c.restore();
}

function ellipse(c         , x        , y        , rx        , ry        )       {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, 7);
  c.fill();
}

function shellPath(c         )       {
  c.beginPath();
  c.moveTo(-0.72, 0.62);
  c.bezierCurveTo(-0.94, 0.1, -0.86, -1.02, 0, -1.02);
  c.bezierCurveTo(0.86, -1.02, 0.94, 0.1, 0.72, 0.62);
  c.bezierCurveTo(0.6, 0.98, 0.32, 1.06, 0, 1.06);
  c.bezierCurveTo(-0.32, 1.06, -0.6, 0.98, -0.72, 0.62);
  c.closePath();
}

/** Ô kính: rộng ở ngang mắt, thu lại ở cằm. grow nới đều ra ngoài để vẽ viền. */
function visorPath(c         , look        , grow        )       {
  const wide = 0.6 + grow;
  const top = -0.44 - grow;
  const low = 0.66 + grow;
  c.beginPath();
  c.moveTo(look, top);
  c.bezierCurveTo(look + wide * 0.8, top, look + wide, -0.26, look + wide, 0.04);
  c.bezierCurveTo(look + wide, 0.42, look + wide * 0.56, low, look, low);
  c.bezierCurveTo(look - wide * 0.56, low, look - wide, 0.42, look - wide, 0.04);
  c.bezierCurveTo(look - wide, -0.26, look - wide * 0.8, top, look, top);
  c.closePath();
}
