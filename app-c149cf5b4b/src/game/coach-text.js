// Lời của huấn luyện viên. Câu ngắn hiện khi đang bay, câu đầy đủ hiện ở bảng chấm sau mỗi lượt.
                                                      
                                             
                                               

const sideName = (side        )         => (side < 0 ? "trái" : "phải");
const arrow = (side        )         => (side < 0 ? "←" : "→");
const brakeKey = (side        )         => (side < 0 ? "Q" : "E");
const handSide = (hand               )         => (hand === "left" ? -1 : 1);
const handName = (hand               )         => (hand === "both" ? "cả hai tay" : `tay ${sideName(handSide(hand))}`);
const seconds = (value = 0)         => `${Math.max(0.1, value).toFixed(1).replace(".", ",")} giây`;
const degrees = (value = 0)         => `${Math.round(value)}`;
const upper = (text        )         => text.toLocaleUpperCase("vi");
const sentence = (text        )         => text[0].toLocaleUpperCase("vi") + text.slice(1);

/** Tên động tác, dùng làm lời báo trước. */
export function cueTitle(cue     )         {
  const side = upper(sideName(cue.side));
  if (cue.kind === "brake") return `PHANH ${side}`;
  return cue.kind === "knife" ? `XOAY 90° ${side}` : `NGHIÊNG ${side}`;
}

/** Cách làm động tác, viết thành một mệnh đề để ghép vào câu. */
function howTo(cue     , pilot       )         {
  const { kind, side } = cue;
  if (pilot === "keyboard") return kind === "brake" ? `giữ phím ${brakeKey(side)}` : kind === "knife" ? `giữ Shift và phím ${arrow(side)}` : `giữ phím ${arrow(side)}`;
  if (kind === "brake") return `nắm tay ${sideName(side)}, tay ${sideName(-side)} vẫn xoè`;
  if (kind === "knife") return `nâng tay ${sideName(-side)} lên cao, hạ tay ${sideName(side)} xuống thấp`;
  return `hạ tay ${sideName(side)}, nâng tay ${sideName(-side)}`;
}

export const cueInstruction = (cue     , pilot       )         => upper(howTo(cue, pilot));

/** Lời nhắc sửa ngay khi đang bay. */
export function liveAdvice(fault       , cue     , pilot       )         {
  const { side } = cue;
  if (pilot === "keyboard") {
    if (fault.kind === "opposite") return `NGƯỢC BÊN, ${cueInstruction(cue, pilot)}`;
    if (fault.kind === "strayFist" || fault.kind === "bothFists") return cue.kind === "brake" ? "THẢ PHÍM CÁCH RA" : "THẢ PHÍM PHANH RA";
    if (fault.kind === "wrongFist") return `SAI PHÍM, GIỮ PHÍM ${brakeKey(side)}`;
    return cueInstruction(cue, pilot);
  }
  switch (fault.kind) {
    case "lost":
      return `KHÔNG THẤY ${upper(handName(fault.hand))}`;
    case "opposite":
      return `NGHIÊNG NGƯỢC BÊN, HẠ TAY ${upper(sideName(side))} XUỐNG`;
    case "shallow":
      return `NGHIÊNG THÊM ${degrees(Math.max(1, (fault.need ?? 0) - (fault.degrees ?? 0)))}°`;
    case "halfFist":
      return `NẮM CHẶT ${upper(handName(fault.hand))} HƠN`;
    case "noFist":
      return `NẮM ${upper(handName(fault.hand))} LẠI`;
    case "wrongFist":
      return `SAI TAY, NẮM TAY ${upper(sideName(side))}`;
    case "bothFists":
    case "strayFist":
      return `XOÈ ${upper(handName(fault.hand))} RA`;
    default:
      return cueInstruction(cue, pilot);
  }
}

/** Câu chấm đầy đủ: sai ở đâu và lần sau phải làm gì. */
export function describeVerdict({ cue, grade, fault }         , pilot       )         {
  if (grade === "perfect") return "Đúng động tác và đúng lúc.";
  if (grade === "good") {
    if (!fault) return "Đạt.";
    const flaw = describeVerdict({ cue, grade: "miss", fault }, pilot);
    return `Đạt, nhưng ${flaw[0].toLocaleLowerCase("vi")}${flaw.slice(1)}`;
  }
  const how = howTo(cue, pilot);
  if (!fault) return `Động tác chưa đạt. Hãy ${how}.`;
  const side = sideName(cue.side);
  const keys = pilot === "keyboard";
  const act = cue.kind === "brake" ? "phanh" : cue.kind === "knife" ? "xoay 90°" : "nghiêng";
  switch (fault.kind) {
    case "lost":
      return `Camera không thấy ${handName(fault.hand)}. Hãy ngồi lùi ra để cả hai tay nằm trong khung hình.`;
    case "opposite":
      return `Bạn nghiêng sang ${sideName(-cue.side)}, trong khi chỗ này cần nghiêng sang ${side}.`;
    case "flat":
      return `Bạn chưa nghiêng sang ${side}. Hãy ${how}.`;
    case "shallow":
      return keys ? `Bạn chưa ${act} đủ. Hãy ${how}.` : `Bạn mới nghiêng ${degrees(fault.degrees)} độ, cần ít nhất ${degrees(fault.need)} độ${cue.kind === "knife" ? " thì tàu mới xoay 90°" : ""}.`;
    case "noFist":
      return keys ? `Bạn chưa phanh. Hãy ${how}.` : `Bạn chưa nắm ${handName(fault.hand)} nên cánh ${side} không phanh.`;
    case "halfFist":
      return `${sentence(handName(fault.hand))} mới khép một nửa nên game chưa tính là nắm. Hãy nắm chặt hơn.`;
    case "wrongFist":
      return keys ? `Bạn nhấn phím ${brakeKey(-cue.side)}, trong khi chỗ này cần phím ${brakeKey(cue.side)}.` : `Bạn nắm ${handName(fault.hand)}, trong khi chỗ này cần nắm tay ${side}.`;
    case "bothFists":
      return keys ? `Bạn nhấn phím cách nên tàu tăng lực thay vì phanh. Hãy chỉ ${how}.` : `Bạn nắm cả hai tay nên tàu tăng lực thay vì phanh. Hãy chỉ nắm tay ${side}.`;
    case "strayFist":
      return keys ? "Bạn nhấn thêm phím phanh hoặc phím cách. Động tác này chỉ cần nghiêng." : `Bạn đang nắm ${handName(fault.hand)}. Động tác này cần xoè cả hai tay.`;
    case "late":
      return `Bạn ${act} trễ ${seconds(fault.seconds)}. Hãy ra tay ngay khi tàu chạm vạch.`;
    case "released":
      return `Bạn thôi ${act} sớm ${seconds(fault.seconds)}. Hãy giữ nguyên cho tới khi thanh giữ chạy hết.`;
    case "wallInside":
      return `Động tác đúng nhưng tàu cọ vách phía trong cua. Hãy ${act} nhẹ hơn hoặc thả sớm hơn một chút.`;
    case "wallOutside":
      return `Động tác đúng nhưng tàu vẫn văng ra vách phía ngoài. Hãy ${act} sớm hơn.`;
    case "shortOfSlot":
      return `Bạn xoay đúng lúc nhưng tàu còn cách tâm khe ${degrees(fault.metres)} m. Hãy nghiêng về phía khe sớm hơn hoặc mạnh hơn.`;
    case "pastSlot":
      return `Bạn xoay đúng lúc nhưng tàu đã bay quá tâm khe ${degrees(fault.metres)} m. Hãy nghiêng về phía khe nhẹ hơn.`;
  }
}
