// Các bài luyện tập: cắt đường đua thật thành từng đoạn và tính trước chỗ phải nghiêng, phanh hay xoay 90°.
import {                    CRUISE_SPEED } from "@/game/ship.js";
                                                      
import { STEP,                          ZIGZAGS, ZONES, zoneIndexAt } from "@/world/track.js";

                                                    
                                                 

/** Một động tác phải giữ từ mốc from tới mốc to trên đường đua. */
                      
                
               
               
             
                                                       
                
              
                                                          
                     
 

                          
                 
                       
 

                         
               
               
                                                       
               
                               
 

/** Cua gắt hơn mức này mới tính là một khúc phải ra tay. */
const BEND_CURVATURE = 1 / 700;
const MIN_BEND = 60;
/** Ra tay sớm hơn khúc cua một chút, vì tàu cần thời gian để nghiêng theo. */
const BEND_LEAD = 20;
/** Trước miệng khe chừng này giây ở tốc độ hành trình thì nghiêng để dạt tới khe, rồi xoay 90°. */
const APPROACH_SECONDS = 1.5;
const KNIFE_SECONDS = 0.9;
/** Giữ thêm một đoạn ngắn sau đuôi khe để chắc chắn tàu đã ra hẳn. */
const SLOT_EXIT = 12;
const DEMO_TILT = 0.6;

const sideName = (side        )         => (side < 0 ? "trái" : "phải");

/** "HẺM ĐỎ" thành "Hẻm Đỏ". */
function zoneTitle(s        )         {
  return ZONES[zoneIndexAt(s)].name.toLocaleLowerCase("vi").replace(/(^|\s)(\p{L})/gu, (_, gap        , letter        ) => gap + letter.toLocaleUpperCase("vi"));
}

function bendsIn(track       , zigzag        )                                                    {
  const bends                                                    = [];
  let start = zigzag.start;
  let side = 0;
  for (let s = zigzag.start; s <= zigzag.end + 60; s += STEP) {
    const curvature = track.at(track.curvature, s);
    const now = Math.abs(curvature) > BEND_CURVATURE ? Math.sign(curvature) : 0;
    if (now === side) continue;
    if (side !== 0 && s - start > MIN_BEND) bends.push({ side: side < 0 ? -1 : 1, from: start - BEND_LEAD, to: s - BEND_LEAD });
    side = now;
    start = s;
  }
  return bends;
}

export function buildLessons(track       , course        )           {
  const bendSections = (kind                  )            =>
    ZIGZAGS.map((zigzag) => {
      const cues = bendsIn(track, zigzag).map(({ side, from, to }, i)      => ({ kind, side, from, to, label: `Khúc ${i + 1}, cua ${sideName(side)}` }));
      return { detail: `${zoneTitle(zigzag.start)}, ${cues.length} khúc cua`, cues };
    });
  const slotSections = course.slots.map((slot)          => {
    const side = slot.u < slot.lane ? -1 : 1;
    const mouth = slot.s - slot.halfS;
    const turn = mouth - KNIFE_SECONDS * CRUISE_SPEED;
    return {
      detail: `${zoneTitle(slot.s)}, khe dài ${Math.round(slot.halfS * 2)} m bên ${sideName(side)}`,
      cues: [
        { kind: "tilt", side, from: mouth - APPROACH_SECONDS * CRUISE_SPEED, to: turn, label: `Nghiêng ${sideName(side)} để dạt tới khe`, approach: true },
        { kind: "knife", side, from: turn, to: slot.s + slot.halfS + SLOT_EXIT, label: `Xoay 90° sang ${sideName(side)} để lách khe`, slot },
      ],
    };
  });
  return [
    { id: "zigzag", name: "Bo cua zic zắc", unit: "Đoạn", sections: bendSections("tilt") },
    { id: "brake", name: "Phanh từng bên", unit: "Đoạn", sections: bendSections("brake") },
    { id: "knife", name: "Xoay 90° lách khe", unit: "Khe", sections: slotSections },
  ];
}

export const cueAt = (cues                , s        )             => cues.find((cue) => s >= cue.from && s < cue.to) ?? null;

/** Cách làm mẫu: đúng động tác, đúng chỗ. Dùng cho cảnh bay mẫu và cho kiểm thử. */
export function demonstrate(s        , cues                )                        {
  const cue = cueAt(cues, s);
  if (!cue) return {};
  if (cue.kind === "brake") return { airbrake: cue.side };
  return cue.kind === "knife" ? { steer: cue.side, knife: cue.side } : { steer: cue.side * DEMO_TILT };
}
