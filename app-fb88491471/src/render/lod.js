// Chọn mức chi tiết của vật thể theo khoảng cách. Mức 0 đầy đủ nhất, mức 2 đơn giản nhất.

                            

/** Vật thể xa hơn mốc đầu thì dùng mức 1, xa hơn mốc sau thì dùng mức 2, tính bằng mét. */
const LOD_DISTANCE = [110, 330]         ;

                          
           
             
             
 

/** Chia đoạn đường [from, to] quanh vị trí s thành các khúc, mỗi khúc một mức chi tiết. Dùng được cho cả hướng nhìn về phía sau. */
export function lodSpans(s        , from        , to        )            {
  const [near, middle] = LOD_DISTANCE;
  const cuts = [-Infinity, s - middle, s - near, s + near, s + middle, Infinity];
  const levels        = [2, 1, 0, 1, 2];
  return levels
    .map((lod, i) => ({ lod, s0: Math.max(from, cuts[i]), s1: Math.min(to, cuts[i + 1]) }))
    .filter(({ s0, s1 }) => s1 > s0)
    // Vẽ gần trước, xa sau, để GPU bỏ qua được phần bị che.
    .sort((a, b) => a.lod - b.lod);
}

                      
           
                                                                           
               
                
 

/** Bóng mềm hơn hình thật nên chỉ cần mức chi tiết thấp hơn. */
export const NEAR_SHADOW             = { lod: 1, back: 70, ahead: 190 };
export const FAR_SHADOW             = { lod: 2, back: 160, ahead: 820 };

/** Bóng ở xa chỉ dựng lại khi camera đã đi được chừng này mét. */
export const FAR_SHADOW_STEP = 14;
