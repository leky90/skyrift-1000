// Đổi 33 điểm toàn thân của MediaPipe sang 19 khớp mà game đang dùng (xem BODY_JOINTS trong body.ts).
// Được gọi trong worker nên không dùng alias "@/...".
import { BODY_JOINTS,                } from "./body.js";

                            
            
            
                     
 

/** Khớp nào không có sẵn thì lấy điểm giữa của hai điểm. */
const SOURCE                                                                   = {
  nose: [0], leftEye: [2], rightEye: [5], leftEar: [7], rightEar: [8], neck: [11, 12],
  leftShoulder: [11], rightShoulder: [12], leftElbow: [13], rightElbow: [14], leftWrist: [15], rightWrist: [16],
  root: [23, 24], leftHip: [23], rightHip: [24], leftKnee: [25], rightKnee: [26], leftAnkle: [27], rightAnkle: [28],
};

export function toBody(points                      )           {
  return BODY_JOINTS.flatMap((name) => {
    const [a, b = a] = SOURCE[name];
    const x = (points[a].x + points[b].x) / 2;
    const y = (points[a].y + points[b].y) / 2;
    // MediaPipe vẫn đoán cả những khớp nằm ngoài khung hình. Game chỉ vẽ khớp mà camera thật sự thấy.
    const inside = x >= 0 && x <= 1 && y >= 0 && y <= 1;
    return [x, y, inside ? Math.min(points[a].visibility, points[b].visibility) : 0];
  });
}
