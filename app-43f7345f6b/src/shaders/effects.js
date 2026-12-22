// Shader cho luồng phản lực và hạt (bụi, tia lửa, nước bắn, vệt gió).
import { FRAME, HEADER, NOISE } from "@/shaders/common.js";

export const PLUME_VERTEX = `${HEADER}${FRAME}
in vec3 aPos; in vec3 aTangent; in vec4 aShape; in vec4 aColor;
out vec2 vAcross; out vec4 vColor; out vec3 vRel; out float vSeed;
void main() {
  vec3 view = normalize(-aPos);
  vec3 side = cross(aTangent, view);
  float l = length(side);
  // Nhìn dọc theo luồng phụt thì dùng trục ngang màn hình để dải không bị dẹt.
  side = l > 0.08 ? side / l : vec3(uVP[0][0], uVP[1][0], uVP[2][0]);
  vec3 p = aPos + side * aShape.x * aShape.z;
  vAcross = vec2(aShape.x, aShape.y);
  vSeed = aShape.w;
  vColor = aColor;
  vRel = p;
  gl_Position = uVP * vec4(p, 1.0);
}
`;

export const PLUME_FRAGMENT = `${HEADER}${FRAME}${NOISE}
in vec2 vAcross; in vec4 vColor; in vec3 vRel; in float vSeed;
uniform sampler2D uSceneDepth;
out vec4 oColor;
void main() {
  vec2 uv = gl_FragCoord.xy * uView.zw;
  if (texture(uSceneDepth, uv).r < gl_FragCoord.z) discard;
  float x = abs(vAcross.x), v = vAcross.y, power = vColor.a;
  float flow = vnoise(vec2(v * 9.0 - uCam.w * 38.0 + vSeed * 17.0, vAcross.x * 2.2 + vSeed * 5.0));
  float edge = x * (1.0 + (flow - 0.5) * 0.35 * v);
  float core = exp(-edge * edge * mix(34.0, 20.0, v)) * pow(1.0 - v, 1.1);
  float body = exp(-edge * edge * 9.0) * pow(1.0 - v, 1.6);
  float halo = pow(max(1.0 - edge, 0.0), 2.4) * pow(1.0 - v, 2.0);
  // Các nút sáng xếp đều như trong luồng phụt siêu thanh.
  float diamond = pow(0.5 + 0.5 * cos(v * 46.0 - 0.6), 5.0) * exp(-v * 5.5) * exp(-edge * edge * 20.0);
  vec3 c = vec3(1.0, 0.98, 1.0) * core * 3.4 + mix(vColor.rgb, vec3(0.6, 0.75, 1.0), 0.2) * body * 1.5 + vColor.rgb * halo * 0.55 + vec3(0.85, 0.93, 1.0) * diamond * 5.0;
  c *= power * (0.82 + 0.36 * flow) * smoothstep(0.0, 0.015, v + 0.01);
  c *= smoothstep(0.6, 2.6, length(vRel));
  oColor = vec4(c, 0.0);
}
`;

export const PARTICLE_VERTEX = `${HEADER}${FRAME}
in vec2 aCorner;
in vec4 iPosSize;   // vị trí so với camera, cỡ
in vec4 iVelLife;   // vận tốc so với camera, tuổi thọ còn lại 0..1
in vec4 iColor;     // màu, độ đục
in vec4 iKind;      // độ cộng sáng, độ kéo dài, góc xoay, độ mềm
out vec2 vUv; out vec4 vColor; out vec4 vKind; out float vDepth; out vec3 vRel;
void main() {
  vec3 p = iPosSize.xyz;
  vec3 view = normalize(-p);
  vec3 right, up;
  float stretch = iKind.y;
  if (stretch > 0.0) {
    vec3 vel = iVelLife.xyz;
    vec3 axis = vel - view * dot(vel, view);
    float speed = length(axis);
    axis = speed > 0.001 ? axis / speed : vec3(0, 1, 0);
    up = axis * (iPosSize.w + speed * stretch);
    right = normalize(cross(axis, view)) * iPosSize.w;
  } else {
    vec3 r = normalize(cross(vec3(0, 1, 0), view));
    vec3 u = cross(view, r);
    float c = cos(iKind.z), s = sin(iKind.z);
    right = (r * c + u * s) * iPosSize.w;
    up = (u * c - r * s) * iPosSize.w;
  }
  vRel = p + right * aCorner.x + up * aCorner.y;
  vUv = aCorner; vColor = iColor; vKind = vec4(iKind.xyz, iKind.w);
  gl_Position = uVP * vec4(vRel, 1.0);
  vDepth = gl_Position.w;
}
`;

export const PARTICLE_FRAGMENT = `${HEADER}${FRAME}${NOISE}
in vec2 vUv; in vec4 vColor; in vec4 vKind; in float vDepth; in vec3 vRel;
uniform sampler2D uSceneDepth;
out vec4 oColor;
void main() {
  vec2 uv = gl_FragCoord.xy * uView.zw;
  float z = texture(uSceneDepth, uv).r;
  vec4 q = uInvVP * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0);
  float gap = length(q.xyz / q.w) - length(vRel);
  if (gap < 0.0) discard;
  float soft = vKind.w > 0.0 ? sat(gap / vKind.w) : 1.0;
  float r = length(vUv);
  float a;
  if (vKind.y > 0.0) a = exp(-vUv.x * vUv.x * 5.0) * pow(sat(1.0 - abs(vUv.y)), 0.7);
  else {
    float puff = fbm(vUv * 1.7 + vKind.z * 9.0, 4);
    a = vKind.x > 0.5 ? exp(-r * r * 5.0) : smoothstep(1.0, 0.1, r + (puff - 0.45) * 0.9);
  }
  a *= vColor.a * soft * smoothstep(0.8, 5.0, length(vRel));
  oColor = vec4(vColor.rgb * a, a * (1.0 - vKind.x));
}
`;
