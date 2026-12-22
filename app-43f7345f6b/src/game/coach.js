// Huấn luyện viên: so cử chỉ đang làm với cử chỉ cần làm, chấm từng động tác và tìm nguyên nhân sai.
import { cueAt,          } from "@/game/lessons.js";
import {                                             TILT_STEER } from "@/game/reading.js";
                                           

                       
                                                                                                              
                                                                                    

                        
                  
                        
                                   
                                                       
                   
                
                                          
                   
                  
 

                                                

                          
           
               
                      
 

/** Sự kiện của cuộc đua mà huấn luyện viên quan tâm; các loại khác được bỏ qua. */
                             
               
                
                 
                                
 

                             
                
               
                                                                 
                
 

/** Phần thời gian phải làm đúng để được tính là đạt và để được khen. */
const PASS = 0.5;
/** Quãng nghiêng dạt tới khe rất ngắn nên chấm nhẹ tay hơn. */
const APPROACH_PASS = 0.4;
const PERFECT = 0.85;
/** Bắt đầu muộn hoặc thả sớm quá phần này của động tác thì đó là nguyên nhân chính. */
const TIMING = 0.3;
/** Với khe hẹp, xoay muộn quá nửa quãng dẫn vào miệng khe là không kịp. */
const KNIFE_TIMING = 0.5;
/** Cọ vách ít hơn chừng này giây thì bỏ qua. */
const SCRAPE_SECONDS = 0.15;
/** Nghiêng dưới chừng này độ thì coi như chưa nghiêng. */
const FLAT_DEGREES = 5;
const MIN_SPEED = 60;

/** Tư thế hai tay cần làm. Không có động tác nào thì hai tay xoè và giữ ngang. */
export function targetPose(cue            )                                          {
  if (!cue) return { left: { fist: false, raise: 0 }, right: { fist: false, raise: 0 } };
  const { kind, side } = cue;
  if (kind === "brake") return { left: { fist: side < 0, raise: 0, lean: side }, right: { fist: side > 0, raise: 0, lean: -side } };
  const level = kind === "knife" ? 2 : 1;
  // Nghiêng phải là tay trái lên cao, tay phải xuống thấp.
  return { left: { fist: false, raise: (side * level)          }, right: { fist: false, raise: (-side * level)          } };
}

export function handMatches(target            , hand             )          {
  if (!hand.seen || (hand.grip === "fist") !== target.fist) return false;
  if (target.raise === 0) return hand.raise === 0 || Math.sign(hand.raise) === target.lean;
  return Math.sign(hand.raise) === Math.sign(target.raise) && Math.abs(hand.raise) >= Math.abs(target.raise);
}

/** Lỗi đang mắc so với động tác cần làm, hoặc null khi đang làm đúng. */
export function check(cue     , reading         )               {
  const { left, right, steer, knife, degrees } = reading;
  const { side } = cue;
  if (!left.seen || !right.seen) return { kind: "lost", hand: left.seen ? "right" : right.seen ? "left" : "both" };
  const fists = [left, right].map((hand) => hand.grip === "fist");
  const stray               = fists[0] || fists[1] ? { kind: "strayFist", hand: fists[0] && fists[1] ? "both" : fists[0] ? "left" : "right" } : null;
  const reversed = knife === -side || (knife === 0 && steer * side <= -TILT_STEER);

  if (cue.kind === "brake") {
    const inner = side < 0 ? left : right;
    const [hand, other] = side < 0 ? (["left", "right"]         ) : (["right", "left"]         );
    if (fists[0] && fists[1]) return { kind: "bothFists", hand: other };
    if (inner.grip !== "fist") return stray ? { kind: "wrongFist", hand: other } : { kind: inner.grip === "half" ? "halfFist" : "noFist", hand };
    return reversed ? { kind: "opposite" } : null;
  }

  if (reversed) return { kind: "opposite" };
  const need = cue.kind === "knife" ? reading.knifeNeed : reading.tiltNeed;
  const reached = knife === side || (cue.kind === "tilt" && steer * side >= TILT_STEER);
  if (!reached) return degrees * side < FLAT_DEGREES ? { kind: "flat" } : { kind: "shallow", degrees: Math.abs(degrees), need };
  return stray;
}

/** Diễn biến của động tác đang chấm. Mọi khoảng thời gian đều là giây thật. */
                  
               
                
                       
                 
               
                                                         
                 
                  
                                                                                                   
                                                                 
               
                    
 

const newRecord = ()         => ({ time: 0, right: 0, first: null, firstS: 0, last: 0, faults: new Map(), inside: 0, outside: 0, mouth: null, hit: false, threaded: false });

export class Coach {
           cues                ;
           verdicts            = [];
  active             = null;
  next             = null;
  /** Lỗi đang mắc ngay lúc này, null khi đang làm đúng hoặc chưa tới lượt. */
  fault               = null;
  /** Số giây thật đã trôi qua từ lúc động tác hiện tại bắt đầu, và phần quãng đường đã đi của nó. */
  elapsed = 0;
  progress = 0;
          record = newRecord();
          s = 0;
          pace = 1;

  constructor(cues                ) {
    this.cues = cues;
    this.next = cues[0] ?? null;
  }

  /** Ghi vị trí tàu và nhịp bay, để tính số giây còn lại tới động tác kế tiếp. */
  locate(ship                           , speed        )       {
    this.s = ship.s;
    this.pace = Math.max(ship.speed, MIN_SPEED) * speed;
  }

  at(s        )             {
    return cueAt(this.cues, s);
  }

  /** Số giây thật còn lại trước khi phải bắt đầu một động tác. */
  secondsTo(cue     )         {
    return Math.max(0, cue.from - this.s) / this.pace;
  }

  get passed()         {
    return this.verdicts.filter((v) => v.grade !== "miss").length;
  }

  /** dt là giây thật của người chơi, speed là tốc độ luyện tập từ 0 tới 1. Trả về các động tác vừa chấm xong. */
  update(ship                                 , reading         , events                       , dt        , speed        )            {
    this.locate(ship, speed);
    const finished            = [];
    let cue = this.cues[this.verdicts.length];
    if (cue && ship.s >= cue.from) {
      this.observe(cue, ship, reading, events, dt, speed);
      const { hit, threaded } = this.record;
      if (hit || threaded || ship.s >= cue.to) {
        const verdict = this.judge(cue);
        this.verdicts.push(verdict);
        finished.push(verdict);
        this.record = newRecord();
        cue = this.cues[this.verdicts.length];
      }
    }
    this.active = cue && ship.s >= cue.from ? cue : null;
    this.next = this.active ? (this.cues[this.verdicts.length + 1] ?? null) : (cue ?? null);
    this.fault = this.active ? check(this.active, reading) : null;
    this.elapsed = this.active ? this.record.time : 0;
    this.progress = this.active ? (ship.s - this.active.from) / (this.active.to - this.active.from) : 0;
    return finished;
  }

          observe(cue     , ship                       , reading         , events                       , dt        , speed        )       {
    const r = this.record;
    const fault = check(cue, reading);
    if (fault) {
      const seen = r.faults.get(fault.kind);
      // Giữ lại số đo gần đúng nhất, để báo người chơi còn thiếu bao nhiêu.
      const closest = seen && (seen.fault.degrees ?? 0) > (fault.degrees ?? 0) ? seen.fault : fault;
      r.faults.set(fault.kind, { time: (seen?.time ?? 0) + dt, fault: closest });
    } else {
      if (r.first === null) {
        r.first = r.time;
        r.firstS = ship.s;
      }
      r.right += dt;
      r.last = r.time + dt;
    }
    r.time += dt;
    for (const event of events) {
      if (event.type === "scrape") {
        if (event.side === cue.side) r.inside += dt * speed;
        else r.outside += dt * speed;
      }
      if (!cue.slot) continue;
      if (event.type === "thread" && event.slot === cue.slot) r.threaded = true;
      if (event.type === "hit" && event.obstacle?.slot === cue.slot) r.hit = true;
    }
    if (cue.slot && !r.mouth && (r.hit || ship.s >= cue.slot.s - cue.slot.halfS)) r.mouth = { time: r.time, right: fault === null || fault.kind === "strayFist", offset: (cue.slot.u - ship.u) * cue.side };
    // Va vào vách ở giữa khe thì phải xét tay lúc va, không phải lúc vào miệng khe.
    if (r.hit && r.mouth) r.mouth = { ...r.mouth, time: r.time, right: fault === null || fault.kind === "strayFist" };
  }

          judge(cue     )          {
    const r = this.record;
    const held = r.right / Math.max(r.time, 1e-6);
    if (cue.slot) {
      if (r.threaded && !r.hit) return this.praise(cue, held);
      return { cue, grade: "miss", fault: this.slotFault(cue) };
    }
    if (held < (cue.approach ? APPROACH_PASS : PASS)) return { cue, grade: "miss", fault: this.timingFault() };
    if (Math.max(r.inside, r.outside) > SCRAPE_SECONDS) return { cue, grade: "miss", fault: { kind: r.inside >= r.outside ? "wallInside" : "wallOutside" } };
    return this.praise(cue, held);
  }

  /** Đạt rồi thì vẫn chỉ ra điểm còn chưa trọn, nếu có. */
          praise(cue     , held        )          {
    if (held >= PERFECT) return { cue, grade: "perfect", fault: null };
    const { first, last, time } = this.record;
    const before = first ?? 0;
    const after = time - last;
    const pause = time * held < time - before - after - 0.1;
    return { cue, grade: "good", fault: pause ? this.mainFault() : before >= after ? { kind: "late", seconds: before } : { kind: "released", seconds: after } };
  }

  /** Lỗi chiếm nhiều thời gian nhất. */
          mainFault()               {
    let worst                                        = null;
    for (const item of this.record.faults.values()) if (!worst || item.time > worst.time) worst = item;
    return worst?.fault ?? null;
  }

          timingFault()               {
    const { first, last, time, right } = this.record;
    if (first === null || right < 0.1 * time) return this.mainFault();
    const before = first;
    const after = time - last;
    if (Math.max(before, after) < TIMING * time) return this.mainFault();
    return before >= after ? { kind: "late", seconds: before } : { kind: "released", seconds: after };
  }

          slotFault(cue     )               {
    const { first, firstS, last, mouth } = this.record;
    const slot = cue.slot ;
    if (first === null) return this.mainFault();
    if (firstS > cue.from + KNIFE_TIMING * (slot.s - slot.halfS - cue.from)) return { kind: "late", seconds: first };
    if (mouth && !mouth.right) return { kind: "released", seconds: Math.max(0.1, mouth.time - last) };
    const offset = mouth?.offset ?? 0;
    return { kind: offset >= 0 ? "shortOfSlot" : "pastSlot", metres: Math.abs(offset) };
  }
}
