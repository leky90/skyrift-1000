// Những gì game đang nhận ra ở từng bàn tay, viết theo cách người chơi hiểu được: xoè, nắm, cao, thấp.
                                                   
import { FULL_STEER_ANGLE,                 knifeAngle, steerAngle,                } from "@/hands/gestures.js";

/** Người chơi lái bằng tay trước camera hay bằng bàn phím. */
                                         
                                            
/** Độ cao so với tay kia: 0 là ngang nhau, 1 là cao hơn, 2 là cao hẳn như lúc xoay 90°. Số âm là thấp hơn. */
                                        

                              
                
             
               
 

                          
                    
                     
                                                                                
                  
                                                                               
                   
                    
                
                
 

/** Lệnh lái từ mức này trở lên mới tính là đang nghiêng. */
export const TILT_STEER = 0.3;
/** Tay khép quá mức này nhưng chưa thành nắm thì gọi là nửa nắm. */
const HALF_OPENNESS = 0.7;
const DEGREES = 180 / Math.PI;

/** Độ cao của tay trái; tay phải luôn ngược lại. */
function leftRaise(steer        , knife        )        {
  if (knife !== 0) return knife > 0 ? 2 : -2;
  if (Math.abs(steer) < TILT_STEER) return 0;
  return steer > 0 ? 1 : -1;
}

const opposite = (raise       )        => (raise === 0 ? 0 : (-raise         ));

export function readYoke(yoke           , sensitivity        )          {
  const raise = leftRaise(yoke.steer, yoke.knife);
  const read = (hand           , height       )              => ({ seen: hand.present, grip: hand.fist ? "fist" : hand.openness < HALF_OPENNESS ? "half" : "open", raise: height });
  return {
    left: read(yoke.left, raise), right: read(yoke.right, opposite(raise)),
    degrees: yoke.angle * DEGREES, tiltNeed: steerAngle(TILT_STEER, sensitivity) * DEGREES, knifeNeed: knifeAngle(sensitivity) * DEGREES,
    steer: yoke.steer, knife: yoke.knife,
  };
}

/** Bàn phím được quy về hai bàn tay tương ứng, để dùng chung một cách hướng dẫn và chấm. */
export function readKeys(control                                                              )          {
  const { steer, knife, airbrake, boost } = control;
  const raise = leftRaise(steer, knife);
  const grip = (side        )       => (boost || airbrake * side > 0.5 ? "fist" : "open");
  return {
    left: { seen: true, grip: grip(-1), raise }, right: { seen: true, grip: grip(1), raise: opposite(raise) },
    degrees: knife !== 0 ? knife * 90 : steer * FULL_STEER_ANGLE * DEGREES,
    tiltNeed: steerAngle(TILT_STEER, 1) * DEGREES, knifeNeed: knifeAngle(1) * DEGREES, steer, knife,
  };
}
