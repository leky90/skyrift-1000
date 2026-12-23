// Camera bám đuôi, camera trong buồng lái và camera điện ảnh ở màn hình chờ.
import { add, clamp, damp, dot, lerp, normalize, rotateAround, saturate, scale, smoothstep, sub,           } from "@/engine/math.js";
import { noise1 } from "@/engine/noise.js";
import { CRUISE_SPEED,           } from "@/game/ship.js";
import { PILOT_EYE } from "@/world/cockpit-model.js";
                                              

                             
                 
                
           
              
            
 

const DEGREES = Math.PI / 180;
/** Phi công giữ đầu thẳng bớt chừng này phần góc nghiêng của tàu, để đường chân trời đỡ chao. */
const HEAD_LEVEL = 0.16;

export class CameraRig {
  shake = 0;
  kick = 0;
          u = 0;
          h = 7;
          lookU = 0;
          lookH = 5;
          distance = 10.5;
          roll = 0;
          tight = 0;
          fov = 60;
          clock = 0;
          shot = 0;
          shotTime = 0;
  /** Hướng nhìn và độ xê dịch của đầu phi công, tính theo trục của tàu. */
          headTurn = 0;
          headTilt = 0;
          sway       = [0, 0, 0];

  reset(ship      )       {
    this.u = ship.u;
    this.h = ship.h + 3;
    this.lookU = ship.u;
    this.lookH = ship.h;
    this.shake = 0;
    this.kick = 0;
    this.distance = 10.5;
    this.tight = 0;
    this.headTurn = 0;
    this.headTilt = 0;
    this.sway = [0, 0, 0];
    this.fov = 60;
  }

  chase(ship      , s        , track       , dt        )             {
    this.clock += dt;
    const pace = ship.speed / CRUISE_SPEED;
    // Khi lách khe, camera bám sát sau đuôi tàu để không đâm vào vách.
    this.tight = damp(this.tight, ship.locked ? 1 : 0, ship.locked ? 9 : 2.5, dt);
    // Lúc dạt ngang nhanh vì dựng cánh hoặc phanh lệch, camera cũng phải theo nhanh hơn để tàu không trôi ra mép màn hình.
    const chase = 7.5 + 5 * smoothstep(30, 75, Math.abs(ship.sideSpeed));
    this.u = damp(this.u, ship.u * lerp(0.94, 1, this.tight), lerp(chase, 15, this.tight), dt);
    this.h = damp(this.h, Math.max((ship.h + ship.climbSpeed * 0.1) * 0.95 + 2.05, 3.0), 10, dt);
    this.lookU = damp(this.lookU, ship.u + ship.sideSpeed * 0.1, 9, dt);
    this.lookH = damp(this.lookH, ship.h + 1.15 + ship.climbSpeed * 0.05, 8, dt);
    this.distance = damp(this.distance, 10.2 + saturate(pace) * 1.5 + (ship.boosting ? 1.5 : 0) + this.kick * 1.2, 3.2, dt);
    this.shake = damp(this.shake, 0, 3.4, dt);
    this.kick = damp(this.kick, 0, 2.4, dt);

    const from = s - this.distance;
    const position = track.toWorld(Math.max(from, 0.5), this.u, this.h);
    if (from < 0.5) position[2] += 0.5 - from;
    const ahead = s + 30;
    const target = track.toWorld(ahead, lerp(this.lookU, track.at(track.freeLane, ahead) * 0.15 + this.lookU * 0.85, 0.5), this.lookH);
    let forward = normalize(sub(target, position));

    const buzz = 0.0016 * saturate(pace) ** 2 + (ship.boosting ? 0.0042 : 0) + this.shake * 0.05 + (ship.wrecked > 0 ? 0.02 : 0);
    const t = this.clock * 21;
    forward = normalize(add(forward, [noise1(t, 61) * buzz, noise1(t, 62) * buzz, noise1(t, 63) * buzz]));
    this.roll = damp(this.roll, ship.roll * 0.17 + noise1(t * 0.8, 64) * buzz * 1.4, 6, dt);
    const up = rotateAround([0, 1, 0], forward, this.roll);

    const wanted = 56 + 17 * smoothstep(0.1, 1, pace) + (ship.boosting ? 9 : 0) + this.kick * 7;
    this.fov = damp(this.fov, wanted, 3.6, dt);
    return { position, forward, up, fov: this.fov * DEGREES, s: from };
  }

  /** Mắt phi công: gắn cứng với tàu, chỉ đầu là liếc vào phía trong cua, giật lùi khi tăng tốc và rung theo máy. */
  cockpit(ship      , pose          , s        , track       , dt        )             {
    this.clock += dt;
    this.shake = damp(this.shake, 0, 3.4, dt);
    this.kick = damp(this.kick, 0, 2.4, dt);
    const pace = saturate(ship.speed / CRUISE_SPEED);
    const nose = scale(pose.back, -1);

    // Nhìn tới chỗ đường bay sẽ đi qua, nhưng không quay đầu quá xa khỏi mũi tàu.
    const ahead = s + 34 + 46 * pace;
    const target = track.toWorld(ahead, lerp(ship.u + ship.sideSpeed * 0.16, track.at(track.freeLane, ahead), 0.45), ship.h + ship.climbSpeed * 0.12);
    const toward = normalize(sub(target, pose.position));
    this.headTurn = damp(this.headTurn, clamp(dot(toward, pose.right) * 0.6, -0.2, 0.2), 6, dt);
    this.headTilt = damp(this.headTilt, clamp(dot(toward, pose.up) * 0.5, -0.12, 0.12), 6, dt);

    const lean = [clamp(-ship.sideSpeed * 0.0009, -0.05, 0.05), clamp(-ship.climbSpeed * 0.0014, -0.035, 0.035), (ship.boosting ? 0.045 : 0) + this.kick * 0.035];
    this.sway = [damp(this.sway[0], lean[0], 5, dt), damp(this.sway[1], lean[1], 5, dt), damp(this.sway[2], lean[2], 5, dt)];
    const t = this.clock * 23;
    const buzz = 0.0011 * pace ** 2 + (ship.boosting ? 0.0032 : 0) + this.shake * 0.02;
    const seat       = [
      PILOT_EYE[0] + this.sway[0] + noise1(t, 65) * buzz * 1.6,
      PILOT_EYE[1] + this.sway[1] + noise1(t, 66) * buzz * 2.2,
      PILOT_EYE[2] + this.sway[2],
    ];
    const position = add(pose.position, add(add(scale(pose.right, seat[0]), scale(pose.up, seat[1])), scale(pose.back, seat[2])));
    const forward = normalize(add(nose, add(scale(pose.right, this.headTurn + noise1(t, 61) * buzz), scale(pose.up, this.headTilt + noise1(t, 62) * buzz))));
    const level = rotateAround(pose.up, forward, -ship.roll * HEAD_LEVEL + noise1(t * 0.8, 64) * buzz * 1.4);
    // Đưa trục đứng về vuông góc với hướng nhìn, vì đầu đã liếc khỏi mũi tàu.
    const up = normalize(sub(level, scale(forward, dot(level, forward))));

    const wanted = 60 + 10 * smoothstep(0.1, 1, pace) + (ship.boosting ? 6 : 0) + this.kick * 5;
    this.fov = damp(this.fov, wanted, 3.6, dt);
    return { position, forward, up, fov: this.fov * DEGREES, s: s - PILOT_EYE[2] };
  }

  /** Chuỗi góc quay tự đổi sau vài giây cho màn hình chờ. narrow bằng 1 khi tàu ở gần khe hẹp: camera lùi ra ngay sau đuôi. */
  cinematic(ship      , s        , track       , dt        , narrow        )                                     {
    this.clock += dt;
    this.shotTime += dt;
    let cut = false;
    if (this.shotTime > 7.5) {
      this.shotTime = 0;
      this.shot = (this.shot + 1) % 4;
      cut = true;
    }
    const t = this.shotTime;
    const orbit = (wide        , radius        , height        , fov        )             => {
      const angle = wide * (1 - narrow);
      const from = s - Math.cos(angle) * radius;
      const position = track.toWorld(Math.max(1, from), ship.u + Math.sin(angle) * radius, Math.max(1.6, ship.h + height));
      const focus = track.toWorld(s, ship.u, ship.h + 0.3);
      return { position, forward: normalize(sub(focus, position)), up: [0, 1, 0], fov: fov * DEGREES, s: Math.min(from, s) };
    };
    let pose            ;
    if (this.shot === 0) pose = orbit(-0.5 + t * 0.12, 13, 2.6, 48);
    else if (this.shot === 1) pose = orbit(1.2 + t * 0.07, 9.5, 0.2, 52);
    else if (this.shot === 2) pose = orbit(0.25 - t * 0.05, 16, 5.5, 50);
    else pose = orbit(-1.0 - t * 0.09, 10.5, 1.1, 46);
    const f = pose.forward;
    const buzz = 0.0012;
    pose.forward = normalize(add(f, [noise1(this.clock * 9, 61) * buzz, noise1(this.clock * 9, 62) * buzz, 0]));
    return { pose, cut };
  }
}

                           
                 
              
           
             
 

/** Tư thế tàu suy ra từ chuyển động: nghiêng khi rẽ, chúi khi đổi độ cao, dập dềnh nhẹ khi lơ lửng. */
export function shipPose(track       , s        , u        , h        , motion                                                                                 , clock        , seed = 0)           {
  const f = track.frame(s);
  const calm = 1 - saturate(motion.speed / 90);
  const position = track.toWorld(s, u, h + Math.sin(clock * 1.7 + seed) * (0.05 + calm * 0.12));
  const pace = Math.max(motion.speed, 60);
  // Phanh lệch làm mũi tàu chúc hẳn vào trong cua, trông như đang trượt.
  const yaw = clamp((motion.side / pace) * 1.5, -0.34, 0.34) + (motion.airbrake ?? 0) * 0.16;
  const pitch = clamp((motion.climb / pace) * 1.25, -0.3, 0.3);
  let forward = rotateAround(f.forward, [0, 1, 0], -yaw);
  let right = rotateAround(f.right, [0, 1, 0], -yaw);
  forward = rotateAround(forward, right, pitch);
  const roll = motion.roll + noise1(clock * 1.9 + seed * 9, 71) * 0.025;
  right = rotateAround(right, forward, roll);
  const back = scale(forward, -1);
  const up = normalize([back[1] * right[2] - back[2] * right[1], back[2] * right[0] - back[0] * right[2], back[0] * right[1] - back[1] * right[0]]);
  return { position, right, up, back };
}
