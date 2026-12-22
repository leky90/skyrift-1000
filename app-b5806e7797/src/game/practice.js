// Một buổi luyện tập: bài đang chọn, đoạn đang tập, tốc độ và các lượt đã bay.
import { clamp } from "@/engine/math.js";
import { Coach,                } from "@/game/coach.js";
                                                                   
                                           
import { CRUISE_SPEED, KMH,           } from "@/game/ship.js";

export const SPEED_MIN = 0.4;
export const SPEED_MAX = 1;
const SPEED_STEP = 0.1;
/** Máy đưa tàu vào đoạn tập trong vài giây rồi giao lái ngay trước động tác đầu tiên. Đều là giây thật. */
const RUN_IN_SECONDS = 3.4;
const HANDOVER_SECONDS = 1.1;
/** Bay thêm một đoạn ngắn sau động tác cuối rồi mới hiện bảng chấm. */
const RUN_OUT = 170;
/** Các lỗi thường gặp khi chưa kịp ra tay. */
const RUSHED                         = new Set           (["late", "released", "opposite", "flat", "noFist", "shortOfSlot"]);

export class Practice {
           lessons                   ;
  lesson        ;
  index = 0;
  /** Tốc độ của cả trò chơi so với khi đua thật. */
  speed        ;
  coach       ;
  attempts = 0;
  /** Số lượt đúng hết và số động tác đúng nhiều nhất trong một lượt, tính riêng cho đoạn đang tập. */
  clean = 0;
  best = 0;

  constructor(lessons                   , speed        ) {
    this.lessons = lessons;
    this.lesson = lessons[0];
    this.speed = snap(speed);
    this.coach = new Coach(this.section.cues);
  }

  get section()          {
    return this.lesson.sections[this.index];
  }

  /** Ví dụ "Khe 3 / 14". */
  get title()         {
    return `${this.lesson.unit} ${this.index + 1} / ${this.lesson.sections.length}`;
  }

  /** Tốc độ hành trình mà người chơi cảm nhận được, tính bằng km/h. */
  get cruise()         {
    return CRUISE_SPEED * KMH * this.speed;
  }

  choose(id          )       {
    this.lesson = this.lessons.find((lesson) => lesson.id === id) ?? this.lesson;
    this.index = 0;
    this.restartCount();
  }

  move(step        )       {
    const count = this.lesson.sections.length;
    this.index = (((this.index + step) % count) + count) % count;
    this.restartCount();
  }

  changeSpeed(step        )       {
    this.speed = snap(this.speed + step * SPEED_STEP);
  }

  /** Bắt đầu một lượt mới từ đầu đoạn. */
  begin(race      )       {
    this.coach = new Coach(this.section.cues);
    this.attempts += 1;
    this.place(race);
    this.coach.locate(race.ship, this.speed);
  }

  /** Đặt tàu trước đoạn tập, bay thẳng ở tốc độ hành trình trên đường thoáng. */
  place(race      )       {
    const { ship, track, course } = race;
    const s = this.section.cues[0].from - RUN_IN_SECONDS * CRUISE_SPEED * this.speed;
    race.phase = "racing";
    Object.assign(ship, { s, u: track.at(track.freeLane, s), h: track.at(course.freeHeight, s), speed: CRUISE_SPEED, engineOn: true });
  }

  /** Đã tới lúc người chơi tự lái hay máy vẫn đang đưa tàu vào đoạn. */
  inControl(ship      )          {
    return ship.s >= this.section.cues[0].from - HANDOVER_SECONDS * CRUISE_SPEED * this.speed;
  }

  finished(ship      )          {
    return ship.s >= this.section.cues.at(-1) .to + RUN_OUT;
  }

  /** Ghi nhận lượt vừa bay xong. */
  record()       {
    this.best = Math.max(this.best, this.coach.passed);
    if (this.coach.passed === this.section.cues.length) this.clean += 1;
  }

  /** Đúng khi phần lớn lỗi là do chưa kịp tay, tức là chậm lại sẽ giúp được. */
  get tooFast()          {
    const missed = this.coach.verdicts.filter((v) => v.grade === "miss");
    return missed.filter((v) => v.fault && RUSHED.has(v.fault.kind)).length * 2 > missed.length;
  }

          restartCount()       {
    this.attempts = 0;
    this.clean = 0;
    this.best = 0;
    this.coach = new Coach(this.section.cues);
  }
}

/** Làm tròn về bội số của 10% để cộng trừ nhiều lần không bị lệch. */
const snap = (speed        )         => clamp(Math.round(speed / SPEED_STEP) / 10, SPEED_MIN, SPEED_MAX);
