// Khung xương toàn thân do Vision trả về. Thứ tự khớp giống bodyJoints trong native/VisionTracker.swift.
                                              

export const BODY_JOINTS = [
  "nose", "leftEye", "rightEye", "leftEar", "rightEar", "neck",
  "leftShoulder", "rightShoulder", "leftElbow", "rightElbow", "leftWrist", "rightWrist",
  "root", "leftHip", "rightHip", "leftKnee", "rightKnee", "leftAnkle", "rightAnkle",
]         ;

                                                     

export const BODY_BONES                                                 = [
  ["nose", "leftEye"], ["leftEye", "leftEar"], ["nose", "rightEye"], ["rightEye", "rightEar"], ["nose", "neck"],
  ["neck", "leftShoulder"], ["leftShoulder", "leftElbow"], ["leftElbow", "leftWrist"],
  ["neck", "rightShoulder"], ["rightShoulder", "rightElbow"], ["rightElbow", "rightWrist"],
  ["neck", "root"], ["root", "leftHip"], ["leftHip", "leftKnee"], ["leftKnee", "leftAnkle"],
  ["root", "rightHip"], ["rightHip", "rightKnee"], ["rightKnee", "rightAnkle"],
];

/** Khớp có độ tin cậy thấp hơn mức này coi như camera không thấy. */
export const BODY_CONFIDENCE = 0.2;

                                                 

/** Đổi mảng số thành các khớp đã lật gương. Trả về null khi không có người hoặc dữ liệu thiếu. */
export function readBody(raw                          )                 {
  if (!raw || raw.length !== BODY_JOINTS.length * 3) return null;
  return BODY_JOINTS.map((_, i) => ({ x: 1 - raw[i * 3], y: raw[i * 3 + 1], confidence: raw[i * 3 + 2] }));
}

export function bodyCoverage(body                         )           {
  if (!body) return "none";
  const seen = (...names             )          => names.some((name) => body[BODY_JOINTS.indexOf(name)].confidence > BODY_CONFIDENCE);
  if (!seen("leftShoulder", "rightShoulder")) return "none";
  return seen("leftKnee", "rightKnee") && seen("leftAnkle", "rightAnkle") ? "full" : "upper";
}

const COVERAGE_TEXT                           = { full: "Thấy toàn thân", upper: "Thấy nửa người trên", none: "Chưa thấy rõ thân người" };

export const coverageText = (coverage          )         => COVERAGE_TEXT[coverage];
