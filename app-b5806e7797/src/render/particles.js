// Hệ hạt chạy trên CPU với bộ đệm vòng: bụi, tia lửa, nước bắn, tàn lửa và vệt gió.
                                             

export const PARTICLE_FLOATS = 16;

                                  
                 
                 
               
               
                
              
                
                                                       
                    
                                                           
                   
                
                   
                
 

                                                                                               
            
            
            
             
             
             
            
            
            
              
               
 

export class ParticleSystem {
           data              ;
  count = 0;
                   pool            ;
          next = 0;

  constructor(capacity        ) {
    this.data = new Float32Array(capacity * PARTICLE_FLOATS);
    this.pool = Array.from({ length: capacity }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, r: 0, g: 0, b: 0, age: 1, life: 0, size: 0, grow: 0, alpha: 0, additive: 0, stretch: 0, drag: 0, gravity: 0, soft: 0, spin: 0 }));
  }

  emit(o                 )       {
    const p = this.pool[this.next];
    this.next = (this.next + 1) % this.pool.length;
    [p.x, p.y, p.z] = o.position;
    [p.vx, p.vy, p.vz] = o.velocity;
    [p.r, p.g, p.b] = o.color;
    p.age = 0;
    p.life = o.life;
    p.size = o.size;
    p.grow = o.grow ?? 0;
    p.alpha = o.alpha;
    p.additive = o.additive ?? 0;
    p.stretch = o.stretch ?? 0;
    p.drag = o.drag ?? 0;
    p.gravity = o.gravity ?? 0;
    p.soft = o.soft ?? 0;
    p.spin = Math.random() * 6.283;
  }

  clear()       {
    for (const p of this.pool) p.life = 0;
  }

  /** Cập nhật và đóng gói dữ liệu so với camera. Vận tốc camera dùng để kéo dài vệt hạt đúng hướng. */
  update(dt        , camera      , cameraVelocity      )       {
    let n = 0;
    for (const p of this.pool) {
      if (p.age >= p.life) continue;
      p.age += dt;
      if (p.age >= p.life) continue;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy = p.vy * k - p.gravity * dt;
      p.vz *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.age / p.life;
      const fade = Math.min(1, t * 9) * (1 - t) ** 1.3;
      const o = n * PARTICLE_FLOATS;
      const d = this.data;
      d[o] = p.x - camera[0];
      d[o + 1] = p.y - camera[1];
      d[o + 2] = p.z - camera[2];
      d[o + 3] = p.size + p.grow * p.age;
      d[o + 4] = p.vx - cameraVelocity[0];
      d[o + 5] = p.vy - cameraVelocity[1];
      d[o + 6] = p.vz - cameraVelocity[2];
      d[o + 7] = 1 - t;
      d[o + 8] = p.r;
      d[o + 9] = p.g;
      d[o + 10] = p.b;
      d[o + 11] = p.alpha * fade;
      d[o + 12] = p.additive;
      d[o + 13] = p.stretch;
      d[o + 14] = p.spin;
      d[o + 15] = p.soft;
      n += 1;
    }
    this.count = n;
  }
}
