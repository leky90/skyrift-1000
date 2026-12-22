// Shader vẽ các texture vật liệu lặp được: màu + độ nhám, và pháp tuyến + độ cao + AO.
import { HEADER } from "@/shaders/common.js";

export const MATERIAL_FRAGMENT = `${HEADER}
in vec2 vUv;
uniform int uLayer;
layout(location = 0) out vec4 oColor;
layout(location = 1) out vec4 oNormal;

vec2 grad(ivec2 p, ivec2 period) {
  p = ((p % period) + period) % period;
  uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u + uint(uLayer) * 1274126177u;
  h = (h ^ (h >> 13)) * 1274126177u;
  h ^= h >> 16;
  float a = float(h & 65535u) / 65535.0 * 6.2831853;
  return vec2(cos(a), sin(a));
}
float rnd(ivec2 p, int period, int salt) {
  p = ((p % period) + period) % period;
  uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u + uint(salt) * 982451653u;
  h = (h ^ (h >> 13)) * 1274126177u;
  return float((h ^ (h >> 16)) & 65535u) / 65535.0;
}
// Tần số hai chiều khác nhau được, miễn là số nguyên thì texture vẫn lặp khít.
float gn2(vec2 uv, ivec2 f) {
  vec2 p = uv * vec2(f);
  ivec2 i = ivec2(floor(p));
  vec2 w = fract(p);
  vec2 k = w * w * w * (w * (w * 6.0 - 15.0) + 10.0);
  float a = dot(grad(i, f), w), b = dot(grad(i + ivec2(1, 0), f), w - vec2(1, 0));
  float c = dot(grad(i + ivec2(0, 1), f), w - vec2(0, 1)), d = dot(grad(i + ivec2(1, 1), f), w - vec2(1, 1));
  return mix(mix(a, b, k.x), mix(c, d, k.x), k.y) * 1.4;
}
float gn(vec2 uv, int f) { return gn2(uv, ivec2(f)); }
float fbm(vec2 uv, int f, int oct) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < oct; i++) { s += a * gn(uv, f); f *= 2; a *= 0.5; }
  return s;
}
float ridge(vec2 uv, int f, int oct) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < oct; i++) { float n = 1.0 - abs(gn(uv, f)); s += a * n * n; f *= 2; a *= 0.5; }
  return s;
}
float ridge2(vec2 uv, ivec2 f, int oct) {
  float s = 0.0, a = 0.5;
  for (int i = 0; i < oct; i++) { float n = 1.0 - abs(gn2(uv, f)); s += a * n * n; f *= 2; a *= 0.5; }
  return s;
}
// Trả về khoảng cách tới tâm ô gần nhất, tới cạnh ô, và số ngẫu nhiên của ô.
vec3 cells(vec2 uv, int f) {
  vec2 p = uv * float(f);
  ivec2 i = ivec2(floor(p));
  float d1 = 9.0, d2 = 9.0, id = 0.0;
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec2 c = i + ivec2(x, y);
    vec2 q = vec2(c) + 0.12 + 0.76 * vec2(rnd(c, f, 1), rnd(c, f, 2)) - p;
    float d = length(q);
    if (d < d1) { d2 = d1; d1 = d; id = rnd(c, f, 3); } else if (d < d2) d2 = d;
  }
  return vec3(d1, d2 - d1, id);
}
float panelSeam(vec2 uv, vec2 count, float w) {
  vec2 q = uv * count;
  float row = floor(q.y);
  q.x += 0.5 * mod(row, 2.0);
  vec2 e = min(fract(q), 1.0 - fract(q)) / count;
  return smoothstep(0.0, w, min(e.x, e.y));
}

float height(vec2 uv) {
  if (uLayer == 0) { // đá phân lớp
    vec2 w = uv + 0.03 * vec2(fbm(uv, 4, 4), fbm(uv + 0.37, 4, 4));
    float beds = gn2(w, ivec2(3, 16)) * 0.32 + gn2(w + 0.3, ivec2(8, 40)) * 0.2;
    vec3 c = cells(w, 7);
    float crack = smoothstep(0.0, 0.09, c.y);
    return 0.42 + beds * 0.55 + fbm(w, 6, 6) * 0.42 + (ridge(w, 5, 5) - 0.6) * 0.34 - (1.0 - crack) * 0.16 + c.z * 0.10;
  }
  if (uLayer == 1) { // cát gợn sóng và sỏi
    float warp = fbm(uv, 4, 4) * 0.16;
    float ripple = sin((uv.y + warp) * 6.2831853 * 22.0 + gn(uv, 8) * 3.0) * 0.5 + 0.5;
    vec3 c = cells(uv, 34);
    float pebble = step(0.86, c.z) * smoothstep(0.34, 0.08, c.x);
    return 0.35 + ripple * 0.13 * (0.5 + fbm(uv, 3, 3)) + fbm(uv, 8, 6) * 0.28 + pebble * 0.32;
  }
  if (uLayer == 2) { // rêu và cỏ thấp
    return 0.4 + fbm(uv, 7, 7) * 0.62 + (1.0 - cells(uv + fbm(uv, 9, 3) * 0.03, 42).x) * 0.22;
  }
  if (uLayer == 3) { // bùn lẫn đá cuội
    vec3 c = cells(uv, 15);
    float stone = step(0.55, c.z) * smoothstep(0.46, 0.12, c.x);
    return 0.35 + fbm(uv, 5, 6) * 0.42 + stone * 0.36;
  }
  if (uLayer == 4) { // tấm kim loại
    float seam = min(panelSeam(uv, vec2(4.0, 6.0), 0.004), panelSeam(uv + 0.11, vec2(9.0, 4.0), 0.0022) * 0.5 + 0.5);
    vec2 b = fract(uv * vec2(16.0, 24.0)) - 0.5;
    float bolt = smoothstep(0.13, 0.08, length(b * vec2(1.5, 1.0))) * step(0.72, rnd(ivec2(floor(uv * vec2(16.0, 24.0))), 48, 5));
    return 0.5 * seam + bolt * 0.18 + fbm(uv, 24, 3) * 0.03;
  }
  if (uLayer == 5) { // sắt gỉ
    float seam = panelSeam(uv, vec2(3.0, 4.0), 0.006);
    float rust = smoothstep(-0.12, 0.22, fbm(uv, 5, 6));
    return 0.42 * seam + rust * (0.16 + fbm(uv, 32, 4) * 0.34) + fbm(uv, 6, 3) * 0.12;
  }
  if (uLayer == 6) { // vỏ cây
    vec2 w = vec2(uv.x + fbm(uv, 4, 3) * 0.05, uv.y);
    return 0.2 + ridge2(w, ivec2(12, 3), 5) * 0.62 + fbm(uv, 12, 5) * 0.28;
  }
  // bê tông
  float seam = panelSeam(uv, vec2(2.0, 4.0), 0.005);
  return 0.45 * seam + fbm(uv, 9, 6) * 0.2 - smoothstep(0.08, 0.0, cells(uv + fbm(uv, 5, 3) * 0.05, 4).y) * 0.09;
}

void main() {
  vec2 uv = vUv;
  float h = height(uv);
  float e = 1.0 / 1024.0;
  float strength[8] = float[](0.030, 0.020, 0.026, 0.026, 0.012, 0.016, 0.026, 0.014);
  float k = strength[uLayer] / e;
  float hx = height(uv + vec2(e, 0.0)) - height(uv - vec2(e, 0.0));
  float hy = height(uv + vec2(0.0, e)) - height(uv - vec2(0.0, e));
  vec3 n = normalize(vec3(-hx * k * 0.5, -hy * k * 0.5, 1.0));
  float ao = sat(0.45 + h * 0.85);
  float big = fbm(uv + 0.21, 3, 5);
  float fine = fbm(uv + 0.57, 48, 3);
  vec3 c = vec3(0.5);
  float rough = 0.9;
  if (uLayer == 0) {
    c = vec3(0.62) + big * 0.24 + fine * 0.16 + gn2(uv, ivec2(5, 24)) * 0.14;
    c *= mix(0.52, 1.0, smoothstep(0.12, 0.45, h));
    rough = 0.86;
  } else if (uLayer == 1) {
    c = vec3(0.70) + big * 0.14 + fine * 0.18;
    c = mix(c, vec3(0.46, 0.44, 0.42), step(0.60, h));
    rough = 0.93;
  } else if (uLayer == 2) {
    c = mix(vec3(0.10, 0.13, 0.035), vec3(0.25, 0.34, 0.075), sat(h * 0.9 + big * 0.4));
    c = mix(c, vec3(0.24, 0.17, 0.085), smoothstep(0.12, 0.42, big + fine * 0.5));
    rough = 0.96;
  } else if (uLayer == 3) {
    c = mix(vec3(0.15, 0.105, 0.065), vec3(0.32, 0.25, 0.17), sat(h));
    rough = mix(0.45, 0.85, sat(h * 1.4));
  } else if (uLayer == 4) {
    float tone = rnd(ivec2(floor(vec2(uv.x * 4.0 + 0.5 * mod(floor(uv.y * 6.0), 2.0), uv.y * 6.0))), 12, 9);
    c = vec3(0.50, 0.53, 0.57) * (0.76 + 0.34 * tone) + fine * 0.05;
    float grime = smoothstep(0.02, 0.5, fbm(uv * vec2(1.0, 1.0), 6, 6) + 0.12);
    c = mix(c, vec3(0.13, 0.12, 0.115), grime * 0.55);
    rough = 0.34 + grime * 0.4 + fine * 0.12;
  } else if (uLayer == 5) {
    float rust = smoothstep(-0.12, 0.22, fbm(uv, 5, 6));
    c = mix(vec3(0.42, 0.39, 0.36), mix(vec3(0.24, 0.085, 0.03), vec3(0.52, 0.235, 0.085), sat(0.5 + fine * 1.5 + big)), rust);
    rough = mix(0.45, 0.94, rust);
  } else if (uLayer == 6) {
    c = mix(vec3(0.085, 0.062, 0.042), vec3(0.33, 0.26, 0.185), sat(h * 1.1));
    c = mix(c, vec3(0.16, 0.22, 0.07), smoothstep(0.02, 0.30, big) * 0.6);
    rough = 0.94;
  } else {
    c = vec3(0.47, 0.46, 0.44) + big * 0.16 + fine * 0.08;
    rough = 0.88;
  }
  oColor = vec4(sqrt(sat(c)), sat(rough));
  oNormal = vec4(n.xy * 0.5 + 0.5, sat(h), ao);
}
`;
