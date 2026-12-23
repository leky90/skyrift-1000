// Người chơi trong hình camera: nhận khớp toàn thân và hình đã thay nền, vẽ hình đó lên ô camera.
// Phần này chỉ để hiển thị. Việc lái dùng bộ nhận diện tay riêng nên không bị ảnh hưởng.
                                                      
import { BODY_JOINTS, bodyCoverage,                readBody } from "@/camera/body.js";
                                                
import {                                    WANT_BODY, WANT_MASK } from "@/camera/person-job.js";
import { loadPhoto } from "@/camera/photo.js";
                                             
import { WEB_HANDS } from "@/game/platform.js";
import { OneEuro } from "@/hands/gestures.js";
                                                              
import { t } from "@/i18n/words.js";

                                
                     
             
                    
                                                                
                   
 

/** Hình gốc đang hiện (off), đang chờ hình đã xử lý (waiting), hoặc hình đã xử lý đang hiện (on). */
                                                     

const FRAME_WIDTH = 480;
/** Tối đa khoảng 30 khung hình mỗi giây. */
const MIN_GAP_MS = 30;
/** Khi nhận diện tay mất lâu hơn mức này thì máy đang bận, nên giãn việc tách nền ra để nhường cho tay. */
const SLOW_HANDS_MS = 38;
const YIELD_GAP_MS = 90;
const MAX_FAILURES = 20;
const WARMUP_LIMIT_MS = 60_000;

export class PersonView {
  /** Các khớp toàn thân đã lật gương và làm mượt, null khi không thấy ai. */
  body                 = null;
  coverage           = "none";
  state                = "off";
  rate = 0;
  visionMs = 0;
  onState             = () => {};
  /** Lời báo trong ô camera, viết thành hàm để đổi theo ngôn ngữ. */
          say               = () => "";
                   video                  ;
                   screen                             ;
          options                = { backdrop: "none", suit: "off", skeleton: false, visible: false };
          cameraOn = false;
          worker                = null;
          run = 0;
          ready = false;
          busy = false;
          failures = 0;
          lastCapture = 0;
          lastResult = 0;
          filters            = [];

  constructor(video                  , canvas                   ) {
    this.video = video;
    this.screen = canvas.getContext("bitmaprenderer") ;
  }

  get message()         {
    return this.say();
  }

  get active()          {
    return this.worker !== null;
  }

  configure(options               )       {
    // Vừa đóng kính mũ hoặc vừa chọn che nền thì phải bỏ ngay hình cũ còn thấy mặt, thấy phòng thật.
    const before = this.options;
    if ((options.suit === "closed" && before.suit !== "closed") || (options.backdrop !== "none" && before.backdrop === "none")) this.cover();
    this.options = { ...options };
    this.refresh();
  }

  /** Báo cho phần này biết camera vừa bật hay vừa tắt. */
  attach(cameraOn         )       {
    if (cameraOn === this.cameraOn) return;
    this.cameraOn = cameraOn;
    this.refresh();
  }

  async reloadPhoto()                {
    const { worker } = this;
    const photo = await loadPhoto();
    if (worker && worker === this.worker) worker.postMessage({ kind: "photo", photo }                    , photo ? [photo] : []);
    else photo?.close();
  }

  /** Hình camera phải qua xử lý trước khi hiện, vì cần che nền hoặc mặc đồ phi công. */
          get altered()          {
    return this.options.backdrop !== "none" || this.options.suit !== "off";
  }

          get want()         {
    return (this.altered ? WANT_MASK : 0) | (this.options.skeleton || this.options.suit !== "off" ? WANT_BODY : 0);
  }

          cover()       {
    this.screen.transferFromImageBitmap(null);
    if (this.state === "on") this.set("waiting");
  }

          refresh()       {
    const needed = this.cameraOn && this.options.visible && this.want !== 0;
    if (needed && !this.worker) void this.start();
    if (!needed && this.worker) this.stop();
    if (!this.options.skeleton) this.forget();
    // Vừa chọn che nền thì phải che ngay, không đợi tới khung hình đã tách nền đầu tiên.
    if (!this.altered) this.set("off");
    else if (this.state === "off") this.set("waiting", needed ? () => t().camera.separating : undefined);
  }

          async start()                {
    const run = ++this.run;
    const worker = WEB_HANDS ? new Worker(new URL("./person-web-worker.js", import.meta.url), { type: "module" }) : new Worker(new URL("./person-worker.js", import.meta.url), { type: "module" });
    this.worker = worker;
    worker.onmessage = (event                            ) => this.receive(event.data);
    worker.onerror = () => this.fail(() => t().camera.restartCamera);
    this.busy = false;
    this.ready = false;
    this.failures = 0;
    this.lastResult = 0;
    void this.reloadPhoto();
    // Trên web, luồng này tự nạp MediaPipe rồi báo lại trong receive().
    if (WEB_HANDS) return worker.postMessage({ kind: "start", base: WEB_HANDS.base }                    );
    try {
      await this.waitForDetector(run);
      if (run === this.run) this.ready = true;
    } catch (error) {
      console.info("Bộ tách nền không khởi động được:", error);
      if (run === this.run) this.fail(() => t().camera.restartCamera);
    }
  }

          stop()       {
    this.run += 1;
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    this.rate = 0;
    this.forget();
    this.cover();
  }

          forget()       {
    this.body = null;
    this.coverage = "none";
    this.filters = [];
  }

          async waitForDetector(run        )                {
    const until = performance.now() + WARMUP_LIMIT_MS;
    while (performance.now() < until && run === this.run) {
      const { state, reason } = (await (await fetch("/api/person/status")).json())                  ;
      if (state === "ready") return;
      if (state === "unavailable") throw new Error(reason);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    if (run === this.run) throw new Error("Bộ tách nền khởi động quá lâu.");
  }

  /**
   * Xử lý khung hình hiện tại. Được gọi ngay sau khi nhận diện tay xong, để hai bộ nhận diện
   * không tranh nhau máy và độ trễ khi lái không tăng.
   */
  async capture(hands                     , handsMs        )                {
    const now = performance.now();
    const { worker, video } = this;
    if (!this.ready || this.busy || !worker || video.videoWidth === 0 || now - this.lastCapture < (handsMs > SLOW_HANDS_MS ? YIELD_GAP_MS : MIN_GAP_MS)) return;
    this.busy = true;
    this.lastCapture = now;
    try {
      const height = Math.round((FRAME_WIDTH * video.videoHeight) / video.videoWidth);
      const bitmap = await createImageBitmap(video, { resizeWidth: FRAME_WIDTH, resizeHeight: height, resizeQuality: "low" });
      const look       = { backdrop: this.options.backdrop, suit: this.options.suit };
      worker.postMessage({ kind: "frame", bitmap, look, want: this.want, hands }                    , [bitmap]);
    } catch {
      this.busy = false;
    }
  }

          receive(result              )       {
    if ("kind" in result) {
      if (result.kind === "ready") this.ready = true;
      else {
        console.info(`Bộ tách nền không khởi động được: ${result.error}`);
        this.fail(() => t().camera.checkNetwork);
      }
      return;
    }
    this.busy = false;
    if ("error" in result) {
      this.failures += 1;
      if (this.failures > MAX_FAILURES) {
        console.info(`Bộ tách nền ngừng phản hồi: ${result.error}`);
        this.fail(() => t().camera.restartCamera);
      }
      return;
    }
    this.failures = 0;
    const now = performance.now();
    const gap = this.lastResult > 0 ? now - this.lastResult : 1000 / 30;
    this.rate += (1000 / Math.max(gap, 1) - this.rate) * 0.1;
    this.lastResult = now;
    this.visionMs = result.visionMs;
    this.follow(this.options.skeleton ? readBody(result.body) : null, Math.min(gap / 1000, 0.2));
    if (!result.picture) return;
    // Khung hình xử lý theo lựa chọn cũ có thể còn thấy mặt hoặc thấy phòng thật, nên bỏ đi.
    const { backdrop, suit } = this.options;
    if (!this.altered || (suit === "closed" && result.look.suit !== "closed") || (backdrop !== "none" && result.look.backdrop === "none")) return result.picture.close();
    this.screen.canvas.width = result.picture.width;
    this.screen.canvas.height = result.picture.height;
    this.screen.transferFromImageBitmap(result.picture);
    this.set("on");
  }

  /** Làm mượt từng khớp. Khớp bị khuất thì bỏ bộ lọc, để khi hiện lại nó không trượt từ chỗ cũ sang. */
          follow(body                , dt        )       {
    if (!body) return this.forget();
    if (this.filters.length === 0) this.filters = Array.from({ length: BODY_JOINTS.length * 2 }, () => new OneEuro(1.8, 7));
    this.body = body.map((p, i) => {
      if (p.confidence === 0) {
        this.filters[i * 2].reset();
        this.filters[i * 2 + 1].reset();
        return p;
      }
      return { x: this.filters[i * 2].push(p.x, dt), y: this.filters[i * 2 + 1].push(p.y, dt), confidence: p.confidence };
    });
    this.coverage = bodyCoverage(this.body);
  }

  /** Lỗi thì vẫn che nền thật, chỉ báo cho người chơi biết. */
          fail(advice              )       {
    this.stop();
    if (this.altered) this.set("waiting", () => t().camera.separationFailed(advice()));
  }

          set(state               , say               = () => "")       {
    if (state === this.state && say() === this.message) return;
    this.state = state;
    this.say = say;
    this.onState();
  }
}
