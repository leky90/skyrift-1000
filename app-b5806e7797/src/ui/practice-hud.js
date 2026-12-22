// Giao diện luyện tập trên canvas: lời báo trước, bảng cử chỉ từng tay, tiến trình đoạn tập và vạch trên đường.
import { clamp, damp, saturate, smoothstep } from "@/engine/math.js";
import {                  handMatches, targetPose,              } from "@/game/coach.js";
import { cueInstruction, cueTitle, describeVerdict, liveAdvice } from "@/game/coach-text.js";
                                             
                                                   
                                           
                                                                                  
import { FONT_NUMBER, INK,                    } from "@/ui/draw.js";
import { drawHandGlyph } from "@/ui/hand-glyph.js";
                                             

                               
                     
             
                   
               
                
 

const PANEL = { x: 40, y: 344, width: 252, height: 152 };
/** Chưa sửa kịp trong khoảng này thì mới báo đỏ, vì tay người luôn cần chút thời gian. */
const GRACE_SECONDS = 0.22;
const FEEDBACK_SECONDS = 2.6;
const COUNTDOWN_SECONDS = 3;

const GRIP_TEXT                       = { open: "XOÈ", half: "NỬA NẮM", fist: "NẮM" };
const GRIP_CLOSE                       = { open: 0, half: 0.55, fist: 1 };
const raiseText = (raise       )         => (raise === 0 ? "NGANG" : `${Math.abs(raise) === 2 ? "THẬT " : ""}${raise > 0 ? "CAO" : "THẤP"}`);

export class PracticeHud {
          feedback                                           = null;
          clock = 0;
  /** Vị trí cao thấp của bốn bàn tay mẫu, làm mượt để không nhảy bậc. */
                   lifts = [0, 0, 0, 0];

  reset()       {
    this.feedback = null;
  }

  /** Hiện kết quả của động tác vừa chấm xong. */
  show(verdict         )       {
    this.feedback = { verdict, age: 0 };
  }

  draw(pen     , view              , project           , dt        )       {
    this.clock += dt;
    if (this.feedback && (this.feedback.age += dt) > FEEDBACK_SECONDS) this.feedback = null;
    const { c } = pen;
    c.save();
    c.globalAlpha = view.alpha;
    this.drawMarkers(pen, view, project);
    this.drawHeader(pen, view);
    this.drawTimeline(pen, view);
    this.drawPrompt(pen, view);
    this.drawHandPanel(pen, view, -1, dt);
    this.drawHandPanel(pen, view, 1, dt);
    c.restore();
  }

  // ---------------------------------------------------------------- Phía trên

          drawHeader(pen     , { practice }              )       {
    const k = pen.unit;
    const x = 46 * k;
    pen.text(practice.lesson.name.toLocaleUpperCase("vi"), x, 44 * k, 17 * k, { italic: true, weight: 700, spacing: 0.7 * k });
    pen.text(practice.title.toLocaleUpperCase("vi"), x, 76 * k, 30 * k, { italic: true, weight: 700 });
    pen.text("R TẬP LẠI   [ ] ĐỔI ĐOẠN   − + TỐC ĐỘ", x, 101 * k, 13.5 * k, { alpha: 0.85, spacing: 0.4 * k });
    const right = pen.width - 46 * k;
    pen.text(`LƯỢT ${practice.attempts}`, right, 44 * k, 17 * k, { italic: true, weight: 700, align: "right", spacing: 0.7 * k });
    pen.text(`${Math.round(practice.speed * 100)}%`, right, 76 * k, 33 * k, { font: FONT_NUMBER, italic: true, weight: 700, align: "right", ink: INK.cyan });
    pen.text(`TỐC ĐỘ TẬP, ${Math.round(practice.cruise)} KM/H`, right, 101 * k, 13.5 * k, { align: "right", alpha: 0.85, spacing: 0.4 * k });
  }

  /** Thanh ngang thể hiện cả đoạn: mỗi động tác là một khối, tô xanh khi đạt và đỏ khi sai. */
          drawTimeline(pen     , { practice, race }              )       {
    const { c, width: w } = pen;
    const k = pen.unit;
    const { cues } = practice.section;
    const { coach } = practice;
    const from = cues[0].from - 200;
    const to = cues.at(-1) .to + 60;
    const long = Math.min(460 * k, w * 0.36);
    const x0 = w / 2 - long / 2;
    const y = 46 * k;
    const tall = 15 * k;
    const at = (s        )         => x0 + saturate((s - from) / (to - from)) * long;
    pen.stroke(() => {
      c.moveTo(x0, y + tall / 2);
      c.lineTo(x0 + long, y + tall / 2);
    }, INK.ice, 0.4, 1.2 * k, 0);
    cues.forEach((cue, i) => {
      const verdict = coach.verdicts[i];
      const ink      = verdict ? (verdict.grade === "miss" ? INK.red : INK.green) : cue === coach.active ? INK.amber : INK.ice;
      const a = at(cue.from);
      const b = at(cue.to) - 3 * k;
      pen.fill(() => pen.polygon([[a + 4 * k, y], [b + 4 * k, y], [b - 4 * k, y + tall], [a - 4 * k, y + tall]]), ink, verdict ? 0.92 : cue === coach.active ? 0.85 : 0.32);
      pen.text(cue.side < 0 ? "←" : "→", (a + b) / 2, y - 6 * k, 15 * k, { align: "center", ink, weight: 700 });
    });
    const p = at(race.ship.s);
    pen.fill(() => pen.polygon([[p, y + tall + 2 * k], [p + 7 * k, y + tall + 13 * k], [p - 7 * k, y + tall + 13 * k]]), INK.ice, 1);
  }

  // ---------------------------------------------------------------- Lời báo trước và sửa lỗi

          drawPrompt(pen     , view              )       {
    const { practice, race, pilot } = view;
    const { coach } = practice;
    const k = pen.unit;
    const x = pen.width / 2;
    const top = 118 * k;
    const { active, next, fault } = coach;
    if (active) {
      const wrong = fault !== null && coach.elapsed > GRACE_SECONDS;
      const ink = fault === null ? INK.green : wrong ? INK.red : INK.amber;
      pen.text(cueTitle(active), x, top + 40 * k, 50 * k, { align: "center", italic: true, weight: 800, ink, spacing: 1.4 * k });
      this.drawBar(pen, x, top + 54 * k, 1 - saturate(coach.progress), ink);
      pen.text(fault === null ? "ĐÚNG RỒI, GIỮ NGUYÊN" : wrong ? liveAdvice(fault, active, pilot) : cueInstruction(active, pilot), x, top + 88 * k, 23 * k, { align: "center", italic: true, weight: 700, ink, spacing: 0.9 * k });
      if (next) pen.text(`TIẾP THEO: ${cueTitle(next)} SAU ${this.seconds(coach.secondsTo(next))}`, x, top + 114 * k, 17 * k, { align: "center", alpha: 0.95, spacing: 0.7 * k });
    } else if (next) {
      const left = coach.secondsTo(next);
      const near = left < 1;
      pen.text(`${cueTitle(next)} SAU ${this.seconds(left)}`, x, top + 40 * k, (near ? 46 : 40) * k, { align: "center", italic: true, weight: 800, ink: near ? INK.amber : INK.ice, spacing: 1.2 * k });
      this.drawBar(pen, x, top + 54 * k, saturate(left / COUNTDOWN_SECONDS), near ? INK.amber : INK.cyan);
      pen.text(cueInstruction(next, pilot), x, top + 88 * k, 21 * k, { align: "center", weight: 600, spacing: 0.8 * k });
      if (!practice.inControl(race.ship)) pen.text("MÁY ĐANG ĐƯA TÀU VÀO ĐOẠN TẬP", x, top + 114 * k, 16 * k, { align: "center", alpha: 0.85, spacing: 0.7 * k });
    } else pen.text("HẾT ĐOẠN", x, top + 40 * k, 40 * k, { align: "center", italic: true, weight: 800 });
    this.drawFeedback(pen, x, top + 150 * k, pilot);
  }

          seconds(value        )         {
    return `${value.toFixed(1).replace(".", ",")} GIÂY`;
  }

  /** Thanh co dần về giữa: hết thanh là lúc phải ra tay, hoặc lúc được thả tay. */
          drawBar(pen     , x        , y        , part        , ink     )       {
    const k = pen.unit;
    const half = 210 * k;
    const bar = (reach        )       => pen.polygon([[x - reach, y], [x + reach, y], [x + reach, y + 7 * k], [x - reach, y + 7 * k]]);
    pen.fill(() => bar(half), INK.ice, 0.16);
    pen.fill(() => bar(half * part), ink, 0.95);
  }

  /** Kết quả của động tác vừa xong, kèm nguyên nhân nếu sai. */
          drawFeedback(pen     , x        , y        , pilot       )       {
    if (!this.feedback) return;
    const { verdict, age } = this.feedback;
    const k = pen.unit;
    const passed = verdict.grade !== "miss";
    const ink = passed ? INK.green : INK.red;
    const alpha = smoothstep(0, 0.12, age) * (1 - smoothstep(FEEDBACK_SECONDS - 0.4, FEEDBACK_SECONDS, age));
    const lines = wrap(`${passed ? "✓" : "✗"}  ${verdict.cue.label}: ${describeVerdict(verdict, pilot)}`, 70);
    const width = 610 * k;
    const { c } = pen;
    c.fillStyle = `rgba(5, 18, 28, ${0.72 * alpha})`;
    c.fillRect(x - width / 2, y - 21 * k, width, (lines.length * 23 + 12) * k);
    lines.forEach((line, i) => pen.text(line, x, y + i * 23 * k, 18 * k, { align: "center", ink, alpha, weight: 600, spacing: 0.3 * k }));
  }

  // ---------------------------------------------------------------- Bảng cử chỉ từng tay

  /** Cử chỉ cần làm đặt ngay cạnh cử chỉ game đang nhận diện. */
          drawHandPanel(pen     , view              , side        , dt        )       {
    const { practice, reading, pilot } = view;
    const { coach } = practice;
    const { c } = pen;
    const k = pen.unit;
    const cue = coach.active ?? (coach.next && coach.secondsTo(coach.next) < COUNTDOWN_SECONDS ? coach.next : null);
    const pose = targetPose(cue);
    const target = side < 0 ? pose.left : pose.right;
    const hand = side < 0 ? reading.left : reading.right;
    const matched = handMatches(target, hand);
    const judging = coach.active !== null;
    const verdict      = matched ? INK.green : judging && coach.elapsed > GRACE_SECONDS ? INK.red : INK.amber;
    // Chưa tới lượt thì chỉ báo xanh khi khớp, chưa khớp thì để màu trung tính.
    const frame      = judging || matched ? verdict : INK.cyan;
    const w = PANEL.width * k;
    const h = PANEL.height * k;
    const x = side < 0 ? PANEL.x * k : pen.width - PANEL.x * k - w;
    const y = PANEL.y * k;

    c.fillStyle = "rgba(5, 18, 28, 0.78)";
    c.fillRect(x, y, w, h);
    pen.stroke(() => c.rect(x, y, w, h), frame, judging ? 0.95 : 0.55, (judging ? 2.4 : 1.2) * k, judging ? 0.8 : 0);
    pen.text(side < 0 ? "TAY TRÁI" : "TAY PHẢI", x + 12 * k, y + 21 * k, 16 * k, { italic: true, weight: 700, spacing: 0.8 * k });
    const status = !hand.seen ? "KHÔNG THẤY TAY" : matched ? "KHỚP" : judging ? "CHƯA KHỚP" : "SẮP TỚI";
    pen.text(status, x + w - 12 * k, y + 21 * k, 15 * k, { align: "right", weight: 700, ink: frame, spacing: 0.6 * k });
    pen.stroke(() => {
      c.moveTo(x + w / 2, y + 32 * k);
      c.lineTo(x + w / 2, y + h - 10 * k);
    }, INK.ice, 0.25, 1 * k, 0);

    const slot = side < 0 ? 0 : 2;
    this.drawColumn(pen, x + w * 0.25, y, side, "CẦN LÀM", { close: target.fist ? 1 : 0, raise: target.raise, ink: INK.ice, alpha: 1, label: this.targetLabel(target, cue, pilot, side), detail: raiseText(target.raise) }, slot, dt);
    this.drawColumn(pen, x + w * 0.75, y, side, pilot === "hands" ? "ĐANG THẤY" : "ĐANG NHẤN", {
      close: GRIP_CLOSE[hand.grip], raise: hand.raise, ink: hand.seen ? frame : INK.red, alpha: hand.seen ? 1 : 0.28, label: hand.seen ? GRIP_TEXT[hand.grip] : "KHÔNG THẤY", detail: hand.seen ? raiseText(hand.raise) : "",
    }, slot + 1, dt);
  }

          targetLabel(target            , cue            , pilot       , side        )         {
    if (pilot === "keyboard" && target.fist && cue) return side < 0 ? "NẮM (PHÍM Q)" : "NẮM (PHÍM E)";
    return target.fist ? "NẮM" : "XOÈ";
  }

          drawColumn(pen     , x        , y        , side        , title        , hand                                                                                                        , slot        , dt        )       {
    const k = pen.unit;
    this.lifts[slot] = damp(this.lifts[slot], hand.raise, 16, dt);
    const lift = clamp(this.lifts[slot], -2, 2) * 4.5 * k;
    pen.text(title, x, y + 43 * k, 13 * k, { align: "center", alpha: 0.85, spacing: 0.6 * k });
    drawHandGlyph(pen, x, y + 85 * k - lift, 21 * k, side, hand.close, hand.ink, hand.alpha);
    // Mũi tên cạnh bàn tay cho biết tay phải ở cao hay thấp.
    if (hand.raise !== 0) {
      const { c } = pen;
      const up = hand.raise > 0 ? -1 : 1;
      for (let i = 0; i < Math.abs(hand.raise); i++) {
        const ax = x - side * 44 * k;
        const ay = y + (86 + up * (4 + i * 9)) * k;
        pen.stroke(() => {
          c.moveTo(ax - 7 * k, ay - up * 6 * k);
          c.lineTo(ax, ay);
          c.lineTo(ax + 7 * k, ay - up * 6 * k);
        }, hand.ink, hand.alpha, 2.4 * k, 0);
      }
    }
    pen.text(hand.label, x, y + 127 * k, 16 * k, { align: "center", weight: 700, ink: hand.ink, spacing: 0.5 * k });
    pen.text(hand.detail, x, y + 144 * k, 14.5 * k, { align: "center", weight: 600, ink: hand.ink, spacing: 0.5 * k });
  }

  // ---------------------------------------------------------------- Vạch trên đường

  /** Vạch ngang đường ở đúng chỗ phải ra tay, có tên động tác bên trên. */
          drawMarkers(pen     , { practice, race }              , project           )       {
    const { c } = pen;
    const { ship, track } = race;
    const k = pen.unit;
    let labelled = false;
    for (const cue of practice.section.cues) {
      const distance = cue.from - ship.s;
      if (distance < 14 || distance > 620) continue;
      const width = track.at(track.halfWidth, cue.from) * 0.85;
      const points = Array.from({ length: 9 }, (_, i) => project(track.toWorld(cue.from, -width + (i / 8) * width * 2, 0.7)));
      if (points.some((p) => !p)) continue;
      const alpha = smoothstep(14, 40, distance) * (1 - smoothstep(420, 620, distance));
      const ink = INK.amber;
      pen.stroke(() => points.forEach((p, i) => (i === 0 ? c.moveTo(p .x, p .y) : c.lineTo(p .x, p .y))), ink, alpha, clamp(900 / distance, 1.6, 7) * k);
      if (labelled) continue;
      labelled = true;
      const middle = points[4] ;
      const post = project(track.toWorld(cue.from, 0, 7));
      if (!post) continue;
      const size = clamp(4200 / distance, 13, 30) * k;
      // Vạch ở gần thì chữ sẽ đè lên tàu, nên mờ dần đi.
      pen.text(cueTitle(cue), middle.x, clamp(post.y, 290 * k, pen.height * 0.72), size, { align: "center", italic: true, weight: 700, ink, alpha: alpha * smoothstep(40, 90, distance), spacing: 0.8 * k });
    }
  }
}

/** Ngắt câu dài thành nhiều dòng theo khoảng trắng. */
function wrap(text        , limit        )           {
  const lines           = [];
  for (const word of text.split(" ")) {
    const line = lines.at(-1);
    if (line !== undefined && line.length + word.length < limit) lines[lines.length - 1] = `${line} ${word}`;
    else lines.push(word);
  }
  return lines;
}
