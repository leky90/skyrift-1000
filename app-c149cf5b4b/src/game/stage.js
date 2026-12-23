// Nối trạng thái cuộc đua với bộ dựng hình: tính tư thế tàu, camera, ánh sáng rồi vẽ một khung hình.
import { add, clamp, cross, damp, dot, normalize, saturate, scale, smoothstep, sub,           } from "@/engine/math.js";
import { CRUISE_SPEED,           } from "@/game/ship.js";
import { CameraRig,                                 shipPose } from "@/game/camera.js";
import { FlightEffects } from "@/game/effects.js";
                                                      
import { environmentAt } from "@/render/environment.js";
                                                                                        
                                              
import { TRACK_LENGTH, TUNNEL } from "@/world/track.js";

/** Đối thủ bám phía sau trong khoảng này thì hiện trong cảnh nhìn về phía sau. */
const REAR_RIVALS = 700;
const PLAYER_PLUME       = [0.35, 0.62, 1.6];
const BOOST_PLUME       = [0.75, 0.55, 2.1];
const RIVAL_PLUMES         = [[1.8, 0.55, 0.25], [0.35, 1.5, 0.7], [1.5, 0.4, 1.4], [1.6, 1.1, 0.3], [0.4, 1.1, 1.5]];

/** cockpit là nhìn từ ghế phi công, chase là bám đuôi, cinematic là chuỗi góc quay ở màn hình chờ. */
                                                          

/** Màn hình trong khoang lái vẽ đoạn đường dài chừng này mét phía trước, chia thành 12 mốc. */
const ROAD_REACH = 620;
const ROAD_MARKS = 12;

export class Stage {
           rig = new CameraRig();
           effects               ;
  pose                  = null;
  camera                    = null;
                   renderer          ;
                   track       ;
          clock = 0;
          adaptation = 1;
          thrust = 0;
          flash = 0;
          tint       = [0, 0, 0];
          glitch = 0;
          cut = true;
  /** Góc nhìn đang dùng thật. Có thể khác góc người chơi chọn, vì lúc tàu nổ thì hình chuyển ra ngoài. */
  view            = "cinematic";
  fade = 1;
  /** Nơi nhận cảnh phía sau tàu, hoặc null khi không ai xem. */
  rearView                          = null;
  /** Hệ số motion blur do người chơi chọn. */
  blur = 1;

  constructor(renderer          , track       ) {
    this.renderer = renderer;
    this.track = track;
    this.effects = new FlightEffects(renderer.particles, track);
  }

  reset(race      )       {
    this.rig.reset(race.ship);
    this.renderer.particles.clear();
    this.cut = true;
    this.flash = 0;
    this.glitch = 0;
    this.tint = [0, 0, 0];
    this.thrust = 0;
  }

  /** Phản ứng hình ảnh trước các sự kiện trong cuộc đua. */
  react(event           , race      )       {
    const { pose } = this;
    if (!pose) return;
    const velocity = scale(pose.back, -race.ship.speed);
    switch (event.type) {
      case "hit":
        this.rig.shake = 1.5;
        this.flash = 1;
        this.glitch = 1;
        this.tint = [0.5, 0.12, 0.03];
        this.effects.sparks(add(pose.position, scale(pose.back, -2)), velocity, 80, 26);
        break;
      case "scrape":
        this.rig.shake = Math.max(this.rig.shake, 0.28);
        this.effects.sparks(add(pose.position, scale(pose.right, event.side * 3.4)), velocity, 2, 12);
        break;
      case "nearMiss":
        this.rig.shake = Math.max(this.rig.shake, 0.3);
        break;
      case "ring":
        this.rig.kick = 1;
        this.tint = [0.04, 0.22, 0.3];
        this.effects.ringBurst(pose.position, pose, velocity);
        break;
      case "lock":
        this.rig.kick = Math.max(this.rig.kick, 0.35);
        break;
      case "thread":
        this.rig.kick = 1;
        this.rig.shake = Math.max(this.rig.shake, 0.35);
        this.tint = [0.1, 0.055, 0.01];
        this.effects.threadBurst(pose.position, pose, velocity);
        break;
      case "slingshot":
        this.rig.kick = 0.6 + 0.5 * event.power;
        this.rig.shake = Math.max(this.rig.shake, 0.4);
        this.tint = [0.16, 0.03, 0.13];
        break;
      case "destroyed":
        this.rig.shake = 2.4;
        this.glitch = 1.5;
        this.tint = [1.1, 0.5, 0.2];
        this.effects.explosion(pose.position, velocity);
        break;
      case "respawn":
        this.cut = true;
        this.tint = [0.15, 0.3, 0.4];
        this.rig.reset(race.ship);
        break;
      case "go":
        this.rig.kick = 1;
        this.rig.shake = 0.6;
        break;
    }
  }

  /** Chiếu một điểm trong thế giới lên màn hình có kích thước cho trước. */
  project(point      , width        , height        )                                                 {
    const { camera } = this;
    if (!camera) return null;
    const rel = sub(point, camera.position);
    const depth = dot(rel, camera.forward);
    if (depth < 1) return null;
    const right = normalize(cross(camera.forward, camera.up));
    const up = cross(right, camera.forward);
    const focal = height / 2 / Math.tan(camera.fov / 2);
    return { x: width / 2 + (dot(rel, right) / depth) * focal, y: height / 2 - (dot(rel, up) / depth) * focal, depth };
  }

  draw(race      , wantedView           , dt        , moving         )       {
    const { ship } = race;
    const view = wantedView === "cockpit" && ship.wrecked > 0 ? "chase" : wantedView;
    if (view !== this.view) {
      this.view = view;
      this.cut = true;
      const { shake, kick } = this.rig;
      this.rig.reset(ship);
      Object.assign(this.rig, { shake, kick });
    }
    this.clock += dt;
    const lead = moving ? race.remainder : 0;
    const s = ship.s + ship.speed * lead;
    const u = ship.u + ship.sideSpeed * lead;
    const h = ship.h + ship.climbSpeed * lead;

    const idle = race.phase === "countdown" ? 0.2 + 0.25 * saturate(1 - race.countdown / 3) : 0.16;
    const wanted = ship.wrecked > 0 ? 0 : ship.engineOn ? (ship.boosting ? 1.12 : 0.74) : idle;
    this.thrust = damp(this.thrust, wanted, wanted > this.thrust ? 7 : 4, dt);
    this.flash = damp(this.flash, ship.shield > 0 ? 0.12 + 0.12 * Math.sin(this.clock * 30) : 0, 5, dt);
    this.glitch = damp(this.glitch, ship.hull < 0.25 ? 0.16 : 0, 3.5, dt);
    this.tint = [damp(this.tint[0], 0, 6, dt), damp(this.tint[1], 0, 6, dt), damp(this.tint[2], 0, 6, dt)];

    const pose = shipPose(this.track, s, u, h, { roll: ship.roll, side: ship.sideSpeed, climb: ship.climbSpeed, speed: ship.speed, airbrake: ship.airbrake }, this.clock);
    this.pose = pose;
    let camera            ;
    if (view === "chase") camera = this.rig.chase(ship, s, this.track, dt);
    else if (view === "cockpit") camera = this.rig.cockpit(ship, pose, s, this.track, dt);
    else {
      const shot = this.rig.cinematic(ship, s, this.track, dt, narrowness(race, s));
      camera = shot.pose;
      if (shot.cut) this.cut = true;
    }
    this.camera = camera;

    if (dt > 0) this.effects.update(ship, pose, camera, dt);
    const forward = scale(pose.back, -1);
    this.renderer.particles.update(dt, camera.position, scale(forward, ship.speed));

    const env = { ...environmentAt(camera.s) };
    // Mắt cần thời gian thích nghi: ra khỏi hầm sẽ bị loá rồi dịu dần.
    const inside = camera.s > TUNNEL.start + 20 && camera.s < TUNNEL.end - 5;
    this.adaptation = this.cut ? (inside ? 1.5 : 1) : damp(this.adaptation, inside ? 1.5 : 1, inside ? 1.4 : 2.1, dt);
    env.exposure *= this.adaptation;

    const plume = ship.boosting ? BOOST_PLUME : PLAYER_PLUME;
    const sideways = this.track.frame(s).right;
    const engineBalance = (side        )         => (ship.airbrake * side > 0 ? 1 - 0.85 * Math.abs(ship.airbrake) : 1 + 0.3 * Math.abs(ship.airbrake));
    const balance       = [1 - 0.25 * Math.abs(ship.airbrake), engineBalance(-1), engineBalance(1)];
    const ships             = [{
      ...pose, livery: 0.02, thrust: this.thrust * (0.95 + Math.random() * 0.1), flash: this.flash,
      plumeReach: 1 - 0.5 * smoothstep(0.9, 1.45, Math.abs(ship.roll)),
      // Vách khe chỉ cách luồng lửa một hai mét, nên phải dịu bớt để đá còn giữ được màu thật.
      glow: 1 - 0.88 * enclosure(race, s, u),
      balance,
      bend: add(scale(sideways, clamp(ship.sideSpeed * 0.0042, -0.2, 0.2)), [0, clamp(ship.climbSpeed * 0.004, -0.12, 0.12), 0]),
      plumeColor: plume, track: [u, h, s], hidden: ship.wrecked > 0,
      cockpit: view === "cockpit" ? this.gauges(ship, pose, s, balance) : null,
    }];
    race.rivals.forEach((r, i) => {
      const gap = r.s - camera.s;
      if (gap < (this.rearView ? -REAR_RIVALS : -30) || gap > 1500) return;
      const rs = r.s + r.speed * lead;
      const p = shipPose(this.track, rs, r.u, r.h, { roll: clamp(r.bank * 1.05 + this.track.at(this.track.curvature, rs) * 260, -1.3, 1.3), side: r.bank * 40, climb: 0, speed: r.speed }, this.clock, i + 1);
      ships.push({ ...p, livery: r.livery, thrust: r.speed < 5 ? 0.18 : r.boosting ? 1.05 : 0.72, balance: [1, 1, 1], plumeReach: 1, glow: 1, flash: 0, bend: scale(this.track.frame(rs).right, r.bank * 0.12), plumeColor: RIVAL_PLUMES[i], track: [r.u, r.h, rs], hidden: false, cockpit: null });
    });

    this.renderer.render({
      camera, environment: env, shipFrame: this.track.frame(s), ships, time: this.clock, dt,
      blur: (view === "cinematic" ? 0.5 : 0.72) * this.blur,
      aberration: 0.006 + (ship.boosting ? 0.007 : 0) + this.rig.shake * 0.025 + this.rig.kick * 0.012,
      impact: { color: this.tint, glitch: this.glitch },
      fade: this.fade, cut: this.cut,
      rear: this.rearView ? { camera: rearCamera(pose, s), show: this.rearView } : null,
    });
    this.cut = false;
  }

  /** Số liệu cho các đồng hồ trong khoang lái. */
          gauges(ship      , pose          , s        , balance      )                {
    const { track } = this;
    // Vẽ đoạn đường như nhìn trên bản đồ: chỉ lấy độ lệch theo phương ngang so với hướng của đường tại chỗ tàu.
    const { right } = track.frame(s);
    const road = Array.from({ length: ROAD_MARKS }, (_, i) => {
      const at = Math.min(s + (i / (ROAD_MARKS - 1)) * ROAD_REACH, TRACK_LENGTH);
      return dot(sub(track.toWorld(at, track.at(track.freeLane, at), 0), pose.position), right);
    });
    return {
      energy: ship.energy, boosting: ship.boosting, hull: ship.hull,
      speed: saturate(ship.speed / (CRUISE_SPEED * 1.3)), altitude: saturate(ship.h / track.at(track.ceiling, ship.s)),
      engines: [this.thrust * balance[1], this.thrust * balance[0], this.thrust * balance[2]],
      airbrake: ship.airbrake, roll: ship.roll, pitch: Math.asin(clamp(-pose.back[1], -1, 1)), knife: smoothstep(0.9, 1.45, Math.abs(ship.roll)), road,
    };
  }
}

/** Mắt nhìn từ buồng lái về phía sau. Camera gắn với tàu nên cảnh nghiêng theo khi tàu nghiêng. */
function rearCamera(pose          , s        )             {
  return {
    position: add(pose.position, add(scale(pose.up, 2.6), scale(pose.back, 1.2))),
    forward: normalize(add(pose.back, scale(pose.up, -0.07))),
    up: pose.up,
    fov: (62 * Math.PI) / 180,
    s,
  };
}

/** Bằng 1 khi tàu đang nằm giữa hai vách khe. */
function enclosure(race      , s        , u        )         {
  let inside = 0;
  for (const slot of race.course.slots) {
    if (Math.abs(u - slot.u) < slot.halfU + 1) inside = Math.max(inside, 1 - smoothstep(0, 22, Math.abs(slot.s - s) - slot.halfS));
  }
  return inside;
}

/** Bằng 1 khi tàu ở trong hoặc sát một khe hẹp, giảm dần về 0 khi ở xa hơn 110 m. */
function narrowness(race      , s        )         {
  let gap = Infinity;
  for (const slot of race.course.slots) gap = Math.min(gap, Math.max(0, Math.abs(slot.s - s) - slot.halfS));
  return 1 - smoothstep(35, 110, gap);
}
