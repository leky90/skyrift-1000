// Biến toạ độ khớp tay thành lệnh lái. Toàn bộ là phép tính thuần nên kiểm thử được không cần camera.
import { clamp, damp, saturate, smoothstep } from "@/engine/math.js";
import { JOINT,                          } from "@/hands/types.js";

const MIN_CONFIDENCE = 0.25;
/** Giữ lại bàn tay thêm một lúc khi camera lỡ mất vài khung hình. */
const HOLD_SECONDS = 0.28;
/** Vision đôi khi mất dấu một nắm tay chặt. Nếu tay đang khép lại lúc biến mất thì coi như vẫn đang nắm thêm chừng này. */
const CLOSED_HOLD_SECONDS = 1.6;
const CLOSING_OPENNESS = 0.72;

/** Bộ lọc One Euro: mượt khi tay đứng yên, bám nhanh khi tay di chuyển. */
export class OneEuro {
          value = 0;
          slope = 0;
          started = false;
                   minCutoff        ;
                   beta        ;

  constructor(minCutoff        , beta        ) {
    this.minCutoff = minCutoff;
    this.beta = beta;
  }

  push(x        , dt        )         {
    if (!this.started) {
      this.started = true;
      this.value = x;
      return x;
    }
    const smoothing = (cutoff        )         => 1 / (1 + 1 / (2 * Math.PI * cutoff * dt));
    const slope = (x - this.value) / dt;
    this.slope += (slope - this.slope) * smoothing(1.2);
    this.value += (x - this.value) * smoothing(this.minCutoff + this.beta * Math.abs(this.slope));
    return this.value;
  }

  reset()       {
    this.started = false;
    this.slope = 0;
  }
}

                            
                   
                                                                 
                  
                                 
               
                                     
                   
                
                 
              
 

class HandSlot {
           state            = {
    present: false,
    joints: Array.from({ length: 21 }, () => ({ x: 0, y: 0, confidence: 0 })),
    palm: { x: 0, y: 0 },
    size: 0.1,
    openness: 1,
    fist: false,
    pinch: false,
    age: 0,
  };
                   filters = Array.from({ length: 42 }, () => new OneEuro(2.4, 9));
          missing = 0;

  update(hand                 , dt        , aspect        )       {
    const s = this.state;
    if (!hand) {
      this.missing += dt;
      const closing = s.present && s.openness < CLOSING_OPENNESS;
      if (closing && this.missing > dt) s.fist = true;
      if (this.missing > (closing ? CLOSED_HOLD_SECONDS : HOLD_SECONDS) && s.present) {
        s.present = false;
        s.fist = false;
        s.pinch = false;
        s.age = 0;
        for (const f of this.filters) f.reset();
      }
      return;
    }
    this.missing = 0;
    s.present = true;
    s.age += dt;
    hand.points.forEach((p, i) => {
      const joint = s.joints[i];
      joint.confidence = p.confidence;
      // Khớp bị che thì giữ vị trí cũ thay vì nhảy lung tung.
      if (p.confidence < MIN_CONFIDENCE && s.age > dt * 2) return;
      joint.x = this.filters[i * 2].push(p.x, dt);
      joint.y = this.filters[i * 2 + 1].push(p.y, dt);
    });
    s.palm = palmCenter(s.joints);
    s.size = palmSize(s.joints, aspect);
    const openness = handOpenness(hand.points, aspect);
    s.openness = damp(s.openness, openness, 22, dt);
    // Hai ngưỡng khác nhau để nắm tay không bị nhấp nháy ở vùng lưng chừng.
    s.fist = s.fist ? s.openness < 0.5 : s.openness < 0.32;
    const spread = distance(hand.points[JOINT.thumbTip], hand.points[JOINT.indexTip], aspect) / Math.max(s.size, 0.01);
    s.pinch = !s.fist && (s.pinch ? spread < 0.52 : spread < 0.34);
  }
}

                    
                  
                                   
 

function distance(a       , b       , aspect        )         {
  return Math.hypot((a.x - b.x) * aspect, a.y - b.y);
}

function palmCenter(j         )                           {
  const ids = [JOINT.wrist, JOINT.indexBase, JOINT.middleBase, JOINT.ringBase, JOINT.littleBase];
  return { x: ids.reduce((sum, i) => sum + j[i].x, 0) / ids.length, y: ids.reduce((sum, i) => sum + j[i].y, 0) / ids.length };
}

/** Chiều dài từ cổ tay tới gốc ngón giữa, không đổi khi nắm hay xoè tay. */
function palmSize(j         , aspect        )         {
  return distance(j[JOINT.wrist], j[JOINT.middleBase], aspect);
}

/** So khoảng cách đầu ngón tới cổ tay với chiều dài lòng bàn tay. */
export function handOpenness(j         , aspect        )         {
  const palm = Math.max(palmSize(j, aspect), 0.01);
  let sum = 0;
  let weight = 0;
  for (const tip of [JOINT.indexTip, JOINT.middleTip, JOINT.ringTip, JOINT.littleTip]) {
    const w = Math.max(j[tip].confidence, 0.05);
    sum += (distance(j[JOINT.wrist], j[tip], aspect) / palm) * w;
    weight += w;
  }
  return smoothstep(1.0, 1.75, sum / weight);
}

/** Lệnh lái suy ra từ hai tay, cùng các số đo để bàn điều khiển hologram hiển thị. */
                            
                                                            
                
                
               
                                                                           
                
                                      
                 
                                                         
                   
                                                   
                
                  
                   
 

                              
            
                
            
 

export const DEFAULT_CALIBRATION              = { x: 0.5, y: 0.52, angle: 0 };
export const FULL_STEER_ANGLE = (34 * Math.PI) / 180;
/** Nghiêng tay quá góc này thì tàu dựng cánh, và chỉ hạ cánh khi góc xuống dưới mức thứ hai. */
export const KNIFE_ON = (50 * Math.PI) / 180;
export const KNIFE_OFF = (41 * Math.PI) / 180;
/** Giữ nguyên tư thế dựng cánh khi camera mất dấu một tay, vì tay giơ cao dễ ra khỏi khung hình. */
const KNIFE_HOLD_SECONDS = 0.6;
/** Hai tay hiếm khi nắm cùng lúc, nên chờ một chút trước khi coi một nắm tay là phanh. */
const AIRBRAKE_DELAY = 0.1;
const LIFT_RANGE = 0.19;
const DEAD_ZONE = 0.07;

export class YokeMapper {
  calibration              = { ...DEFAULT_CALIBRATION };
  sensitivity = 1;
  aspect = 4 / 3;
                   left = new HandSlot();
                   right = new HandSlot();
          angle = 0;
          knife = 0;
  /** Thời gian camera chỉ thấy một tay trong lúc đang dựng cánh. */
          alone = 0;
          fistSide = 0;
          fistTime = 0;
  /** Thời gian hai tay ở tư thế bất khả thi, dấu hiệu cho thấy trái và phải đã bị gán ngược. */
          twisted = 0;

  get state()                                        {
    return { left: this.left.state, right: this.right.state };
  }

  update(hands           , dt        )            {
    const mirrored = hands.filter((h) => h.p.length === 63 && h.score > 0.2).map(mirror).sort((a, b) => a.center.x - b.center.x).slice(0, 2);
    const step = clamp(dt, 1 / 240, 0.12);
    const [left, right] = this.assign(mirrored);
    this.left.update(left, step, this.aspect);
    this.right.update(right, step, this.aspect);
    return this.read(step);
  }

  /** Lấy tư thế hiện tại làm mốc trung tính. Trả về false nếu chưa thấy đủ hai tay. */
  calibrate()          {
    const l = this.left.state;
    const r = this.right.state;
    if (!l.present || !r.present) return false;
    this.calibration = { x: (l.palm.x + r.palm.x) / 2, y: clamp((l.palm.y + r.palm.y) / 2, 0.3, 0.72), angle: clamp(lineAngle(l, r, this.aspect) ?? 0, -0.25, 0.25) };
    return true;
  }

          read(dt        )            {
    const l = this.left.state;
    const r = this.right.state;
    const count = Number(l.present) + Number(r.present);
    let steer = 0;
    let lift = 0;
    if (count === 2) {
      // Hai tay chạm nhau thì đường nối không còn hướng rõ ràng, nên giữ góc cũ.
      this.angle = wrap((lineAngle(l, r, this.aspect) ?? this.angle + this.calibration.angle) - this.calibration.angle);
      this.alone = 0;
      this.updateKnife();
      steer = this.angle / FULL_STEER_ANGLE;
      lift = (this.calibration.y - (l.palm.y + r.palm.y) / 2) / LIFT_RANGE;
      this.twisted = Math.abs(this.angle) > 2.1 ? this.twisted + dt : 0;
    } else if (count === 1 && this.knife !== 0 && this.alone < KNIFE_HOLD_SECONDS) {
      this.alone += dt;
      steer = this.knife;
    } else if (count === 1) {
      // Chỉ còn một tay: vị trí ngang của tay thay cho góc nghiêng, để người chơi không mất lái đột ngột.
      const one = l.present ? l : r;
      const home = l.present ? 0.27 : 0.73;
      this.knife = 0;
      steer = ((one.palm.x - home) / 0.2) * 0.8;
      lift = (this.calibration.y - one.palm.y) / LIFT_RANGE;
      this.angle = steer * FULL_STEER_ANGLE;
    } else {
      this.angle *= 0.9;
      this.knife = 0;
    }
    return {
      hands: count,
      steer: shape(steer * this.sensitivity),
      lift: shape(lift),
      knife: this.knife,
      boost: l.present && l.fist && r.present && r.fist,
      airbrake: this.readAirbrake(dt),
      angle: this.angle,
      left: l,
      right: r,
    };
  }

  /** Hai ngưỡng khác nhau để tàu không lật qua lật lại khi tay ở sát ngưỡng. */
          updateKnife()       {
    const reach = Math.abs(this.angle) * knifeGain(this.sensitivity);
    const side = Math.sign(this.angle);
    if (this.knife !== 0 && (reach < KNIFE_OFF || side !== this.knife)) this.knife = 0;
    if (this.knife === 0 && reach > KNIFE_ON) this.knife = side;
  }

          readAirbrake(dt        )         {
    const l = this.left.state;
    const r = this.right.state;
    const side = Number(r.present && r.fist) - Number(l.present && l.fist);
    this.fistTime = side !== 0 && side === this.fistSide ? this.fistTime + dt : 0;
    this.fistSide = side;
    return this.fistTime >= AIRBRAKE_DELAY - 1e-6 ? side : 0;
  }

  /**
   * Gán tay trái, tay phải. Khi đã biết hai tay từ trước thì bám theo vị trí gần nhất, vì lúc dựng cánh
   * hai tay nằm trên dưới nhau nên thứ tự trái phải trên hình không còn đáng tin.
   */
          assign(hands            )                                     {
    if (hands.length === 0) return [null, null];
    const l = this.left.state;
    const r = this.right.state;
    const far = (hand          , state           )         => Math.hypot((hand.center.x - state.palm.x) * this.aspect, hand.center.y - state.palm.y);
    if (hands.length === 2) {
      const [a, b] = hands;
      if (this.twisted > 0.4) this.twisted = 0;
      else if (l.present && r.present) return far(a, l) + far(b, r) <= far(b, l) + far(a, r) ? [a, b] : [b, a];
      return [a, b];
    }
    const [only] = hands;
    if (l.present && r.present) return far(only, l) < far(only, r) ? [only, null] : [null, only];
    if (l.present) return [only, null];
    if (r.present) return [null, only];
    return only.center.x < 0.5 ? [only, null] : [null, only];
  }
}

/** Góc của đường nối hai lòng bàn tay. Tay phải thấp hơn tay trái thì góc dương, tức rẽ phải. Trả về null khi hai tay quá gần nhau. */
function lineAngle(l           , r           , aspect        )                {
  const dx = (r.palm.x - l.palm.x) * aspect;
  const dy = r.palm.y - l.palm.y;
  return Math.hypot(dx, dy) < 0.1 ? null : Math.atan2(dy, dx);
}

const wrap = (angle        )         => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Vùng chết nhỏ ở giữa và đường cong mềm để lái chính xác quanh tâm. */
export function shape(x        )         {
  const size = saturate((Math.abs(x) - DEAD_ZONE) / (1 - DEAD_ZONE));
  return Math.sign(x) * size ** 1.25;
}

/** Ngược của shape: phải nghiêng bao nhiêu radian thì lệnh lái đạt tới mức cho trước. */
export function steerAngle(steer        , sensitivity        )         {
  return ((DEAD_ZONE + (1 - DEAD_ZONE) * steer ** 0.8) / sensitivity) * FULL_STEER_ANGLE;
}

/** Góc nghiêng cần vượt qua để dựng cánh, theo độ nhạy đang chọn. */
export const knifeAngle = (sensitivity        )         => KNIFE_ON / knifeGain(sensitivity);

const knifeGain = (sensitivity        )         => clamp(sensitivity, 0.85, 1.2);

function mirror(hand         )           {
  const points          = [];
  for (let i = 0; i < 21; i++) points.push({ x: 1 - hand.p[i * 3], y: hand.p[i * 3 + 1], confidence: hand.p[i * 3 + 2] });
  return { points, center: palmCenter(points) };
}
