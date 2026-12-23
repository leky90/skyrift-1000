// Bộ dựng hình: bóng đổ, cảnh HDR, mặt nước, motion blur, hiệu ứng, bloom, tia nắng và chỉnh màu.
import { createContext, FRAME_BINDING,          MultisampleTarget, Program, Target } from "@/engine/gl.js";
import { add, cross, dot, invert, multiply, normalize, orthographic, perspective, scale, sub, translation,            viewRotation } from "@/engine/math.js";
import {                   PLANET_DIRECTION } from "@/render/environment.js";
import { createMaterials,                } from "@/render/materials.js";
import { FAR_SHADOW, FAR_SHADOW_STEP,           lodSpans, NEAR_SHADOW } from "@/render/lod.js";
import { ParticleSystem, PARTICLE_FLOATS } from "@/render/particles.js";
import { PLUME_FLOATS, PlumeBatch } from "@/render/plume.js";
import { ChunkUploader,                                            PROP_ATTRIBUTES, TERRAIN_ATTRIBUTES, pointInstances, uploadFacade, uploadGeometry, uploadInstances, uploadTunnel, uploadWater } from "@/render/world-buffers.js";
import { COCKPIT_FRAGMENT, COCKPIT_VERTEX, WINDSHIELD_FRAGMENT } from "@/shaders/cockpit.js";
import { FULLSCREEN_VERTEX } from "@/shaders/common.js";
import { PARTICLE_FRAGMENT, PARTICLE_VERTEX, PLUME_FRAGMENT, PLUME_VERTEX } from "@/shaders/effects.js";
import { BLOOM_DOWN, BLOOM_UP, COMPOSITE, COPY, FXAA, GOD_RAYS, MOTION_BLUR, MOTION_BLUR_WIDE } from "@/shaders/post.js";
import * as scene from "@/shaders/scene.js";
import { PROPS,               } from "@/world/props.js";
                                                  
import { buildCockpit, buildWindshield, PILOT_EYE } from "@/world/cockpit-model.js";
import { buildNose, buildShip } from "@/world/ship-model.js";
import { buildFacade, buildTerrainChunk, buildTunnel, buildWater, terrainChunkStarts } from "@/world/terrain.js";
import {                              TUNNEL } from "@/world/track.js";

                                                    

                   
                  
                     
                      
                    
                      
                
 

export const QUALITIES                               = {
  high: { samples: 4, shadowSize: 2048, blurSamples: 14, maxPixels: 2_300_000, textureSize: 1024, reach: 1 },
  medium: { samples: 2, shadowSize: 2048, blurSamples: 10, maxPixels: 1_500_000, textureSize: 1024, reach: 0.75 },
  low: { samples: 0, shadowSize: 1024, blurSamples: 7, maxPixels: 800_000, textureSize: 512, reach: 0.5 },
};

                           
                                                                                                 
              
           
             
                 
                 
                 
                                                      
                
                                    
                     
                                                                     
               
                
             
                   
              
                  
                                                                                                       
                                
 

                                
                 
                    
               
                                      
                
                   
                                                
                
                                                       
                   
               
                
                
                                                                                       
                 
 

/** Cảnh nhỏ nhìn về phía sau tàu. show nhận khung vẽ 3D, trong đó cảnh nằm ở góc dưới bên trái. */
                           
                               
                                                                           
 

                             
                                                                              
                           
                        
                    
               
             
               
                     
                                          
               
               
                        
 

const REAR_WIDTH = 400;
const REAR_HEIGHT = 300;
/** Nhìn về phía sau chỉ cần thấy tới chừng này mét, vì ô hình nhỏ. */
const REAR_REACH = 1500;

const FRAME_FLOATS = 16 * 5 + 4 * 15;
const NEAR = 0.35;
const FAR = 7000;
const BLOOM_LEVELS = 5;
const BLOOM_GAIN = 0.1;

                   
                       
               
             
             
           
 

export class Renderer {
           gl    ;
           particles = new ParticleSystem(1500);
  quality         ;
  resolutionScale = 1;
  /** Đang nhắm 120 FPS: số khung hình tăng gấp đôi tự làm mịn mép hình, nên bớt phần khử răng cưa nhiều mẫu. */
  swift = false;
  drawCalls = 0;
                   canvas                   ;
                   programs                         ;
                   materials           ;
                   frameBuffer             ;
                   frameData = new Float32Array(FRAME_FLOATS);
                   emptyVao                        ;
                   uploader               ;
                   chunks             = [];
                   props            = [];
          tunnel                 = null;
          water                 = null;
          facade                                         = null;
                   ship         ;
                   nose         ;
                   cockpit         ;
                   windshield         ;
                   plumes = new PlumeBatch(6);
                   plumeBuffer             ;
                   plumeVao                        ;
                   particleBuffer             ;
                   particleVao                        ;
          shadowMap              ;
          shadowFramebuffers                     = [];
          cascades            = [];
          farShadowAt = 0;
          frameIndex = 0;
          targets                 = null;
          rearTargets                 = null;
          previousVP                      = null;
          previousCamera       = [0, 0, 0];

  constructor(canvas                   , quality             ) {
    this.canvas = canvas;
    this.quality = QUALITIES[quality];
    const gl = (this.gl = createContext(canvas));
    const make = (name        , vertex        , fragment        , attributes = {})          => new Program(gl, name, vertex, fragment, attributes);
    this.programs = {
      terrain: make("terrain", scene.TERRAIN_VERTEX, scene.TERRAIN_FRAGMENT, TERRAIN_ATTRIBUTES),
      prop: make("prop", scene.PROP_VERTEX, scene.PROP_FRAGMENT, PROP_ATTRIBUTES),
      foliage: make("foliage", scene.FOLIAGE_VERTEX, scene.FOLIAGE_FRAGMENT, PROP_ATTRIBUTES),
      ship: make("ship", scene.SHIP_VERTEX, scene.SHIP_FRAGMENT, PROP_ATTRIBUTES),
      cockpit: make("cockpit", COCKPIT_VERTEX, COCKPIT_FRAGMENT, PROP_ATTRIBUTES),
      windshield: make("windshield", COCKPIT_VERTEX, WINDSHIELD_FRAGMENT, PROP_ATTRIBUTES),
      tunnel: make("tunnel", scene.TUNNEL_VERTEX, scene.TUNNEL_FRAGMENT, { aPos: 0, aNormal: 1, aTrack: 2 }),
      water: make("water", scene.WATER_VERTEX, scene.WATER_FRAGMENT, { aPos: 0 }),
      sky: make("sky", scene.SKY_VERTEX, scene.SKY_FRAGMENT),
      depthTerrain: make("depthTerrain", scene.DEPTH_TERRAIN_VERTEX, scene.DEPTH_FRAGMENT, { aPos: 0 }),
      depthProp: make("depthProp", scene.DEPTH_PROP_VERTEX, scene.DEPTH_FRAGMENT, PROP_ATTRIBUTES),
      depthLeaf: make("depthLeaf", scene.DEPTH_PROP_VERTEX, scene.DEPTH_LEAF_FRAGMENT, PROP_ATTRIBUTES),
      depthShip: make("depthShip", scene.DEPTH_SHIP_VERTEX, scene.DEPTH_FRAGMENT, { aPos: 0 }),
      plume: make("plume", PLUME_VERTEX, PLUME_FRAGMENT, { aPos: 0, aTangent: 1, aShape: 2, aColor: 3 }),
      particle: make("particle", PARTICLE_VERTEX, PARTICLE_FRAGMENT, { aCorner: 0, iPosSize: 1, iVelLife: 2, iColor: 3, iKind: 4 }),
      motionBlurWide: make("motionBlurWide", FULLSCREEN_VERTEX, MOTION_BLUR_WIDE),
      motionBlur: make("motionBlur", FULLSCREEN_VERTEX, MOTION_BLUR),
      copy: make("copy", FULLSCREEN_VERTEX, COPY),
      bloomDown: make("bloomDown", FULLSCREEN_VERTEX, BLOOM_DOWN),
      bloomUp: make("bloomUp", FULLSCREEN_VERTEX, BLOOM_UP),
      rays: make("rays", FULLSCREEN_VERTEX, GOD_RAYS),
      composite: make("composite", FULLSCREEN_VERTEX, COMPOSITE),
      fxaa: make("fxaa", FULLSCREEN_VERTEX, FXAA),
    };
    this.materials = createMaterials(gl, this.quality.textureSize);
    this.emptyVao = gl.createVertexArray() ;
    this.frameBuffer = gl.createBuffer() ;
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.frameBuffer);
    gl.bufferData(gl.UNIFORM_BUFFER, this.frameData.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, FRAME_BINDING, this.frameBuffer);
    this.uploader = new ChunkUploader(gl);
    this.ship = uploadGeometry(gl, buildShip(), null);
    this.nose = uploadGeometry(gl, buildNose(), null);
    this.cockpit = uploadGeometry(gl, buildCockpit(), null);
    this.windshield = uploadGeometry(gl, buildWindshield(), null);
    this.shadowMap = this.createShadowMap();

    this.plumeBuffer = gl.createBuffer() ;
    this.plumeVao = gl.createVertexArray() ;
    gl.bindVertexArray(this.plumeVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.plumeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.plumes.data.byteLength, gl.DYNAMIC_DRAW);
    for (const [location, size, offset] of [[0, 3, 0], [1, 3, 3], [2, 4, 6], [3, 4, 10]]         ) {
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, PLUME_FLOATS * 4, offset * 4);
    }

    const corners = gl.createBuffer() ;
    this.particleBuffer = gl.createBuffer() ;
    this.particleVao = gl.createVertexArray() ;
    gl.bindVertexArray(this.particleVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.particles.data.byteLength, gl.DYNAMIC_DRAW);
    for (let i = 0; i < 4; i++) {
      gl.enableVertexAttribArray(1 + i);
      gl.vertexAttribPointer(1 + i, 4, gl.FLOAT, false, PARTICLE_FLOATS * 4, i * 16);
      gl.vertexAttribDivisor(1 + i, 1);
    }
    gl.bindVertexArray(null);
  }

  /** Dựng thế giới theo từng phần nhỏ để thanh tiến độ còn cập nhật được. */
  async load(track       , scatter         , progress                                 )                {
    const gl = this.gl;
    const starts = terrainChunkStarts();
    for (const [i, [s, step]] of starts.entries()) {
      this.chunks.push(this.uploader.upload(buildTerrainChunk(track, s, step)));
      if (i % 12 === 0) await progress((i / starts.length) * 0.7);
    }
    this.tunnel = uploadTunnel(gl, buildTunnel(track));
    this.water = uploadWater(gl, buildWater(track));
    const facade = buildFacade(track);
    this.facade = { mesh: uploadFacade(gl, facade.mesh), origin: facade.origin };
    await progress(0.8);
    const names = Object.keys(PROPS)              ;
    for (const [i, name] of names.entries()) {
      const set = scatter.instances.get(name) ;
      if (set.s.length === 0) continue;
      const type = PROPS[name];
      const levels = ([0, 1, 2]         ).map((detail) => type.geometry(detail));
      const instances = uploadInstances(gl, set);
      const upload = (part                    )                   => (levels[0][part] ? levels.map((level) => uploadGeometry(gl, level[part] , instances)) : null);
      this.props.push({
        name,
        solid: upload("solid"),
        leaves: upload("leaves"),
        instances,
        s: set.s,
        reach: type.reach,
        castsShadow: type.castsShadow,
        radius: Math.max(levels[0].solid?.radius ?? 0, levels[0].leaves?.radius ?? 0),
      });
      if (i % 5 === 0) await progress(0.8 + (i / names.length) * 0.2);
    }
    await progress(1);
  }

  setQuality(name             )       {
    const before = this.quality;
    this.quality = QUALITIES[name];
    if (before.shadowSize !== this.quality.shadowSize) this.shadowMap = this.createShadowMap();
    this.targets?.dispose();
    this.targets = null;
    this.rearTargets?.dispose();
    this.rearTargets = null;
  }

  render(state            )       {
    const gl = this.gl;
    this.drawCalls = 0;
    this.frameIndex += 1;
    const targets = this.ensureTargets();
    const { camera, environment: env } = state;
    const aspect = targets.width / targets.height;
    const vp = multiply(perspective(camera.fov, aspect, NEAR, FAR), viewRotation(camera.forward, camera.up));
    if (state.cut || !this.previousVP) {
      this.previousVP = vp;
      this.previousCamera = camera.position;
    }
    const models = state.ships.map((ship) => this.modelMatrix(ship, camera.position));

    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    gl.disable(gl.CULL_FACE);
    if (env.shadow > 0.01) this.renderShadows(state, models);
    // Cảnh phía sau được vẽ trước vào một góc của khung vẽ rồi chép đi, sau đó cảnh chính phủ lên toàn bộ.
    if (state.rear && this.frameIndex % 2 === 0) this.renderRear(state, state.rear);

    this.uploadFrame(state, vp, targets, models);
    this.drawWorld(state, vp, targets, models, false);
    // Motion blur trước, rồi mới vẽ luồng phản lực và hạt để chúng không bị nhoè theo nền.
    this.drawMotionBlur(targets);
    this.drawEffects(targets);
    this.drawWindshield(state, targets, models);
    this.drawBloom(targets);
    this.drawComposite(state, targets, this.drawRays(targets, vp, env));
    this.present(targets, this.canvas.width, this.canvas.height);

    this.previousVP = vp;
    this.previousCamera = camera.position;
  }

  /** Dựng cảnh nhìn về phía sau tàu bằng cùng các bước như cảnh chính, trừ motion blur và tia nắng. */
          renderRear(state            , { camera, show }          )       {
    const gl = this.gl;
    const width = Math.min(REAR_WIDTH, this.canvas.width);
    const height = Math.min(REAR_HEIGHT, this.canvas.height);
    if (this.rearTargets?.width !== width || this.rearTargets.height !== height) {
      this.rearTargets?.dispose();
      this.rearTargets = new Targets(gl, width, height, this.quality.samples);
    }
    const targets = this.rearTargets;
    const view             = { ...state, camera, blur: 0, aberration: 0, impact: { ...state.impact, glitch: 0 } };
    const vp = multiply(perspective(camera.fov, width / height, NEAR, FAR), viewRotation(camera.forward, camera.up));
    const models = view.ships.map((ship) => this.modelMatrix(ship, camera.position));
    const { previousVP, previousCamera } = this;
    this.previousVP = vp;
    this.previousCamera = camera.position;
    this.uploadFrame(view, vp, targets, models);
    this.previousVP = previousVP;
    this.previousCamera = previousCamera;

    this.drawWorld(view, vp, targets, models, true);
    targets.blurred.bind();
    this.fullscreen(this.programs.copy.use().texture("uInput", 0, gl.TEXTURE_2D, targets.scene.color));
    this.drawEffects(targets);
    this.drawBloom(targets);
    targets.rays.bind();
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    this.drawComposite(view, targets, 0);
    this.present(targets, width, height);
    show(this.canvas, width, height);
  }

  /** Vẽ địa hình, vật thể, tàu, bầu trời và mặt nước vào targets.scene. Kết thúc với phép thử độ sâu đã tắt. */
          drawWorld(state            , vp              , targets         , models                , rear         )       {
    const gl = this.gl;
    this.plumes.begin();
    state.ships.forEach((ship, i) => {
      // Từ trong buồng lái không nhìn thấy luồng phụt của chính mình.
      if (!ship.hidden && (rear || !ship.cockpit)) this.plumes.add({ model: models[i], thrust: ship.thrust, balance: ship.balance, reach: ship.plumeReach, bend: ship.bend, color: ship.plumeColor, seed: i * 1.7 });
    });
    gl.enable(gl.DEPTH_TEST);
    (targets.multisample ?? targets.scene).bind();
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    this.drawTerrain(state, vp, rear);
    this.drawProps(state, rear, targets.samples > 0);
    this.drawShips(state, models, rear);
    this.drawSky();
    targets.multisample?.resolveTo(targets.scene);
    this.drawWater(state, targets, rear);
    gl.disable(gl.DEPTH_TEST);
  }

          drawComposite(state            , targets         , rays        )       {
    const { environment: env } = state;
    const { TEXTURE_2D } = this.gl;
    targets.ldr.bind();
    const composite = this.programs.composite.use();
    composite.texture("uInput", 0, TEXTURE_2D, targets.blurred.color).texture("uBloom", 1, TEXTURE_2D, targets.bloom[0].color).texture("uRays", 2, TEXTURE_2D, targets.rays.color);
    composite.vec4("uGrade", rays, state.aberration, 0.42, env.saturation).vec3("uShadowTint", env.shadowTint).vec3("uLightTint", env.lightTint);
    composite.vec4("uImpact", ...state.impact.color, state.impact.glitch).float("uFade", state.fade).float("uBloomGain", BLOOM_GAIN);
    this.fullscreen(composite);
  }

  /** Khử răng cưa lần cuối và đưa hình ra khung vẽ, bắt đầu từ góc dưới bên trái. */
          present(targets         , width        , height        )       {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    // Hình càng bị phóng to nhiều thì càng cần làm nét, còn đúng cỡ thì giữ nguyên.
    const sharpen = Math.min(1, Math.max(0, width / targets.width - 1) * 2.6);
    this.fullscreen(this.programs.fxaa.use().texture("uInput", 0, gl.TEXTURE_2D, targets.ldr.color).vec2("uTexel", 1 / targets.width, 1 / targets.height).float("uSharpen", sharpen));
  }

  // ---------------------------------------------------------------- Dữ liệu chung

          modelMatrix(ship          , camera      )               {
    const p = sub(ship.position, camera);
    return new Float32Array([...ship.right, 0, ...ship.up, 0, ...ship.back, 0, ...p, 1]);
  }

          uploadFrame(state            , vp              , targets         , models                )       {
    const gl = this.gl;
    const { camera, environment: env } = state;
    const d = this.frameData;
    const shadow = (index        )               => {
      const cascade = this.cascades[index];
      return cascade ? multiply(cascade.matrix, translation(...sub(camera.position, cascade.origin))) : translation(0, 0, 0);
    };
    d.set(vp, 0);
    d.set(invert(vp), 16);
    d.set(this.previousVP , 32);
    d.set(shadow(0), 48);
    d.set(shadow(1), 64);
    let o = 80;
    const put = (v                   , w        )       => {
      d[o] = v[0];
      d[o + 1] = v[1];
      d[o + 2] = v[2];
      d[o + 3] = w;
      o += 4;
    };
    const step = sub(camera.position, this.previousCamera);
    // Quy về cùng một tốc độ màn trập để độ nhoè không phụ thuộc tốc độ khung hình.
    const shutter = state.dt > 0 ? Math.min(2.5, 1 / 60 / state.dt) * state.blur : 0;
    const player = state.ships[0];
    const m = models[0];
    const engine       = m ? [m[12] + m[8] * 6.5, m[13] + m[9] * 6.5, m[14] + m[10] * 6.5] : [0, -50, 0];
    const visible = player && !player.hidden;
    put(camera.position, state.time % 3600);
    put(step, shutter);
    put(env.sun, env.shadow);
    put(env.sunColor, env.sunGlow);
    put(env.zenith, env.stars);
    put(env.horizon, env.clouds);
    put(env.ground, env.mountains);
    put(env.fog, env.fogDensity);
    put([env.fogFalloff, state.shipFrame.position[1], env.tunnel], env.exposure);
    put(engine, visible ? player.thrust * 3 * player.glow : 0);
    put(player?.plumeColor ?? [0, 0, 0], player?.track[2] ?? 0);
    put([targets.width, targets.height, 1 / targets.width], 1 / targets.height);
    const f = state.shipFrame.forward;
    put(normalize([f[0], 0, f[2]]), player?.track[0] ?? 0);
    put(state.shipFrame.right, player?.track[1] ?? 0);
    put(PLANET_DIRECTION, env.planet);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.frameBuffer);
    gl.bufferSubData(gl.UNIFORM_BUFFER, 0, d);
  }

  // ---------------------------------------------------------------- Bóng đổ

          createShadowMap()               {
    const gl = this.gl;
    const size = this.quality.shadowSize;
    if (this.shadowMap) gl.deleteTexture(this.shadowMap);
    for (const f of this.shadowFramebuffers) gl.deleteFramebuffer(f);
    const texture = gl.createTexture() ;
    gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 1, gl.DEPTH_COMPONENT24, size, size, 2);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.shadowFramebuffers = [0, 1].map((layer) => {
      const f = gl.createFramebuffer() ;
      gl.bindFramebuffer(gl.FRAMEBUFFER, f);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, texture, 0, layer);
      gl.drawBuffers([gl.NONE]);
      gl.readBuffer(gl.NONE);
      return f;
    });
    this.cascades = [];
    return texture;
  }

          fitCascade(state            , ahead        , radius        , span                    )          {
    const { sun } = state.environment;
    const forward = normalize([state.camera.forward[0], 0, state.camera.forward[2]]);
    const helper       = Math.abs(sun[1]) > 0.98 ? [1, 0, 0] : [0, 1, 0];
    const right = normalize(cross(scale(sun, -1), helper));
    const up = cross(right, scale(sun, -1));
    let center = add(state.camera.position, scale(forward, ahead));
    // Khoá tâm bóng theo lưới điểm ảnh để bóng không rung khi camera di chuyển.
    const texel = (radius * 2) / this.quality.shadowSize;
    const x = dot(center, right);
    const y = dot(center, up);
    center = add(center, add(scale(right, Math.round(x / texel) * texel - x), scale(up, Math.round(y / texel) * texel - y)));
    const view = viewRotation(scale(sun, -1), helper);
    return { matrix: multiply(orthographic(radius, radius, -900, 700), view), origin: center, s0: state.camera.s - span.back, s1: state.camera.s + span.ahead, lod: span.lod };
  }

          renderShadows(state            , models                )       {
    const gl = this.gl;
    // Tính theo quãng đường thay vì số khung hình, nên màn hình 120 Hz không phải dựng bóng xa nhiều gấp đôi.
    const updateFar = !this.cascades[1] || state.cut || Math.abs(state.camera.s - this.farShadowAt) > FAR_SHADOW_STEP;
    this.cascades[0] = this.fitCascade(state, 62, 88, NEAR_SHADOW);
    if (updateFar) {
      this.cascades[1] = this.fitCascade(state, 330, 440, FAR_SHADOW);
      this.farShadowAt = state.camera.s;
    }
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.6, 3);
    gl.viewport(0, 0, this.quality.shadowSize, this.quality.shadowSize);
    this.cascades.forEach((cascade, layer) => {
      if (layer === 1 && !updateFar) return;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFramebuffers[layer]);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      const terrain = this.programs.depthTerrain.use().mat4("uLight", cascade.matrix);
      for (const chunk of this.chunks) {
        if (chunk.s1 < cascade.s0 || chunk.s0 > cascade.s1) continue;
        terrain.vec3("uOffset", sub(chunk.origin, cascade.origin));
        const lod = layer === 0 ? 0 : 1;
        gl.bindVertexArray(chunk.vaos[lod]);
        gl.drawElements(gl.TRIANGLES, this.uploader.countFor(lod), gl.UNSIGNED_SHORT, 0);
        this.drawCalls += 1;
      }
      for (const leaves of [false, true]) {
        const program = (leaves ? this.programs.depthLeaf : this.programs.depthProp).use().mat4("uLight", cascade.matrix).vec3("uCamera", cascade.origin);
        if (leaves) program.texture("uLeaves", 0, gl.TEXTURE_2D, this.materials.leaves);
        for (const prop of this.props) {
          const levels = leaves ? prop.leaves : prop.solid;
          if (levels && prop.castsShadow) this.drawInstances(prop, levels[cascade.lod], cascade.s0, cascade.s1);
        }
      }
      if (layer === 0) {
        const program = this.programs.depthShip.use().mat4("uLight", multiply(cascade.matrix, translation(...sub(state.camera.position, cascade.origin))));
        gl.bindVertexArray(this.ship.vao);
        state.ships.forEach((ship, i) => {
          // Vỏ tàu không được đổ bóng lên chính khoang lái bên trong nó.
          if (ship.hidden || ship.cockpit) return;
          program.mat4("uModel", models[i]);
          gl.drawElements(gl.TRIANGLES, this.ship.count, gl.UNSIGNED_INT, 0);
          this.drawCalls += 1;
        });
      }
    });
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  // ---------------------------------------------------------------- Cảnh

          bindLit(program         )          {
    const gl = this.gl;
    return program.use().texture("uAlbedo", 0, gl.TEXTURE_2D_ARRAY, this.materials.albedo).texture("uDetail", 1, gl.TEXTURE_2D_ARRAY, this.materials.detail).texture("uShadowMap", 2, gl.TEXTURE_2D_ARRAY, this.shadowMap);
  }

          drawTerrain(state            , vp              , rear         )       {
    const gl = this.gl;
    const s = state.camera.s;
    const [from, to] = rear ? [s - REAR_REACH, s + 40] : [s - 40, s + 3400];
    // Vách hầm cong nên từ giữa hầm không nhìn thấy cửa hầm ở xa.
    const insideTunnel = rear ? s > TUNNEL.start + 1400 && s < TUNNEL.end : s > TUNNEL.start + 260 && s < TUNNEL.end - 1400;
    const program = this.bindLit(this.programs.terrain);
    if (!insideTunnel) {
      const visible = this.chunks.filter((c) => c.s1 > from && c.s0 < to && this.inView(sub(c.center, state.camera.position), c.radius, vp));
      for (const chunk of visible) {
        const gap = Math.max(0, chunk.s0 - s, s - chunk.s1);
        const lod = gap < 620 ? 0 : gap < 1700 ? 1 : 2;
        program.vec3("uOrigin", chunk.origin);
        gl.bindVertexArray(chunk.vaos[lod]);
        gl.drawElements(gl.TRIANGLES, this.uploader.countFor(lod), gl.UNSIGNED_SHORT, 0);
        this.drawCalls += 1;
      }
      if (this.facade && !rear && s < TUNNEL.start + 30 && to > TUNNEL.start) {
        program.vec3("uOrigin", this.facade.origin);
        gl.bindVertexArray(this.facade.mesh.vao);
        gl.drawElements(gl.TRIANGLES, this.facade.mesh.count, gl.UNSIGNED_INT, 0);
        this.drawCalls += 1;
      }
    }
    if (this.tunnel && (rear ? s > TUNNEL.start && from < TUNNEL.end : s > TUNNEL.start - 1600 && s < TUNNEL.end + 60)) {
      this.bindLit(this.programs.tunnel);
      gl.bindVertexArray(this.tunnel.vao);
      // Lưới hầm có 1 m mỗi hàng nên cắt được đúng đoạn đang nhìn thấy.
      const perRow = this.tunnel.count / (TUNNEL.end - TUNNEL.start);
      const first = Math.max(0, Math.floor(from - TUNNEL.start));
      const last = Math.min(TUNNEL.end - TUNNEL.start, Math.ceil(Math.min(to, s + 1900) - TUNNEL.start));
      if (last > first) gl.drawElements(gl.TRIANGLES, (last - first) * perRow, gl.UNSIGNED_INT, first * perRow * 4);
      this.drawCalls += 1;
    }
  }

          inView(center      , radius        , vp              )          {
    for (let i = 0; i < 4; i++) {
      const axis = i >> 1;
      const sign = i & 1 ? 1 : -1;
      const a = vp[3] + sign * vp[axis];
      const b = vp[7] + sign * vp[4 + axis];
      const c = vp[11] + sign * vp[8 + axis];
      const l = Math.hypot(a, b, c);
      if (center[0] * a + center[1] * b + center[2] * c < -radius * l) return false;
    }
    return true;
  }

          drawInstances(prop         , mesh         , s0        , s1        )       {
    const gl = this.gl;
    const first = lowerBound(prop.s, s0);
    const last = lowerBound(prop.s, s1);
    if (last <= first) return;
    gl.bindVertexArray(mesh.vao);
    pointInstances(gl, prop.instances, first);
    gl.drawElementsInstanced(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0, last - first);
    this.drawCalls += 1;
  }

          drawProps(state            , rear         , multisampled         )       {
    const gl = this.gl;
    const s = state.camera.s;
    const range = (prop         )                   => {
      if (rear) return [Math.max(s - Math.min(prop.reach * this.quality.reach, REAR_REACH), s > TUNNEL.start + 700 && s < TUNNEL.end ? TUNNEL.start - 10 : -Infinity), s + 45];
      let far = s + prop.reach * (prop.reach > 1400 ? 1 : this.quality.reach);
      // Vách hầm che khuất mọi thứ bên ngoài.
      if (s > TUNNEL.start && s < TUNNEL.end - 700) far = Math.min(far, TUNNEL.end + 10);
      return [s - 45, far];
    };
    const draw = (prop         , levels           )       => {
      for (const { lod, s0, s1 } of lodSpans(s, ...range(prop))) this.drawInstances(prop, levels[lod], s0, s1);
    };
    this.bindLit(this.programs.prop);
    for (const prop of this.props) if (prop.solid) draw(prop, prop.solid);
    const foliage = this.bindLit(this.programs.foliage);
    // Có nhiều mẫu thì mép lá được làm mịn theo độ phủ, không có thì phải cắt đúng giữa mép để lá không phình ra.
    foliage.texture("uLeaves", 3, gl.TEXTURE_2D, this.materials.leaves).float("uCutoff", multisampled ? 0.05 : 0.5);
    if (multisampled) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    gl.colorMask(true, true, true, false);
    for (const prop of this.props) if (prop.leaves) draw(prop, prop.leaves);
    gl.colorMask(true, true, true, true);
    gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
  }

          drawShips(state            , models                , rear         )       {
    const gl = this.gl;
    const program = this.bindLit(this.programs.ship);
    state.ships.forEach((ship, i) => {
      if (ship.hidden) return;
      // Ngồi trong buồng lái thì chỉ thấy mũi tàu. Cảnh nhìn về phía sau vẫn cần cả con tàu.
      const mesh = ship.cockpit && !rear ? this.nose : this.ship;
      gl.bindVertexArray(mesh.vao);
      program.mat4("uModel", models[i]).float("uLivery", ship.livery).float("uThrust", ship.thrust).float("uFlash", ship.cockpit ? 0 : ship.flash).vec3("uTrack", ship.track);
      gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
      this.drawCalls += 1;
    });
    const player = state.ships[0];
    if (player?.cockpit && !player.hidden && !rear) this.drawCockpit(state, player, player.cockpit, models[0]);
  }

          drawCockpit(state            , ship          , gauges               , model              )       {
    const gl = this.gl;
    const { sun } = state.environment;
    const { road, engines } = gauges;
    const program = this.bindLit(this.programs.cockpit);
    program.mat4("uModel", model).vec3("uEye", PILOT_EYE).vec3("uTrack", ship.track).vec3("uSunLocal", [dot(sun, ship.right), dot(sun, ship.up), dot(sun, ship.back)]);
    program.vec4("uGauge", gauges.energy, gauges.boosting ? 1 : 0, gauges.hull, gauges.speed).vec4("uThrust", ...engines, gauges.airbrake).vec4("uAttitude", gauges.roll, gauges.pitch, gauges.knife, gauges.altitude);
    for (let i = 0; i < 3; i++) program.vec4(`uRoad[${i}]`, road[i * 4], road[i * 4 + 1], road[i * 4 + 2], road[i * 4 + 3]);
    gl.bindVertexArray(this.cockpit.vao);
    gl.drawElements(gl.TRIANGLES, this.cockpit.count, gl.UNSIGNED_INT, 0);
    this.drawCalls += 1;
  }

  /** Lớp kính chắn gió nằm trước mọi thứ bên ngoài, nên được phủ lên sau cùng. */
          drawWindshield(state            , targets         , models                )       {
    const player = state.ships[0];
    if (!player?.cockpit || player.hidden) return;
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const { energy, boosting, hull, speed } = player.cockpit;
    this.bindLit(this.programs.windshield).texture("uSceneDepth", 3, gl.TEXTURE_2D, targets.scene.depth ).mat4("uModel", models[0]).vec3("uEye", PILOT_EYE).vec3("uTrack", player.track).vec4("uGauge", energy, boosting ? 1 : 0, hull, speed);
    gl.bindVertexArray(this.windshield.vao);
    gl.drawElements(gl.TRIANGLES, this.windshield.count, gl.UNSIGNED_INT, 0);
    gl.disable(gl.BLEND);
    this.drawCalls += 1;
  }

          drawSky()       {
    this.fullscreen(this.programs.sky.use());
  }

          drawWater(state            , targets         , rear         )       {
    const s = state.camera.s;
    if (!this.water || s < 5200 || s > TUNNEL.start + (rear ? 500 : 20)) return;
    const gl = this.gl;
    gl.disable(gl.DEPTH_TEST);
    targets.copy.bind();
    this.fullscreen(this.programs.copy.use().texture("uInput", 0, gl.TEXTURE_2D, targets.scene.color));
    gl.bindFramebuffer(gl.FRAMEBUFFER, targets.sceneColorOnly);
    gl.viewport(0, 0, targets.width, targets.height);
    // Giữ nguyên alpha để mặt nạ thân tàu không bị ghi đè.
    gl.colorMask(true, true, true, false);
    this.bindLit(this.programs.water).texture("uSceneColor", 3, gl.TEXTURE_2D, targets.copy.color).texture("uSceneDepth", 4, gl.TEXTURE_2D, targets.scene.depth );
    gl.bindVertexArray(this.water.vao);
    gl.drawElements(gl.TRIANGLES, this.water.count, gl.UNSIGNED_INT, 0);
    gl.colorMask(true, true, true, true);
    this.drawCalls += 1;
  }

          drawEffects(targets         )       {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (this.particles.count > 0) {
      gl.bindVertexArray(this.particleVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.particleBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.particles.data, 0, this.particles.count * PARTICLE_FLOATS);
      this.programs.particle.use().texture("uSceneDepth", 0, gl.TEXTURE_2D, targets.scene.depth );
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.particles.count);
      this.drawCalls += 1;
    }
    if (this.plumes.vertices > 0) {
      gl.bindVertexArray(this.plumeVao);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.plumeBuffer);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.plumes.data, 0, this.plumes.vertices * PLUME_FLOATS);
      this.programs.plume.use().texture("uSceneDepth", 0, gl.TEXTURE_2D, targets.scene.depth );
      gl.drawArrays(gl.TRIANGLES, 0, this.plumes.vertices);
      this.drawCalls += 1;
    }
    gl.disable(gl.BLEND);
  }

  // ---------------------------------------------------------------- Hậu kỳ

          drawMotionBlur(targets         )       {
    const { TEXTURE_2D } = this.gl;
    const { scene, wide, blurred } = targets;
    wide.bind();
    this.fullscreen(this.programs.motionBlurWide.use().texture("uInput", 0, TEXTURE_2D, scene.color).texture("uSceneDepth", 1, TEXTURE_2D, scene.depth ).int("uSamples", this.quality.blurSamples));
    blurred.bind();
    this.fullscreen(this.programs.motionBlur.use().texture("uInput", 0, TEXTURE_2D, scene.color).texture("uSceneDepth", 1, TEXTURE_2D, scene.depth ).texture("uWide", 2, TEXTURE_2D, wide.color));
  }

          drawBloom(targets         )       {
    const gl = this.gl;
    let source         = targets.blurred;
    const down = this.programs.bloomDown.use();
    targets.bloom.forEach((level, i) => {
      level.bind();
      down.texture("uInput", 0, gl.TEXTURE_2D, source.color).vec2("uTexel", 1 / source.width, 1 / source.height).float("uThreshold", i === 0 ? 1.1 : 0);
      this.fullscreen(down);
      source = level;
    });
    const up = this.programs.bloomUp.use();
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = targets.bloom.length - 1; i > 0; i--) {
      const from = targets.bloom[i];
      targets.bloom[i - 1].bind();
      up.texture("uInput", 0, gl.TEXTURE_2D, from.color).vec2("uTexel", 1 / from.width, 1 / from.height).float("uSpread", 1.1);
      this.fullscreen(up);
    }
    gl.disable(gl.BLEND);
  }

          drawRays(targets         , vp              , env             )         {
    const gl = this.gl;
    const s = env.sun;
    const w = vp[3] * s[0] + vp[7] * s[1] + vp[11] * s[2];
    const x = (vp[0] * s[0] + vp[4] * s[1] + vp[8] * s[2]) / Math.max(w, 1e-3);
    const y = (vp[1] * s[0] + vp[5] * s[1] + vp[9] * s[2]) / Math.max(w, 1e-3);
    const strength = w > 0 ? env.rays * Math.max(0, 1 - Math.max(0, Math.hypot(x, y) - 0.9) / 1.3) : 0;
    targets.rays.bind();
    if (strength <= 0.001) {
      gl.clearColor(0, 0, 0, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return 0;
    }
    this.fullscreen(this.programs.rays.use().texture("uInput", 0, gl.TEXTURE_2D, targets.blurred.color).texture("uSceneDepth", 1, gl.TEXTURE_2D, targets.scene.depth ).vec2("uSunUv", x * 0.5 + 0.5, y * 0.5 + 0.5).float("uAspect", targets.width / targets.height));
    return strength;
  }

          fullscreen(_program         )       {
    this.gl.bindVertexArray(this.emptyVao);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);
    this.drawCalls += 1;
  }

          ensureTargets()          {
    const { canvas } = this;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const fullWidth = Math.max(320, Math.round(canvas.clientWidth * ratio));
    const fullHeight = Math.max(180, Math.round(canvas.clientHeight * ratio));
    const shrink = Math.min(1, Math.sqrt(this.quality.maxPixels / (fullWidth * fullHeight)));
    const even = (size        )         => Math.round(size / 2) * 2;
    // Khung vẽ giữ nguyên cỡ, chỉ phần dựng cảnh nhỏ lại khi máy không theo kịp. Bước cuối phóng lên và làm nét.
    const outputWidth = even(fullWidth * shrink);
    const outputHeight = even(fullHeight * shrink);
    if (canvas.width !== outputWidth || canvas.height !== outputHeight) {
      canvas.width = outputWidth;
      canvas.height = outputHeight;
    }
    const width = even(outputWidth * this.resolutionScale);
    const height = even(outputHeight * this.resolutionScale);
    // Màn hình Retina có điểm ảnh rất nhỏ, nên khử răng cưa 2 lần đã mịn như 4 lần ở màn hình thường.
    const wanted = ratio >= 1.5 ? Math.min(2, this.quality.samples) : this.quality.samples;
    const samples = !this.swift ? wanted : wanted > 2 ? 2 : 0;
    if (this.targets && this.targets.width === width && this.targets.height === height && this.targets.samples === samples) return this.targets;
    this.targets?.dispose();
    this.targets = new Targets(this.gl, width, height, samples);
    return this.targets;
  }
}

class Targets {
           width        ;
           height        ;
           samples        ;
           multisample                          ;
           scene        ;
           sceneColorOnly                  ;
           copy        ;
           wide        ;
           blurred        ;
           bloom           = [];
           rays        ;
           ldr        ;
                   gl    ;

  constructor(gl    , width        , height        , samples        ) {
    this.gl = gl;
    this.width = width;
    this.height = height;
    this.samples = samples;
    this.multisample = samples > 0 ? new MultisampleTarget(gl, width, height, samples) : null;
    this.scene = new Target(gl, width, height, { depth: true });
    // Nước cần đọc độ sâu của cảnh, nên phải vẽ vào framebuffer chỉ có màu.
    this.sceneColorOnly = gl.createFramebuffer() ;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneColorOnly);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.scene.color, 0);
    this.copy = new Target(gl, width, height, { alpha: false });
    this.wide = new Target(gl, width / 2, height / 2, { alpha: false });
    this.blurred = new Target(gl, width, height, { alpha: false });
    // Quầng sáng vốn mờ nên bắt đầu ngay từ một phần tư độ phân giải.
    for (let i = 0, w = width / 4, h = height / 4; i < BLOOM_LEVELS && Math.min(w, h) > 4; i++, w /= 2, h /= 2) this.bloom.push(new Target(gl, w, h, { alpha: false }));
    this.rays = new Target(gl, width / 3, height / 3, { alpha: false });
    this.ldr = new Target(gl, width, height, { hdr: false });
  }

  dispose()       {
    this.multisample?.dispose();
    this.scene.dispose();
    this.gl.deleteFramebuffer(this.sceneColorOnly);
    this.copy.dispose();
    this.wide.dispose();
    this.blurred.dispose();
    this.bloom.forEach((b) => b.dispose());
    this.rays.dispose();
    this.ldr.dispose();
  }
}

function lowerBound(values              , wanted        )         {
  let lo = 0;
  let hi = values.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (values[mid] < wanted) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
