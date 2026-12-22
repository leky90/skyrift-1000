// Bộ dựng lưới tam giác bằng code. Mọi vật thể trong game đều được tạo từ đây, không có file mô hình nào.
import { add, cross, normalize, scale, sub,           } from "@/engine/math.js";

/** Chỉ số lớp vật liệu trong bộ texture dựng sẵn. */
export const LAYER = { rock: 0, sand: 1, moss: 2, mud: 3, panel: 4, rust: 5, bark: 6, concrete: 7 }         ;

                          
              
                
                
                
                                  
               
                                               
               
 

                           
                                                                                          
                        
                       
                
                 
 

export const VERTEX_STRIDE = 28;

export class MeshBuilder {
  surface          = { color: [1, 1, 1], layer: LAYER.concrete, rough: 0.8, metal: 0, glow: 0, sway: 0 };
                   positions           = [];
                   normals           = [];
                   occlusion           = [];
                   surfaces            = [];
                   uvs           = [];
                   indices           = [];

  paint(change                  )       {
    this.surface = { ...this.surface, ...change };
    return this;
  }

  vertex(p      , n      , ao = 1, u = 0, v = 0)         {
    this.positions.push(p[0], p[1], p[2]);
    this.normals.push(n[0], n[1], n[2]);
    this.occlusion.push(ao);
    this.surfaces.push(this.surface);
    this.uvs.push(u, v);
    return this.surfaces.length - 1;
  }

  triangle(a        , b        , c        )       {
    this.indices.push(a, b, c);
  }

  /** Tứ giác phẳng, các đỉnh theo ngược chiều kim đồng hồ khi nhìn từ phía trước. */
  quad(a      , b      , c      , d      , ao = 1)       {
    const n = normalize(cross(sub(b, a), sub(d, a)));
    const i = this.vertex(a, n, ao, 0, 0);
    this.vertex(b, n, ao, 1, 0);
    this.vertex(c, n, ao, 1, 1);
    this.vertex(d, n, ao, 0, 1);
    this.triangle(i, i + 1, i + 2);
    this.triangle(i, i + 2, i + 3);
  }

  /** Hộp có thể thuôn hai đầu theo trục z và xoay theo ba trục cho trước. */
  box(center      , half      , axes                     = [[1, 0, 0], [0, 1, 0], [0, 0, 1]], taper = 1)       {
    const corner = (x        , y        , z        )       => {
      const k = z < 0 ? taper : 1;
      return add(center, add(add(scale(axes[0], x * half[0] * k), scale(axes[1], y * half[1] * k)), scale(axes[2], z * half[2])));
    };
    const p = (i        )       => corner(i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1);
    this.quad(p(1), p(3), p(7), p(5));
    this.quad(p(0), p(4), p(6), p(2));
    this.quad(p(2), p(6), p(7), p(3));
    this.quad(p(0), p(1), p(5), p(4));
    this.quad(p(4), p(5), p(7), p(6));
    this.quad(p(0), p(2), p(3), p(1));
  }

  /** Thanh hộp nối hai điểm. */
  beam(from      , to      , halfWidth        , halfHeight = halfWidth)       {
    const axis = normalize(sub(to, from));
    const helper       = Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const side = normalize(cross(helper, axis));
    const up = cross(axis, side);
    const middle = scale(add(from, to), 0.5);
    const half = Math.hypot(...sub(to, from)) / 2;
    this.box(middle, [halfWidth, halfHeight, half], [side, up, axis]);
  }

  /**
   * Lưới cong nx * ny từ một hàm vị trí. closed = true thì cột cuối nối lại cột đầu.
   * Pháp tuyến được làm mượt từ các mặt kề nhau.
   */
  grid(nx        , ny        , closed         , at                                , ao                                   = () => 1, flip = false)       {
    const columns = closed ? nx : nx + 1;
    const base = this.surfaces.length;
    for (let j = 0; j <= ny; j++) for (let i = 0; i < columns; i++) this.vertex(at(i, j), [0, 0, 0], ao(i, j), i / nx, j / ny);
    const first = this.indices.length;
    for (let j = 0; j < ny; j++) {
      for (let i = 0; i < nx; i++) {
        const a = base + j * columns + i;
        const b = base + j * columns + ((i + 1) % columns);
        const c = a + columns;
        const d = b + columns;
        if (flip) this.indices.push(a, c, b, b, c, d);
        else this.indices.push(a, b, c, b, d, c);
      }
    }
    this.smooth(first, base);
  }

  /** Ống tròn chạy theo một chuỗi điểm, bán kính thay đổi được, tuỳ chọn bịt hai đầu. */
  tube(path        , radius                                      , sides        , caps = true)       {
    const rings = path.length - 1;
    const frames = path.map((_, k) => {
      const t = normalize(sub(path[Math.min(k + 1, rings)], path[Math.max(k - 1, 0)]));
      const helper       = Math.abs(t[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0];
      const side = normalize(cross(helper, t));
      return { side, up: cross(t, side), t };
    });
    const at = (i        , j        )       => {
      const angle = (i / sides) * Math.PI * 2;
      const r = radius(j / rings, angle);
      return add(path[j], add(scale(frames[j].side, Math.cos(angle) * r), scale(frames[j].up, Math.sin(angle) * r)));
    };
    this.grid(sides, rings, true, at);
    if (!caps) return;
    for (const [j, sign] of [[0, -1], [rings, 1]]         ) {
      const n = scale(frames[j].t, sign);
      const center = this.vertex(path[j], n, 1);
      const start = this.surfaces.length;
      for (let i = 0; i < sides; i++) this.vertex(at(i, j), n, 1);
      for (let i = 0; i < sides; i++) {
        const a = start + i;
        const b = start + ((i + 1) % sides);
        if (sign > 0) this.triangle(center, a, b);
        else this.triangle(center, b, a);
      }
    }
  }

  /** Khối cầu biến dạng bằng hàm bán kính, dùng cho đá. */
  blob(center      , radius                             , detail        , squash       = [1, 1, 1])       {
    const nx = detail * 2;
    const ny = detail;
    this.grid(nx, ny, true, (i, j) => {
      const phi = (j / ny) * Math.PI;
      const theta = -(i / nx) * Math.PI * 2;
      const d       = [Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta)];
      const r = radius(d);
      return [center[0] + d[0] * r * squash[0], center[1] + d[1] * r * squash[1], center[2] + d[2] * r * squash[2]];
    }, (_, j) => 0.45 + 0.55 * Math.max(0, Math.cos((j / ny) * Math.PI) * 0.5 + 0.5), true);
  }

  /** Tấm lá có uv theo ô trong bảng hình lá, pháp tuyến do người gọi chọn để tán cây trông tròn. */
  card(center      , right      , up      , normalAt                   , cell        , ao        )       {
    const cu = (cell & 1) * 0.5;
    const cv = (cell >> 1) * 0.5;
    const first = this.surfaces.length;
    const base = this.surface;
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]         ) {
      const p = add(center, add(scale(right, x), scale(up, y)));
      this.vertex(p, normalAt(p), ao, cu + (x * 0.496 + 0.5) * 0.5, cv + (0.5 - y * 0.496) * 0.5);
    }
    this.surface = base;
    this.triangle(first, first + 1, first + 2);
    this.triangle(first, first + 2, first + 3);
  }

  /** Lật bản sao đối xứng qua mặt phẳng x = 0 cho phần dựng từ mốc cho trước. */
  mirrorFrom(vertexStart        , indexStart        )       {
    const vertexEnd = this.surfaces.length;
    const indexEnd = this.indices.length;
    const offset = vertexEnd - vertexStart;
    for (let i = vertexStart; i < vertexEnd; i++) {
      this.positions.push(-this.positions[i * 3], this.positions[i * 3 + 1], this.positions[i * 3 + 2]);
      this.normals.push(-this.normals[i * 3], this.normals[i * 3 + 1], this.normals[i * 3 + 2]);
      this.occlusion.push(this.occlusion[i]);
      this.surfaces.push(this.surfaces[i]);
      this.uvs.push(this.uvs[i * 2], this.uvs[i * 2 + 1]);
    }
    for (let i = indexStart; i < indexEnd; i += 3) {
      this.indices.push(this.indices[i] + offset, this.indices[i + 2] + offset, this.indices[i + 1] + offset);
    }
  }

  get mark()                   {
    return [this.surfaces.length, this.indices.length];
  }

  build()           {
    const count = this.surfaces.length;
    const vertices = new ArrayBuffer(count * VERTEX_STRIDE);
    const f32 = new Float32Array(vertices);
    const i8 = new Int8Array(vertices);
    const u8 = new Uint8Array(vertices);
    const u16 = new Uint16Array(vertices);
    const unit = (x        )         => Math.round(Math.min(1, Math.max(0, x)) * 255);
    let radius = 0;
    for (let i = 0; i < count; i++) {
      const o = i * VERTEX_STRIDE;
      const s = this.surfaces[i];
      for (let k = 0; k < 3; k++) {
        f32[o / 4 + k] = this.positions[i * 3 + k];
        i8[o + 12 + k] = Math.round(Math.max(-1, Math.min(1, this.normals[i * 3 + k])) * 127);
        u8[o + 16 + k] = unit(Math.sqrt(s.color[k]));
      }
      i8[o + 15] = Math.round(Math.max(0, Math.min(1, this.occlusion[i])) * 127);
      u8[o + 19] = unit(s.glow);
      u8[o + 20] = s.layer;
      u8[o + 21] = unit(s.rough);
      u8[o + 22] = unit(s.metal);
      u8[o + 23] = unit(s.sway);
      u16[o / 2 + 12] = Math.round(this.uvs[i * 2] * 65535);
      u16[o / 2 + 13] = Math.round(this.uvs[i * 2 + 1] * 65535);
      radius = Math.max(radius, Math.hypot(this.positions[i * 3], this.positions[i * 3 + 1], this.positions[i * 3 + 2]));
    }
    return { vertices, indices: new Uint32Array(this.indices), count: this.indices.length, radius };
  }

          smooth(firstIndex        , firstVertex        )       {
    const p = this.positions;
    const n = this.normals;
    for (let i = firstIndex; i < this.indices.length; i += 3) {
      const [a, b, c] = [this.indices[i] * 3, this.indices[i + 1] * 3, this.indices[i + 2] * 3];
      const e1       = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
      const e2       = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
      const f = cross(e1, e2);
      for (const v of [a, b, c]) for (let k = 0; k < 3; k++) n[v + k] += f[k];
    }
    for (let i = firstVertex; i < this.surfaces.length; i++) {
      const v = normalize([n[i * 3], n[i * 3 + 1], n[i * 3 + 2]]);
      n[i * 3] = v[0];
      n[i * 3 + 1] = v[1];
      n[i * 3 + 2] = v[2];
    }
  }
}
