// Điều phối toàn bộ trò chơi: vòng lặp khung hình, chuyển màn hình, lệnh lái, âm thanh và giao diện.
import { Sound } from "@/audio/sound.js";
import { BACKDROP_NAMES, nextBackdrop } from "@/camera/backdrops.js";
import { PersonView } from "@/camera/person-view.js";
import { nextSuit, SUIT_NAMES } from "@/camera/suit.js";
import { hasPhoto, savePhoto } from "@/camera/photo.js";
import { clamp, damp, smoothstep } from "@/engine/math.js";
import { Keyboard } from "@/game/keyboard.js";
import { formatTime, MEDAL_NAMES, Race,                } from "@/game/race.js";
import { loadBest, loadSettings, saveBest, saveSettings,                VIEWPOINT_NAMES } from "@/game/settings.js";
import { autopilot } from "@/game/autopilot.js";
import { describeVerdict } from "@/game/coach-text.js";
import { buildLessons, demonstrate,                            } from "@/game/lessons.js";
import { Practice, SPEED_MAX, SPEED_MIN } from "@/game/practice.js";
import {                           readKeys, readYoke } from "@/game/reading.js";
import {                    CRUISE_SPEED, KMH, NEUTRAL } from "@/game/ship.js";
import { Stage } from "@/game/stage.js";
import { YokeMapper,                } from "@/hands/gestures.js";
import { HandTracker } from "@/hands/tracker.js";
                                                     
import { Renderer } from "@/render/renderer.js";
import { ResolutionGovernor } from "@/render/resolution.js";
import { CameraDock } from "@/ui/camera-dock.js";
import { INK, Pen } from "@/ui/draw.js";
import { Fullscreen } from "@/ui/fullscreen.js";
import { HandCursor } from "@/ui/hand-cursor.js";
import { Hologram } from "@/ui/hologram.js";
import { Hud } from "@/ui/hud.js";
import { PracticeHud } from "@/ui/practice-hud.js";
import { Screens } from "@/ui/screens.js";
import { Course } from "@/world/course.js";
import { scatterProps,             } from "@/world/scatter.js";
import { Track, TRACK_LENGTH, TUNNEL, ZIGZAGS, ZONES } from "@/world/track.js";

/** practice là màn hình chọn bài tập, review là bảng chấm sau mỗi lượt tập. Lúc đang bay tập thì mode vẫn là race. */
                                                                                                 

const HOLD_TO_START = 1.3;
/** Trợ lái chỉ kéo nhẹ: buông tay hoàn toàn thì vẫn va chạm. */
const ASSIST_STRENGTH = 0.36;
/** Sau khi bật camera giữa cuộc đua, phải thấy rõ hai tay chừng này thời gian mới giao lái cho tay. */
const TAKEOVER_SECONDS = 0.6;
/** Ở bảng chấm: chờ người chơi đọc một chút, rồi giữ hai tay ngang chừng này giây để tập lại. */
const REVIEW_READ_SECONDS = 2.2;
const HOLD_TO_REPEAT = 1.5;
/** Tiếng nhắc khi còn chừng này giây tới động tác kế tiếp. */
const CUE_TICKS = [1, 0.5];
const ZONE_HINTS                                   = { hands: [
  "Nghiêng hai tay để rẽ. Nghiêng thật gắt thì tàu dựng cánh.",
  "Khe hẹp là đường tắt. Dựng cánh để lách qua và được đẩy đi.",
  "Vạch xanh thì nâng tay để vượt lên. Vạch đỏ thì hạ tay để chui xuống.",
  "Phanh một bên khi vào cua, rồi nắm nốt tay kia để bật cua.",
  "Chặng cuối có khe dài nhất. Dựng cánh và giữ vững hai tay.",
], keyboard: [
  "Phím mũi tên để lái. Giữ thêm Shift thì tàu dựng cánh.",
  "Khe hẹp là đường tắt. Giữ Shift để lách qua và được đẩy đi.",
  "Vạch xanh thì nhấn mũi tên lên để vượt. Vạch đỏ thì nhấn mũi tên xuống.",
  "Giữ Q hoặc E khi vào cua, rồi nhấn phím cách để bật cua.",
  "Chặng cuối có khe dài nhất. Giữ Shift cho tới khi ra khỏi khe.",
] };

export class Game {
  mode       = "loading";
  pilot        = "keyboard";
  race       ;
           settings           = loadSettings();
           tracker             ;
  /** Khớp toàn thân và nền của hình camera, chỉ để hiển thị. */
           person            ;
           mapper = new YokeMapper();
           renderer          ;
           track = new Track();
           course = new Course(this.track);
  stage        ;
  sound               = null;
  /** Số khung hình trung bình mỗi giây. */
  fps = 60;
  yoke           ;
  /** Khác null khi đang ở chế độ luyện tập. */
  practice                  = null;
  /** Cử chỉ game đang nhận ra ở từng tay. */
  reading          = readKeys(NEUTRAL);
                   lessons           = buildLessons(this.track, this.course);
                   practiceHud = new PracticeHud();
  /** Lệnh của chính người chơi, kể cả lúc máy đang lái hộ. */
          wish               = NEUTRAL;
          reviewClock = 0;
          cueSeconds = Infinity;
          cueNow          = null;
                   hudCanvas                   ;
                   pen     ;
                   hud = new Hud();
                   hologram = new Hologram();
                   cursor = new HandCursor();
                   keyboard = new Keyboard();
                   fullscreen = new Fullscreen();
          leftFullscreen = -Infinity;
                   screens         ;
                   dock            ;
  /** Camera vừa được bật giữa cuộc đua và đang chờ nhận tay. */
          awaitingHands = false;
          takeover = 0;
          permissionTimer = 0;
          whooshes           = [];
          nextWhoosh = 0;
          nextObstacle = 0;
          lastFrame = 0;
          seenFrame                      = null;
          hold = 0;
          lostHands = 0;
          scraping = 0;
          lastKnife = 0;
          nextZigzag = 0;
          finishClock = 0;
                   resolution = new ResolutionGovernor();
          best = loadBest();
          hudAlpha = 0;
          appliedQuality = "";

  constructor(view                   , hud                   , video                  , dock             ) {
    this.renderer = new Renderer(view, this.settings.quality);
    this.hudCanvas = hud;
    this.pen = new Pen(hud);
    this.tracker = new HandTracker(video);
    this.tracker.onStatus = () => this.onTracker();
    this.dock = new CameraDock(dock);
    this.person = new PersonView(video, dock.querySelector                   ("#camera-scene") );
    this.person.onState = () => this.updateDock();
    this.tracker.onIdle = () => {
      const { latest } = this.tracker;
      void this.person.capture(latest?.hands.map((hand) => hand.p) ?? [], latest?.roundTripMs ?? 0);
    };
    this.yoke = this.mapper.update([], 1 / 60);
    this.screens = new Screens(this.settings, {
      playHands: () => void this.enterHands(),
      playKeyboard: () => {
        this.awaitingHands = false;
        this.startRace("keyboard");
      },
      practice: () => this.openPractice(),
      lesson: (id) => this.chooseLesson(id),
      section: (step) => this.moveSection(step),
      nextSection: () => {
        this.practice?.move(1);
        this.startRace(this.pilot);
      },
      speed: (step) => this.changeSpeed(step),
      resume: () => this.resume(),
      restart: () => this.startRace(this.pilot),
      home: () => this.goHome(),
      toggleCamera: () => this.toggleCamera(),
      swapCamera: () => {
        this.settings.cameraView = this.settings.cameraView === "left" ? "right" : "left";
        this.applySettings(this.settings);
        this.screens.syncCamera();
      },
      nextBackdrop: () => this.changeBackdrop(),
      nextSuit: () => this.changeSuit(),
      nextViewpoint: () => this.changeViewpoint(),
      fullscreen: () => this.fullscreen.toggle(),
      photo: async (file) => {
        try {
          await savePhoto(file);
          await this.person.reloadPhoto();
          return "";
        } catch (error) {
          return error instanceof Error ? error.message : "Không dùng được ảnh này.";
        }
      },
      change: (s) => this.applySettings(s),
      hover: () => this.sound?.hover(),
      press: () => {
        this.wakeSound();
        this.sound?.press();
      },
    });
    this.keyboard.onPress = (code) => this.onKey(code);
    this.fullscreen.onChange = (active, asked) => {
      this.screens.fullscreen(this.fullscreen.state);
      // Trình duyệt tự thoát toàn màn hình, thường do phím Esc: người chơi cần một nhịp dừng để nhìn lại.
      if (active || asked) return;
      this.leftFullscreen = performance.now();
      this.pause();
    };
    this.screens.fullscreen(this.fullscreen.state);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && this.mode === "race" && this.race.phase !== "finished") this.pause();
    });
  }

  async load()                {
    this.screens.show("loading");
    const scatter = scatterProps(this.track, this.course);
    this.whooshes = scatter.whooshes;
    await this.renderer.load(this.track, scatter, async (done) => {
      this.screens.progress(done, done < 0.7 ? "Đang tạc hẻm núi" : done < 0.8 ? "Đang đào đường hầm" : "Đang trồng rừng và thả xác tàu");
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    this.stage = new Stage(this.renderer, this.track);
    this.applySettings(this.settings, true);
    this.goHome();
    requestAnimationFrame((t) => {
      this.lastFrame = t;
      this.frame(t);
    });
  }

  // ---------------------------------------------------------------- Chuyển màn hình

  goHome()       {
    this.mode = "menu";
    this.practice = null;
    this.screens.practicing(false);
    this.awaitingHands = false;
    this.tracker.stop();
    this.race = this.demoRace();
    this.stage.reset(this.race);
    this.hud.reset();
    this.sound?.music.stop();
    this.screens.best(this.best === null ? "Chưa có kỷ lục nào trên máy này." : `Kỷ lục trên máy này: ${formatTime(this.best)}`);
    this.screens.show("menu");
  }

  /** Cuộc bay tự động làm nền cho menu. */
          demoRace()       {
    const race = new Race(this.track, this.course);
    race.phase = "racing";
    race.ship.engineOn = true;
    race.ship.s = 1300;
    race.ship.speed = CRUISE_SPEED;
    race.rivals.forEach((r, i) => {
      r.s = 1330 + i * 60;
      r.speed = CRUISE_SPEED;
    });
    return race;
  }

  // ---------------------------------------------------------------- Luyện tập

  /** Mở màn hình chọn bài, phía sau là máy đang bay mẫu đúng đoạn đang chọn. */
          openPractice()       {
    this.practice ??= new Practice(this.lessons, this.settings.practiceSpeed);
    this.mode = "practice";
    this.cursor.reset();
    this.sound?.music.stop();
    this.screens.practicing(true);
    this.preview();
    this.screens.show("practice");
  }

          preview()       {
    if (!this.practice) return;
    this.race = new Race(this.track, this.course, { rivals: false });
    this.practice.place(this.race);
    this.stage.reset(this.race);
    this.hud.reset();
    this.describePractice();
  }

          describePractice()       {
    const { practice } = this;
    if (!practice) return;
    this.screens.practice({
      lesson: practice.lesson.id, title: practice.title, detail: practice.section.detail,
      speed: `${Math.round(practice.speed * 100)}%`, cruise: practice.speed >= SPEED_MAX ? "Như khi đua thật" : `Khoảng ${Math.round(practice.cruise / 10) * 10} km/h`,
      slowest: practice.speed <= SPEED_MIN, fastest: practice.speed >= SPEED_MAX,
    });
  }

          chooseLesson(id          )       {
    this.practice?.choose(id);
    this.preview();
  }

          moveSection(step        )       {
    if (!this.practice) return;
    this.practice.move(step);
    if (this.mode === "race" || this.mode === "review") this.startRace(this.pilot);
    else if (this.mode === "practice") this.preview();
  }

          changeSpeed(step        )       {
    if (!this.practice) return;
    this.practice.changeSpeed(step);
    this.settings.practiceSpeed = this.practice.speed;
    saveSettings(this.settings);
    this.describePractice();
  }

  /** Huấn luyện viên theo dõi chuyến bay: nhắc trước, chấm từng động tác, hết đoạn thì hiện bảng chấm. */
          coachFlight(events                      , dt        )       {
    const { practice, sound } = this;
    if (!practice) return;
    const { ship } = this.race;
    const { coach } = practice;
    ship.hull = 1;
    for (const verdict of coach.update(ship, this.reading, events, dt, practice.speed)) {
      this.practiceHud.show(verdict);
      sound?.verdict(verdict.grade !== "miss");
    }
    const { active, next } = coach;
    if (active !== this.cueNow) {
      if (active) sound?.cue(true, active.side);
      this.cueNow = active;
      this.cueSeconds = Infinity;
    }
    if (!active && next) {
      const left = coach.secondsTo(next);
      if (CUE_TICKS.some((mark) => left <= mark && this.cueSeconds > mark)) sound?.cue(false, next.side);
      this.cueSeconds = left;
    }
    if (practice.finished(ship)) this.showReview(practice);
  }

          showReview(practice          )       {
    practice.record();
    this.mode = "review";
    this.reviewClock = 0;
    this.hold = 0;
    this.cursor.reset();
    const { coach, speed } = practice;
    const total = practice.section.cues.length;
    const percent = (value        )         => `${Math.round(value * 100)}%`;
    const advice =
      coach.passed === total ? (speed < SPEED_MAX ? `Hãy thử tăng tốc độ lên ${percent(speed + 0.1)}.` : "Bạn đã làm được ở đúng tốc độ đua thật.")
      : practice.tooFast && speed > SPEED_MIN ? `Nếu chưa kịp ra tay, hãy giảm tốc độ xuống ${percent(speed - 0.1)}.` : "Hãy xem chỗ sai bên dưới rồi tập lại.";
    this.describePractice();
    this.screens.review({
      title: coach.passed === total ? "Đúng cả đoạn" : `Đúng ${coach.passed} / ${total} động tác`,
      where: `${practice.lesson.name}, ${practice.title.toLocaleLowerCase("vi")}, lượt ${practice.attempts}`,
      note: `${advice}${practice.attempts > 1 ? ` Lượt tốt nhất ở đoạn này đúng ${practice.best} / ${total}.` : ""}`,
      rows: coach.verdicts.map((verdict) => ({ passed: verdict.grade !== "miss", name: verdict.cue.label, text: describeVerdict(verdict, this.pilot) })),
    });
    this.screens.show("review");
  }

          async enterHands()                {
    this.mode = "hands";
    this.hold = 0;
    this.screens.show("hands");
    this.describeTracker();
    if (this.tracker.status !== "running") await this.tracker.start();
  }

          describeTracker()       {
    const { status, message } = this.tracker;
    if (status === "off") this.screens.hands("Camera đang tắt", "Bật camera để lái bằng hai tay, hoặc chơi bằng bàn phím.", true);
    else if (status === "error") this.screens.hands("Chưa dùng được điều khiển bằng tay", message, true);
    else if (status !== "running") this.screens.hands("Đang khởi động", message, false);
  }

  /** Phản ứng khi camera đổi trạng thái, ở bất kỳ màn hình nào. */
          onTracker()       {
    const { status, message } = this.tracker;
    this.person.attach(status === "running");
    this.updateDock();
    if (this.mode === "hands") this.describeTracker();
    clearTimeout(this.permissionTimer);
    if (status === "permission") {
      // Hộp thoại xin quyền che màn hình, nên dừng cuộc đua nếu người chơi chưa kịp trả lời.
      this.permissionTimer = window.setTimeout(() => this.pause(), 500);
    }
    if (status === "running" && this.awaitingHands) this.hud.notice("GIƠ HAI TAY NGANG NHAU ĐỂ LÁI", INK.cyan, 3);
    if (status === "error") {
      this.awaitingHands = false;
      if (this.mode === "race") this.hud.notice("KHÔNG DÙNG ĐƯỢC CAMERA, LÁI BẰNG BÀN PHÍM", INK.amber, 3);
      this.pilot = "keyboard";
    }
  }

  /** Tắt hẳn camera (đèn camera cũng tắt) hoặc bật lại, kể cả khi đang đua. */
  toggleCamera()       {
    const { status } = this.tracker;
    if (status !== "off" && status !== "error") {
      this.awaitingHands = false;
      this.pilot = "keyboard";
      this.tracker.stop();
      this.hud.notice("ĐÃ TẮT CAMERA, LÁI BẰNG BÀN PHÍM", INK.ice, 2.4);
      return;
    }
    this.awaitingHands = this.mode === "race" || this.mode === "paused" || this.mode === "results" || this.mode === "review";
    this.takeover = 0;
    void this.tracker.start();
  }

  /** Chỉ giao lái cho tay khi đã thấy rõ hai bàn tay xoè, và lấy luôn tư thế đó làm vị trí bay thẳng. */
          takeOver(dt        )       {
    if (!this.awaitingHands || this.mode !== "race" || this.tracker.status !== "running") return;
    this.takeover = handsReady(this.yoke) ? this.takeover + dt : 0;
    if (this.takeover < TAKEOVER_SECONDS || !this.mapper.calibrate()) return;
    this.awaitingHands = false;
    this.pilot = "hands";
    this.lostHands = 0;
    this.hud.notice("ĐÃ CHUYỂN SANG LÁI BẰNG HAI TAY", INK.green, 2);
  }

  startRace(pilot       )       {
    if (pilot === "hands" && this.tracker.status !== "running") {
      void this.enterHands();
      return;
    }
    if (pilot === "keyboard" && !this.awaitingHands) this.tracker.stop();
    this.pilot = pilot;
    this.mode = "race";
    this.race = new Race(this.track, this.course, { rivals: this.practice === null });
    if (this.practice) this.practice.begin(this.race);
    else this.race.startCountdown();
    this.stage.reset(this.race);
    this.hud.reset();
    this.practiceHud.reset();
    this.cueSeconds = Infinity;
    this.cueNow = null;
    if (!this.practice) {
      this.hud.announce("SẴN SÀNG", ZONE_HINTS[pilot][0]);
      this.hud.countdown("3");
    }
    this.nextWhoosh = 0;
    this.nextObstacle = 0;
    this.nextZigzag = 0;
    this.lastKnife = 0;
    this.finishClock = 0;
    this.lostHands = 0;
    this.screens.show("none");
    this.wakeSound();
    if (!this.practice) this.sound?.count(false);
    this.sound?.music.start();
  }

  pause()       {
    if (this.mode !== "race") return;
    this.mode = "paused";
    this.cursor.reset();
    this.screens.show("pause");
  }

  resume()       {
    if (this.mode !== "paused") return;
    this.mode = "race";
    this.screens.show("none");
  }

          showResults()       {
    const { race } = this;
    this.mode = "results";
    this.cursor.reset();
    const medal = race.medal();
    const record = this.best === null || race.time < this.best;
    if (record) {
      this.best = race.time;
      saveBest(race.time);
    }
    this.screens.results({
      title: medal ? `Huy chương ${MEDAL_NAMES[medal].toLowerCase()}` : "Đã về đích",
      medal: medal ?? "none",
      time: formatTime(race.time),
      note: record ? "Đây là kỷ lục mới trên máy này." : `Kỷ lục của bạn là ${formatTime(this.best )}.`,
      rows: [
        ["Thứ hạng", `${race.position} / ${race.rivals.length + 1}`],
        ["Tốc độ cao nhất", `${Math.round(race.stats.topSpeed)} km/h`],
        ["Lướt sát vật cản", `${race.stats.nearMisses} lần`],
        ["Khe hẹp đã lách", `${race.stats.threads} / ${this.course.slots.length}`],
        ["Cú bật cua", `${race.stats.slingshots} lần`],
        ["Vòng tăng lực", `${race.stats.rings} / ${this.course.rings.length}`],
        ["Va chạm", `${race.stats.hits} lần`],
      ],
    });
    this.screens.show("results");
  }

          onKey(code        )       {
    if (code === "Escape" || code === "KeyP") {
      // Cùng một lần nhấn Esc đã thoát toàn màn hình và tạm dừng thì không được làm bay tiếp.
      if (code === "Escape" && performance.now() - this.leftFullscreen < 300) return;
      if (this.mode === "race") this.pause();
      else if (this.mode === "paused") this.resume();
      else if (this.mode === "review" || (this.mode === "hands" && this.practice)) this.openPractice();
      else if (this.mode === "hands" || this.mode === "practice") this.goHome();
    } else if (code === "KeyV" && this.mode !== "loading") this.toggleCamera();
    else if (code === "KeyB" && this.mode !== "loading") this.changeBackdrop();
    else if (code === "KeyN" && this.mode !== "loading") this.changeSuit();
    else if (code === "KeyG" && this.mode !== "loading") this.changeViewpoint();
    else if (code === "KeyF") this.fullscreen.toggle();
    else if (code === "KeyR" && (this.mode === "race" || this.mode === "paused" || this.mode === "results" || this.mode === "review")) this.startRace(this.pilot);
    else if (code === "Enter" && this.mode === "review") this.startRace(this.pilot);
    else if (this.practice && (code === "Minus" || code === "NumpadSubtract")) this.changeSpeed(-1);
    else if (this.practice && (code === "Equal" || code === "NumpadAdd")) this.changeSpeed(1);
    else if (this.practice && (code === "BracketLeft" || code === "BracketRight")) this.moveSection(code === "BracketLeft" ? -1 : 1);
    else if (code === "KeyC" && this.pilot === "hands" && this.mode === "race" && this.mapper.calibrate()) this.hud.notice("ĐÃ ĐẶT LẠI TƯ THẾ TAY", INK.cyan);
  }

          applySettings(settings          , initial = false)       {
    if (!initial) saveSettings(settings);
    if (initial || this.appliedQuality !== settings.quality) {
      this.appliedQuality = settings.quality;
      this.renderer.setQuality(settings.quality);
      this.resolution.reset();
    }
    this.stage.blur = settings.blur;
    this.mapper.sensitivity = settings.sensitivity;
    this.sound?.setVolumes(settings.effects, settings.music);
    this.person.configure({ backdrop: settings.backdrop, suit: settings.suit, skeleton: settings.skeleton, visible: settings.cameraView !== "hidden" });
    this.updateDock();
  }

          updateDock()       {
    this.dock.update(this.tracker.status, this.tracker.message, this.settings.cameraView, this.person);
  }

          changeSuit()       {
    this.settings.suit = nextSuit(this.settings.suit);
    this.applySettings(this.settings);
    this.screens.syncCamera();
    this.hud.notice(`ĐỒ PHI CÔNG: ${SUIT_NAMES[this.settings.suit].toLocaleUpperCase("vi")}`, INK.ice);
  }

  /** Đổi giữa nhìn từ phía sau tàu và ngồi trong buồng lái, kể cả khi đang đua. */
          changeViewpoint()       {
    this.settings.viewpoint = this.settings.viewpoint === "chase" ? "cockpit" : "chase";
    this.applySettings(this.settings);
    this.screens.syncViewpoint();
    this.hud.notice(`GÓC NHÌN: ${VIEWPOINT_NAMES[this.settings.viewpoint].toLocaleUpperCase("vi")}`, INK.ice);
  }

          changeBackdrop()       {
    this.settings.backdrop = nextBackdrop(this.settings.backdrop, hasPhoto());
    this.applySettings(this.settings);
    this.screens.syncCamera();
    this.hud.notice(`NỀN CAMERA: ${BACKDROP_NAMES[this.settings.backdrop].toLocaleUpperCase("vi")}`, INK.ice);
  }

  /** Trình duyệt chỉ cho phát tiếng sau khi người chơi bấm hoặc nhấn phím. */
          wakeSound()       {
    if (!this.sound) {
      this.sound = new Sound(new AudioContext({ latencyHint: "interactive" }));
      this.sound.setVolumes(this.settings.effects, this.settings.music);
    }
    void (this.sound.context                ).resume();
  }

  // ---------------------------------------------------------------- Vòng lặp

          frame(now        )       {
    requestAnimationFrame((t) => this.frame(t));
    const elapsed = (now - this.lastFrame) / 1000;
    this.lastFrame = now;
    if (elapsed <= 0) return;
    this.watchSpeed(elapsed);
    this.advance(Math.min(elapsed, 0.05));
  }

  /** Tiến trò chơi thêm dt giây và vẽ một khung hình. */
  advance(dt        )       {
    this.readHands(dt);
    this.takeOver(dt);
    const moving = this.mode !== "paused";
    const control = this.control(dt);
    // Khi luyện tập, cả thế giới chậm lại theo cùng một tỉ lệ nên quỹ đạo giống hệt lúc đua thật.
    const step = moving ? dt * this.pace : 0;
    const events = moving ? this.race.update(control, step) : [];
    for (const event of events) this.onEvent(event);
    if (this.mode === "menu" && this.race.ship.s > TRACK_LENGTH - 900) {
      this.race = this.demoRace();
      this.stage.reset(this.race);
    }
    if (this.practice && (this.previewing ? this.practice.finished(this.race.ship) : this.mode === "review" && this.race.ship.s > TRACK_LENGTH - 900)) this.preview();
    if (this.practice && this.mode === "race") this.coachFlight(events, dt);
    const cinematic = this.mode !== "race" && this.mode !== "paused";
    this.stage.rearView = this.settings.backdrop === "rear" && this.dock.rearVisible ? this.dock.showRear : null;
    this.stage.draw(this.race, cinematic ? "cinematic" : this.settings.viewpoint, step, moving);
    if (this.mode === "race" && this.race.phase === "finished") {
      this.finishClock += dt;
      if (this.finishClock > 2.6) this.showResults();
    }
    if (this.mode === "race" && this.race.phase === "racing") this.watchFlight(control);
    if (this.mode === "review") this.reviewClock += dt;
    this.playSounds(dt);
    this.drawInterface(control, dt);
  }

          get pace()         {
    return this.practice?.speed ?? 1;
  }

  /** Đang chiếu cảnh máy bay mẫu đoạn tập ở phía sau màn hình chọn bài hoặc màn hình hiệu chỉnh tay. */
          get previewing()          {
    return this.practice !== null && (this.mode === "practice" || this.mode === "hands");
  }

          readHands(dt        )       {
    if (this.tracker.status !== "running") {
      if (this.yoke.hands > 0) this.yoke = this.mapper.update([], dt);
      return;
    }
    const { latest } = this.tracker;
    if (latest && latest !== this.seenFrame) {
      const gap = this.seenFrame ? (latest.time - this.seenFrame.time) / 1000 : 1 / 30;
      this.seenFrame = latest;
      this.mapper.aspect = this.tracker.aspect;
      this.yoke = this.mapper.update(latest.hands, gap);
    } else if (latest && performance.now() - latest.time > 500) this.yoke = this.mapper.update([], dt);
  }

          control(dt        )               {
    const { practice } = this;
    if (practice && this.previewing) return { ...NEUTRAL, assist: practice.inControl(this.race.ship) ? ASSIST_STRENGTH : 1, ...demonstrate(this.race.ship.s, practice.section.cues) };
    if (this.mode === "review") return autopilot(this.race, { shortcuts: true, boost: false });
    if (this.mode === "menu" || this.mode === "hands") return autopilot(this.race, { shortcuts: true, boost: Math.sin(performance.now() / 2600) > 0.55 });
    this.wish = this.manual(dt);
    return practice && !practice.inControl(this.race.ship) ? { ...NEUTRAL, assist: 1 } : this.wish;
  }

  /** Lệnh lái của người chơi, từ hai tay hoặc từ bàn phím. */
          manual(dt        )               {
    const base = this.settings.assist ? ASSIST_STRENGTH : 0;
    if (this.pilot === "keyboard") {
      const keys = { ...this.keyboard.read(dt), assist: base };
      this.reading = readKeys(keys);
      return keys;
    }
    const { yoke } = this;
    this.reading = readYoke(yoke, this.settings.sensitivity);
    const lost = yoke.hands === 0;
    this.lostHands = lost ? this.lostHands + dt : 0;
    if (this.lostHands > 0.35) {
      if (this.mode === "race" && this.race.phase === "racing" && Math.floor(this.lostHands / 1.4) !== Math.floor((this.lostHands - dt) / 1.4)) this.hud.notice("ĐƯA HAI TAY VÀO KHUNG HÌNH", INK.amber, 1.4);
      return { ...NEUTRAL, assist: 1 };
    }
    return { steer: yoke.steer, lift: yoke.lift, knife: yoke.knife, boost: yoke.boost, airbrake: yoke.airbrake, assist: base };
  }

  /** Tự giảm độ phân giải khi máy không giữ nổi khoảng 48 khung hình mỗi giây. */
          watchSpeed(elapsed        )       {
    if (elapsed <= 0.25) this.fps = damp(this.fps, 1 / elapsed, 2, elapsed);
    this.resolution.sample(elapsed);
    this.renderer.resolutionScale = this.resolution.scale;
    this.renderer.swift = this.resolution.goal === 120;
  }

  // ---------------------------------------------------------------- Sự kiện, âm thanh

          onEvent(event           )       {
    this.stage.react(event, this.race);
    if (this.mode !== "race") return;
    const { sound, hud, race } = this;
    switch (event.type) {
      case "count":
        hud.countdown(String(event.left));
        sound?.count(false);
        break;
      case "go":
        hud.countdown("BAY!");
        sound?.count(true);
        break;
      case "zone":
        if (this.practice) break;
        hud.announce(ZONES[event.index].name, ZONE_HINTS[this.pilot][event.index]);
        sound?.zone();
        break;
      case "nearMiss":
        hud.notice("LƯỚT SÁT  +15%", INK.pink);
        sound?.nearMiss(Math.sign(event.obstacle.u - race.ship.u) || 1);
        break;
      case "lock":
        sound?.slotLock();
        break;
      case "thread":
        hud.notice("LÁCH KHE  +30%", INK.amber, 1.8);
        sound?.thread();
        break;
      case "slingshot":
        hud.notice(event.power > 0.95 ? "BẬT CUA HẾT CỠ" : "BẬT CUA", INK.pink);
        sound?.slingshot(event.power);
        break;
      case "ring":
        hud.notice("VÒNG TĂNG LỰC  +22%", INK.cyan);
        sound?.ring();
        break;
      case "hit":
        hud.notice(this.practice ? "VA CHẠM" : `VA CHẠM  −${Math.round(event.damage * 100)}% VỎ TÀU`, INK.red);
        sound?.hit();
        break;
      case "scrape":
        this.scraping = 0.12;
        break;
      case "destroyed":
        hud.notice("TÀU VỠ, ĐANG DỰNG LẠI", INK.red, 1.9);
        sound?.explosion();
        break;
      case "overtake":
        hud.notice(event.gained ? `VƯỢT LÊN HẠNG ${event.position}` : `TỤT XUỐNG HẠNG ${event.position}`, event.gained ? INK.green : INK.amber);
        sound?.overtake(event.gained);
        break;
      case "finish":
        hud.announce("VỀ ĐÍCH", formatTime(race.time));
        sound?.finish();
        break;
    }
  }

  /** Tiếng lật cánh và lời nhắc trước mỗi đoạn zic zắc. */
          watchFlight(control              )       {
    if (control.knife !== this.lastKnife) {
      if (control.knife !== 0) this.sound?.flip(control.knife);
      this.lastKnife = control.knife;
    }
    const zigzag = ZIGZAGS[this.nextZigzag];
    if (this.practice || !zigzag || this.race.ship.s < zigzag.start - 420) return;
    this.nextZigzag += 1;
    if (this.race.ship.s < zigzag.start) this.hud.notice(this.pilot === "hands" ? "ZIC ZẮC: NẮM TAY PHÍA TRONG CUA ĐỂ ÔM CUA" : "ZIC ZẮC: GIỮ Q HOẶC E VỀ PHÍA TRONG CUA", INK.amber, 2.6);
  }

          playSounds(dt        )       {
    const { sound, race } = this;
    if (!sound) return;
    const { ship } = race;
    const active = this.mode === "race" && ship.wrecked <= 0;
    sound.setCabin(this.stage.view === "cockpit");
    this.scraping = Math.max(0, this.scraping - dt);
    const pace = (ship.speed / CRUISE_SPEED) * this.pace;
    const tunnel = ship.s > TUNNEL.start && ship.s < TUNNEL.end;
    const slot = this.course.nextSlot(ship.s);
    const walled = slot !== null && ship.s > slot.s - slot.halfS && Math.abs(ship.u - slot.u) < slot.halfU;
    sound.fly({
      pace, thrust: ship.engineOn ? (ship.boosting ? 1 : 0.65) : race.phase === "countdown" ? 0.3 + 0.3 * (1 - race.countdown / 3) : 0.12,
      boosting: ship.boosting, airbrake: ship.airbrake, knife: smoothstep(1.1, 1.5, Math.abs(ship.roll)), steer: ship.steer, height: ship.h, tunnel: tunnel || walled, scraping: this.scraping > 0, hull: ship.hull, zone: race.zone, progress: ship.s / TRACK_LENGTH, active,
    });
    sound.music.tick();
    if (!active) return;
    while (this.nextWhoosh < this.whooshes.length && this.whooshes[this.nextWhoosh].s <= ship.s) {
      if (ship.s - this.whooshes[this.nextWhoosh].s < 30) sound.whoosh(this.whooshes[this.nextWhoosh].size, Math.random() < 0.5 ? -1 : 1, pace);
      this.nextWhoosh += 1;
    }
    const { obstacles } = this.course;
    while (this.nextObstacle < obstacles.length && obstacles[this.nextObstacle].s <= ship.s) {
      const o = obstacles[this.nextObstacle];
      const gap = Math.abs(o.u - ship.u) - o.halfU;
      if (!o.slot && ship.s - o.s < 30 && gap < 20) sound.whoosh(clamp(0.95 - gap / 26, 0.15, 0.9), Math.sign(o.u - ship.u) || 1, pace);
      this.nextObstacle += 1;
    }
    // Mỗi vòng đèn trong hầm lướt qua là một nhịp gió ngắn.
    if (tunnel && Math.floor((ship.s + 25) / 50) !== Math.floor((ship.s + 25 - ship.speed * dt) / 50)) sound.whoosh(0.26, Math.floor(ship.s / 50) % 2 ? 1 : -1, pace);
  }

  // ---------------------------------------------------------------- Giao diện

          drawInterface(control              , dt        )       {
    const { pen, race, yoke } = this;
    pen.begin(this.hudCanvas);
    const flying = this.mode === "race" || this.mode === "paused";
    this.hudAlpha = damp(this.hudAlpha, flying ? (this.mode === "paused" ? 0.25 : 1) : 0, 6, dt);
    if (this.hudAlpha > 0.01) {
      this.hud.draw(pen, race, (p) => this.stage.project(p, pen.width, pen.height), { guide: this.settings.assist, best: this.best, alpha: this.hudAlpha, practice: this.practice !== null }, this.mode === "paused" ? 0 : dt);
    }
    const live = this.tracker.status === "running" && (this.mode === "hands" || this.pilot === "hands" || this.awaitingHands);
    const { ship } = race;
    // Lúc máy đưa tàu vào đoạn tập, bàn điều khiển vẫn vẽ theo tay người chơi.
    if (this.practice && flying) control = this.wish;
    this.hologram.draw(pen, {
      live, left: yoke.left, right: yoke.right, neutralY: this.mapper.calibration.y, aspect: this.mapper.aspect,
      steer: this.mode === "hands" ? yoke.steer : control.steer, lift: this.mode === "hands" ? yoke.lift : control.lift,
      boost: this.mode === "hands" ? yoke.boost : control.boost, airbrake: this.mode === "hands" ? yoke.airbrake : control.boost ? 0 : control.airbrake,
      knife: this.mode === "hands" ? yoke.knife : control.knife, roll: this.mode === "hands" ? yoke.angle : ship.roll, charge: ship.charge,
      boosting: this.mode === "race" && ship.boosting, energy: this.mode === "hands" ? this.hold : ship.energy, hull: this.mode === "hands" ? 1 : ship.hull,
      speed: this.mode === "hands" ? 0 : ship.speed * KMH * this.pace, altitude: ship.h,
      altitudeMax: this.track.at(this.track.ceiling, ship.s), assist: this.settings.assist, attitude: this.stage.view !== "cockpit", hints: this.practice === null,
    }, dt, this.mode === "race" ? 1 : this.mode === "hands" && live ? 1 : this.mode === "paused" ? 0.2 : 0);

    if (this.practice && this.mode === "race") this.practiceHud.draw(pen, { practice: this.practice, race, reading: this.reading, pilot: this.pilot, alpha: this.hudAlpha }, (p) => this.stage.project(p, pen.width, pen.height), dt);

    if (this.tracker.status === "running") this.dock.drawOverlay(pen, [yoke.left, yoke.right], this.settings.skeleton && this.person.active ? this.person : null, this.settings.suit === "off", this.mapper.aspect);
    if (this.mode === "hands") this.guideHands(dt);
    else if (this.mode !== "race" && this.mode !== "menu" && live) {
      this.cursor.update(pen, yoke.left, yoke.right, dt);
      if (this.mode === "review") this.guideRepeat(dt);
    }
  }

  /** Bảng chấm: giơ hai tay xoè ngang nhau để tập lại mà không cần chạm vào máy. */
          guideRepeat(dt        )       {
    if (this.reviewClock < REVIEW_READ_SECONDS) return;
    this.hold = clamp(this.hold + (handsReady(this.yoke) ? dt / HOLD_TO_REPEAT : -dt * 1.6), 0, 1);
    const { pen } = this;
    const k = pen.unit;
    const x = pen.width * 0.78;
    const y = pen.height * 0.8;
    this.drawHold(x, y);
    pen.text("GIỮ HAI TAY XOÈ NGANG NHAU ĐỂ TẬP LẠI", x, y + 76 * k, 17 * k, { align: "center", weight: 600, spacing: 0.7 * k });
    if (this.hold >= 1 && this.mapper.calibrate()) this.startRace("hands");
  }

          drawHold(x        , y        )       {
    const { pen } = this;
    const k = pen.unit;
    pen.stroke(() => pen.c.arc(x, y, 46 * k, 0, 7), INK.ice, 0.3, 3 * k, 0);
    if (this.hold > 0.01) pen.stroke(() => pen.c.arc(x, y, 46 * k, -Math.PI / 2, -Math.PI / 2 + this.hold * Math.PI * 2), INK.cyan, 1, 5 * k);
    pen.text(`${Math.round(this.hold * 100)}`, x, y + 11 * k, 32 * k, { align: "center", italic: true, weight: 700 });
  }

  /** Màn hình hiệu chỉnh: giữ yên hai bàn tay xoè để đặt tư thế trung tính rồi vào đua. */
          guideHands(dt        )       {
    if (this.tracker.status !== "running") return;
    const { yoke, pen } = this;
    const { left, right } = yoke;
    const ready = handsReady(yoke);
    const before = this.hold;
    this.hold = clamp(this.hold + (ready ? dt / HOLD_TO_START : -dt * 1.6), 0, 1);
    if (ready && Math.floor(this.hold * 8) !== Math.floor(before * 8)) this.sound?.lock(this.hold);
    const text = yoke.hands === 0 ? "Đưa hai bàn tay vào khung hình" : yoke.hands === 1 ? "Đưa thêm một tay nữa" : left.fist || right.fist ? "Xoè cả hai bàn tay" : ready ? "Giữ yên" : "Đưa hai tay ngang nhau, cách xa bằng vai";
    this.screens.hands(text, "Tư thế này sẽ là vị trí bay thẳng. Đang nhận diện ngay trên máy của bạn.", false);
    this.drawHold(pen.width / 2, pen.height * 0.68);
    if (this.hold >= 1 && this.mapper.calibrate()) this.startRace("hands");
  }
}

/** Hai bàn tay xoè, ngang nhau và cách nhau đủ xa để làm vô lăng. */
function handsReady({ hands, left, right }           )          {
  return hands === 2 && !left.fist && !right.fist && Math.abs(left.palm.y - right.palm.y) < 0.14 && right.palm.x - left.palm.x > 0.22;
}
