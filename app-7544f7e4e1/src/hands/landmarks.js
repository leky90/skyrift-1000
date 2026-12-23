// Đổi kết quả của MediaPipe sang dạng RawHand mà phần còn lại của game đang dùng.
// Được gọi trong worker nên không dùng alias "@/...".
                                          

                                 
                                                    
                                                                    
 

const WRIST = 0;
const PALM = [0, 5, 9, 13, 17];
/** Hai bàn tay thật dù chạm nhau vẫn cách nhau hơn mức này, tính theo chiều dài lòng bàn tay. */
const TWIN_DISTANCE = 0.4;

export function toRawHands({ landmarks, handedness }                , aspect        )            {
  const hands = landmarks.map((points, i)          => {
    const { categoryName, score } = handedness[i][0];
    // MediaPipe luôn đoán đủ 21 khớp và không cho độ tin cậy riêng của từng khớp.
    return { side: categoryName === "Left" ? "left" : categoryName === "Right" ? "right" : "unknown", score, p: points.flatMap((p) => [p.x, p.y, 1]) };
  });
  // Đôi khi MediaPipe báo một bàn tay thành hai. Giữ lại một, nếu không game tưởng đã thấy đủ hai tay.
  const kept            = [];
  for (const hand of hands.sort((a, b) => b.score - a.score)) if (!kept.some((other) => apart(hand, other, aspect) < TWIN_DISTANCE)) kept.push(hand);
  return kept;
}

/** Khoảng cách giữa hai lòng bàn tay, chia cho chiều dài lòng bàn tay lớn hơn. */
function apart(a         , b         , aspect        )         {
  const mean = (hand         , axis        )         => PALM.reduce((sum, joint) => sum + hand.p[joint * 3 + axis], 0) / PALM.length;
  const size = (hand         )         => Math.hypot((hand.p[27] - hand.p[WRIST]) * aspect, hand.p[28] - hand.p[WRIST + 1]);
  return Math.hypot((mean(a, 0) - mean(b, 0)) * aspect, mean(a, 1) - mean(b, 1)) / Math.max(size(a), size(b), 0.01);
}
