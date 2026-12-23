// Quản lý camera và bộ nhận diện tay. Bản trên máy Mac gửi hình cho tiến trình trên cùng máy,
// còn bản trên web nhận diện ngay trong trình duyệt. Hình camera không bao giờ rời khỏi máy của người chơi.
import { WEB_HANDS } from "@/game/platform.js";
                                                                     
                                                                        
import { t } from "@/i18n/words.js";

                                                                                     

const FRAME_WIDTH = 480;
const WARMUP_LIMIT_MS = 60_000;

export class HandTracker {
  status                = "off";
  latest                      = null;
  /** Số khung hình đã nhận diện trong mỗi giây. */
  rate = 0;
  aspect = 4 / 3;
           video                  ;
  onStatus             = () => {};
  /** Gọi sau mỗi lần nhận diện tay xong, là lúc máy rảnh cho các việc kém gấp hơn. */
  onIdle             = () => {};
  /** Lời giải thích trạng thái, viết thành hàm để đổi ngôn ngữ lúc nào thì lời cũng đổi theo. */
          say               = () => "";
          stream                     = null;
          worker                = null;
  /** Bộ nhận diện của bản web. Giữ lại sau khi tắt camera để lần sau bật lên là dùng được ngay. */
          detector                         = null;
          busy = false;
  /** Có khung hình mới tới trong lúc đang bận, nên xong việc là xử lý ngay thay vì chờ khung hình kế tiếp. */
          waiting = false;
          failures = 0;
          run = 0;

  constructor(video                  ) {
    this.video = video;
    video.muted = true;
    video.playsInline = true;
  }

  get message()         {
    return this.say();
  }

  async start()                   {
    if (this.status === "running") return true;
    this.stop();
    const run = ++this.run;
    this.set("preparing", () => t().camera.preparing);
    try {
      // Bản web tải bộ nhận diện trong lúc chờ người chơi cho phép dùng camera.
      const loading = WEB_HANDS ? this.loadDetector(WEB_HANDS) : null;
      loading?.catch(() => {});
      if (!loading) await this.waitForDetector(run);
      if (run !== this.run) return false;
      this.set("permission", () => t().camera.permission);
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 60 }, facingMode: "user" } });
      if (run !== this.run) {
        stream.getTracks().forEach((t) => t.stop());
        return false;
      }
      this.stream = stream;
      stream.getVideoTracks()[0].addEventListener("ended", () => this.fail(() => t().camera.unplugged));
      this.video.srcObject = stream;
      await this.video.play();
      this.aspect = this.video.videoWidth / this.video.videoHeight || 4 / 3;
      if (loading) {
        this.set("preparing", () => t().camera.preparing);
        const worker = await loading;
        if (run !== this.run) return false;
        this.worker = worker;
      } else this.worker = new Worker(new URL("./tracker-worker.js", import.meta.url), { type: "module" });
      this.worker.onmessage = (event) => this.receive(event.data);
      this.worker.onerror = () => this.fail(() => t().camera.stalled);
      this.failures = 0;
      this.busy = false;
      this.set("running");
      this.pump(run);
      return true;
    } catch (error) {
      if (run === this.run) this.fail(describe(error));
      return false;
    }
  }

  stop()       {
    this.run += 1;
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    this.video.srcObject = null;
    if (!this.detector) this.worker?.terminate();
    this.worker = null;
    this.latest = null;
    this.rate = 0;
    if (this.status !== "off") this.set("off");
  }

  /** Tải MediaPipe vào một luồng riêng. Lần tải nào hỏng thì lần bật camera sau sẽ tải lại. */
          loadDetector(source                                 )                  {
    this.detector ??= new Promise        ((resolve, reject) => {
      const worker = new Worker(new URL("./web-worker.js", import.meta.url), { type: "module" });
      const broken = (reason        )       => {
        console.info(`Bộ nhận diện tay không khởi động được: ${reason}`);
        worker.terminate();
        this.detector = null;
        reject(new TrackerError(() => t().camera.downloadFailed));
      };
      worker.onerror = (event) => broken(event.message);
      worker.onmessage = (event                             ) => {
        const { data } = event;
        if (!("kind" in data)) return;
        if (data.kind === "ready") resolve(worker);
        else if (data.kind === "broken") broken(data.error);
        else if (this.status === "preparing") this.set("preparing", () => t().camera.downloading(data.done));
      };
      worker.postMessage({ kind: "start", ...source }                      );
    });
    return this.detector;
  }

          async waitForDetector(run        )                {
    const until = performance.now() + WARMUP_LIMIT_MS;
    while (performance.now() < until && run === this.run) {
      const response = await fetch("/api/hand/status");
      const { state, reason } = (await response.json())                  ;
      if (state === "ready") return;
      if (state === "unavailable") throw new TrackerError(() => t().camera.serverFailed[reason]);
      this.set("preparing", () => (state === "building" ? t().camera.building : t().camera.preparing));
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (run === this.run) throw new TrackerError(() => t().camera.tooSlow);
  }

  /** Mỗi lúc chỉ xử lý một khung hình, và luôn lấy khung hình mới nhất để không dồn độ trễ. */
          pump(run        )       {
    const next = ()       => {
      if (run !== this.run) return;
      this.video.requestVideoFrameCallback(() => {
        if (run !== this.run) return;
        void this.capture();
        next();
      });
    };
    next();
  }

          async capture()                {
    this.waiting = this.busy;
    if (this.busy || !this.worker || this.video.videoWidth === 0) return;
    this.busy = true;
    try {
      const height = Math.round(FRAME_WIDTH / this.aspect);
      const bitmap = await createImageBitmap(this.video, { resizeWidth: FRAME_WIDTH, resizeHeight: height, resizeQuality: "low" });
      // Camera có thể vừa bị tắt trong lúc chụp khung hình này.
      if (this.worker) this.worker.postMessage({ kind: "frame", bitmap }                      , [bitmap]);
      else bitmap.close();
    } catch {
      this.busy = false;
    }
  }

          receive(data                                                                                             )       {
    if (!this.worker) return;
    this.busy = false;
    if (this.waiting) void this.capture();
    if ("error" in data) {
      this.failures += 1;
      if (this.failures > 20) {
        console.info(`Bộ nhận diện tay ngừng phản hồi: ${data.error}`);
        this.fail(() => t().camera.stalled);
      } else this.onIdle();
      return;
    }
    this.failures = 0;
    const time = performance.now();
    if (this.latest) this.rate += (1000 / Math.max(time - this.latest.time, 1) - this.rate) * 0.1;
    this.latest = { ...data, time };
    this.onIdle();
  }

          fail(say              )       {
    this.stop();
    this.set("error", say);
  }

          set(status               , say               = () => "")       {
    this.status = status;
    this.say = say;
    this.onStatus();
  }
}

/** Lỗi đã biết nguyên nhân, mang theo lời giải thích cho người chơi. */
class TrackerError extends Error {
           say              ;

  constructor(say              ) {
    super(say());
    this.say = say;
  }
}

function describe(error         )               {
  if (error instanceof TrackerError) return error.say;
  const name = error instanceof DOMException ? error.name : "";
  if (name === "NotAllowedError") return () => t().camera.denied;
  if (name === "NotFoundError") return () => t().camera.missing;
  if (name === "NotReadableError") return () => t().camera.busy;
  console.info("Không bật được camera:", error);
  return () => t().camera.failed;
}
