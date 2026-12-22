// Tạo toàn bộ texture ngay khi mở game: vật liệu vẽ bằng GPU, bảng hình lá vẽ bằng canvas 2D.
import {          Program } from "@/engine/gl.js";
import { createRandom } from "@/engine/noise.js";
import { FULLSCREEN_VERTEX } from "@/shaders/common.js";
import { MATERIAL_FRAGMENT } from "@/shaders/textures.js";

const LAYERS = 8;

                            
                       
                       
                       
 

function anisotropy(gl    , target        , wanted        )       {
  const ext = gl.getExtension("EXT_texture_filter_anisotropic");
  if (ext) gl.texParameterf(target, ext.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(wanted, gl.getParameter(ext.MAX_TEXTURE_MAX_ANISOTROPY_EXT)          ));
}

export function createMaterials(gl    , size        )            {
  const program = new Program(gl, "material", FULLSCREEN_VERTEX, MATERIAL_FRAGMENT);
  const levels = Math.log2(size) + 1;
  const make = ()               => {
    const texture = gl.createTexture() ;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.RGBA8, size, size, LAYERS);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    anisotropy(gl, gl.TEXTURE_2D_ARRAY, 8);
    return texture;
  };
  const albedo = make();
  const detail = make();
  const framebuffer = gl.createFramebuffer() ;
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
  gl.viewport(0, 0, size, size);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  program.use();
  for (let layer = 0; layer < LAYERS; layer++) {
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, albedo, 0, layer);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, detail, 0, layer);
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
    program.int("uLayer", layer);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  gl.deleteFramebuffer(framebuffer);
  for (const texture of [albedo, detail]) {
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  }
  return { albedo, detail, leaves: createLeafAtlas(gl) };
}

/** Bốn ô: 0 cành lá rộng, 1 lá dương xỉ, 2 màn dây leo, 3 lá to bản. */
function createLeafAtlas(gl    )               {
  const cell = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = cell * 2;
  const c = canvas.getContext("2d") ;
  const random = createRandom(6);
  const leaf = (x        , y        , angle        , long        , wide        , hue        , light        )       => {
    c.save();
    c.translate(x, y);
    c.rotate(angle);
    const g = c.createLinearGradient(0, -wide, 0, wide);
    g.addColorStop(0, `hsl(${hue} 34% ${light * 1.16}%)`);
    g.addColorStop(0.5, `hsl(${hue} 38% ${light * 0.86}%)`);
    g.addColorStop(0.52, `hsl(${hue} 38% ${light * 1.02}%)`);
    g.addColorStop(1, `hsl(${hue} 42% ${light * 0.66}%)`);
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(0, 0);
    c.bezierCurveTo(long * 0.25, -wide, long * 0.7, -wide * 0.9, long, 0);
    c.bezierCurveTo(long * 0.7, wide * 0.9, long * 0.25, wide, 0, 0);
    c.fill();
    c.strokeStyle = `hsl(${hue} 40% ${light * 1.5}% / 0.55)`;
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(long * 0.94, 0);
    c.stroke();
    c.restore();
  };
  const inCell = (index        , draw            )       => {
    c.save();
    c.beginPath();
    c.rect((index & 1) * cell, (index >> 1) * cell, cell, cell);
    c.clip();
    c.translate((index & 1) * cell, (index >> 1) * cell);
    draw();
    c.restore();
  };

  inCell(0, () => {
    for (let i = 0; i < 260; i++) {
      const a = random() * Math.PI * 2;
      const r = Math.sqrt(random()) * 205 * (0.82 + 0.18 * Math.sin(a * 5 + 1));
      leaf(256 + Math.cos(a) * r, 256 + Math.sin(a) * r, a + (random() - 0.5) * 2, 34 + random() * 22, 9 + random() * 6, 74 + random() * 32, 15 + (i / 260) * 21 + random() * 7);
    }
  });
  inCell(1, () => {
    for (const [lean, reach] of [[-0.42, 0.85], [0.42, 0.85], [0, 1]]         ) {
      for (let i = 0; i < 46; i++) {
        const t = i / 46;
        const x = 256 + Math.sin(lean * t * 1.7) * 300 * reach;
        const y = 505 - t * 480 * reach;
        const long = 100 * Math.sin(Math.PI * Math.min(1, 0.16 + t * 0.86)) * reach;
        const tilt = -Math.PI / 2 + lean * t * 1.6;
        for (const side of [-1, 1]) leaf(x, y, tilt + side * (1.18 - t * 0.35), long, 7.5, 82 + random() * 18, 19 + t * 15 + random() * 4);
      }
    }
  });
  inCell(2, () => {
    for (let v = 0; v < 17; v++) {
      const x0 = 20 + v * 29.5 + random() * 10;
      const long = 230 + random() * 270;
      c.strokeStyle = "hsl(60 25% 16%)";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(x0, 0);
      c.lineTo(x0 + 8, long);
      c.stroke();
      for (let y = 4; y < long; y += 9) leaf(x0 + Math.sin(y * 0.05 + v) * 7, y, Math.PI / 2 + (random() - 0.5) * 2.3, 20 + random() * 13, 8, 76 + random() * 26, 15 + random() * 18);
    }
  });
  inCell(3, () => {
    for (let i = 0; i < 52; i++) {
      const a = random() * Math.PI * 2;
      const r = 40 + Math.sqrt(random()) * 105;
      leaf(256 + Math.cos(a) * r * 0.6, 256 + Math.sin(a) * r * 0.6, a + (random() - 0.5) * 0.9, 92 + random() * 40, 24 + random() * 11, 80 + random() * 28, 14 + (i / 52) * 19 + random() * 6);
    }
  });

  const texture = gl.createTexture() ;
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  anisotropy(gl, gl.TEXTURE_2D, 4);
  return texture;
}
