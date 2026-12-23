// Shader cho các vật thể trong cảnh: địa hình, vật trang trí, lá cây, phi thuyền, hầm, nước và bầu trời.
import { FOG, FRAME, FULLSCREEN_VERTEX, HEADER, LIGHTING, NOISE, SHADOW, SKY, SKY_FULL, TUNNEL_LIGHT } from "@/shaders/common.js";

const LIT = `${FRAME}${NOISE}${SKY}${FOG}${TUNNEL_LIGHT}${SHADOW}${LIGHTING}
uniform sampler2DArray uAlbedo;
uniform sampler2DArray uDetail;
`;

/**
 * Đọc bề mặt theo ba hướng chiếu. Độ dốc (gx, gy) được tính sẵn từ ngoài, nhờ vậy lớp nào không góp vào hình
 * thì bỏ qua được bằng if mà mipmap vẫn đúng. Đây là phần tốn GPU nhất của cả cảnh, nên mỗi lần đọc thừa đều đáng bỏ.
 */
const TRIPLANAR = `
struct Tex { vec3 c; float rough; vec3 dn; float h; float ao; };
Tex planar(vec2 uv, vec2 gx, vec2 gy, float layer, vec3 ax, vec3 ay) {
  vec4 a = textureGrad(uAlbedo, vec3(uv, layer), gx, gy);
  vec4 d = textureGrad(uDetail, vec3(uv, layer), gx, gy);
  vec2 t = d.xy * 2.0 - 1.0;
  Tex o; o.c = a.rgb * a.rgb; o.rough = a.a; o.dn = ax * t.x + ay * t.y; o.h = d.z; o.ao = d.w;
  return o;
}
Tex blendTex(Tex a, Tex b, float k) {
  Tex o; o.c = mix(a.c, b.c, k); o.rough = mix(a.rough, b.rough, k); o.dn = mix(a.dn, b.dn, k); o.h = mix(a.h, b.h, k); o.ao = mix(a.ao, b.ao, k);
  return o;
}
void addTex(inout Tex o, Tex t, float w) { o.c += t.c * w; o.rough += t.rough * w; o.dn += t.dn * w; o.h += t.h * w; o.ao += t.ao * w; }
Tex triplanar(vec3 p, vec3 gx, vec3 gy, vec3 n, float layer) {
  vec3 w = pow(abs(n), vec3(5.0)); w /= w.x + w.y + w.z;
  // Hướng nào góp chưa tới 5% thì mắt không nhận ra, nên bỏ hẳn và chia lại phần còn lại.
  w = max(w - 0.05, 0.0); w /= w.x + w.y + w.z;
  Tex o = Tex(vec3(0.0), 0.0, vec3(0.0), 0.0, 0.0);
  if (w.x > 0.0) addTex(o, planar(p.zy, gx.zy, gy.zy, layer, vec3(0, 0, 1), vec3(0, 1, 0)), w.x);
  if (w.y > 0.0) addTex(o, planar(p.xz, gx.xz, gy.xz, layer, vec3(1, 0, 0), vec3(0, 0, 1)), w.y);
  if (w.z > 0.0) addTex(o, planar(p.xy, gx.xy, gy.xy, layer, vec3(1, 0, 0), vec3(0, 1, 0)), w.z);
  return o;
}
`;

// ---------------------------------------------------------------- Địa hình

export const TERRAIN_VERTEX = `${HEADER}${FRAME}
in vec3 aPos;
in vec4 aNormal;
in vec4 aMat;
in vec2 aTrack;
uniform vec3 uOrigin;
out vec3 vLocal; out vec3 vRel; out vec4 vNormal; out vec4 vMat; out vec2 vTrack;
void main() {
  vLocal = aPos;
  vRel = (uOrigin - uCam.xyz) + aPos;
  vNormal = aNormal; vMat = aMat; vTrack = aTrack;
  gl_Position = uVP * vec4(vRel, 1.0);
}
`;

export const TERRAIN_FRAGMENT = `${HEADER}${LIT}${TRIPLANAR}
in vec3 vLocal; in vec3 vRel; in vec4 vNormal; in vec4 vMat; in vec2 vTrack;
out vec4 oColor;
void main() {
  vec3 n0 = normalize(vNormal.xyz);
  vec3 wpos = vRel + uCam.xyz;
  float jungle = vMat.x, dusk = vMat.y, rift = vMat.z, bank = vMat.w;
  float canyon = max(0.0, 1.0 - jungle - dusk - rift);
  float dist = length(vRel);

  vec3 gx = dFdx(vLocal), gy = dFdy(vLocal);
  float macro = vnoise3(wpos * 0.011);

  // Vách dốc chỉ có đá, mặt bằng chỉ có đất. Chỉ dải chuyển tiếp ở giữa mới cần đọc cả hai.
  Tex rock = Tex(vec3(0.0), 0.0, vec3(0.0), 0.5, 1.0);
  if (n0.y < 0.98) {
    // Đá: hai tỉ lệ trộn nhau để không lộ vết lặp.
    rock = triplanar(vLocal / 16.0, gx / 16.0, gy / 16.0, n0, 0.0);
    Tex rockBig = triplanar(vLocal / 64.0, gx / 64.0, gy / 64.0, n0, 0.0);
    rock.c = mix(rock.c, rockBig.c, 0.45);
    rock.dn = rock.dn * 0.85 + rockBig.dn * 0.9;
    float strata = vnoise(vec2(wpos.y * 0.16 + macro * 5.0, 3.0)) * 0.65 + vnoise(vec2(wpos.y * 0.55 + macro * 9.0, 8.0)) * 0.35;
    vec3 canyonRock = mix(vec3(0.60, 0.235, 0.105), vec3(0.98, 0.56, 0.31), strata);
    canyonRock = mix(canyonRock, vec3(1.02, 0.80, 0.58), smoothstep(0.72, 0.82, strata) * 0.65);
    vec3 jungleRock = mix(vec3(0.27, 0.27, 0.22), vec3(0.43, 0.42, 0.34), strata);
    vec3 duskRock = mix(vec3(0.42, 0.21, 0.155), vec3(0.72, 0.43, 0.32), strata);
    vec3 riftRock = mix(vec3(0.17, 0.15, 0.20), vec3(0.44, 0.34, 0.37), strata);
    rock.c *= (canyonRock * canyon + jungleRock * jungle + duskRock * dusk + riftRock * rift) * 1.45;
    // Vệt nước chảy sẫm màu trên vách.
    float streak = smoothstep(0.52, 0.80, vnoise(vec2(vTrack.x * 0.35, wpos.y * 0.018))) * (1.0 - sat(n0.y * 1.6));
    rock.c *= 1.0 - streak * 0.42;
  }
  float flatness = smoothstep(0.62, 0.86, n0.y + (rock.h - 0.5) * 0.35);

  // Nền đất nằm ngang.
  Tex ground = rock;
  if (flatness > 0.0) {
    vec2 guv = vLocal.xz, dx = gx.xz, dy = gy.xz;
    float wild = smoothstep(0.15, 0.7, jungle);
    if (wild < 1.0) {
      ground = blendTex(planar(guv / 8.0, dx / 8.0, dy / 8.0, 1.0, vec3(1, 0, 0), vec3(0, 0, 1)), planar(guv.yx / 32.0, dx.yx / 32.0, dy.yx / 32.0, 1.0, vec3(0, 0, 1), vec3(1, 0, 0)), 0.42);
      vec3 sandTint = vec3(1.02, 0.62, 0.36) * canyon + vec3(0.60, 0.41, 0.31) * dusk + vec3(0.36, 0.25, 0.32) * rift + vec3(0.5, 0.42, 0.28) * jungle;
      ground.c *= sandTint * (0.82 + 0.36 * macro);
    }
    if (wild > 0.0) {
      Tex soil = blendTex(planar(guv / 8.0, dx / 8.0, dy / 8.0, 2.0, vec3(1, 0, 0), vec3(0, 0, 1)), planar(guv.yx / 32.0, dx.yx / 32.0, dy.yx / 32.0, 2.0, vec3(0, 0, 1), vec3(1, 0, 0)), 0.4);
      float wet = smoothstep(1.7, 0.2, wpos.y - vTrack.y + (soil.h - 0.5) * 1.6);
      float muddy = max(wet, smoothstep(0.62, 0.78, macro) * 0.6);
      if (muddy > 0.0) {
        Tex mud = planar(guv / 8.0, dx / 8.0, dy / 8.0, 3.0, vec3(1, 0, 0), vec3(0, 0, 1));
        mud.c *= mix(1.0, 0.5, wet); mud.rough = mix(mud.rough, 0.16, wet);
        soil = blendTex(soil, mud, muddy);
      }
      ground = blendTex(ground, soil, wild);
    }
  }
  Tex m = blendTex(rock, ground, flatness);
  // Rêu phủ mặt trên của đá trong rừng.
  float moss = jungle * smoothstep(0.18, 0.75, n0.y + (macro - 0.5) * 0.9);
  m.c = mix(m.c, vec3(0.075, 0.125, 0.028) * (0.7 + m.h), moss * (1.0 - flatness) * 0.88);

  float detailFade = 1.0 / (1.0 + dist * 0.0022);
  Surf surf;
  surf.n = normalize(n0 + m.dn * detailFade * 1.15);
  surf.albedo = m.c;
  surf.rough = m.rough; surf.metal = 0.0; surf.through = 0.0;
  surf.ao = vNormal.w * mix(1.0, m.ao, 0.85);
  float shadow = facesSun(surf.n) ? sunShadow(vRel, n0) : 0.0;
  vec3 c = shade(surf, vRel, shadow, vec3(0.0, wpos.y - vTrack.y, vTrack.x));
  oColor = vec4(applyFog(c, vRel), 1.0);
}
`;

// ---------------------------------------------------------------- Vật thể nhân bản

export const PROP_VERTEX = `${HEADER}${FRAME}
in vec3 aPos; in vec4 aNormal; in vec4 aColor; in vec4 aSurface; in vec2 aUv;
in vec4 iRow0; in vec4 iRow1; in vec4 iRow2; in vec4 iTint;
out vec3 vObj; out vec3 vRel; out vec4 vNormal; out vec3 vObjN; out vec4 vColor; flat out vec4 vSurface; out vec2 vUv; flat out vec4 vTint; flat out vec3 vCenter;
flat out mat3 vRot;
void main() {
  vec3 p = aPos;
  mat3 rot = transpose(mat3(iRow0.xyz, iRow1.xyz, iRow2.xyz));
  vCenter = vec3(iRow0.w, iRow1.w, iRow2.w) - uCam.xyz;
  vec3 rel = vCenter + rot * p;
  float sway = aSurface.w / 255.0;
  if (sway > 0.0) {
    float t = uCam.w * 1.7 + iTint.w * 0.13 + p.x * 0.35 + p.z * 0.27;
    rel += vec3(sin(t), sin(t * 1.7) * 0.35, cos(t * 0.83)) * sway * 0.38;
    // Luồng gió do tàu tạo ra đẩy lá dạt ra khi bay ngang.
    vec3 away = rel - uEngine.xyz;
    float k = 1.0 / (1.0 + dot(away, away) * 0.006);
    rel += normalize(away + vec3(0.0, 0.01, 0.0)) * k * sway * 2.2;
  }
  float size = length(rot[0]);
  vObj = p * size;
  vObjN = aNormal.xyz;
  vRot = rot;
  vRel = rel;
  vNormal = vec4(normalize(rot * aNormal.xyz), aNormal.w);
  vColor = vec4(aColor.rgb * aColor.rgb, aColor.a);
  vSurface = aSurface; vUv = aUv; vTint = iTint;
  gl_Position = uVP * vec4(rel, 1.0);
}
`;

export const PROP_FRAGMENT = `${HEADER}${LIT}${TRIPLANAR}
in vec3 vObj; in vec3 vRel; in vec4 vNormal; in vec3 vObjN; in vec4 vColor; flat in vec4 vSurface; in vec2 vUv; flat in vec4 vTint; flat in vec3 vCenter;
flat in mat3 vRot;
out vec4 oColor;
void main() {
  vec3 n0 = normalize(vNormal.xyz);
  float layer = vSurface.x;
  float isRock = step(layer, 0.5);
  float tile = layer > 5.5 && layer < 6.5 ? 5.0 : layer > 3.5 && layer < 5.5 ? 7.0 : 11.0;
  Tex m = triplanar(vObj / tile, dFdx(vObj) / tile, dFdy(vObj) / tile, normalize(vObjN), layer);
  vec3 wpos = vRel + uCam.xyz;
  vec3 dn = normalize(vRot * m.dn + vec3(1e-5)) * length(m.dn);
  Surf surf;
  surf.n = normalize(n0 + dn * 1.05);
  surf.albedo = m.c * vColor.rgb * 1.6;
  if (isRock > 0.5) {
    float macro = vnoise3(wpos * 0.03);
    float strata = vnoise(vec2(wpos.y * 0.3 + macro * 4.0, 3.0));
    surf.albedo = m.c * vTint.rgb * mix(0.7, 1.45, strata) * 1.45;
  } else surf.albedo *= vTint.rgb;
  surf.rough = sat(mix(vSurface.y / 255.0, m.rough, 0.6));
  surf.metal = vSurface.z / 255.0 * (layer > 4.5 && layer < 5.5 ? 0.35 : 1.0);
  surf.through = 0.0;
  surf.ao = vNormal.w * m.ao;
  // Rêu bám mặt trên của thân cây và đá trong rừng.
  float jungleTint = sat(vTint.g * 2.2 - vTint.r - vTint.b);
  surf.albedo = mix(surf.albedo, vec3(0.07, 0.115, 0.025), jungleTint * smoothstep(0.1, 0.8, n0.y) * 0.8);
  float shadow = facesSun(surf.n) ? sunShadow(vRel, n0) : 0.0;
  vec3 c = shade(surf, vRel, shadow, vec3(uTunnelFwd.w + dot(vRel - uEngine.xyz, uTunnelRight.xyz), uTunnelRight.w + vRel.y - uEngine.y, vTint.w));
  if (vColor.a > 0.002) {
    float pulse = 0.82 + 0.18 * sin(uCam.w * 5.0 + vTint.w * 0.02);
    c += vColor.rgb * vColor.a * vColor.a * 26.0 * pulse;
  }
  oColor = vec4(applyFog(c, vRel), 1.0);
}
`;

/**
 * Sương, trời phản chiếu và ánh lửa gần như không đổi trên một phiến lá, nên được tính ở đỉnh. Lá chồng lên nhau rất
 * nhiều lớp, vì vậy mỗi phép tính bỏ được ở điểm ảnh đều được nhân lên nhiều lần. Những phần phụ thuộc hướng của lá và
 * bóng đổ vẫn tính ở từng điểm ảnh, vì pháp tuyến ở các góc lá loe ra nên nội suy kết quả sẽ sai độ sáng.
 */
const LEAF_ROUGH = "0.62";
export const FOLIAGE_VERTEX = `${HEADER}${FRAME}${NOISE}${SKY}${FOG}${TUNNEL_LIGHT}${LIGHTING}
in vec3 aPos; in vec4 aNormal; in vec4 aColor; in vec4 aSurface; in vec2 aUv;
in vec4 iRow0; in vec4 iRow1; in vec4 iRow2; in vec4 iTint;
out vec3 vRel; out vec2 vUv;
out vec3 vGlow;     // ánh sáng của luồng phản lực
out vec4 vTint;     // rgb = màu lá, a = nắng xuyên qua lá
out vec4 vEnv;      // rgb = trời phản chiếu trên mặt lá, a = độ loé của nắng
out vec4 vNormal;   // a = độ thoáng
out vec4 vHaze;     // rgb = màu sương, a = độ dày sương
void main() {
  vec3 p = aPos;
  mat3 rot = transpose(mat3(iRow0.xyz, iRow1.xyz, iRow2.xyz));
  vec3 rel = vec3(iRow0.w, iRow1.w, iRow2.w) - uCam.xyz + rot * p;
  float sway = aSurface.w / 255.0;
  if (sway > 0.0) {
    float t = uCam.w * 1.7 + iTint.w * 0.13 + p.x * 0.35 + p.z * 0.27;
    rel += vec3(sin(t), sin(t * 1.7) * 0.35, cos(t * 0.83)) * sway * 0.38;
    // Luồng gió do tàu tạo ra đẩy lá dạt ra khi bay ngang.
    vec3 away = rel - uEngine.xyz;
    float k = 1.0 / (1.0 + dot(away, away) * 0.006);
    rel += normalize(away + vec3(0.0, 0.01, 0.0)) * k * sway * 2.2;
  }
  Surf surf;
  surf.n = normalize(rot * aNormal.xyz);
  surf.albedo = vec3(1.0);
  surf.rough = ${LEAF_ROUGH}; surf.metal = 0.0; surf.through = 0.85; surf.ao = aNormal.w;
  vec3 tint = aColor.rgb * aColor.rgb * iTint.rgb * 1.35;
  vec3 v = normalize(-rel);
  Surf dark = surf; dark.albedo = vec3(0.0);
  float glint = shade(dark, rel, 1.0, vec3(0.0)).g - shade(dark, rel, 0.0, vec3(0.0)).g;
  vGlow = engineGlow(surf.n, rel);
  vEnv = vec4(mix(skyBase(reflect(-v, surf.n)), skyAmbient() * 0.8, sat(surf.rough * 1.25)) * (1.0 - uFogShape.z), glint / max(uSunColor.g, 1e-4));
  vTint = vec4(tint, surf.through * pow(sat(dot(-v, uSun.xyz)), 3.0) * 1.3);
  vNormal = vec4(surf.n, surf.ao);
  vRel = rel; vUv = aUv;
  // Tách sương thành màu và độ dày bằng cách phủ lên màu đen rồi lên màu trắng.
  vec3 onBlack = applyFog(vec3(0.0), rel);
  float clear = applyFog(vec3(1.0), rel).g - onBlack.g;
  vHaze = vec4(onBlack, 1.0 - clear);
  gl_Position = uVP * vec4(rel, 1.0);
}
`;

export const FOLIAGE_FRAGMENT = `${HEADER}${LIT}
uniform sampler2D uLeaves;
uniform float uCutoff;
in vec3 vRel; in vec2 vUv; in vec3 vGlow; in vec4 vTint; in vec4 vEnv; in vec4 vNormal; in vec4 vHaze;
out vec4 oColor;
void main() {
  vec4 leaf = texture(uLeaves, vUv);
  float dist = length(vRel);
  // Hạ ngưỡng khi ở xa để tán lá không bị thưa dần do mipmap.
  float cut = mix(0.42, 0.20, sat(dist / 260.0));
  float alpha = sat((leaf.a - cut) / max(fwidth(leaf.a), 0.03) + 0.5);
  if (alpha < uCutoff) discard;
  float shadow = sunShadow(vRel, vec3(0.0, 0.4, 0.0));
  // Cùng công thức với shade() trong common.ts, rút gọn cho bề mặt không phải kim loại.
  const float a = ${LEAF_ROUGH} * ${LEAF_ROUGH};
  vec3 n = normalize(vNormal.xyz);
  float nv = max(dot(n, -vRel) / dist, 0.02), nl = dot(n, uSun.xyz), ao = vNormal.w;
  float graze = 1.0 - sat(nv), graze2 = graze * graze;
  float fres = 0.04 + (1.0 - ${LEAF_ROUGH} - 0.04) * graze2 * graze2 * graze;
  float specAo = sat(pow(nv + ao, 1.0 + a * 4.0) - 1.0 + ao);
  float sun = mix(sat(nl), sat(nl * 0.6 + 0.4), 0.85) + vTint.a;
  vec3 c = leaf.rgb / max(leaf.a, 0.05) * vTint.rgb * (hemisphere(n, ao) * (1.0 - uFogShape.z) + vGlow + uSunColor.rgb * sun * shadow);
  c += vEnv.rgb * fres * specAo + uSunColor.rgb * vEnv.a * shadow;
  oColor = vec4(c * (1.0 - vHaze.a) + vHaze.rgb, alpha);
}
`;

// ---------------------------------------------------------------- Phi thuyền

export const SHIP_VERTEX = `${HEADER}${FRAME}
in vec3 aPos; in vec4 aNormal; in vec4 aColor; in vec4 aSurface; in vec2 aUv;
uniform mat4 uModel;
out vec3 vObj; out vec3 vRel; out vec4 vNormal; out vec4 vColor; flat out vec4 vSurface;
void main() {
  vObj = aPos;
  vRel = (uModel * vec4(aPos, 1.0)).xyz;
  vNormal = vec4(mat3(uModel) * aNormal.xyz, aNormal.w);
  vColor = vec4(aColor.rgb * aColor.rgb, aColor.a);
  vSurface = aSurface;
  gl_Position = uVP * vec4(vRel, 1.0);
}
`;

export const SHIP_FRAGMENT = `${HEADER}${LIT}
in vec3 vObj; in vec3 vRel; in vec4 vNormal; in vec4 vColor; flat in vec4 vSurface;
uniform float uLivery;
uniform float uThrust;
uniform float uFlash;
uniform vec3 uTrack;
out vec4 oColor;
vec3 spectrum(float t) { return 0.5 + 0.5 * cos(6.28318 * (t + vec3(0.0, 0.36, 0.67))); }
void main() {
  vec3 n0 = normalize(vNormal.xyz);
  vec3 v = normalize(-vRel);
  if (dot(n0, v) < -0.2) n0 = -n0;
  float kind = vSurface.x;
  vec3 ap = vec3(abs(vObj.x), vObj.yz);
  Surf surf;
  vec4 d = texture(uDetail, vec3(ap.xz * vec2(0.42, 0.21) + vec2(0.0, ap.y * 0.2), 4.0));
  vec4 t = texture(uAlbedo, vec3(ap.xz * vec2(0.42, 0.21) + vec2(0.0, ap.y * 0.2), 4.0));
  surf.n = normalize(n0 + (vec3(d.xy * 2.0 - 1.0, 0.0)).xzy * 0.22);
  surf.albedo = vColor.rgb;
  surf.rough = vSurface.y / 255.0; surf.metal = vSurface.z / 255.0; surf.through = 0.0; surf.ao = vNormal.w;
  float clear = 0.0;
  if (kind < 0.5) { // sơn đổi màu theo góc nhìn
    float nv = sat(dot(n0, v));
    float hue = uLivery + ap.z * 0.085 + ap.x * 0.16 + (1.0 - nv) * 0.5;
    vec3 chroma = spectrum(hue);
    chroma = mix(vec3(dot(chroma, vec3(0.33))), chroma, 1.15);
    float stripe = smoothstep(0.02, 0.0, abs(fract(ap.x * 0.62 - ap.z * 0.21 + 0.2) - 0.5) - 0.17);
    float camo = step(0.52, vnoise(ap.xz * vec2(2.6, 1.3) + 11.0));
    surf.albedo = mix(vec3(0.02, 0.022, 0.034), chroma * chroma * 0.95, max(stripe, 0.16) * mix(1.0, 0.35, camo));
    surf.albedo = mix(surf.albedo, vec3(0.86, 0.84, 0.80), smoothstep(0.015, 0.0, abs(ap.x - 0.62 + ap.z * 0.02) - 0.035) * step(ap.z, 2.0));
    surf.metal = 0.62 * stripe; surf.rough = 0.24 + 0.16 * (1.0 - t.r);
    surf.albedo *= mix(0.45, 1.0, smoothstep(0.1, 0.45, d.z));
    // Trong hầm đèn quá gắt, giảm độ bóng để thân tàu không bị lấm tấm.
    surf.rough = mix(surf.rough, 0.6, uFogShape.z); surf.metal *= 1.0 - 0.6 * uFogShape.z;
    clear = 1.0;
  } else {
    surf.albedo *= 0.65 + 0.5 * t.r;
  }
  float shadow = sunShadow(vRel, n0);
  vec3 c = shade(surf, vRel, shadow, uTrack);
  // Lớp phủ bóng ngoài cùng.
  if (clear > 0.0 || kind > 1.5) {
    vec3 r = reflect(-v, n0);
    float fr = 0.04 + 0.96 * pow(1.0 - sat(dot(n0, v)), 5.0);
    vec3 env = mix(skyBase(r), min(tunnelReflect(uTrack, toTunnel(normalize(r + n0 * 0.25))), vec3(3.5)), uFogShape.z);
    c += env * fr * 0.85 * vNormal.w;
    float s = pow(sat(dot(r, uSun.xyz)), 420.0) * 7.0;
    c += uSunColor.rgb * s * shadow;
  }
  c += surf.albedo * uFogShape.z * tunnelHue(uTrack.z) * 0.5 * (0.4 + 0.6 * sat(n0.y));
  if (vColor.a > 0.002) c = vColor.rgb * vColor.a * (0.35 + uThrust * 9.0);
  c += uFlash * vec3(1.0, 0.35, 0.12) * (0.25 + 2.0 * pow(1.0 - sat(dot(n0, v)), 2.0));
  // alpha = 0 đánh dấu thân tàu để motion blur bỏ qua.
  oColor = vec4(applyFog(c, vRel), 0.0);
}
`;

// ---------------------------------------------------------------- Đường hầm

export const TUNNEL_VERTEX = `${HEADER}${FRAME}
in vec3 aPos; in vec4 aNormal; in vec4 aTrack;
out vec3 vRel; out vec4 vNormal; out vec4 vTrack;
void main() {
  vRel = aPos - uCam.xyz;
  vNormal = aNormal; vTrack = aTrack;
  gl_Position = uVP * vec4(vRel, 1.0);
}
`;

export const TUNNEL_FRAGMENT = `${HEADER}${LIT}
in vec3 vRel; in vec4 vNormal; in vec4 vTrack; // u, h, s, góc quanh trục hầm
out vec4 oColor;
void main() {
  vec3 n0 = normalize(vNormal.xyz);
  float theta = vTrack.w, s = vTrack.z;
  vec3 fwd = uTunnelFwd.xyz;
  vec2 uv = vec2(s / 14.0, theta * 1.6);
  bool floorArea = abs(theta) > 2.15;
  if (floorArea) uv = vec2(s / 12.0, vTrack.x / 12.0);
  vec4 a = texture(uAlbedo, vec3(uv, 4.0));
  vec4 d = texture(uDetail, vec3(uv, 4.0));
  vec3 across = normalize(cross(n0, fwd));
  vec2 dn = d.xy * 2.0 - 1.0;
  Surf surf;
  surf.n = normalize(n0 + (fwd * dn.x + across * dn.y) * 0.75);
  surf.albedo = a.rgb * a.rgb * (floorArea ? 0.30 : 0.42);
  surf.rough = floorArea ? mix(0.10, 0.42, a.a) : mix(0.24, 0.62, a.a);
  surf.metal = 0.55; surf.through = 0.0; surf.ao = vNormal.w * d.w;
  // Vạch cảnh báo hai bên sàn.
  if (floorArea) {
    float edge = smoothstep(0.35, 0.25, abs(abs(vTrack.x) - 17.6));
    float hazard = step(0.5, fract((s + vTrack.x) * 0.32));
    surf.albedo = mix(surf.albedo, mix(vec3(0.02), vec3(0.75, 0.42, 0.04), hazard), edge * 0.85);
    float dash = smoothstep(0.22, 0.12, abs(vTrack.x)) * step(0.45, fract(s / 18.0));
    surf.albedo = mix(surf.albedo, vec3(0.7), dash * 0.8);
  }
  vec3 c = shade(surf, vRel, 0.0, vTrack.xyz);
  c += tunnelGlow(theta, s);
  // Ánh sáng ngoài trời tràn vào hai cửa hầm.
  float mouth = exp(-max(s - 13400.0, 0.0) / 26.0) + exp(-max(17400.0 - s, 0.0) / 26.0);
  c += surf.albedo * uHorizon.rgb * mouth * 1.6;
  oColor = vec4(applyFog(c, vRel), 1.0);
}
`;

// ---------------------------------------------------------------- Mặt nước

export const WATER_VERTEX = `${HEADER}${FRAME}
in vec3 aPos;
out vec3 vRel; out vec3 vWorld;
void main() {
  vWorld = aPos;
  vRel = aPos - uCam.xyz;
  gl_Position = uVP * vec4(vRel, 1.0);
}
`;

export const WATER_FRAGMENT = `${HEADER}${LIT}
in vec3 vRel; in vec3 vWorld;
uniform sampler2D uSceneColor;
uniform sampler2D uSceneDepth;
out vec4 oColor;
vec3 relAt(vec2 uv, float z) { vec4 p = uInvVP * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
void main() {
  vec2 uv = gl_FragCoord.xy * uView.zw;
  float sceneZ = texture(uSceneDepth, uv).r;
  if (sceneZ < gl_FragCoord.z) discard;
  float dist = length(vRel);
  vec3 v = -vRel / dist;
  vec2 q = vWorld.xz;
  float t = uCam.w;
  vec2 w1 = texture(uDetail, vec3(q / 14.0 + vec2(0.0, t * 0.05), 7.0)).xy + texture(uDetail, vec3(q.yx / 23.0 + vec2(t * 0.037, 0.0), 2.0)).xy - 1.0;
  float e = 0.35;
  float h0 = fbm(q * 0.22 + t * 0.5, 3), hx = fbm((q + vec2(e, 0)) * 0.22 + t * 0.5, 3), hz = fbm((q + vec2(0, e)) * 0.22 + t * 0.5, 3);
  vec3 wake = vRel - uEngine.xyz;
  float wakeK = exp(-dot(wake.xz, wake.xz) * 0.012);
  vec3 n = normalize(vec3(w1.x * 0.10 + (h0 - hx) * 0.35 / e + wakeK * sin(length(wake.xz) * 2.2 - t * 18.0) * 0.25, 1.0, w1.y * 0.10 + (h0 - hz) * 0.35 / e));
  n = normalize(mix(n, vec3(0, 1, 0), sat(dist / 900.0) * 0.6));
  // Khúc xạ nền sông.
  float depth = length(relAt(uv, sceneZ)) - dist;
  vec2 ruv = uv + n.xz * 0.045 * sat(depth * 0.5);
  float rz = texture(uSceneDepth, ruv).r;
  if (rz < gl_FragCoord.z) ruv = uv;
  float thick = max(length(relAt(ruv, texture(uSceneDepth, ruv).r)) - dist, 0.0);
  vec3 under = texture(uSceneColor, ruv).rgb * exp(-thick * vec3(0.55, 0.30, 0.34));
  vec3 body = vec3(0.035, 0.075, 0.055) * (uHorizon.rgb + uSunColor.rgb * 0.15);
  under = mix(body, under, exp(-thick * 0.35));
  // Phản chiếu: dò tia trong ảnh đã vẽ, không trúng thì lấy màu trời lẫn bóng cây.
  vec3 r = reflect(-v, n);
  r.y = abs(r.y);
  vec3 sky = skyBase(r);
  vec3 wall = uFog.rgb * 0.45 + vec3(0.02, 0.04, 0.012);
  vec3 refl = mix(wall, sky, smoothstep(0.22, 0.62, r.y));
  float fr = 0.025 + 0.975 * pow(1.0 - sat(dot(n, v)), 5.0);
  float stepLen = max(dist * 0.05, 1.2);
  vec3 p = vRel;
  float jitter = hash12(gl_FragCoord.xy);
  p += r * stepLen * jitter;
  // Nhìn gần như thẳng xuống thì mặt nước hầu như không phản chiếu, nên không cần dò tia.
  int steps = fr > 0.045 ? 18 : 0;
  for (int i = 0; i < steps; i++) {
    p += r * stepLen;
    stepLen *= 1.26;
    vec4 c = uVP * vec4(p, 1.0);
    if (c.w <= 0.0) break;
    vec3 s = c.xyz / c.w * 0.5 + 0.5;
    if (s.x < 0.0 || s.x > 1.0 || s.y > 1.0 || s.y < 0.0) break;
    float z = texture(uSceneDepth, s.xy).r;
    if (z < s.z && z > 0.0) {
      float behind = length(p) - length(relAt(s.xy, z));
      if (behind < stepLen * 2.2) {
        vec2 border = smoothstep(vec2(0.0), vec2(0.08), s.xy) * smoothstep(vec2(1.0), vec2(0.92), s.xy);
        refl = mix(refl, min(texture(uSceneColor, s.xy).rgb, vec3(12.0)), border.x * border.y);
        break;
      }
    }
  }
  float shore = smoothstep(0.55, 0.0, thick);
  float foam = shore > 0.0 ? shore * smoothstep(0.42, 0.62, fbm(q * 1.1 + t * 0.4, 3)) : 0.0;
  float glint = pow(sat(dot(n, normalize(v + uSun.xyz))), 340.0) * 0.8;
  // Bóng đổ trên mặt nước chỉ thấy được ở vệt nắng và ở bọt nước.
  float shadow = foam > 0.0 || glint > 0.0005 ? sunShadow(vRel, vec3(0, 1, 0)) : 0.0;
  vec3 c = mix(under, refl, fr) + uSunColor.rgb * glint * shadow;
  c += uEngineColor.rgb * uEngine.w * wakeK * 0.05;
  c = mix(c, (uHorizon.rgb + uSunColor.rgb * 0.2 * shadow) * 0.55, foam * 0.5);
  oColor = vec4(applyFog(c, vRel), 1.0);
}
`;

// ---------------------------------------------------------------- Bầu trời

export const SKY_VERTEX = `${HEADER}${FRAME}
out vec3 vDir;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0;
  vec4 far = uInvVP * vec4(p, 1.0, 1.0);
  vDir = far.xyz / far.w;
  gl_Position = vec4(p, 1.0, 1.0);
}
`;

export const SKY_FRAGMENT = `${HEADER}${FRAME}${NOISE}${SKY}${SKY_FULL}
in vec3 vDir;
out vec4 oColor;
void main() {
  vec3 c = skyFull(normalize(vDir));
  oColor = vec4(mix(c, uFog.rgb * 0.4, uFogShape.z * 0.5), 1.0);
}
`;

// ---------------------------------------------------------------- Bóng đổ

export const DEPTH_TERRAIN_VERTEX = `${HEADER}
in vec3 aPos;
uniform mat4 uLight;
uniform vec3 uOffset;
void main() { gl_Position = uLight * vec4(aPos + uOffset, 1.0); }
`;

export const DEPTH_PROP_VERTEX = `${HEADER}
in vec3 aPos; in vec2 aUv;
in vec4 iRow0; in vec4 iRow1; in vec4 iRow2;
uniform mat4 uLight;
uniform vec3 uCamera;
out vec2 vUv;
void main() {
  vUv = aUv;
  vec4 p = vec4(aPos, 1.0);
  vec3 rel = vec3(dot(iRow0.xyz, aPos) + (iRow0.w - uCamera.x), dot(iRow1.xyz, aPos) + (iRow1.w - uCamera.y), dot(iRow2.xyz, aPos) + (iRow2.w - uCamera.z));
  gl_Position = uLight * vec4(rel, 1.0);
}
`;

export const DEPTH_SHIP_VERTEX = `${HEADER}
in vec3 aPos;
uniform mat4 uLight;
uniform mat4 uModel;
void main() { gl_Position = uLight * (uModel * vec4(aPos, 1.0)); }
`;

export const DEPTH_FRAGMENT = `${HEADER}
void main() {}
`;

export const DEPTH_LEAF_FRAGMENT = `${HEADER}
in vec2 vUv;
uniform sampler2D uLeaves;
void main() { if (texture(uLeaves, vUv).a < 0.35) discard; }
`;

export { FULLSCREEN_VERTEX };
