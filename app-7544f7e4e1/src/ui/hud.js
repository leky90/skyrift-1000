// HUD cuộc đua: nhịp huy chương, chặng đường, thời gian, thông báo và cảnh báo va chạm.
import { clamp, saturate, smoothstep,           } from "@/engine/math.js";
import { formatTime, MEDAL_TIMES,           } from "@/game/race.js";
import { LOCK_REACH, LOCK_SECONDS } from "@/game/ship.js";
import { t } from "@/i18n/words.js";
import { FONT_NUMBER, INK,           Pen } from "@/ui/draw.js";
import { Course } from "@/world/course.js";
import { TRACK_LENGTH, ZONES } from "@/world/track.js";

                                                                                        

                  
               
           
              
               
 

export class Hud {
          notices           = [];
          title = { text: "", detail: "", age: 99 };
          count = { text: "", age: 99 };
          clock = 0;

  reset()       {
    this.notices = [];
    this.title.age = 99;
    this.count.age = 99;
  }

  notice(text        , ink      = INK.ice, life = 1.5)       {
    this.notices.unshift({ text, ink, age: 0, life });
    this.notices.length = Math.min(this.notices.length, 3);
  }

  announce(text        , detail        )       {
    this.title = { text, detail, age: 0 };
  }

  countdown(text        )       {
    this.count = { text, age: 0 };
  }

  draw(pen     , race      , project           , options                                                                           , dt        )       {
    this.clock += dt;
    const { c } = pen;
    c.save();
    c.globalAlpha = options.alpha;
    if (race.phase === "racing" && race.ship.wrecked <= 0) {
      if (options.guide) this.drawLane(pen, race, project);
      this.drawSlots(pen, race, project, !options.practice);
      this.drawDanger(pen, race, project);
      this.drawRivals(pen, race, project);
    }
    // Khi luyện tập, phía trên màn hình dành cho lời hướng dẫn.
    if (!options.practice) {
      this.drawPace(pen, race);
      this.drawProgress(pen, race);
      this.drawClock(pen, race, options.best);
    }
    c.restore();
    this.drawMessages(pen, dt);
  }

  // ---------------------------------------------------------------- Phía trên

          drawPace(pen     , race      )       {
    const k = pen.unit;
    const { medal, delta } = race.pace();
    const x = 46 * k;
    pen.text(`${t().hud.pace[medal]}  ${formatTime(MEDAL_TIMES[medal])}`, x, 44 * k, 15 * k, { italic: true, alpha: 0.95, spacing: 0.7 * k });
    const started = race.time > 0.5;
    const ink = delta <= 0 ? INK.green : INK.amber;
    pen.text(started ? `${delta <= 0 ? "−" : "+"}${Math.abs(delta).toFixed(2)} s` : "0.00 s", x, 76 * k, 33 * k, { font: FONT_NUMBER, italic: true, weight: 700, ink: started ? ink : INK.ice });
    pen.text(t().hud.position(race.position), x, 104 * k, 21 * k, { italic: true, weight: 700 });
    pen.text(`/ ${race.rivals.length + 1}`, x + 72 * k, 104 * k, 15 * k, { italic: true, alpha: 0.65 });
  }

          drawProgress(pen     , race      )       {
    const { c, width: w } = pen;
    const k = pen.unit;
    const long = Math.min(430 * k, w * 0.36);
    const x0 = w / 2 - long / 2;
    const y = 58 * k;
    pen.text(t().zones[ZONES[race.zone].biome].toUpperCase(), x0, 44 * k, 16.5 * k, { italic: true, weight: 700, spacing: 0.9 * k });
    const left = Math.max(0, TRACK_LENGTH - race.ship.s) / 1000;
    pen.text(t().hud.left(left), x0 + long, 44 * k, 16.5 * k, { italic: true, align: "right" });
    pen.stroke(() => {
      c.moveTo(x0, y);
      c.lineTo(x0 + long, y);
    }, INK.ice, 0.38, 1.2 * k, 0);
    const at = (s        )         => x0 + saturate(s / TRACK_LENGTH) * long;
    pen.stroke(() => {
      c.moveTo(x0, y);
      c.lineTo(at(race.ship.s), y);
    }, INK.cyan, 0.95, 2.4 * k);
    for (const z of ZONES.slice(1)) pen.stroke(() => {
      c.moveTo(at(z.start), y - 5 * k);
      c.lineTo(at(z.start), y + 5 * k);
    }, INK.ice, 0.7, 1.2 * k, 0);
    for (const r of race.rivals) pen.fill(() => c.arc(at(r.s), y, 2.4 * k, 0, 7), INK.amber, 0.9);
    const p = at(race.ship.s);
    pen.fill(() => pen.polygon([[p, y - 7 * k], [p + 7 * k, y], [p, y + 7 * k], [p - 7 * k, y]]), INK.ice, 1);
  }

          drawClock(pen     , race      , best               )       {
    const k = pen.unit;
    const x = pen.width - 46 * k;
    pen.text(t().hud.time, x, 44 * k, 15 * k, { italic: true, align: "right", alpha: 0.95, spacing: 0.7 * k });
    pen.text(formatTime(race.time), x, 76 * k, 33 * k, { font: FONT_NUMBER, italic: true, weight: 700, align: "right" });
    if (best !== null) pen.text(t().hud.best(formatTime(best)), x, 101 * k, 14 * k, { italic: true, align: "right", alpha: 0.7 });
  }

  // ---------------------------------------------------------------- Gắn vào không gian 3D

  /** Các mũi tên mờ chỉ đường bay thoáng phía trước. */
          drawLane(pen     , race      , project           )       {
    const { c } = pen;
    const { ship, track, course } = race;
    const gap = 42;
    const first = Math.ceil((ship.s + 55) / gap) * gap;
    for (let i = 0; i < 8; i++) {
      const s = first + i * gap;
      if (s > TRACK_LENGTH - 20) break;
      const u = track.at(track.freeLane, s);
      const h = track.at(course.freeHeight, s) - 2.4;
      const l = project(track.toWorld(s - 5, u - 3.4, h));
      const m = project(track.toWorld(s + 5, u, h));
      const r = project(track.toWorld(s - 5, u + 3.4, h));
      if (!l || !m || !r) continue;
      const fade = smoothstep(45, 85, s - ship.s) * (1 - smoothstep(220, 390, s - ship.s));
      const flow = 0.55 + 0.45 * Math.sin(this.clock * 9 - i * 0.9);
      pen.stroke(() => {
        c.moveTo(l.x, l.y);
        c.lineTo(m.x, m.y);
        c.lineTo(r.x, r.y);
      }, INK.cyan, 0.62 * fade * flow, 2 * pen.unit, 0.7);
    }
  }

  /** Khung quanh khe hẹp phía trước: báo đường tắt, nhắc lúc cần dựng cánh và xác nhận khi đã khoá. */
          drawSlots(pen     , race      , project           , labelled         )       {
    const { c } = pen;
    const { ship, track, course } = race;
    const slot = course.nextSlot(ship.s);
    if (!slot) return;
    const front = slot.s - slot.halfS;
    const distance = front - ship.s;
    const seconds = distance / Math.max(ship.speed, 60);
    if (seconds > 3.4 || distance < 6) return;
    const k = pen.unit;
    const locked = ship.locked === slot;
    const ready = seconds < LOCK_SECONDS && Math.abs(ship.u - slot.u) < LOCK_REACH;
    const ink = locked ? INK.green : INK.amber;
    const blink = ready && !locked ? 0.55 + 0.45 * Math.sin(this.clock * 24) : 1;
    const alpha = smoothstep(3.4, 2.7, seconds) * blink;

    // Các vạch đứng dẫn từ đường thường vào miệng khe.
    for (let i = 1; i <= 7; i++) {
      const s = front - i * 38;
      if (s < ship.s + 40) break;
      const u = track.at(course.fastLane, s);
      if (Math.abs(u - track.at(track.freeLane, s)) < 1.2) continue;
      const top = project(track.toWorld(s - 5, u, 9));
      const tip = project(track.toWorld(s + 5, u, 6));
      const low = project(track.toWorld(s - 5, u, 3));
      if (!top || !tip || !low) continue;
      pen.stroke(() => {
        c.moveTo(top.x, top.y);
        c.lineTo(tip.x, tip.y);
        c.lineTo(low.x, low.y);
      }, ink, alpha * (0.5 + 0.4 * Math.sin(this.clock * 9 + i)), 2.2 * k, 0.7);
    }

    const corner = (side        , h        )                                                 => project(track.toWorld(front, slot.u + side * slot.halfU, h));
    const corners = [corner(-1, 14), corner(1, 14), corner(1, 1.2), corner(-1, 1.2)];
    if (corners.some((p) => !p)) return;
    const [a, b, d, e] = corners                                   ;
    const arm = 0.24;
    const mark = (p                          , across                          , down                          )       => {
      c.moveTo(p.x + (across.x - p.x) * 0.36, p.y + (across.y - p.y) * 0.36);
      c.lineTo(p.x, p.y);
      c.lineTo(p.x + (down.x - p.x) * arm, p.y + (down.y - p.y) * arm);
    };
    pen.stroke(() => {
      mark(a, b, e);
      mark(b, a, d);
      mark(d, e, b);
      mark(e, d, a);
    }, ink, alpha, (locked ? 3.4 : 2.4) * k);
    if (!labelled) return;
    const x = clamp((a.x + b.x) / 2, 120 * k, pen.width - 120 * k);
    const y = clamp(Math.min(a.y, b.y) - 14 * k, 130 * k, pen.height * 0.7);
    const text = locked ? t().hud.slotLocked : ready ? t().hud.slotReady : t().hud.slotAhead(Math.round(distance / 10) * 10);
    pen.text(text, x, y, (ready || locked ? 24 : 16) * k, { align: "center", italic: true, weight: 700, ink, alpha, spacing: k });
  }

  /** Đóng khung đỏ quanh vật cản sẽ bị đâm nếu giữ nguyên hướng bay. */
          drawDanger(pen     , race      , project           )       {
    const { c } = pen;
    const { ship, course, track } = race;
    for (let i = course.firstObstacleFrom(ship.s + 20); i < course.obstacles.length; i++) {
      const o = course.obstacles[i];
      const seconds = (o.s - ship.s) / Math.max(ship.speed, 60);
      if (seconds > 1.5) break;
      // Vách của khe đang nhắm tới đã có khung chỉ dẫn riêng.
      if (o.slot && Math.abs(ship.u - o.slot.u) < o.slot.halfU + 1.5) continue;
      if (Course.gap(o, ship.u + ship.sideSpeed * Math.min(seconds, 0.45), ship.h, ship.roll) > 0.8) continue;
      const wide = Math.min(o.halfU, 14);
      const u = clamp(ship.u, o.u - o.halfU + wide, o.u + o.halfU - wide);
      const p = project(track.toWorld(o.s, u, clamp(o.h, 3, 9)));
      if (!p) continue;
      const size = clamp((wide * pen.height * 0.85) / p.depth, 16 * pen.unit, 150 * pen.unit);
      const urgent = saturate(1.6 - seconds);
      const alpha = (0.55 + 0.45 * Math.sin(this.clock * 26)) * urgent;
      const arm = size * 0.34;
      pen.stroke(() => {
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
          c.moveTo(p.x + sx * size, p.y + sy * (size - arm));
          c.lineTo(p.x + sx * size, p.y + sy * size);
          c.lineTo(p.x + sx * (size - arm), p.y + sy * size);
        }
      }, INK.red, alpha, 2.6 * pen.unit);
      pen.text(t().hud.danger, p.x, p.y - size - 9 * pen.unit, 14 * pen.unit, { align: "center", ink: INK.red, alpha, spacing: pen.unit });
      break;
    }
  }

          drawRivals(pen     , race      , project           )       {
    const { c } = pen;
    const nearest = Math.min(...race.rivals.map((r) => (r.s - race.ship.s > 18 ? r.s : Infinity)));
    for (const r of race.rivals) {
      const gap = r.s - race.ship.s;
      if (gap < 18 || gap > 700) continue;
      const p = project(race.track.toWorld(r.s, r.u, r.h + 3.2));
      if (!p) continue;
      const alpha = 0.85 * (1 - smoothstep(420, 700, gap));
      const k = pen.unit;
      pen.fill(() => pen.polygon([[p.x, p.y], [p.x - 5 * k, p.y - 8 * k], [p.x + 5 * k, p.y - 8 * k]]), INK.amber, alpha);
      if (r.s === nearest) pen.text(`${r.name}  ${gap.toFixed(0)} m`, p.x, p.y - 13 * k, 12.5 * k, { align: "center", ink: INK.amber, alpha, spacing: 0.4 * k });
    }
  }

  // ---------------------------------------------------------------- Thông báo

          drawMessages(pen     , dt        )       {
    const { width: w, height: h } = pen;
    const k = pen.unit;
    this.notices = this.notices.filter((n) => (n.age += dt) < n.life);
    this.notices.forEach((n, i) => {
      const enter = smoothstep(0, 0.12, n.age);
      const leave = 1 - smoothstep(n.life - 0.35, n.life, n.age);
      pen.text(n.text, w / 2, h * 0.8 + i * 27 * k + (1 - enter) * 14 * k, 21 * k, { align: "center", italic: true, weight: 700, ink: n.ink, alpha: enter * leave * (1 - i * 0.28), spacing: 1.2 * k });
    });
    this.title.age += dt;
    if (this.title.age < 2.9) {
      const enter = smoothstep(0, 0.3, this.title.age);
      const alpha = enter * (1 - smoothstep(2.3, 2.9, this.title.age));
      pen.text(this.title.text, w / 2, h * 0.27, 62 * k, { align: "center", italic: true, weight: 800, alpha, spacing: (2 + (1 - enter) * 16) * k });
      pen.text(this.title.detail, w / 2, h * 0.27 + 32 * k, 19 * k, { align: "center", alpha: alpha * 0.9, spacing: 0.8 * k });
    }
    this.count.age += dt;
    if (this.count.age < 0.95) {
      const t = this.count.age / 0.95;
      const size = (170 + 90 * (1 - Math.min(1, t * 5))) * k;
      pen.text(this.count.text, w / 2, h * 0.56, size, { align: "center", italic: true, weight: 700, font: this.count.text.length > 2 ? undefined : FONT_NUMBER, alpha: 1 - smoothstep(0.55, 1, t) });
    }
  }
}
