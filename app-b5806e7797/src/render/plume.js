// Dựng dải hình học cho ba luồng phản lực của mỗi tàu. Luồng phụt uốn cong theo cú bẻ lái.
                                             
import { ENGINES } from "@/world/ship-model.js";

export const PLUME_FLOATS = 14;
const SEGMENTS = 26;

                              
                                           
                      
                 
                                                                                    
                
                                                                                                  
                
                                                                      
             
              
               
 

export class PlumeBatch {
           data              ;
  vertices = 0;

  constructor(maxShips        ) {
    this.data = new Float32Array(maxShips * ENGINES.length * SEGMENTS * 6 * PLUME_FLOATS);
  }

  begin()       {
    this.vertices = 0;
  }

  add(source             )       {
    if (source.thrust <= 0.01) return;
    const m = source.model;
    for (const [index, engine] of ENGINES.entries()) {
      const [x, y, z] = engine.position;
      const thrust = source.thrust * source.balance[index];
      if (thrust <= 0.01) continue;
      const long = engine.length * (0.35 + thrust * 0.85) * source.reach;
      const at = (t        )       => {
        const d = t * long;
        const curve = t * t * long * 0.5;
        const lz = z - 0.1 + d;
        return [
          m[0] * x + m[4] * y + m[8] * lz + m[12] - source.bend[0] * curve,
          m[1] * x + m[5] * y + m[9] * lz + m[13] - source.bend[1] * curve,
          m[2] * x + m[6] * y + m[10] * lz + m[14] - source.bend[2] * curve,
        ];
      };
      // Hướng luồng phụt tính theo từng đỉnh để hai đoạn kề nhau khớp mép, không lộ vạch nối.
      const tangentAt = (t        )       => {
        const p = at(Math.max(0, t - 0.02));
        const q = at(t + 0.02);
        const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1;
        return [(q[0] - p[0]) / l, (q[1] - p[1]) / l, (q[2] - p[2]) / l];
      };
      const width = (t        )         => engine.radius * (1.5 + 0.75 * Math.min(1, t * 8) * (1 - t) - t * 0.35);
      for (let i = 0; i < SEGMENTS; i++) {
        const t0 = i / SEGMENTS;
        const t1 = (i + 1) / SEGMENTS;
        const a = at(t0);
        const b = at(t1);
        const seed = source.seed + index * 0.31;
        const ta = tangentAt(t0);
        const tb = tangentAt(t1);
        const put = (p      , side        , t        )       => {
          const tangent = t === t0 ? ta : tb;
          this.data.set([p[0], p[1], p[2], tangent[0], tangent[1], tangent[2], side, t, width(t) * (0.8 + thrust * 0.35), seed, source.color[0], source.color[1], source.color[2], thrust], this.vertices * PLUME_FLOATS);
          this.vertices += 1;
        };
        put(a, -1, t0);
        put(a, 1, t0);
        put(b, 1, t1);
        put(a, -1, t0);
        put(b, 1, t1);
        put(b, -1, t1);
      }
    }
  }
}
