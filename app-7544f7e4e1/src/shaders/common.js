// Các đoạn GLSL dùng chung. Mọi toạ độ trong shader đều tính tương đối với camera để giữ độ chính xác.

export const HEADER = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2D;
precision highp sampler2DArray;
precision highp sampler2DArrayShadow;
#define PI 3.14159265
#define sat(x) clamp(x, 0.0, 1.0)
`;

/** Bố cục phải khớp với FrameUniforms trong render/frame.ts. */
export const FRAME = `
layout(std140) uniform Frame {
  mat4 uVP;
  mat4 uInvVP;
  mat4 uPrevVP;
  mat4 uShadowNear;
  mat4 uShadowFar;
  vec4 uCam;         // vị trí camera, w = thời gian
  vec4 uCamStep;     // quãng camera đi được trong lúc màn trập mở, w = độ mạnh motion blur
  vec4 uSun;         // hướng tới mặt trời, w = 1 khi có bóng đổ
  vec4 uSunColor;    // w = độ mạnh quầng sáng quanh mặt trời
  vec4 uZenith;      // w = lượng sao
  vec4 uHorizon;     // w = lượng mây
  vec4 uGround;      // ánh sáng hắt từ đất, w = độ cao dãy núi xa
  vec4 uFog;         // w = mật độ
  vec4 uFogShape;    // x = độ tắt theo chiều cao, y = cao độ nền, z = hệ số trong hầm, w = phơi sáng
  vec4 uEngine;      // vị trí luồng phụt so với camera, w = cường độ
  vec4 uEngineColor; // w = s của tàu
  vec4 uView;        // rộng, cao, 1/rộng, 1/cao
  vec4 uTunnelFwd;   // hướng của hầm tại tàu, w = độ lệch ngang của tàu
  vec4 uTunnelRight; // w = độ cao của tàu
  vec4 uPlanet;      // hướng hành tinh, w = bán kính góc
};
`;

export const NOISE = `
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 hash22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1, 0)), f.x), mix(hash12(i + vec2(0, 1)), hash12(i + vec2(1, 1)), f.x), f.y);
}
float vnoise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec2 p, int octaves) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < octaves; i++) { s += a * vnoise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p + 7.1; a *= 0.5; }
  return s;
}
`;

/** Bầu trời đơn giản dùng cho phản chiếu và ánh sáng môi trường, cùng bản đầy đủ có mây, sao, núi xa. */
export const SKY = `
vec3 skyBase(vec3 d) {
  float up = max(d.y, 0.0);
  vec3 c = mix(uHorizon.rgb, uZenith.rgb, 1.0 - exp(-up * 3.6));
  float mu = max(dot(d, uSun.xyz), 0.0);
  c += uSunColor.rgb * uSunColor.w * (0.055 * pow(mu, 6.0) + 0.16 * pow(mu, 48.0));
  if (d.y < 0.0) c = mix(c, uGround.rgb, sat(-d.y * 5.0));
  return c;
}
`;

export const SKY_FULL = `
float cloudField(vec2 p) {
  vec2 warp = vec2(vnoise(p * 0.7 + 3.1), vnoise(p * 0.7 + 9.4));
  return fbm(p + warp * 1.4, 6);
}
vec3 ridgeLayer(vec3 color, vec3 d, float freq, float height, float haze, float seed) {
  // Đỉnh núi không bao giờ cao hơn mức này, nên phần trời phía trên khỏi phải tính.
  if (d.y > height * 1.65 + 0.0025) return color;
  float az = atan(d.x, -d.z);
  float n = fbm(vec2(az * freq + seed, seed * 1.7), 5);
  float spikes = pow(1.0 - abs(vnoise(vec2(az * freq * 2.3 + seed * 3.0, 4.2)) * 2.0 - 1.0), 2.0);
  float top = height * (0.35 + n * 0.95 + spikes * 0.35);
  float mask = smoothstep(0.0025, -0.0025, d.y - top);
  vec3 lit = mix(uFog.rgb, uGround.rgb * 0.5, 0.45);
  float facing = 0.75 + 0.5 * vnoise(vec2(az * freq * 9.0 + seed, d.y * 60.0));
  vec3 rock = mix(lit * facing, uHorizon.rgb, haze * (1.0 - 0.45 * sat(d.y / max(top, 0.001))));
  return mix(color, rock, mask);
}
vec3 skyFull(vec3 d) {
  vec3 c = skyBase(vec3(d.x, max(d.y, 0.0), d.z));
  float up = max(d.y, 0.0);
  // Sao.
  if (uZenith.w > 0.01) {
    vec3 q = d * 190.0;
    vec3 cell = floor(q);
    float h = hash13(cell);
    float star = smoothstep(0.42, 0.0, length(fract(q) - 0.5)) * step(0.985, h);
    c += star * uZenith.w * smoothstep(0.05, 0.4, up) * (0.6 + 2.4 * fract(h * 91.7)) * vec3(0.8, 0.9, 1.2);
    float milky = pow(sat(1.0 - abs(dot(d, normalize(vec3(0.5, 0.45, 0.72))))), 7.0) * fbm(d.xz * 5.0 + d.y * 3.0, 5);
    c += milky * uZenith.w * vec3(0.16, 0.11, 0.26);
  }
  // Hành tinh lớn có vành đai.
  if (uPlanet.w > 0.001) {
    vec3 n = uPlanet.xyz;
    float along = dot(d, n);
    if (along > 0.7) {
      vec3 side = normalize(cross(n, vec3(0.0, 1.0, 0.0)));
      vec3 top = cross(side, n);
      vec2 p = vec2(dot(d, side), dot(d, top)) / uPlanet.w;
      float r = length(p);
      float disc = smoothstep(1.0, 0.985, r);
      vec3 nor = vec3(p, sqrt(max(0.0, 1.0 - r * r)));
      float light = sat(dot(nor, normalize(vec3(-0.62, 0.34, 0.42))));
      float bands = fbm(vec2(p.y * 6.0 + vnoise(p * 3.0) * 0.8, p.x * 0.8 + 3.0), 4);
      vec3 body = mix(vec3(0.62, 0.55, 0.72), vec3(0.95, 0.78, 0.70), bands) * (light * 1.15 + 0.02);
      float haze = sat(1.15 - up * 1.7);
      c = mix(c, mix(body + uZenith.rgb * 0.35, c, haze * 0.75), disc * 0.96);
      vec2 rp = mat2(0.94, 0.34, -0.34, 0.94) * p;
      rp.y *= 4.2;
      float rr = length(rp);
      float ring = smoothstep(1.35, 1.45, rr) * smoothstep(2.35, 2.2, rr) * (0.45 + 0.55 * vnoise(vec2(rr * 24.0, 1.0)));
      float front = mix(1.0, 1.0 - disc, step(0.0, rp.y));
      c += ring * front * vec3(0.55, 0.45, 0.55) * 0.42 * (1.0 - haze * 0.7);
    }
  }
  // Mặt trời.
  float mu = dot(d, uSun.xyz);
  c += uSunColor.rgb * smoothstep(0.99955, 0.99985, mu) * 22.0;
  // Mây tầng cao, sáng ở rìa quay về phía mặt trời.
  if (uHorizon.w > 0.01 && d.y > 0.015) {
    vec2 p = d.xz / (d.y + 0.09) * 0.62 + uCam.w * 0.0045;
    float n = cloudField(p);
    float cover = smoothstep(0.62 - uHorizon.w * 0.34, 0.92 - uHorizon.w * 0.2, n);
    if (cover > 0.0) {
      float thick = smoothstep(0.5, 0.95, n);
      float toward = cloudField(p + uSun.xz * 0.16);
      float edge = sat(0.55 + (n - toward) * 2.6);
      vec3 lit = uSunColor.rgb * (0.16 + 0.34 * edge + 0.5 * pow(max(mu, 0.0), 10.0));
      vec3 cloud = mix(lit + uHorizon.rgb * 0.45, uZenith.rgb * 0.8 + uHorizon.rgb * 0.25, thick * 0.55);
      c = mix(c, cloud, cover * smoothstep(0.015, 0.16, d.y) * 0.88);
    }
  }
  // Ba lớp núi xa chìm dần vào sương.
  if (uGround.w > 0.001) {
    c = ridgeLayer(c, d, 2.4, uGround.w * 1.25, 0.86, 2.0);
    c = ridgeLayer(c, d, 3.6, uGround.w * 0.85, 0.66, 7.0);
    c = ridgeLayer(c, d, 5.2, uGround.w * 0.5, 0.42, 13.0);
  }
  if (d.y < 0.02) c = mix(c, uFog.rgb, smoothstep(0.02, -0.03, d.y));
  return c;
}
`;

export const FOG = `
vec3 applyFog(vec3 color, vec3 rel) {
  float dist = length(rel);
  vec3 d = rel / max(dist, 0.001);
  // Sương dày hơn ở thấp; tích phân mật độ giảm theo hàm mũ dọc tia nhìn.
  float k = uFogShape.x;
  float base = exp(-max(uCam.y - uFogShape.y, 0.0) * k);
  float slope = d.y * k;
  float path = abs(slope) > 1e-4 ? (1.0 - exp(-clamp(dist * slope, -8.0, 30.0))) / slope : dist;
  float amount = 1.0 - exp(-uFog.w * (path * base * 0.75 + dist * 0.25));
  float mu = max(dot(d, uSun.xyz), 0.0);
  vec3 tint = uFog.rgb + uSunColor.rgb * uSunColor.w * (0.07 * pow(mu, 5.0) + 0.12 * pow(mu, 24.0));
  return mix(color, tint, amount * (1.0 - uFogShape.z * 0.35));
}
`;

/** Đèn hầm được mô tả bằng công thức nên vừa phát sáng, vừa chiếu lên vật thể, vừa phản chiếu được. */
export const TUNNEL_LIGHT = `
#define TUNNEL_A vec2(25.0, 13.5)
#define TUNNEL_CENTER 8.0
#define RING_GAP 50.0
vec3 tunnelHue(float s) {
  float t = sat((s - 13400.0) / 4000.0);
  vec3 a = vec3(0.10, 0.75, 1.0), b = vec3(0.95, 0.16, 0.85), c = vec3(1.0, 0.42, 0.10);
  return t < 0.5 ? mix(a, b, smoothstep(0.18, 0.42, t)) : mix(b, c, smoothstep(0.62, 0.86, t));
}
float ringPulse(float s) { return 0.75 + 1.6 * pow(0.5 + 0.5 * cos((s - uCam.w * 900.0) * 0.0105), 12.0); }
// theta = 0 ở đỉnh hầm, +-PI ở giữa sàn.
vec3 tunnelGlow(float theta, float s) {
  float cell = abs(fract(s / RING_GAP) - 0.5) * RING_GAP;
  float ring = smoothstep(0.75, 0.45, cell) * step(abs(theta), 2.05);
  float strip = smoothstep(0.022, 0.012, abs(abs(theta) - 0.62)) * step(0.12, fract(s / 12.5));
  float low = smoothstep(0.02, 0.011, abs(abs(theta) - 1.98));
  vec3 hue = tunnelHue(s);
  return hue * ring * 9.0 * ringPulse(s) + mix(hue, vec3(1.0), 0.72) * strip * 5.5 + hue * low * 3.2;
}
// Ánh sáng khuếch tán tại điểm (u, h, s) có pháp tuyến n viết theo hệ trục của hầm (phải, lên, tới).
vec3 tunnelDiffuse(vec3 p, vec3 n) {
  float ds = (fract(p.z / RING_GAP) - 0.5) * RING_GAP;
  vec2 c = vec2(p.x, p.y - TUNNEL_CENTER);
  vec2 inward = -c / max(length(c), 0.5);
  vec3 toRing = normalize(vec3(inward * 9.0, -ds));
  float near = ringPulse(p.z) * 34.0 / (30.0 + ds * ds);
  vec3 hue = tunnelHue(p.z);
  vec3 sum = hue * near * (0.35 + 0.65 * sat(dot(n, toRing)));
  sum += mix(hue, vec3(1.0), 0.7) * (0.10 + 0.24 * sat(n.y * 0.5 + 0.5));
  return sum;
}
// Tia phản chiếu chạm vách hầm hình elip ở đâu thì lấy ánh sáng ở đó.
vec3 tunnelReflect(vec3 p, vec3 d) {
  vec2 o = vec2(p.x, p.y - TUNNEL_CENTER) / TUNNEL_A;
  vec2 q = d.xy / TUNNEL_A;
  float a = max(dot(q, q), 1e-5), b = dot(o, q), c = dot(o, o) - 1.0;
  float t = (-b + sqrt(max(b * b - a * c, 0.0))) / a;
  vec2 hit = (o + q * t) * TUNNEL_A;
  if (hit.y < -TUNNEL_CENTER) return tunnelHue(p.z) * 0.05;
  float theta = atan(hit.x / TUNNEL_A.x, hit.y / TUNNEL_A.y);
  return min(tunnelGlow(theta, p.z + d.z * t), vec3(14.0)) + tunnelHue(p.z) * 0.06;
}
`;

export const SHADOW = `
uniform sampler2DArrayShadow uShadowMap;
float shadowTap(vec3 c, float layer, float radius) {
  float s = 0.0;
  float a = hash12(gl_FragCoord.xy) * 6.283;
  mat2 r = mat2(cos(a), sin(a), -sin(a), cos(a));
  const vec2 taps[6] = vec2[](vec2(0.0, 0.0), vec2(0.86, 0.2), vec2(-0.5, 0.78), vec2(-0.62, -0.66), vec2(0.42, -0.86), vec2(0.2, 0.55));
  for (int i = 0; i < 6; i++) s += texture(uShadowMap, vec4(c.xy + r * taps[i] * radius, layer, c.z));
  return s / 6.0;
}
/** Mặt quay lưng về phía mặt trời thì nắng không tới được, nên khỏi đọc bản đồ bóng đổ. */
bool facesSun(vec3 n) { return dot(n, uSun.xyz) > 0.0; }
float sunShadow(vec3 rel, vec3 n) {
  if (uSun.w < 0.01) return 0.0;
  float slope = 1.0 - sat(dot(n, uSun.xyz));
  vec3 a = (uShadowNear * vec4(rel + n * (0.06 + 0.16 * slope), 1.0)).xyz * 0.5 + 0.5;
  float edge = max(abs(a.x - 0.5), abs(a.y - 0.5));
  float nearFade = smoothstep(0.49, 0.44, edge);
  float lit = 1.0;
  if (nearFade > 0.0 && a.z < 1.0) lit = shadowTap(a - vec3(0, 0, 0.0003), 0.0, 0.0011);
  if (nearFade < 1.0) {
    vec3 b = (uShadowFar * vec4(rel + n * (0.5 + 1.2 * slope), 1.0)).xyz * 0.5 + 0.5;
    float e = max(abs(b.x - 0.5), abs(b.y - 0.5));
    float farLit = b.z < 1.0 && e < 0.495 ? shadowTap(b - vec3(0, 0, 0.0006), 1.0, 0.0009) : 1.0;
    lit = mix(mix(farLit, 1.0, smoothstep(0.44, 0.49, e)), lit, nearFade);
  }
  return lit * uSun.w;
}
`;

export const LIGHTING = `
float ggx(float nh, float a) { float a2 = a * a; float d = nh * nh * (a2 - 1.0) + 1.0; return a2 / (PI * d * d + 1e-5); }
struct Surf { vec3 albedo; vec3 n; float rough; float metal; float ao; float through; };
vec3 toTunnel(vec3 v) { return vec3(dot(v, uTunnelRight.xyz), v.y, dot(v, uTunnelFwd.xyz)); }
vec3 skyAmbient() { return mix(uHorizon.rgb, uZenith.rgb, 0.45) * 1.05 + uSunColor.rgb * 0.022; }
/** Ánh sáng môi trường: trời ở trên, đất hắt lên từ dưới. */
vec3 hemisphere(vec3 n, float ao) {
  float up = n.y * 0.5 + 0.5;
  return mix(uGround.rgb * 0.62, skyAmbient(), up * up * (3.0 - 2.0 * up)) * ao;
}
/** Luồng phản lực của tàu hắt sáng xuống mặt đất và vách đá. */
vec3 engineGlow(vec3 n, vec3 rel) {
  vec3 e = uEngine.xyz - rel;
  float ed = dot(e, e);
  return uEngineColor.rgb * uEngine.w * sat(dot(n, e / sqrt(ed + 0.01)) * 0.8 + 0.2) / (1.0 + ed * 0.09);
}
vec3 shade(Surf m, vec3 rel, float shadow, vec3 track) {
  vec3 v = normalize(-rel);
  vec3 n = m.n;
  float nv = max(dot(n, v), 0.02);
  float a = max(m.rough * m.rough, 0.02);
  vec3 f0 = mix(vec3(0.04), m.albedo, m.metal);
  vec3 diffuse = m.albedo * (1.0 - m.metal);
  vec3 r = reflect(-v, n);
  vec3 fres = f0 + (max(vec3(1.0 - m.rough), f0) - f0) * pow(1.0 - nv, 5.0);
  // Nắng trực tiếp.
  float nl = dot(n, uSun.xyz);
  float wrap = mix(sat(nl), sat(nl * 0.6 + 0.4), m.through);
  float back = m.through * pow(sat(dot(-v, uSun.xyz)), 3.0) * 1.3;
  vec3 h = normalize(v + uSun.xyz);
  float nh = max(dot(n, h), 0.0);
  float vis = 0.25 / mix(nv * max(nl, 0.0), 1.0, 0.35 + a * 0.5);
  vec3 f = f0 + (1.0 - f0) * pow(1.0 - max(dot(v, h), 0.0), 5.0);
  vec3 direct = uSunColor.rgb * shadow * (diffuse * (wrap + back) + f * ggx(nh, a) * vis * sat(nl) * PI * 0.32);
  float outside = 1.0 - uFogShape.z;
  vec3 amb = hemisphere(n, m.ao);
  float specAo = sat(pow(nv + m.ao, 1.0 + a * 4.0) - 1.0 + m.ao);
  vec3 env = mix(skyBase(r), skyAmbient() * 0.8, sat(m.rough * 1.25)) * specAo;
  vec3 c = direct + (diffuse * amb + fres * env) * outside;
  // Đèn hầm.
  if (uFogShape.z > 0.01) {
    vec3 tn = toTunnel(n);
    vec3 spec = m.rough < 0.75 ? tunnelReflect(track, toTunnel(r)) * (1.0 - m.rough) : vec3(0.0);
    c += uFogShape.z * m.ao * (diffuse * tunnelDiffuse(track, tn) + fres * (spec + tunnelHue(track.z) * 0.10));
  }
  return c + diffuse * engineGlow(n, rel);
}
`;

export const FULLSCREEN_VERTEX = `${HEADER}
out vec2 vUv;
void main() {
  vUv = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  gl_Position = vec4(vUv * 2.0 - 1.0, 0.0, 1.0);
}
`;
