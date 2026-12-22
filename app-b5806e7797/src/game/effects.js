// Phát hạt theo tình trạng bay: bụi cát, nước bắn, tàn lửa, vệt gió, tia lửa va chạm.
import { add, lerp, scale,           } from "@/engine/math.js";
                                                 
import { CRUISE_SPEED,           } from "@/game/ship.js";
                                                            
import {             TUNNEL } from "@/world/track.js";

const spread = (x        )         => (Math.random() - 0.5) * 2 * x;

                       
              
                
               
 

export class FlightEffects {
                   particles                ;
                   track       ;
          dustDebt = 0;
          tipDebt = 0;
          windDebt = 0;
          airDebt = 0;

  constructor(particles                , track       ) {
    this.particles = particles;
    this.track = track;
  }

  /** Màu bụi theo chặng, đã nhân sẵn ánh sáng của môi trường ở đó. */
          ground(s        , u        )                     {
    if (s > TUNNEL.start - 6 && s < TUNNEL.end + 6) return null;
    if (s < 6900) return { color: [1.55, 1.02, 0.66], alpha: 0.17, size: 1.3 };
    if (s < TUNNEL.start) return Math.abs(u) < 17 ? { color: [1.25, 1.42, 1.38], alpha: 0.15, size: 0.95 } : { color: [0.5, 0.52, 0.34], alpha: 0.12, size: 1.1 };
    if (s < 22900) return { color: [1.0, 0.56, 0.45], alpha: 0.16, size: 1.4 };
    return { color: [0.42, 0.29, 0.46], alpha: 0.15, size: 1.3 };
  }

  update(ship      , pose          , camera                                   , dt        )       {
    const forward = scale(pose.back, -1);
    const velocity = scale(forward, ship.speed);
    const pace = ship.speed / CRUISE_SPEED;
    this.dust(ship, pace, dt);
    this.wind(ship, camera, forward, pace, dt);
    this.air(ship, camera, dt);
    this.wingtips(ship, pose, velocity, dt);
    if (ship.boosting && Math.random() < dt * 60) {
      this.particles.emit({
        position: add(pose.position, scale(pose.back, 5 + Math.random() * 6)),
        velocity: add(scale(velocity, 0.86), [spread(5), spread(5), spread(5)]),
        life: 0.28, size: 0.035, color: [2.2, 3.4, 6], alpha: 1, additive: 1, stretch: 0.02,
      });
    }
  }

          dust(ship      , pace        , dt        )       {
    const style = this.ground(ship.s, ship.u);
    const strength = Math.max(0, 1 - (ship.h - 2) / 8.5) * Math.min(1, pace);
    if (!style || strength <= 0.02 || ship.wrecked > 0) return;
    this.dustDebt += dt * 150 * strength;
    while (this.dustDebt >= 1) {
      this.dustDebt -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      const back = Math.random() * ship.speed * dt + 1;
      const s = ship.s - back;
      const out = 1.5 + Math.random() * 3.2;
      const heading = this.track.at(this.track.yaw, s);
      const push = side * (7 + Math.random() * 13);
      this.particles.emit({
        position: this.track.toWorld(s, ship.u + side * out, 0.4),
        velocity: [Math.cos(heading) * push + Math.sin(heading) * ship.speed * 0.2, 3 + Math.random() * 6, Math.sin(heading) * push - Math.cos(heading) * ship.speed * 0.2],
        life: 0.75 + Math.random() * 0.7, size: style.size * (0.7 + Math.random() * 0.6), grow: 6.5, color: style.color, alpha: style.alpha * strength, drag: 2.4, gravity: 3, soft: 1.6,
      });
    }
  }

  /** Vệt gió lướt qua ống kính, càng nhanh càng dày. */
          wind(ship      , camera                                   , forward      , pace        , dt        )       {
    const amount = Math.max(0, pace - 0.55) * (ship.boosting ? 130 : 42);
    this.windDebt += dt * amount;
    while (this.windDebt >= 1) {
      this.windDebt -= 1;
      const angle = Math.random() * Math.PI * 2;
      const radius = 5 + Math.random() * 13;
      const right       = [-forward[2], 0, forward[0]];
      const at = add(camera.position, add(scale(forward, 45 + Math.random() * 60), add(scale(right, Math.cos(angle) * radius), [0, Math.sin(angle) * radius * 0.7 + 1, 0])));
      this.particles.emit({ position: at, velocity: [0, 0, 0], life: 0.5, size: 0.016, color: [1, 1.1, 1.25], alpha: ship.boosting ? 0.85 : 0.4, additive: 1, stretch: 0.012 });
    }
  }

  /** Hạt lơ lửng trong không khí: tàn lửa lúc hoàng hôn, bào tử trong rừng. */
          air(ship      , camera                                   , dt        )       {
    const s = ship.s;
    const jungle = s > 7200 && s < TUNNEL.start - 60;
    const dusk = s > TUNNEL.end + 20 && s < 23200;
    const rift = s >= 23200;
    if (!jungle && !dusk && !rift) return;
    this.airDebt += dt * 70;
    while (this.airDebt >= 1) {
      this.airDebt -= 1;
      const at = this.track.toWorld(s + 50 + Math.random() * 150, ship.u + spread(26), Math.random() * 17 + 0.5);
      const color       = dusk ? [6, 1.9, 0.5] : rift ? [0.8, 2.6, 5] : [1.5, 1.6, 0.6];
      this.particles.emit({ position: at, velocity: [spread(2), spread(1.5) + 0.6, spread(2)], life: 1.6, size: dusk ? 0.055 : 0.05, color, alpha: 0.9, additive: 1, stretch: 0.0022 });
    }
  }

  /** Vệt hơi nước kéo ra từ hai đầu cánh khi dựng cánh, và luồng khí trắng phả từ cánh đang phanh. */
          wingtips(ship      , pose          , velocity      , dt        )       {
    const edge = Math.max(0, Math.abs(Math.sin(ship.roll)) - 0.75) * 4;
    const brake = Math.abs(ship.airbrake);
    if (ship.wrecked > 0 || edge + brake < 0.05) return;
    this.tipDebt += dt * 150;
    while (this.tipDebt >= 1) {
      this.tipDebt -= 1;
      const back = Math.random() * ship.speed * dt;
      const from = (side        , out        )       => add(pose.position, add(scale(pose.right, side * out), scale(pose.back, 3 + back)));
      if (Math.random() < edge * 0.7) {
        const side = Math.random() < 0.5 ? -1 : 1;
        this.particles.emit({ position: from(side, 4.1), velocity: scale(velocity, 0.35), life: 0.34, size: 0.05, grow: 0.7, color: [1.5, 1.9, 2.3], alpha: 0.5, additive: 1, stretch: 0.014, drag: 0.6 });
      }
      if (Math.random() < brake * 0.8) {
        const side = Math.sign(ship.airbrake);
        const push = scale(pose.right, side * (9 + Math.random() * 9));
        this.particles.emit({ position: from(side, 3.2 + Math.random() * 0.8), velocity: add(add(scale(velocity, 0.5), push), [spread(3), spread(3), spread(3)]), life: 0.3 + Math.random() * 0.2, size: 0.35, grow: 6, color: [1.3, 1.35, 1.45], alpha: 0.2, drag: 2.2, soft: 1.2 });
      }
    }
  }

  /** Tia vàng bắn dọc hai bên thân khi vừa lách khỏi khe. */
  threadBurst(position      , pose          , velocity      )       {
    for (let i = 0; i < 46; i++) {
      const along = spread(5);
      const face = i % 2 === 0 ? 1 : -1;
      this.particles.emit({
        position: add(position, add(scale(pose.right, along), scale(pose.up, face * 1.2))),
        velocity: add(scale(velocity, 0.94), add(scale(pose.up, face * (12 + Math.random() * 16)), scale(pose.right, along * 1.5))),
        life: 0.4 + Math.random() * 0.25, size: 0.055, color: i % 3 === 0 ? [6, 5, 3] : [7, 3.2, 0.6], alpha: 1, additive: 1, stretch: 0.024, drag: 1.4,
      });
    }
  }

  sparks(position      , velocity      , count        , power        )       {
    for (let i = 0; i < count; i++) {
      this.particles.emit({
        position: add(position, [spread(0.8), spread(0.5), spread(0.8)]),
        velocity: add(scale(velocity, 0.82 + Math.random() * 0.16), [spread(power), Math.random() * power, spread(power)]),
        life: 0.25 + Math.random() * 0.5, size: 0.045, color: [9, 4.2 + Math.random() * 2, 1.2], alpha: 1, additive: 1, stretch: 0.02, gravity: 26, drag: 0.8,
      });
    }
  }

  explosion(position      , velocity      )       {
    this.sparks(position, scale(velocity, 0.5), 110, 42);
    for (let i = 0; i < 46; i++) {
      const hot = i < 24;
      this.particles.emit({
        position: add(position, [spread(1.6), spread(1), spread(1.6)]),
        velocity: add(scale(velocity, 0.32), [spread(16), spread(9) + 6, spread(16)]),
        life: hot ? 0.55 + Math.random() * 0.4 : 1.1 + Math.random() * 0.7, size: lerp(0.8, 2, Math.random()), grow: hot ? 9 : 7,
        color: hot ? [11, 4.4, 1.1] : [0.09, 0.08, 0.08], alpha: hot ? 0.75 : 0.5, additive: hot ? 1 : 0, drag: 1.7, soft: 1.5,
      });
    }
    this.particles.emit({ position, velocity: scale(velocity, 0.4), life: 0.3, size: 4, grow: 60, color: [9, 7, 5], alpha: 0.9, additive: 1 });
  }

  ringBurst(position      , pose          , velocity      )       {
    for (let i = 0; i < 44; i++) {
      const a = (i / 44) * Math.PI * 2;
      const out = add(scale(pose.right, Math.cos(a)), scale(pose.up, Math.sin(a)));
      this.particles.emit({
        position: add(position, scale(out, 6)), velocity: add(scale(velocity, 0.94), scale(out, 14 + Math.random() * 12)),
        life: 0.42 + Math.random() * 0.2, size: 0.06, color: i % 3 === 0 ? [6, 1.6, 5] : [1.2, 5, 7], alpha: 1, additive: 1, stretch: 0.024, drag: 1.5,
      });
    }
  }
}
