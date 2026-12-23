// Đường đua: một đường cong dài 27 km chia thành năm chặng.
// Mọi thứ trong game dùng toạ độ đường đua: s là quãng đường, u là độ lệch ngang, h là độ cao.
import { clamp, lerp, smoothstep,           } from "@/engine/math.js";
import { noise1 } from "@/engine/noise.js";

                                                                     

                       
               
               
                
              
 

                             
                 
                
              
           
              
                
 

export const TRACK_LENGTH = 27000;
/** Phần đường kéo dài sau vạch đích để tàu còn chỗ lướt đi. */
export const RUNOUT = 1600;
export const STEP = 2;
export const START_S = 60;

export const ZONES                  = [
  { biome: "canyon", name: "HẺM ĐỎ", start: 0, end: 7000 },
  { biome: "jungle", name: "RỪNG SÔNG MÙ", start: 7000, end: 13400 },
  { biome: "tunnel", name: "HẦM LÕI TỪ", start: 13400, end: 17400 },
  { biome: "dusk", name: "BÃI XÁC TÀU", start: 17400, end: 22800 },
  { biome: "rift", name: "KHE CHẠNG VẠNG", start: 22800, end: TRACK_LENGTH + RUNOUT },
];

export const TUNNEL = ZONES[2];

                         
                
              
                                                                  
              
                                                 
                
 

/** Ba đoạn đường gấp khúc, đổi hướng khoảng một giây một lần ở tốc độ hành trình. */
export const ZIGZAGS                    = [
  { start: 4250, end: 5450, leg: 230, swing: 0.3 },
  { start: 10980, end: 12130, leg: 230, swing: 0.3 },
  { start: 24060, end: 25020, leg: 225, swing: 0.32 },
];

                           
            
                                                              
                 
 

/** Vị trí các khe hẹp chỉ lọt khi tàu dựng cánh. Vị trí ngang do course.ts tính. */
export const SLOT_SITES                      = [
  { s: 2100, length: 16 }, { s: 3200, length: 96 }, { s: 6050, length: 32 },
  { s: 8400, length: 32 }, { s: 9700, length: 16 }, { s: 12550, length: 48 },
  { s: 14250, length: 32 }, { s: 15300, length: 48 }, { s: 16350, length: 32 },
  { s: 18700, length: 48 }, { s: 20480, length: 64 }, { s: 22250, length: 48 },
  { s: 23650, length: 32 }, { s: 25560, length: 240 },
];

export function zoneIndexAt(s        )         {
  for (let i = ZONES.length - 1; i > 0; i--) if (s >= ZONES[i].start) return i;
  return 0;
}

/** Trọng số địa hình ngoài trời: [hẻm núi, rừng, bãi hoang, khe cuối]. Tổng luôn bằng 1. */
export function terrainWeights(s        )                                   {
  const jungle = smoothstep(6700, 7250, s) * (1 - smoothstep(14500, 14600, s));
  const dusk = smoothstep(14500, 14600, s) * (1 - smoothstep(22550, 23000, s));
  const rift = smoothstep(22550, 23000, s);
  return [Math.max(0, 1 - jungle - dusk - rift), jungle, dusk, rift];
}

                     
                    
                     
                
                    
                  
 

const SHAPES                           = {
  canyon: { halfWidth: 31, widthSwing: 6, slope: 0.085, curviness: 1, ceiling: 26 },
  jungle: { halfWidth: 27, widthSwing: 4, slope: 0.004, curviness: 0.9, ceiling: 20 },
  tunnel: { halfWidth: 20, widthSwing: 0, slope: 0.075, curviness: 0.8, ceiling: 17 },
  dusk: { halfWidth: 38, widthSwing: 6, slope: 0.06, curviness: 0.85, ceiling: 26 },
  rift: { halfWidth: 27, widthSwing: 4, slope: 0.09, curviness: 1, ceiling: 26 },
};

const MAX_CURVATURE = 1 / 520;
const ZIGZAG_CURVATURE = 1 / 300;
const ZIGZAG_HALF_WIDTH = 22;

/** Mức độ thuộc về một đoạn zic zắc (0 tới 1) và góc phải quay so với hướng lúc đi vào đoạn đó. */
function zigzagAt(s        )                                   {
  for (const z of ZIGZAGS) {
    if (s < z.start || s > z.end) continue;
    const weight = smoothstep(z.start, z.start + 90, s) * (1 - smoothstep(z.end - 90, z.end, s));
    return { weight, turn: Math.floor((s - z.start) / z.leg) % 2 === 0 ? z.swing * 2 : 0 };
  }
  return { weight: 0, turn: 0 };
}

const nearSlot = (s        )          => SLOT_SITES.some((site) => s > site.s - site.length / 2 - 460 && s < site.s);

/** Bằng 1 ở gần khe hẹp: đường bay thoáng phải đứng yên để vách khe thẳng và người chơi kịp ngắm. */
function slotCalm(s        )         {
  let calm = 0;
  for (const site of SLOT_SITES) {
    const from = site.s - site.length / 2;
    const to = site.s + site.length / 2;
    calm = Math.max(calm, smoothstep(from - 150, from - 80, s) * (1 - smoothstep(to + 20, to + 70, s)));
  }
  return calm;
}

export class Track {
           count = Math.floor((TRACK_LENGTH + RUNOUT) / STEP) + 1;
           x = new Float64Array(this.count);
           y = new Float64Array(this.count);
           z = new Float64Array(this.count);
           yaw = new Float32Array(this.count);
           pitch = new Float32Array(this.count);
           curvature = new Float32Array(this.count);
           halfWidth = new Float32Array(this.count);
           ceiling = new Float32Array(this.count);
  /** Đường bay luôn thông thoáng: mọi chướng ngại vật đều được đặt cách xa đường này. */
           freeLane = new Float32Array(this.count);

  constructor() {
    this.buildShape();
    this.buildFreeLane();
  }

  at(values                             , s        )         {
    const f = clamp(s / STEP, 0, this.count - 1.001);
    const i = Math.floor(f);
    return lerp(values[i], values[i + 1], f - i);
  }

  frame(s        )             {
    const yaw = this.at(this.yaw, s);
    const pitch = this.at(this.pitch, s);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    const sy = Math.sin(yaw);
    const cy = Math.cos(yaw);
    return {
      position: [this.at(this.x, s), this.at(this.y, s), this.at(this.z, s)],
      forward: [sy * cp, sp, -cy * cp],
      right: [cy, 0, sy],
      up: [-sy * sp, cp, cy * sp],
      yaw,
      pitch,
    };
  }

  /** Đổi từ toạ độ đường đua sang toạ độ thế giới. Độ cao luôn tính theo phương thẳng đứng. */
  toWorld(s        , u        , h        )       {
    const yaw = this.at(this.yaw, s);
    return [this.at(this.x, s) + Math.cos(yaw) * u, this.at(this.y, s) + h, this.at(this.z, s) + Math.sin(yaw) * u];
  }

          buildShape()       {
    let yaw = 0;
    let bend = 0;
    let entry = 0;
    let pitch = 0;
    let x = 0;
    let y = 0;
    let z = 0;
    for (let i = 0; i < this.count; i++) {
      const s = i * STEP;
      const shape = blendShape(s);
      this.halfWidth[i] = lerp(shape.halfWidth + shape.widthSwing * noise1(s / 420, 5), ZIGZAG_HALF_WIDTH, zigzagAt(s).weight);
      this.ceiling[i] = shape.ceiling;
      this.x[i] = x;
      this.y[i] = y;
      this.z[i] = z;
      this.yaw[i] = yaw;
      this.pitch[i] = pitch;
      this.curvature[i] = bend;

      // Đoạn xuất phát, hai cửa hầm và vạch đích được giữ gần thẳng để người chơi kịp quan sát.
      const straight =
        smoothstep(250, 800, s) *
        (0.12 + 0.88 * smoothstep(60, 420, Math.abs(s - TUNNEL.start))) *
        (0.12 + 0.88 * smoothstep(60, 420, Math.abs(s - TUNNEL.end))) *
        (1 - smoothstep(TRACK_LENGTH - 700, TRACK_LENGTH - 200, s));
      const wander = (noise1(s / 560, 1) * 1.5 + noise1(s / 260, 2) * 0.75) * shape.curviness;
      let wanted = clamp(clamp(wander * 1.4, -1, 1) * MAX_CURVATURE * 1.1 - yaw * 0.0021, -MAX_CURVATURE, MAX_CURVATURE) * straight;
      const zigzag = zigzagAt(s);
      // Các khúc cua dao động quanh hướng lúc đi vào, và khúc đầu tiên luôn quay về phía giữa bản đồ.
      if (zigzag.weight === 0) entry = yaw;
      wanted = lerp(wanted, clamp((entry - Math.sign(entry) * zigzag.turn - yaw) * 0.022, -ZIGZAG_CURVATURE, ZIGZAG_CURVATURE), zigzag.weight);
      bend += (wanted - bend) * lerp(0.03, 0.085, zigzag.weight);
      yaw += bend * STEP;

      const roll = s < 400 || s > TRACK_LENGTH - 300 ? 0 : noise1(s / 620, 3) * 1.25 + noise1(s / 240, 4) * 0.45;
      const wantedPitch = clamp(roll * shape.slope - y * 0.00035, -0.11, 0.11);
      pitch += (wantedPitch - pitch) * 0.016;

      x += Math.sin(yaw) * Math.cos(pitch) * STEP;
      y += Math.sin(pitch) * STEP;
      z -= Math.cos(yaw) * Math.cos(pitch) * STEP;
    }
  }

          buildFreeLane()       {
    let lane = 0;
    for (let i = 0; i < this.count; i++) {
      const s = i * STEP;
      const reach = this.halfWidth[i] - 11;
      const calm = smoothstep(300, 900, s) * (1 - smoothstep(TRACK_LENGTH - 500, TRACK_LENGTH - 100, s));
      let wanted = clamp(noise1(s / 430, 7) * 1.7 + noise1(s / 190, 8) * 0.5, -1, 1) * reach * calm;
      // Sắp tới khe thì đường thoáng dạt hẳn sang một bên, chừa nửa đường còn lại cho vách và khe.
      if (nearSlot(s)) wanted = (lane < 0 ? -1 : 1) * clamp(Math.abs(lane), 5, reach * 0.8);
      // Đường thoáng chỉ lệch tối đa 9 m sau mỗi 100 m, để tay người kịp theo.
      const wander = clamp((wanted - lane) * 0.02, -0.09 * STEP, 0.09 * STEP) * (1 - slotCalm(s));
      // Trong đoạn zic zắc, đường thoáng cắt sát mép trong của từng khúc cua như tay đua thật.
      const { weight } = zigzagAt(s);
      const apex = clamp(this.at(this.curvature, s + 55) * 300, -1, 1) * reach * 0.5;
      lane += lerp(wander, clamp((apex - lane) * 0.035, -0.13 * STEP, 0.13 * STEP), weight);
      lane = clamp(lane, -reach, reach);
      this.freeLane[i] = lane;
    }
  }
}

function blendShape(s        )            {
  const index = zoneIndexAt(s);
  const here = SHAPES[ZONES[index].biome];
  const next = ZONES[index + 1];
  if (!next) return here;
  const t = smoothstep(next.start - 320, next.start, s);
  if (t <= 0) return here;
  const there = SHAPES[next.biome];
  return {
    halfWidth: lerp(here.halfWidth, there.halfWidth, t),
    widthSwing: lerp(here.widthSwing, there.widthSwing, t),
    slope: lerp(here.slope, there.slope, t),
    curviness: lerp(here.curviness, there.curviness, t),
    ceiling: lerp(here.ceiling, there.ceiling, t),
  };
}
