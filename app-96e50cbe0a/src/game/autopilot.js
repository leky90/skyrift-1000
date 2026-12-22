// Máy lái dùng cho cảnh nền của menu và cho kiểm thử: bay theo đường thoáng hoặc lách qua mọi khe hẹp.
                                           
import {                    NEUTRAL } from "@/game/ship.js";

/** Dựng cánh trước miệng khe chừng này giây. */
const KNIFE_LEAD = 0.6;

export function autopilot(race      , options                                        )               {
  const { ship, course, track } = race;
  let knife = 0;
  if (options.shortcuts) {
    const slot = course.nextSlot(ship.s);
    const seconds = slot ? (slot.s - slot.halfS - ship.s) / Math.max(ship.speed, 60) : Infinity;
    if (slot && seconds < KNIFE_LEAD) knife = Math.sign(slot.u - slot.lane) || 1;
    else {
      // Ở khúc zic zắc, dựng cánh theo chiều cua để ôm sát mép trong.
      const bend = track.at(track.curvature, ship.s + ship.speed * 0.12);
      if (Math.abs(bend) > 1 / 380) knife = Math.sign(bend);
    }
  }
  return { ...NEUTRAL, knife, boost: options.boost, assist: 1, shortcut: options.shortcuts };
}
