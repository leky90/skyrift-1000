// Vào và thoát toàn màn hình. Khi được phép, phím Esc vẫn thuộc về game để dùng làm phím tạm dừng.

/** Keyboard Lock hiện chỉ có trên Chrome và Edge. */
                            
                                            
                      
 

export class Fullscreen {
  /** asked là true khi chính người chơi vừa bấm nút hoặc phím F để thoát. */
  onChange                                            = () => {};
          asked = false;
                   keyboard = (navigator                                               ).keyboard;

  constructor() {
    document.addEventListener("fullscreenchange", () => {
      if (this.active) void this.keyboard?.lock?.(["Escape"]).catch(() => {});
      else this.keyboard?.unlock?.();
      const { asked } = this;
      this.asked = false;
      this.onChange(this.active, asked);
    });
  }

  get supported()          {
    return document.fullscreenEnabled === true;
  }

  get active()          {
    return document.fullscreenElement !== null;
  }

  get state()                        {
    if (!this.supported) return "none";
    return this.active ? "on" : "off";
  }

  toggle()       {
    if (!this.supported) return;
    this.asked = this.active;
    const change = this.active ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: "hide" });
    change.catch(() => {
      this.asked = false;
    });
  }
}
