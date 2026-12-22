// Đưa thế giới lên GPU: các mảnh địa hình, hầm, nước, vách cửa hầm và vật thể nhân bản.
                                         
import {                VERTEX_STRIDE } from "@/engine/mesh.js";
                                                 
import { INSTANCE_FLOATS,                  } from "@/world/scatter.js";
import { buildChunkIndices,                                    TERRAIN_STRIDE } from "@/world/terrain.js";

export const PROP_ATTRIBUTES = { aPos: 0, aNormal: 1, aColor: 2, aSurface: 3, aUv: 4, iRow0: 5, iRow1: 6, iRow2: 7, iTint: 8 };
export const TERRAIN_ATTRIBUTES = { aPos: 0, aNormal: 1, aMat: 2, aTrack: 3 };

/** Bỏ qua 1, 4 hoặc 8 hàng tuỳ khoảng cách. */
const LOD_SKIPS = [1, 4, 8];

                           
             
             
                                   
                                   
                 
                                 
 

                          
                              
                
 

                          
                 
                                           
                          
                           
                         
                  
                
                       
                 
 

function buffer(gl    , target        , data                               )              {
  const b = gl.createBuffer() ;
  gl.bindBuffer(target, b);
  gl.bufferData(target, data               , gl.STATIC_DRAW);
  return b;
}

export class ChunkUploader {
                   gl    ;
                   lods                                               ;

  constructor(gl    ) {
    this.gl = gl;
    gl.bindVertexArray(null);
    this.lods = LOD_SKIPS.map((skip) => {
      const indices = buildChunkIndices(skip);
      return { buffer: buffer(gl, gl.ELEMENT_ARRAY_BUFFER, indices), count: indices.length };
    });
  }

  countFor(lod        )         {
    return this.lods[lod].count;
  }

  upload(chunk              )           {
    const gl = this.gl;
    const vertices = buffer(gl, gl.ARRAY_BUFFER, chunk.vertices);
    const vaos = this.lods.map((lod) => {
      const vao = gl.createVertexArray() ;
      gl.bindVertexArray(vao);
      terrainPointers(gl, vertices);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, lod.buffer);
      return vao;
    });
    gl.bindVertexArray(null);
    return { s0: chunk.s0, s1: chunk.s1, origin: chunk.origin, center: chunk.center, radius: chunk.radius, vaos };
  }
}

function terrainPointers(gl    , vertices             )       {
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  for (let i = 0; i < 4; i++) gl.enableVertexAttribArray(i);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, TERRAIN_STRIDE, 0);
  gl.vertexAttribPointer(1, 4, gl.BYTE, true, TERRAIN_STRIDE, 12);
  gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, TERRAIN_STRIDE, 16);
  gl.vertexAttribPointer(3, 2, gl.FLOAT, false, TERRAIN_STRIDE, 20);
}

export function uploadFacade(gl    , mesh           )          {
  const vao = gl.createVertexArray() ;
  gl.bindVertexArray(vao);
  terrainPointers(gl, buffer(gl, gl.ARRAY_BUFFER, mesh.vertices));
  buffer(gl, gl.ELEMENT_ARRAY_BUFFER, mesh.indices);
  gl.bindVertexArray(null);
  return { vao, count: mesh.indices.length };
}

export function uploadTunnel(gl    , mesh           )          {
  const vao = gl.createVertexArray() ;
  gl.bindVertexArray(vao);
  buffer(gl, gl.ARRAY_BUFFER, mesh.vertices);
  for (let i = 0; i < 3; i++) gl.enableVertexAttribArray(i);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 32, 0);
  gl.vertexAttribPointer(1, 4, gl.BYTE, true, 32, 12);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 32, 16);
  buffer(gl, gl.ELEMENT_ARRAY_BUFFER, mesh.indices);
  gl.bindVertexArray(null);
  return { vao, count: mesh.indices.length };
}

export function uploadWater(gl    , mesh           )          {
  const vao = gl.createVertexArray() ;
  gl.bindVertexArray(vao);
  buffer(gl, gl.ARRAY_BUFFER, mesh.vertices);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 12, 0);
  buffer(gl, gl.ELEMENT_ARRAY_BUFFER, mesh.indices);
  gl.bindVertexArray(null);
  return { vao, count: mesh.indices.length };
}

export function uploadGeometry(gl    , geometry          , instances                    )          {
  const vao = gl.createVertexArray() ;
  gl.bindVertexArray(vao);
  buffer(gl, gl.ARRAY_BUFFER, geometry.vertices);
  for (let i = 0; i < 5; i++) gl.enableVertexAttribArray(i);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, VERTEX_STRIDE, 0);
  gl.vertexAttribPointer(1, 4, gl.BYTE, true, VERTEX_STRIDE, 12);
  gl.vertexAttribPointer(2, 4, gl.UNSIGNED_BYTE, true, VERTEX_STRIDE, 16);
  gl.vertexAttribPointer(3, 4, gl.UNSIGNED_BYTE, false, VERTEX_STRIDE, 20);
  gl.vertexAttribPointer(4, 2, gl.UNSIGNED_SHORT, true, VERTEX_STRIDE, 24);
  buffer(gl, gl.ELEMENT_ARRAY_BUFFER, geometry.indices);
  if (instances) {
    for (let i = 5; i < 9; i++) {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribDivisor(i, 1);
    }
    pointInstances(gl, instances, 0);
  }
  gl.bindVertexArray(null);
  return { vao, count: geometry.count };
}

/** WebGL2 không có baseInstance nên phải dời con trỏ thuộc tính tới bản đầu tiên cần vẽ. */
export function pointInstances(gl    , instances             , first        )       {
  gl.bindBuffer(gl.ARRAY_BUFFER, instances);
  const stride = INSTANCE_FLOATS * 4;
  for (let i = 0; i < 4; i++) gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, stride, first * stride + i * 16);
}

export function uploadInstances(gl    , set             )              {
  gl.bindVertexArray(null);
  return buffer(gl, gl.ARRAY_BUFFER, set.data);
}
