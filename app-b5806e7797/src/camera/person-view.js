// Người chơi trong hình camera: nhận khớp toàn thân và hình đã thay nền, vẽ hình đó lên ô camera.
// Phần này chỉ để hiển thị. Việc lái dùng bộ nhận diện tay riêng nên không bị ảnh hưởng.
                                                      
import { BODY_JOINTS, bodyCoverage,                readBody } from "@/camera/body.js";
                                                                         
import { loadPhoto } from "@/camera/photo.js";
import { OneEuro } from "@/hands/gestures.js";
                                              

                                
                     
                    
                                                                
                   
 

/** Nền thật đang hiện (off), đang chờ hình đã tách nền (waiting), hoặc đã thay xong (on). */
                                                     

// Giống hai cờ WANT_MASK và WANT_BODY trong person-worker.ts.
const WANT_MASK = 1;
const WANT_BODY = 2;
const FRAME_WIDTH = 480;
/** Tối đa khoảng 30 khung hình mỗi giây, để nhường máy cho việc nhận diện tay. */
const MIN_GAP_MS = 30;
const MAX_FAILURES = 20;
const WARMUP_LIMIT_MS = 60_000;

export class PersonView {
  /** Các khớp toàn thân đã lật gương và làm mượt, null khi không thấy ai. */
  body                 = null;
  coverage           = "none";
  state                = "off";
  message = "";
  rate = 0;
  visionMs = 0;
  onState             = () => {};
                   video                  ;
                   screen                             ;
          options                = { backdrop: "none", skeleton: false, visible: false };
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

  get active()          {
    return this.worker !== null;
  }

  configure(options               )       {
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

          get want()         {
    return (this.options.backdrop === "none" ? 0 : WANT_MASK) | (this.options.skeleton ? WANT_BODY : 0);
  }

          refresh()       {
    const needed = this.cameraOn && this.options.visible && this.want !== 0;
    if (needed && !this.worker) void this.start();
    if (!needed && this.worker) this.stop();
    if (!this.options.skeleton) this.forget();
    // Vừa chọn che nền thì phải che ngay, không đợi tới khung hình đã tách nền đầu tiên.
    if (this.options.backdrop === "none") this.set("off", "");
    else if (this.state === "off") this.set("waiting", needed ? "Đang tách nền" : "");
  }

          async start()                {
    const run = ++this.run;
    this.worker = new Worker(new URL("./person-worker.js", import.meta.url), { type: "module" });
    this.worker.onmessage = (event                            ) => this.receive(event.data);
    this.worker.onerror = () => this.fail("Luồng tách nền gặp lỗi.");
    this.busy = false;
    this.ready = false;
    this.failures = 0;
    this.lastResult = 0;
    void this.reloadPhoto();
    try {
      await this.waitForDetector(run);
      if (run === this.run) this.ready = true;
    } catch (error) {
      if (run === this.run) this.fail(error instanceof Error ? error.message : "Không khởi động được bộ tách nền.");
    }
  }

          stop()       {
    this.run += 1;
    this.worker?.terminate();
    this.worker = null;
    this.ready = false;
    this.rate = 0;
    this.forget();
    this.screen.transferFromImageBitmap(null);
    if (this.state === "on") this.set("waiting", "");
  }

          forget()       {
    this.body = null;
    this.coverage = "none";
    this.filters = [];
  }

          async waitForDetector(run        )                {
    const until = performance.now() + WARMUP_LIMIT_MS;
    while (performance.now() < until && run === this.run) {
      const { state, detail } = (await (await fetch("/api/person/status")).json())                                     ;
      if (state === "ready") return;
      if (state === "unavailable") throw new Error(detail);
      await new Promise((resolve) => setTimeout(resolve, 200));
    }
    if (run === this.run) throw new Error("Bộ tách nền khởi động quá lâu.");
  }

  /**
   * Xử lý khung hình hiện tại. Được gọi ngay sau khi nhận diện tay xong, để hai bộ nhận diện
   * không tranh nhau máy và độ trễ khi lái không tăng.
   */
  async capture()                {
    const now = performance.now();
    const { worker, video } = this;
    if (!this.ready || this.busy || !worker || video.videoWidth === 0 || now - this.lastCapture < MIN_GAP_MS) return;
    this.busy = true;
    this.lastCapture = now;
    try {
      const height = Math.round((FRAME_WIDTH * video.videoHeight) / video.videoWidth);
      const bitmap = await createImageBitmap(video, { resizeWidth: FRAME_WIDTH, resizeHeight: height, resizeQuality: "low" });
      worker.postMessage({ kind: "frame", bitmap, backdrop: this.options.backdrop, want: this.want }                    , [bitmap]);
    } catch {
      this.busy = false;
    }
  }

          receive(result              )       {
    this.busy = false;
    if ("error" in result) {
      this.failures += 1;
      if (this.failures > MAX_FAILURES) this.fail(result.error);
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
    if (this.options.backdrop === "none") return result.picture.close();
    this.screen.canvas.width = result.picture.width;
    this.screen.canvas.height = result.picture.height;
    this.screen.transferFromImageBitmap(result.picture);
    this.set("on", "");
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
          fail(message        )       {
    this.stop();
    if (this.options.backdrop !== "none") this.set("waiting", `Không tách được nền. ${message}`);
  }

          set(state               , message        )       {
    if (state === this.state && message === this.message) return;
    this.state = state;
    this.message = message;
    this.onState();
  }
}
