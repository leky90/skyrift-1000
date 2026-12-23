// Shader cho khoang lái và lớp kính chắn gió.
import { FOG, FRAME, HEADER, LIGHTING, NOISE, SHADOW, SKY, TUNNEL_LIGHT } from "@/shaders/common.js";
import { FRAME_LINES } from "@/world/cockpit-model.js";

const point = (p                   )         => `vec3(${p.map((x) => x.toFixed(3)).join(", ")})`;

const LIT = `${FRAME}${NOISE}${SKY}${FOG}${TUNNEL_LIGHT}${SHADOW}${LIGHTING}
uniform sampler2DArray uAlbedo;
uniform sampler2DArray uDetail;
`;

export const COCKPIT_VERTEX = `${HEADER}${FRAME}
in vec3 aPos; in vec4 aNormal; in vec4 aColor; in vec4 aSurface; in vec2 aUv;
uniform mat4 uModel;
uniform vec3 uEye;
out vec3 vLocal; out vec3 vLocalN; out vec3 vRel; out vec4 vNormal; out vec4 vColor; flat out vec4 vSurface; out vec2 vUv;
void main() {
  vLocal = aPos - uEye;
  vLocalN = aNormal.xyz;
  vRel = (uModel * vec4(aPos, 1.0)).xyz;
  vNormal = vec4(mat3(uModel) * aNormal.xyz, aNormal.w);
  vColor = vec4(aColor.rgb * aColor.rgb, aColor.a);
  vSurface = aSurface; vUv = aUv;
  gl_Position = uVP * vec4(vRel, 1.0);
}
`;

export const COCKPIT_FRAGMENT = `${HEADER}${LIT}
in vec3 vLocal; in vec3 vLocalN; in vec3 vRel; in vec4 vNormal; in vec4 vColor; flat in vec4 vSurface; in vec2 vUv;
uniform vec3 uSunLocal;     // hướng mặt trời theo trục của tàu
uniform vec3 uTrack;
uniform vec4 uGauge;        // năng lượng, đang tăng lực, vỏ tàu, tốc độ 0..1
uniform vec4 uThrust;       // lực đẩy động cơ trái, giữa, phải; w = phanh cánh, -1 trái, 1 phải
uniform vec4 uAttitude;     // nghiêng, ngóc, dựng cánh, độ cao 0..1
uniform vec4 uRoad[3];      // độ lệch của đường bay ở 12 mốc phía trước, tính bằng mét
out vec4 oColor;

const vec3 ICE = vec3(0.16, 0.78, 1.0);
const vec3 PINK = vec3(1.0, 0.22, 0.72);
const vec3 AMBER = vec3(1.0, 0.46, 0.06);

/** Bóng của khung kính: đo khoảng cách từ tia nắng tới từng thanh khung. */
float frameShade(vec3 p) {
  vec3 a[${FRAME_LINES.length}] = vec3[](${FRAME_LINES.map(([from]) => point(from)).join(", ")});
  vec3 b[${FRAME_LINES.length}] = vec3[](${FRAME_LINES.map(([, to]) => point(to)).join(", ")});
  float lit = 1.0;
  for (int i = 0; i < ${FRAME_LINES.length}; i++) {
    vec3 e = b[i] - a[i], w = p - a[i];
    float ee = dot(e, e), de = dot(uSunLocal, e), dw = dot(uSunLocal, w), ew = dot(e, w);
    // Điểm nằm ngay trên thanh này thì thanh không tự đổ bóng lên mình.
    if (length(w - e * clamp(ew / ee, 0.0, 1.0)) < 0.1) continue;
    float k = clamp((ew - de * dw) / max(ee - de * de, 1e-4), 0.0, 1.0);
    vec3 q = a[i] + e * k;
    float along = dot(q - p, uSunLocal);
    if (along > 0.03) lit *= smoothstep(0.03, 0.07 + along * 0.05, length(q - p - uSunLocal * along));
  }
  // Nắng chỉ vào được qua phần kính, phía sau ghế là thân tàu.
  return lit * smoothstep(0.55, 0.15, uSunLocal.z) * smoothstep(-0.02, 0.06, uSunLocal.y + 0.25);
}

float line(float d, float width) { return smoothstep(width + 0.012, width, abs(d)); }

float roadAt(float k) {
  float f = clamp(k, 0.0, 1.0) * 11.0;
  int i = int(min(f, 10.0));
  float a = uRoad[i / 4][i % 4], b = uRoad[(i + 1) / 4][(i + 1) % 4];
  return mix(a, b, smoothstep(0.0, 1.0, f - float(i)));
}

/** Đoạn đường phía trước nhìn từ trên xuống: gần ở dưới, xa ở trên. */
vec3 roadScreen(vec2 uv) {
  float x = (uv.x - 0.5) * 3.3;
  float far = uv.y;
  float middle = clamp(roadAt(far) / 62.0, -1.5, 1.5);
  float width = 0.17;
  float inside = smoothstep(width, width - 0.03, abs(x - middle));
  float dash = step(0.5, fract(far * 9.0 + uCam.w * uGauge.w * 5.0));
  vec3 c = ICE * (inside * 0.10 + line(abs(x - middle) - width, 0.012) * 1.1 + line(x - middle, 0.006) * dash * 0.7);
  c += ICE * 0.05 * (step(0.96, fract(far * 5.0)) + step(0.975, fract(uv.x * 10.0)));
  // Tàu của người chơi ở mép dưới.
  vec2 p = vec2(x, (far - 0.07) * 1.2);
  c += vec3(1.0) * smoothstep(0.012, 0.0, max(abs(p.x) * 1.5 + p.y - 0.075, -p.y - 0.045));
  return c * (1.0 - 0.45 * far);
}

/** Ba cột lực đẩy của động cơ trái, giữa và phải. */
vec3 engineScreen(vec2 uv) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float x = uv.x - (0.2 + 0.3 * float(i));
    float level = uThrust[i] / 1.45;
    float inside = smoothstep(0.085, 0.075, abs(x));
    float cell = step(0.22, fract(uv.y * 14.0)) * step(0.1, uv.y) * step(uv.y, 0.92);
    vec3 tone = mix(ICE, PINK, max(uGauge.y, smoothstep(0.72, 0.9, uv.y)));
    bool braking = uThrust.w * float(i - 1) > 0.5;
    if (braking) tone = AMBER;
    c += tone * inside * cell * (step(uv.y, 0.1 + level * 0.82) * 1.1 + 0.07);
  }
  return c;
}

/** Đường chân trời nghiêng ngược với tàu. */
vec3 attitudeScreen(vec2 uv) {
  vec2 p = (uv - 0.5) * vec2(1.9, 1.0);
  float c0 = cos(uAttitude.x), s0 = -sin(uAttitude.x);
  vec2 q = vec2(p.x * c0 - p.y * s0, p.x * s0 + p.y * c0);
  q.y += uAttitude.y * 0.9;
  vec3 tone = mix(ICE, AMBER, uAttitude.z);
  vec3 c = q.y > 0.0 ? vec3(0.015, 0.075, 0.13) : vec3(0.075, 0.038, 0.012);
  c += tone * line(q.y, 0.007) * 1.2;
  for (int i = 1; i < 4; i++) c += tone * (line(q.y - 0.13 * float(i), 0.003) + line(q.y + 0.13 * float(i), 0.003)) * step(abs(q.x), 0.15 + 0.05 * float(i % 2)) * 0.6;
  c += vec3(1.0, 0.95, 0.85) * (line(p.y, 0.010) * step(0.08, abs(p.x)) * step(abs(p.x), 0.24) + smoothstep(0.022, 0.012, length(p)));
  return c * smoothstep(1.02, 0.86, max(abs(p.x) / 0.95, abs(p.y) / 0.5));
}

void main() {
  vec3 n0 = normalize(vNormal.xyz);
  vec3 v = normalize(-vRel);
  if (dot(n0, v) < 0.0) n0 = -n0;
  float kind = vSurface.x;
  float alarm = uGauge.z < 0.3 ? 0.5 + 0.5 * sin(uCam.w * 12.0) : 0.0;
  vec3 power = mix(ICE, PINK, uGauge.y);

  // Vân da hoặc vân kim loại rất nhỏ để bề mặt không trơn như nhựa.
  vec2 tuv = abs(vLocalN.y) > 0.6 ? vLocal.xz : abs(vLocalN.x) > 0.6 ? vLocal.zy : vLocal.xy;
  bool leather = kind < 0.5;
  vec4 d = texture(uDetail, vec3(tuv * (leather ? 5.0 : 0.9), leather ? 1.0 : 4.0));
  vec4 t = texture(uAlbedo, vec3(tuv * (leather ? 5.0 : 0.9), leather ? 1.0 : 4.0));
  Surf surf;
  surf.n = normalize(n0 + (vec3(d.xy * 2.0 - 1.0, 0.0)).xzy * (leather ? 0.35 : 0.16));
  surf.albedo = vColor.rgb * (leather ? 0.6 + 0.8 * d.z : 0.65 + 0.6 * t.r);
  surf.rough = vSurface.y / 255.0; surf.metal = vSurface.z / 255.0; surf.through = 0.0;
  surf.ao = vNormal.w * 0.8;

  float shade0 = facesSun(surf.n) ? frameShade(vLocal) * smoothstep(0.3, 0.7, vNormal.w) : 0.0;
  if (shade0 > 0.0) shade0 *= sunShadow(vRel, n0);
  vec3 c = shade(surf, vRel, shade0, uTrack);
  // Luồng phụt nằm sau vách khoang nên không chiếu vào trong được.
  c -= surf.albedo * (1.0 - surf.metal) * engineGlow(surf.n, vRel);

  // Dải đèn trên mép và các màn hình hắt sáng xuống mặt bảng và hai bệ.
  float edgeZ = -1.62 + 0.24 * (vLocal.x / 1.56) * (vLocal.x / 1.56);
  vec2 toStrip = vec2(vLocal.y + 0.49, vLocal.z - edgeZ - 0.03);
  float spill = exp(-dot(toStrip, toStrip) * 34.0) * step(vLocal.y, -0.47);
  c += (surf.albedo + 0.01) * power * spill * (1.1 + 0.8 * uGauge.y);
  c += (surf.albedo + 0.004) * (ICE * 0.10 + vec3(1.0, 0.05, 0.02) * alarm * 0.9) * vNormal.w;

  if (kind > 4.5) c = vColor.rgb * vColor.a * vColor.a * 26.0;
  else if (kind > 3.5) {
    int lamp = int(vSurface.w + 0.5);
    float on = lamp == 0 ? alarm * 1.4 : uThrust.w * (lamp == 1 ? -1.0 : 1.0) > 0.5 ? 1.0 : 0.0;
    c = vColor.rgb * (0.05 + on * 3.4) * (0.7 + 0.3 * smoothstep(0.5, 0.2, length(vUv - 0.5)));
  } else if (kind > 2.5) {
    // Dải năng lượng đầy từ giữa ra hai đầu.
    float reach = abs(vUv.x - 0.5) * 2.0;
    float cell = smoothstep(0.02, 0.12, abs(fract(vUv.x * 60.0) - 0.5) * 2.0);
    float on = smoothstep(uGauge.x + 0.012, uGauge.x - 0.012, reach);
    float run = uGauge.y * 0.7 * smoothstep(0.75, 1.0, sin(reach * 22.0 - uCam.w * 26.0));
    c = power * (0.02 + on * (0.62 + run * 1.6)) * cell;
    if (uGauge.x < 0.1) c += AMBER * 0.35 * (0.5 + 0.5 * sin(uCam.w * 9.0)) * cell * step(reach, 0.12);
  } else if (kind > 1.5) {
    int id = int(vSurface.w + 0.5);
    vec3 image = id == 0 ? roadScreen(vUv) : id == 1 ? engineScreen(vUv) : attitudeScreen(vUv);
    vec2 border = smoothstep(vec2(0.0), vec2(0.03, 0.06), vUv) * smoothstep(vec2(1.0), vec2(0.97, 0.94), vUv);
    float scan = 0.88 + 0.12 * sin(vUv.y * 190.0);
    float glass = 0.04 + 0.5 * pow(1.0 - sat(dot(n0, v)), 5.0);
    c = c * 0.3 + (image * scan + vec3(0.003, 0.010, 0.014)) * border.x * border.y * 0.8 + skyAmbient() * glass * 0.22 * (1.0 - uFogShape.z);
  }
  // alpha = 0 để motion blur giữ khoang lái luôn nét.
  oColor = vec4(c, 0.0);
}
`;

/** Kính chắn gió: ánh trời hắt nhẹ ở rìa, vết xước loé lên khi nhìn về phía mặt trời, và ánh đèn mặt bảng phản chiếu. */
export const WINDSHIELD_FRAGMENT = `${HEADER}${LIT}
in vec3 vLocal; in vec3 vLocalN; in vec3 vRel; in vec4 vNormal; in vec4 vColor; flat in vec4 vSurface; in vec2 vUv;
uniform sampler2D uSceneDepth;
uniform vec3 uTrack;
uniform vec4 uGauge;
out vec4 oColor;
void main() {
  if (texture(uSceneDepth, gl_FragCoord.xy * uView.zw).r < gl_FragCoord.z) discard;
  vec3 n = normalize(vNormal.xyz), v = normalize(-vRel);
  if (dot(n, v) < 0.0) n = -n;
  float graze = pow(1.0 - sat(dot(n, v)), 3.0);
  vec3 r = reflect(-v, n);
  float outside = 1.0 - uFogShape.z;
  vec3 c = skyAmbient() * (0.012 + 0.10 * graze) * outside;
  c += uFogShape.z * min(tunnelReflect(uTrack, toTunnel(r)), vec3(3.0)) * (0.012 + 0.05 * graze);
  // Bụi và vết xước li ti chỉ hiện ra khi ngược nắng.
  float toSun = sat(dot(-v, uSun.xyz));
  vec2 p = vUv * vec2(9.0, 5.0);
  // Mỗi ô có nhiều nhất một hạt bụi, đặt lệch ngẫu nhiên để không lộ lưới.
  vec2 cell = floor(p * 14.0), spot = hash22(cell);
  float speck = step(0.72, hash12(cell + 3.7)) * smoothstep(0.05 + 0.07 * spot.x, 0.0, length(fract(p * 14.0) - 0.2 - spot * 0.6));
  float haze = 0.6 + 0.4 * vnoise(p * 1.3);
  c += uSunColor.rgb * uSun.w * (pow(toSun, 26.0) * 0.028 * haze + pow(toSun, 9.0) * (0.004 * haze + 0.016 * speck));
  // Ảnh mờ của dải đèn hắt lên phần kính ngay trên mặt bảng.
  float low = smoothstep(0.34, 0.0, vLocal.y / max(-vLocal.z, 0.2) + 0.30);
  c += mix(vec3(0.16, 0.78, 1.0), vec3(1.0, 0.22, 0.72), uGauge.y) * low * low * 0.035 * smoothstep(1.3, 0.3, abs(vLocal.x));
  oColor = vec4(c, 0.02 + 0.10 * graze);
}
`;
