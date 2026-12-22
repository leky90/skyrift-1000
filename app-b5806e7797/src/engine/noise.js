// Nhiễu gradient và bộ sinh số ngẫu nhiên có hạt giống, để đường đua luôn giống nhau ở mọi lần chơi.
import { lerp } from "@/engine/math.js";

export function createRandom(seed        )               {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PERM = new Uint8Array(512);
{
  const random = createRandom(90210);
  const base = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [base[i], base[j]] = [base[j], base[i]];
  }
  for (let i = 0; i < 512; i++) PERM[i] = base[i & 255];
}

const fade = (t        )         => t * t * t * (t * (t * 6 - 15) + 10);

function gradient(hash        , x        , y        , z        )         {
  const h = hash & 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

/** Nhiễu gradient 3 chiều, giá trị trong khoảng [-1, 1]. */
export function noise3(x        , y        , z        )         {
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const fz = Math.floor(z);
  const X = fx & 255;
  const Y = fy & 255;
  const Z = fz & 255;
  x -= fx;
  y -= fy;
  z -= fz;
  const u = fade(x);
  const v = fade(y);
  const w = fade(z);
  const A = PERM[X] + Y;
  const AA = PERM[A] + Z;
  const AB = PERM[A + 1] + Z;
  const B = PERM[X + 1] + Y;
  const BA = PERM[B] + Z;
  const BB = PERM[B + 1] + Z;
  return lerp(
    lerp(lerp(gradient(PERM[AA], x, y, z), gradient(PERM[BA], x - 1, y, z), u), lerp(gradient(PERM[AB], x, y - 1, z), gradient(PERM[BB], x - 1, y - 1, z), u), v),
    lerp(lerp(gradient(PERM[AA + 1], x, y, z - 1), gradient(PERM[BA + 1], x - 1, y, z - 1), u), lerp(gradient(PERM[AB + 1], x, y - 1, z - 1), gradient(PERM[BB + 1], x - 1, y - 1, z - 1), u), v),
    w,
  );
}

export const noise1 = (x        , channel = 0)         => noise3(x, channel * 17.31 + 0.37, 0.61) * 1.6;

export function fbm3(x        , y        , z        , octaves        )         {
  let sum = 0;
  let amplitude = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += noise3(x, y, z) * amplitude;
    x *= 2.03;
    y *= 2.03;
    z *= 2.03;
    amplitude *= 0.5;
  }
  return sum;
}

/** Nhiễu dạng sống núi: đỉnh nhọn, đáy tròn, giá trị trong khoảng [0, 1]. */
export function ridged3(x        , y        , z        , octaves        )         {
  let sum = 0;
  let amplitude = 0.5;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(noise3(x, y, z));
    sum += n * n * amplitude;
    x *= 2.07;
    y *= 2.07;
    z *= 2.07;
    amplitude *= 0.5;
  }
  return sum;
}
