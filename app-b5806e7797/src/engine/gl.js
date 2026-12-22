// Lớp mỏng bọc quanh WebGL2: tạo ngữ cảnh, chương trình shader, texture và framebuffer.

                                        

export function createContext(canvas                   )     {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "high-performance" });
  if (!gl) throw new Error("Trình duyệt này không hỗ trợ WebGL2.");
  if (!gl.getExtension("EXT_color_buffer_float")) throw new Error("Card đồ hoạ không hỗ trợ vẽ HDR (EXT_color_buffer_float).");
  gl.getExtension("OES_texture_float_linear");
  return gl;
}

function compile(gl    , type        , source        , name        )              {
  const shader = gl.createShader(type) ;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? "";
    const line = Number(/ERROR: \d+:(\d+)/.exec(log)?.[1] ?? 1);
    const lines = source.split("\n");
    const excerpt = lines.slice(Math.max(0, line - 4), line + 3).map((text, i) => `${Math.max(1, line - 3) + i}: ${text}`).join("\n");
    throw new Error(`Shader "${name}" lỗi:\n${log}\n${excerpt}`);
  }
  return shader;
}

export const FRAME_BINDING = 0;

export class Program {
           handle              ;
                   gl    ;
                   locations = new Map                                     ();

  constructor(gl    , name        , vertex        , fragment        , attributes                         = {}) {
    this.gl = gl;
    this.handle = gl.createProgram() ;
    gl.attachShader(this.handle, compile(gl, gl.VERTEX_SHADER, vertex, `${name}.vert`));
    gl.attachShader(this.handle, compile(gl, gl.FRAGMENT_SHADER, fragment, `${name}.frag`));
    for (const [attribute, location] of Object.entries(attributes)) gl.bindAttribLocation(this.handle, location, attribute);
    gl.linkProgram(this.handle);
    if (!gl.getProgramParameter(this.handle, gl.LINK_STATUS)) throw new Error(`Liên kết "${name}" lỗi: ${gl.getProgramInfoLog(this.handle)}`);
    const block = gl.getUniformBlockIndex(this.handle, "Frame");
    if (block !== gl.INVALID_INDEX) gl.uniformBlockBinding(this.handle, block, FRAME_BINDING);
  }

  use()       {
    this.gl.useProgram(this.handle);
    return this;
  }

          at(name        )                              {
    let location = this.locations.get(name);
    if (location === undefined) {
      location = this.gl.getUniformLocation(this.handle, name);
      this.locations.set(name, location);
    }
    return location;
  }

  int(name        , x        )       {
    this.gl.uniform1i(this.at(name), x);
    return this;
  }
  float(name        , x        )       {
    this.gl.uniform1f(this.at(name), x);
    return this;
  }
  vec2(name        , x        , y        )       {
    this.gl.uniform2f(this.at(name), x, y);
    return this;
  }
  vec3(name        , v                   )       {
    this.gl.uniform3f(this.at(name), v[0], v[1], v[2]);
    return this;
  }
  vec4(name        , x        , y        , z        , w        )       {
    this.gl.uniform4f(this.at(name), x, y, z, w);
    return this;
  }
  mat4(name        , m              )       {
    this.gl.uniformMatrix4fv(this.at(name), false, m);
    return this;
  }
  texture(name        , unit        , target        , texture              )       {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(target, texture);
    return this.int(name, unit);
  }
}

                                 
                
                 
                   
                 
               
                   
                   
 

export function createTexture(gl    , o                )               {
  const texture = gl.createTexture() ;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, o.internal, o.width, o.height, 0, o.format, o.type, null);
  const filter = o.linear === false ? gl.NEAREST : gl.LINEAR;
  const wrap = o.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  return texture;
}

/** Đích vẽ một màu, có thể kèm độ sâu đọc lại được. */
export class Target {
           framebuffer                  ;
           color              ;
           depth                      = null;
           width        ;
           height        ;
                   gl    ;

  constructor(gl    , width        , height        , options                                                      = {}) {
    this.gl = gl;
    this.width = Math.max(1, Math.round(width));
    this.height = Math.max(1, Math.round(height));
    const hdr = options.hdr ?? true;
    this.color = createTexture(gl, {
      width: this.width,
      height: this.height,
      internal: hdr ? (options.alpha === false ? gl.R11F_G11F_B10F : gl.RGBA16F) : gl.RGBA8,
      format: hdr && options.alpha === false ? gl.RGB : gl.RGBA,
      type: hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
    });
    this.framebuffer = gl.createFramebuffer() ;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.color, 0);
    if (options.depth) {
      this.depth = createTexture(gl, { width: this.width, height: this.height, internal: gl.DEPTH_COMPONENT24, format: gl.DEPTH_COMPONENT, type: gl.UNSIGNED_INT, linear: false });
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.depth, 0);
    }
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`Framebuffer chưa hoàn chỉnh: 0x${status.toString(16)}`);
  }

  bind()       {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.framebuffer);
    this.gl.viewport(0, 0, this.width, this.height);
  }

  dispose()       {
    this.gl.deleteFramebuffer(this.framebuffer);
    this.gl.deleteTexture(this.color);
    if (this.depth) this.gl.deleteTexture(this.depth);
  }
}

/** Bộ đệm khử răng cưa nhiều mẫu. Phải chép sang Target thường trước khi đọc. */
export class MultisampleTarget {
           framebuffer                  ;
           width        ;
           height        ;
                   color                   ;
                   depth                   ;
                   gl    ;

  constructor(gl    , width        , height        , samples        ) {
    this.gl = gl;
    this.width = width;
    this.height = height;
    this.framebuffer = gl.createFramebuffer() ;
    this.color = gl.createRenderbuffer() ;
    this.depth = gl.createRenderbuffer() ;
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.color);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, width, height);
    gl.bindRenderbuffer(gl.RENDERBUFFER, this.depth);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, width, height);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.color);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depth);
    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) throw new Error(`Bộ đệm khử răng cưa lỗi: 0x${status.toString(16)}`);
  }

  bind()       {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.framebuffer);
    this.gl.viewport(0, 0, this.width, this.height);
  }

  resolveTo(target        )       {
    const gl = this.gl;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.framebuffer);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, target.framebuffer);
    gl.blitFramebuffer(0, 0, this.width, this.height, 0, 0, target.width, target.height, gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
  }

  dispose()       {
    this.gl.deleteFramebuffer(this.framebuffer);
    this.gl.deleteRenderbuffer(this.color);
    this.gl.deleteRenderbuffer(this.depth);
  }
}
