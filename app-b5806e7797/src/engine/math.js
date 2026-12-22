// Toán học dùng chung. Quy ước: x sang phải, y lên trên, hướng tới là -z khi yaw = 0.

                                            
                                

export const clamp = (x        , lo        , hi        )         => (x < lo ? lo : x > hi ? hi : x);
export const saturate = (x        )         => clamp(x, 0, 1);
export const lerp = (a        , b        , t        )         => a + (b - a) * t;
export const smoothstep = (a        , b        , x        )         => {
  const t = saturate((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Tiến dần tới đích, cho kết quả giống nhau dù tốc độ khung hình thay đổi. */
export const damp = (from        , to        , rate        , dt        )         => lerp(from, to, 1 - Math.exp(-rate * dt));

export const add = (a      , b      )       => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a      , b      )       => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a      , k        )       => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a      , b      )         => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a      , b      )       => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a      )         => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a      )       => {
  const l = length(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix3 = (a      , b      , t        )       => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
/** Xoay vector quanh một trục đơn vị (công thức Rodrigues). */
export const rotateAround = (v      , axis      , angle        )       => {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const k = dot(axis, v) * (1 - c);
  const x = cross(axis, v);
  return [v[0] * c + x[0] * s + axis[0] * k, v[1] * c + x[1] * s + axis[1] * k, v[2] * c + x[2] * s + axis[2] * k];
};

export function multiply(a      , b      )       {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) sum += a[k * 4 + r] * b[c * 4 + k];
      out[c * 4 + r] = sum;
    }
  }
  return out;
}

export function perspective(fovY        , aspect        , near        , far        )       {
  const f = 1 / Math.tan(fovY / 2);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

export function orthographic(halfW        , halfH        , near        , far        )       {
  const out = new Float32Array(16);
  out[0] = 1 / halfW;
  out[5] = 1 / halfH;
  out[10] = -2 / (far - near);
  out[14] = -(far + near) / (far - near);
  out[15] = 1;
  return out;
}

/** Ma trận nhìn chỉ gồm phần xoay; mọi toạ độ đã được trừ vị trí camera từ trước. */
export function viewRotation(forward      , up      )       {
  const f = normalize(forward);
  const r = normalize(cross(f, up));
  const u = cross(r, f);
  return new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, 0, 0, 0, 1]);
}

export function translation(x        , y        , z        )       {
  return new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]);
}

/** Dựng ma trận từ ba trục và vị trí. Trục z của mô hình hướng về phía sau. */
export function basisMatrix(right      , up      , back      , position      , size = 1)       {
  return new Float32Array([
    right[0] * size, right[1] * size, right[2] * size, 0,
    up[0] * size, up[1] * size, up[2] * size, 0,
    back[0] * size, back[1] * size, back[2] * size, 0,
    position[0], position[1], position[2], 1,
  ]);
}

export function invert(m      )       {
  const a = Array.from(m);
  const inv = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  for (let col = 0; col < 4; col++) {
    let pivot = col;
    for (let r = col + 1; r < 4; r++) if (Math.abs(a[col * 4 + r]) > Math.abs(a[col * 4 + pivot])) pivot = r;
    if (pivot !== col) {
      for (let c = 0; c < 4; c++) {
        [a[c * 4 + col], a[c * 4 + pivot]] = [a[c * 4 + pivot], a[c * 4 + col]];
        [inv[c * 4 + col], inv[c * 4 + pivot]] = [inv[c * 4 + pivot], inv[c * 4 + col]];
      }
    }
    const d = a[col * 4 + col] || 1e-12;
    for (let c = 0; c < 4; c++) {
      a[c * 4 + col] /= d;
      inv[c * 4 + col] /= d;
    }
    for (let r = 0; r < 4; r++) {
      if (r === col) continue;
      const k = a[col * 4 + r];
      for (let c = 0; c < 4; c++) {
        a[c * 4 + r] -= k * a[c * 4 + col];
        inv[c * 4 + r] -= k * inv[c * 4 + col];
      }
    }
  }
  return new Float32Array(inv);
}

export function transformPoint(m      , p      )                                   {
  return [
    m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
    m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
    m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14],
    m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15],
  ];
}
