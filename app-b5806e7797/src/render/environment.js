// Ánh sáng, bầu trời, sương và tông màu của từng chặng, chuyển dần khi tàu bay qua ranh giới.
import { lerp, mix3, normalize, smoothstep,           } from "@/engine/math.js";
import { TRACK_LENGTH, TUNNEL } from "@/world/track.js";

                              
            
                 
                  
                 
               
                
                
                 
               
                    
            
                     
                     
                   
                 
                 
                   
                  
                     
               
 

const sunAt = (azimuth        , elevation        )       => {
  const a = (azimuth * Math.PI) / 180;
  const e = (elevation * Math.PI) / 180;
  return normalize([Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)]);
};

const CANYON              = {
  sun: sunAt(38, 36), sunColor: [6.4, 5.1, 3.7], sunGlow: 1, shadow: 1,
  zenith: [0.13, 0.32, 0.72], stars: 0, horizon: [0.72, 0.78, 0.86], clouds: 0.62,
  ground: [0.62, 0.34, 0.18], mountains: 0.13,
  fog: [0.72, 0.62, 0.54], fogDensity: 0.00036, fogFalloff: 0.012, exposure: 0.8, tunnel: 0, planet: 0,
  shadowTint: [0.93, 0.98, 1.1], lightTint: [1.05, 1.0, 0.93], saturation: 1.12, rays: 0.32,
};

const JUNGLE              = {
  sun: sunAt(-24, 41), sunColor: [6.6, 5.5, 3.7], sunGlow: 0.85, shadow: 1,
  zenith: [0.2, 0.42, 0.62], stars: 0, horizon: [0.52, 0.66, 0.68], clouds: 0.6,
  ground: [0.085, 0.1, 0.05], mountains: 0.2,
  fog: [0.3, 0.42, 0.42], fogDensity: 0.00115, fogFalloff: 0.02, exposure: 0.86, tunnel: 0, planet: 0,
  shadowTint: [0.9, 1.04, 1.03], lightTint: [1.05, 1.02, 0.9], saturation: 1.0, rays: 0.5,
};

const INSIDE              = {
  sun: sunAt(0, 60), sunColor: [0.01, 0.01, 0.01], sunGlow: 0, shadow: 0,
  zenith: [0.02, 0.03, 0.05], stars: 0, horizon: [0.05, 0.07, 0.1], clouds: 0,
  ground: [0.02, 0.02, 0.03], mountains: 0,
  fog: [0.03, 0.055, 0.085], fogDensity: 0.00075, fogFalloff: 0, exposure: 0.95, tunnel: 1, planet: 0,
  shadowTint: [0.92, 0.98, 1.12], lightTint: [1.02, 1, 1.02], saturation: 1.15, rays: 0,
};

const DUSK              = {
  sun: sunAt(17, 7.5), sunColor: [6.4, 3.3, 1.75], sunGlow: 0.8, shadow: 1,
  zenith: [0.10, 0.09, 0.34], stars: 0.6, horizon: [0.66, 0.36, 0.42], clouds: 0.5,
  ground: [0.17, 0.11, 0.13], mountains: 0.17,
  fog: [0.34, 0.2, 0.31], fogDensity: 0.00055, fogFalloff: 0.014, exposure: 0.92, tunnel: 0, planet: 0.17,
  shadowTint: [0.94, 0.93, 1.16], lightTint: [1.08, 0.99, 0.92], saturation: 1.02, rays: 0.4,
};

const RIFT              = {
  sun: sunAt(-14, 5), sunColor: [3.6, 2.0, 1.9], sunGlow: 0.9, shadow: 1,
  zenith: [0.035, 0.05, 0.17], stars: 1.3, horizon: [0.32, 0.2, 0.36], clouds: 0.34,
  ground: [0.09, 0.09, 0.14], mountains: 0.2,
  fog: [0.12, 0.11, 0.23], fogDensity: 0.00062, fogFalloff: 0.012, exposure: 1.18, tunnel: 0, planet: 0.27,
  shadowTint: [0.9, 0.95, 1.22], lightTint: [1.06, 0.98, 1.02], saturation: 0.98, rays: 0.35,
};

function blend(a             , b             , t        )              {
  if (t <= 0) return a;
  if (t >= 1) return b;
  const out = {}                                 ;
  for (const key of Object.keys(a)                         ) {
    const x = a[key];
    const y = b[key];
    out[key] = typeof x === "number" ? lerp(x, y          , t) : mix3(x, y        , t);
  }
  out.sun = normalize(out.sun        );
  return out                          ;
}

export function environmentAt(s        )              {
  if (s < TUNNEL.start + 60) {
    const outside = blend(CANYON, JUNGLE, smoothstep(6500, 7500, s));
    return blend(outside, INSIDE, smoothstep(TUNNEL.start - 22, TUNNEL.start + 40, s));
  }
  if (s < TUNNEL.end + 60) return blend(INSIDE, DUSK, smoothstep(TUNNEL.end - 46, TUNNEL.end + 6, s));
  return blend(DUSK, RIFT, smoothstep(22300, 23700, Math.min(s, TRACK_LENGTH)));
}

export const PLANET_DIRECTION       = normalize([-0.42, 0.36, -0.83]);
