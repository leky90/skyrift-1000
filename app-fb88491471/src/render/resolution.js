// Tự hạ độ phân giải dựng hình khi máy không theo kịp, và tăng lại khi máy hết bận.

const SLOW_FRAME = 1 / 47;
const STEP = 0.13;
const LOWEST = 0.5;
/** Phải chạy êm chừng này giây thì mới thử tăng lại. */
const FIRST_WAIT = 8;
const LONGEST_WAIT = 90;

export class ResolutionGovernor {
  scale = 1;
  /** Mức tích luỹ của các khung hình chậm. Số âm là khoảng nghỉ sau khi vừa đổi độ phân giải. */
          slow = 0;
          smooth = 0;
          wait = FIRST_WAIT;
          sinceRaise = Infinity;

  /** Báo thời gian của khung hình vừa xong, tính bằng giây. */
  sample(elapsed        )       {
    // Trang vừa bị treo hoặc vừa quay lại từ thẻ khác, không phải do máy yếu.
    if (elapsed > 0.25) return;
    this.sinceRaise += elapsed;
    const late = elapsed > SLOW_FRAME;
    this.slow += late ? 1 : -0.6;
    if (this.slow < 0) this.slow = Math.min(0, this.slow + 0.3);
    this.smooth = late ? Math.max(0, this.smooth - 1) : this.smooth + elapsed;
    if (this.slow > 70 && this.scale > LOWEST) {
      // Vừa tăng xong đã chậm lại, nên lần sau chờ lâu hơn để hình không chập chờn.
      if (this.sinceRaise < 12) this.wait = Math.min(LONGEST_WAIT, this.wait * 2.5);
      this.change(-STEP);
    } else if (this.smooth > this.wait && this.scale < 1) {
      this.change(STEP);
      this.sinceRaise = 0;
    }
  }

  reset()       {
    this.scale = 1;
    this.slow = -90;
    this.smooth = 0;
    this.wait = FIRST_WAIT;
    this.sinceRaise = Infinity;
  }

          change(step        )       {
    this.scale = Math.min(1, Math.max(LOWEST, this.scale + step));
    this.slow = -60;
    this.smooth = 0;
  }
}
