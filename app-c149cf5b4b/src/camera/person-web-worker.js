// Bản trên web: tách người khỏi nền và tìm khớp toàn thân bằng MediaPipe, rồi ghép người vào nền mới.
// Chạy ở một luồng khác với luồng nhận diện tay để không làm chậm việc lái.
// File này không dùng alias "@/..." vì import map không có hiệu lực trong worker.
import { openMediaPipe } from "../hands/mediapipe.js";
import { Composer } from "./compose.js";
import {                                                                       WANT_BODY, WANT_MASK } from "./person-job.js";
import {                 toBody } from "./pose.js";

                
                
                 
                                
 
                     
                                                                                                                    
 
                          
                                                                                      
 

const scope = self                                         ;
const composer = new Composer();
const describe = (error         )         => (error instanceof Error ? error.message : String(error));
let segmenter                   = null;
let pose                        = null;

async function start(base        )                {
  const mediapipe = await openMediaPipe(base, ["selfie_segmenter.tflite", "pose_landmarker_lite.task"]);
  segmenter = await mediapipe.create           ("ImageSegmenter", 0, { outputConfidenceMasks: true, outputCategoryMask: false });
  pose = await mediapipe.create                ("PoseLandmarker", 1, { numPoses: 1 });
  mediapipe.release();
}

function process({ bitmap, look, want, hands }             )             {
  const started = performance.now();
  const points = want & WANT_BODY ? pose .detectForVideo(bitmap, started).landmarks[0] : undefined;
  const body = points ? toBody(points) : null;
  let mask                                                             = null;
  // Mặt nạ chỉ còn hiệu lực trong lúc hàm này chạy, nên phải chép ra.
  if (want & WANT_MASK) segmenter .segmentForVideo(bitmap, started, ({ confidenceMasks: [first] = [] }) => (mask = first ? { data: first.getAsUint8Array().slice(), width: first.width, height: first.height } : null));
  const visionMs = performance.now() - started;
  let picture                     = null;
  if (want & WANT_MASK) {
    const { data, width, height } = mask ?? { data: new Uint8Array(0), width: 0, height: 0 };
    if (data.length === 0 || data.length !== width * height) throw new Error("Bộ tách nền không trả về mặt nạ.");
    picture = composer.compose(bitmap, { mask: data, maskWidth: width, maskHeight: height, body, hands }, look);
  }
  return { picture, look, body, visionMs, roundTripMs: performance.now() - started };
}

scope.onmessage = async ({ data: job }                         ) => {
  const reply = (message              , transfer                 = [])       => scope.postMessage(message, transfer);
  if (job.kind === "photo") composer.setPhoto(job.photo);
  else if (job.kind === "start") start(job.base).then(() => reply({ kind: "ready" }), (error) => reply({ kind: "broken", error: describe(error) }));
  else {
    try {
      const result = process(job);
      reply(result, result.picture ? [result.picture] : []);
    } catch (error) {
      reply({ error: describe(error) });
    } finally {
      job.bitmap.close();
    }
  }
};
