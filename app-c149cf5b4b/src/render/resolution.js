// Tự chỉnh độ phân giải dựng hình theo sức máy và theo tần số quét của màn hình.
//
// Trên màn hình thường, game nhắm 60 FPS. Trên màn hình quét nhanh, game nhắm 120 FPS nhưng chỉ được hạ độ nét
// một chút. Nếu hạ vậy vẫn không đủ thì trở về nét đầy đủ ở 60 FPS, vì hình mờ mà vẫn giật thì tệ hơn cả hai.

const STEP = 0.13;
/** Phải chạy êm chừng này giây thì mới thử tăng lại. */
const FIRST_WAIT = 8;
const LONGEST_WAIT = 90;
/** Khung hình ngắn hơn mức này chỉ có thể đến từ màn hình quét nhanh hơn 60 Hz nhiều. */
const QUICK_FRAME = 0.0105;
/** Không thấy khung hình nhanh nào trong chừng này giây nghĩa là cửa sổ đã sang màn hình 60 Hz. */
const QUICK_LOST = 0.7;
/** Không giữ được 120 FPS thì nghỉ chừng này giây rồi mới thử lại, mỗi lần hỏng lại chờ gấp đôi. */
const FIRST_REST = 30;
/** Dựng ở độ nét đầy đủ kèm khử răng cưa tốn gấp chừng này lần mức thấp nhất khi nhắm 120 FPS (đo ở chặng rừng). */
const FULL_COST = 1.6;
const LONGEST_REST = 300;

                
                
                                                                   
               
                 
                                                                                                   
                    
 

const STEADY       = { fps: 60, late: 1 / 47, lowest: 0.5, forgiving: 0.6 };
const SWIFT       = { fps: 120, late: QUICK_FRAME, lowest: 0.74, forgiving: 0.17 };

export class ResolutionGovernor {
  scale = 1;
          aim = STEADY;
  /** Mức tích luỹ của các khung hình trễ. Số âm là khoảng nghỉ sau khi vừa đổi độ phân giải. */
          slow = 0;
          smooth = 0;
          wait = FIRST_WAIT;
          sinceRaise = Infinity;
          clock = 0;
  /** Tỉ lệ khung hình nhanh trong khoảng một giây gần nhất. */
          quickShare = 0;
          sinceQuick = 0;
  /** Thời gian trung bình của một khung hình trong 60 khung hình gần nhất. */
          pace = 1 / 60;
          swiftAgainAt = 0;
          rest = FIRST_REST;

  /** Số khung hình mỗi giây mà game đang nhắm tới. */
  get goal()         {
    return this.aim.fps;
  }

  /** Báo thời gian của khung hình vừa xong, tính bằng giây. */
  sample(elapsed        )       {
    // Trang vừa bị treo hoặc vừa quay lại từ thẻ khác, không phải do máy yếu.
    if (elapsed > 0.25) return;
    this.clock += elapsed;
    this.sinceRaise += elapsed;
    this.pace += (elapsed - this.pace) / 60;
    this.watchDisplay(elapsed);

    const late = elapsed > this.aim.late;
    // Tính theo thời gian chứ không theo số khung hình, nên màn hình nào cũng phản ứng nhanh như nhau.
    const weight = elapsed * 60;
    this.slow += late ? weight : -this.aim.forgiving * weight;
    if (this.slow < 0) this.slow = Math.min(0, this.slow + 0.3 * weight);
    this.smooth = late ? Math.max(0, this.smooth - 1) : this.smooth + elapsed;
    if (this.slow > 70) {
      if (this.scale > this.aim.lowest + 0.001) {
        // Vừa tăng xong đã chậm lại, nên lần sau chờ lâu hơn để hình không chập chờn.
        if (this.sinceRaise < 12) this.wait = Math.min(LONGEST_WAIT, this.wait * 2.5);
        this.change(this.scale - STEP);
      } else if (this.aim === SWIFT) {
        this.swiftAgainAt = this.clock + this.rest;
        this.rest = Math.min(LONGEST_REST, this.rest * 2);
        // Máy bận tới mức này thì độ nét đầy đủ còn giật hơn, nên giữ nguyên rồi để nó tự tăng dần.
        this.settle(this.pace * FULL_COST < STEADY.late ? 1 : this.scale);
      }
    } else if (this.smooth > this.wait && this.scale < 1) {
      this.change(this.scale + STEP);
      this.sinceRaise = 0;
    }
  }

  reset()       {
    this.settle();
    this.slow = -90;
    this.wait = FIRST_WAIT;
    this.rest = FIRST_REST;
    this.swiftAgainAt = 0;
    this.sinceRaise = Infinity;
  }

  /** Nhận ra màn hình quét nhanh qua chính nhịp khung hình, vì trình duyệt không cho hỏi thẳng tần số quét. */
          watchDisplay(elapsed        )       {
    const quick = elapsed < QUICK_FRAME;
    this.quickShare += ((quick ? 1 : 0) - this.quickShare) / 60;
    this.sinceQuick = quick ? 0 : this.sinceQuick + elapsed;
    if (this.aim === SWIFT) {
      if (this.sinceQuick > QUICK_LOST) this.settle();
    } else if (this.quickShare > 0.25 && this.clock >= this.swiftAgainAt && this.scale >= SWIFT.lowest - 0.001) {
      this.aim = SWIFT;
      this.slow = 0;
      this.smooth = 0;
    }
  }

  /** Trở về nhắm 60 FPS, thường là ở độ nét đầy đủ. */
          settle(scale = 1)       {
    this.aim = STEADY;
    this.quickShare = 0;
    this.change(scale);
  }

          change(scale        )       {
    this.scale = Math.min(1, Math.max(this.aim.lowest, scale));
    this.slow = -60;
    this.smooth = 0;
  }
}
