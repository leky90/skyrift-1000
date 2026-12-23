// Hậu kỳ: motion blur, bloom, tia nắng, chỉnh màu và khử răng cưa.
import { FRAME, HEADER, NOISE } from "@/shaders/common.js";

const INPUT = `${HEADER}
in vec2 vUv;
uniform sampler2D uInput;
out vec4 oColor;
`;

/** Quãng đường một điểm ảnh đã đi trong lúc màn trập mở, tính theo toạ độ ảnh. */
const VELOCITY = `
const float LONGEST = 0.085;
vec2 velocity(vec2 uv, float z) {
  vec4 p = uInvVP * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0);
  vec4 q = uPrevVP * vec4(p.xyz / p.w + uCamStep.xyz, 1.0);
  vec2 vel = (uv - (q.xy / max(q.w, 0.05) * 0.5 + 0.5)) * uCamStep.w;
  float l = length(vel);
  return l > LONGEST ? vel * (LONGEST / l) : vel;
}
/** Nhiễu có quy luật: các điểm cạnh nhau bù cho nhau, nên lấy trung bình vài điểm là hết hạt. */
float weave(vec2 pixel) { return fract(52.9829189 * fract(dot(pixel, vec2(0.06711056, 0.00583715)))) - 0.5; }
vec4 smear(sampler2D image, vec2 uv, vec2 vel, int count, float jitter) {
  vec4 sum = vec4(0.0);
  for (int i = 0; i < count; i++) {
    float t = (float(i) + 0.5 + jitter) / float(count) - 0.5;
    vec4 s = texture(image, clamp(uv + vel * t * 2.0, 0.001, 0.999));
    // Thân tàu có alpha = 0 nên không lem vào nền.
    float w = smoothstep(0.02, 0.9, s.a);
    sum += vec4(min(s.rgb, vec3(40.0)) * w, w);
  }
  return sum;
}
`;

/**
 * Vệt nhoè dài không còn chi tiết nhỏ nào, nên được tính ở nửa độ phân giải. Chỗ thân tàu cũng được lấp bằng nền xung
 * quanh, để khi phóng lên không có viền tàu lem ra ngoài.
 */
export const MOTION_BLUR_WIDE = `${HEADER}${FRAME}${VELOCITY}
in vec2 vUv;
uniform sampler2D uInput;
uniform sampler2D uSceneDepth;
uniform int uSamples;
out vec4 oColor;
void main() {
  vec4 here = texture(uInput, vUv);
  vec2 vel = velocity(vUv, texture(uSceneDepth, vUv).r);
  float px = length(vel) * uView.y;
  if (px < 2.0) { oColor = vec4(here.rgb, 1.0); return; }
  vec4 sum = smear(uInput, vUv, vel, min(uSamples, 5 + int(px * 0.5)), weave(gl_FragCoord.xy));
  float w = smoothstep(0.02, 0.9, here.a);
  sum += vec4(min(here.rgb, vec3(40.0)) * w, w);
  oColor = vec4(sum.a > 0.01 ? sum.rgb / sum.a : here.rgb, 1.0);
}
`;

/** Ghép hình: vệt ngắn thì tính ngay ở đây cho nét, vệt dài thì lấy từ bản nửa độ phân giải. Thân tàu luôn giữ nét. */
export const MOTION_BLUR = `${HEADER}${FRAME}${VELOCITY}
in vec2 vUv;
uniform sampler2D uInput;
uniform sampler2D uSceneDepth;
uniform sampler2D uWide;
out vec4 oColor;
void main() {
  vec4 here = texture(uInput, vUv);
  oColor = vec4(here.rgb, 1.0);
  if (here.a < 0.02 || uCamStep.w <= 0.0) return;
  vec2 vel = velocity(vUv, texture(uSceneDepth, vUv).r);
  float px = length(vel) * uView.y;
  if (px < 0.6) return;
  float wide = smoothstep(3.0, 5.5, px);
  vec3 c = vec3(0.0);
  if (wide < 1.0) {
    vec4 sum = smear(uInput, vUv, vel, 5, weave(gl_FragCoord.xy)) + vec4(here.rgb, 1.0);
    c = sum.rgb / sum.a;
  }
  if (wide > 0.0) {
    // Chỉ làm mịn dọc theo vệt nhoè để hết hạt nhiễu mà các vệt vẫn sắc nét theo chiều ngang.
    vec2 along = vel / px;
    vec3 soft = texture(uWide, vUv - along * 3.6).rgb + texture(uWide, vUv - along * 1.2).rgb + texture(uWide, vUv + along * 1.2).rgb + texture(uWide, vUv + along * 3.6).rgb;
    c = mix(c, soft * 0.25, wide);
  }
  oColor.rgb = c;
}
`;

export const COPY = `${INPUT}
void main() { oColor = texture(uInput, vUv); }
`;

/** Bốn lần đọc đặt đúng giữa các điểm ảnh, nhờ bộ lọc của GPU mà lấy trọn ô 4×4. */
export const BLOOM_DOWN = `${INPUT}
uniform vec2 uTexel;
uniform float uThreshold;
vec3 glow(vec2 offset) {
  vec3 s = texture(uInput, vUv + offset * uTexel).rgb;
  if (uThreshold <= 0.0) return s;
  // Lọc riêng từng ô, nên một điểm chói lẻ loi không làm cả vùng nhấp nháy.
  s = min(s, vec3(30.0));
  return s * smoothstep(uThreshold * 0.6, uThreshold * 2.2, max(s.r, max(s.g, s.b)));
}
void main() {
  oColor = vec4((glow(vec2(-1, -1)) + glow(vec2(1, -1)) + glow(vec2(-1, 1)) + glow(vec2(1, 1))) * 0.25, 1.0);
}
`;

export const BLOOM_UP = `${INPUT}
uniform vec2 uTexel;
uniform float uSpread;
void main() {
  vec2 t = uTexel * uSpread;
  vec3 s = texture(uInput, vUv).rgb * 4.0;
  s += (texture(uInput, vUv + vec2(t.x, 0)).rgb + texture(uInput, vUv - vec2(t.x, 0)).rgb + texture(uInput, vUv + vec2(0, t.y)).rgb + texture(uInput, vUv - vec2(0, t.y)).rgb) * 2.0;
  s += texture(uInput, vUv + t).rgb + texture(uInput, vUv - t).rgb + texture(uInput, vUv + vec2(t.x, -t.y)).rgb + texture(uInput, vUv + vec2(-t.x, t.y)).rgb;
  oColor = vec4(s / 16.0, 1.0);
}
`;

/** Lấy phần trời sáng quanh mặt trời rồi kéo dài ra theo hướng ngược mặt trời. */
export const GOD_RAYS = `${HEADER}${FRAME}${NOISE}
in vec2 vUv;
uniform sampler2D uInput;
uniform sampler2D uSceneDepth;
uniform vec2 uSunUv;
uniform float uAspect;
out vec4 oColor;
void main() {
  vec2 delta = (uSunUv - vUv) / 36.0 * 0.92;
  vec2 p = vUv + delta * hash12(gl_FragCoord.xy);
  float light = 0.0, decay = 1.0;
  for (int i = 0; i < 36; i++) {
    float open = step(0.99999, texture(uSceneDepth, clamp(p, 0.0, 1.0)).r);
    vec2 d = (p - uSunUv) * vec2(uAspect, 1.0);
    light += open * decay * (exp(-dot(d, d) * 26.0) + 0.12 * exp(-dot(d, d) * 3.0));
    decay *= 0.965;
    p += delta;
  }
  oColor = vec4(vec3(light / 36.0), 1.0);
}
`;

export const COMPOSITE = `${HEADER}${FRAME}${NOISE}
in vec2 vUv;
uniform sampler2D uInput;
uniform sampler2D uBloom;
uniform sampler2D uRays;
uniform vec4 uGrade;      // x = độ mạnh tia nắng, y = lệch màu ở rìa, z = độ tối góc, w = độ bão hoà
uniform vec3 uShadowTint;
uniform vec3 uLightTint;
uniform vec4 uImpact;     // rgb = màu nháy toàn màn hình, w = độ nhiễu khi hư hại
uniform float uFade;
uniform float uBloomGain;
out vec4 oColor;
vec3 agx(vec3 c) {
  const mat3 inset = mat3(0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104);
  const mat3 outset = mat3(1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116);
  c = inset * max(c, 0.0);
  c = clamp(log2(max(c, 1e-10)), -12.47393, 4.026069);
  c = (c + 12.47393) / 16.5;
  vec3 x2 = c * c, x4 = x2 * x2;
  c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
  // Tăng tương phản và độ đậm theo kiểu "punchy".
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = pow(max(c, 0.0), vec3(1.42));
  c = l + (c - l) * 1.32;
  return outset * c;
}
void main() {
  vec2 c = vUv - 0.5;
  float r2 = dot(c, c);
  vec2 uv = vUv;
  if (uImpact.w > 0.001) {
    float row = floor(vUv.y * 90.0);
    float tear = step(0.86, hash12(vec2(row, floor(uCam.w * 24.0)))) * uImpact.w;
    uv.x += (hash12(vec2(row * 3.1, floor(uCam.w * 30.0))) - 0.5) * 0.09 * tear;
  }
  vec2 shift = c * r2 * uGrade.y;
  vec3 color = vec3(texture(uInput, uv - shift).r, texture(uInput, uv).g, texture(uInput, uv + shift).b);
  color += texture(uBloom, uv).rgb * uBloomGain;
  color += uSunColor.rgb * texture(uRays, uv).r * uGrade.x;
  color *= uFogShape.w;
  color *= 1.0 - uGrade.z * smoothstep(0.10, 0.62, r2);
  color += uImpact.rgb;
  color = agx(color);
  float l = dot(color, vec3(0.2126, 0.7152, 0.0722));
  color *= mix(uShadowTint, uLightTint, smoothstep(0.05, 0.75, l));
  color = mix(vec3(l), color, uGrade.w);
  color = pow(sat(color), vec3(1.0));
  color += (hash12(gl_FragCoord.xy + fract(uCam.w) * 311.0) - 0.5) * 0.022;
  color *= uFade;
  oColor = vec4(color, dot(color, vec3(0.299, 0.587, 0.114)));
}
`;

/**
 * FXAA rút gọn: làm mịn rìa còn sót lại sau MSAA và sau motion blur. Khi cảnh được dựng nhỏ hơn khung vẽ, bước này
 * cũng phóng hình lên và làm nét lại. Kết quả luôn nằm giữa điểm tối nhất và sáng nhất xung quanh, nên không có viền sáng.
 */
export const FXAA = `${INPUT}
uniform vec2 uTexel;
uniform float uSharpen;
void main() {
  vec4 m = texture(uInput, vUv);
  vec4 cnw = texture(uInput, vUv + vec2(-1, -1) * uTexel), cne = texture(uInput, vUv + vec2(1, -1) * uTexel);
  vec4 csw = texture(uInput, vUv + vec2(-1, 1) * uTexel), cse = texture(uInput, vUv + vec2(1, 1) * uTexel);
  float nw = cnw.a, ne = cne.a, sw = csw.a, se = cse.a;
  if (uSharpen > 0.0) {
    vec3 low = min(m.rgb, min(min(cnw.rgb, cne.rgb), min(csw.rgb, cse.rgb)));
    vec3 high = max(m.rgb, max(max(cnw.rgb, cne.rgb), max(csw.rgb, cse.rgb)));
    m.rgb = clamp(m.rgb + (m.rgb - (cnw.rgb + cne.rgb + csw.rgb + cse.rgb) * 0.25) * uSharpen, low, high);
  }
  float lo = min(m.a, min(min(nw, ne), min(sw, se))), hi = max(m.a, max(max(nw, ne), max(sw, se)));
  if (hi - lo < max(0.045, hi * 0.11)) { oColor = vec4(m.rgb, 1.0); return; }
  vec2 dir = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se));
  float reduce = max((nw + ne + sw + se) * 0.03125, 0.0078125);
  dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + reduce), -8.0, 8.0) * uTexel;
  vec3 a = 0.5 * (texture(uInput, vUv + dir * (1.0 / 3.0 - 0.5)).rgb + texture(uInput, vUv + dir * (2.0 / 3.0 - 0.5)).rgb);
  vec4 b4 = 0.25 * (texture(uInput, vUv - dir * 0.5) + texture(uInput, vUv + dir * 0.5));
  vec3 b = a * 0.5 + b4.rgb;
  float bl = dot(b, vec3(0.299, 0.587, 0.114));
  oColor = vec4(bl < lo || bl > hi ? a : b, 1.0);
}
`;
