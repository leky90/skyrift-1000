// Kiểu dữ liệu chung cho phần theo dõi tay. Thứ tự 21 khớp giống trong native/VisionTracker.swift.

                        
            
            
                     
 

/** Một bàn tay do Vision trả về; toạ độ 0..1 theo khung hình gốc, chưa lật gương. */
                          
                                     
                
              
 

                               
                   
                                                                          
                   
                      
               
 

/** Trạng thái bộ nhận diện của máy chủ trên máy Mac, xem server/vision-process.ts. reason chỉ có khi state là "unavailable". */
                                 
                                                                   
                                                        
 

export const JOINT = {
  wrist: 0,
  thumbBase: 1, thumbTip: 4,
  indexBase: 5, indexTip: 8,
  middleBase: 9, middleTip: 12,
  ringBase: 13, ringTip: 16,
  littleBase: 17, littleTip: 20,
}         ;

/** Các đoạn xương để vẽ khung bàn tay. */
export const BONES                                           = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];
