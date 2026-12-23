// Lời của huấn luyện viên. Câu ngắn hiện khi đang bay, câu đầy đủ hiện ở bảng chấm sau mỗi lượt.
// File này chọn câu theo lỗi; bản thân câu chữ nằm trong bảng chữ của từng ngôn ngữ.
                                                      
                                             
                                               
import { t } from "@/i18n/words.js";

/** Bàn tay theo quy ước của bảng chữ: -1 là trái, 1 là phải, 0 là cả hai. */
const handSide = (hand               )         => (hand === "both" ? 0 : hand === "left" ? -1 : 1);
/** Trễ quá ít vẫn báo ít nhất 0,1 giây, để không có câu "trễ 0,0 giây". */
const noticeable = (seconds = 0)         => Math.max(0.1, seconds);

/** Tên động tác, dùng làm lời báo trước. */
export const cueTitle = (cue     )         => t().coach.cue[cue.kind](cue.side);

/** Cách làm động tác, viết thành một mệnh đề để ghép vào câu. */
const howTo = (cue     , pilot       )         => t().coach[pilot === "keyboard" ? "keys" : "hands"][cue.kind](cue.side);

export const cueInstruction = (cue     , pilot       )         => howTo(cue, pilot).toUpperCase();

/** Lời nhắc sửa ngay khi đang bay. */
export function liveAdvice(fault       , cue     , pilot       )         {
  const { live } = t().coach;
  const { side } = cue;
  const instruction = cueInstruction(cue, pilot);
  if (pilot === "keyboard") {
    if (fault.kind === "opposite") return live.wrongSideKeys(instruction);
    if (fault.kind === "strayFist" || fault.kind === "bothFists") return cue.kind === "brake" ? live.releaseSpace : live.releaseBrake;
    return fault.kind === "wrongFist" ? live.wrongKey(side) : instruction;
  }
  const hand = handSide(fault.hand);
  switch (fault.kind) {
    case "lost":
      return live.lost(hand);
    case "opposite":
      return live.wrongSide(side);
    case "shallow":
      return live.more(Math.max(1, (fault.need ?? 0) - (fault.degrees ?? 0)));
    case "halfFist":
      return live.tighter(hand);
    case "noFist":
      return live.close(hand);
    case "wrongFist":
      return live.wrongHand(side);
    case "bothFists":
    case "strayFist":
      return live.open(hand);
    default:
      return instruction;
  }
}

/** Câu chấm đầy đủ: sai ở đâu và lần sau phải làm gì. */
export function describeVerdict({ cue, grade, fault }         , pilot       )         {
  const { verdict, acts } = t().coach;
  if (grade === "perfect") return verdict.perfect;
  if (grade === "good") {
    if (!fault) return verdict.good;
    const flaw = describeVerdict({ cue, grade: "miss", fault }, pilot);
    return verdict.goodBut(flaw[0].toLowerCase() + flaw.slice(1));
  }
  const how = howTo(cue, pilot);
  if (!fault) return verdict.unclear(how);
  const { side } = cue;
  const keys = pilot === "keyboard";
  const act = acts[cue.kind];
  const hand = handSide(fault.hand);
  const { degrees = 0, need = 0, metres = 0 } = fault;
  switch (fault.kind) {
    case "lost":
      return verdict.lost(hand);
    case "opposite":
      return verdict.opposite(side);
    case "flat":
      return verdict.flat(side, how);
    case "shallow":
      if (keys) return verdict.shallowKeys(act.base, how);
      return cue.kind === "knife" ? verdict.shallowKnife(degrees, need) : verdict.shallow(degrees, need);
    case "noFist":
      return keys ? verdict.noFistKeys(how) : verdict.noFist(hand, side);
    case "halfFist":
      return verdict.halfFist(hand);
    case "wrongFist":
      return keys ? verdict.wrongKey(side) : verdict.wrongFist(hand, side);
    case "bothFists":
      return keys ? verdict.boostedKeys(how) : verdict.boosted(side);
    case "strayFist":
      return keys ? verdict.strayKeys : verdict.strayFist(hand);
    case "late":
      return verdict.late(act.past, noticeable(fault.seconds));
    case "released":
      return verdict.released(act.ongoing, noticeable(fault.seconds));
    case "wallInside":
      return verdict.wallInside(act.base);
    case "wallOutside":
      return verdict.wallOutside(act.base);
    case "shortOfSlot":
      return verdict.shortOfSlot(metres);
    case "pastSlot":
      return verdict.pastSlot(metres);
  }
}
