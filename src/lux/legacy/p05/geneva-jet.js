/**
 * Jet d'Eau: a lightweight GPU particle fountain, drawn as a MapLibre custom
 * layer (no second engine).
 *
 * How it works
 *   - ~4,000 point sprites with soft Gaussian falloff, additively blended.
 *   - Particle positions are computed in the vertex shader from a per-particle
 *     seed and a time uniform, so there is no per-frame JavaScript per particle.
 *   - Four populations: core column (water rising, then falling around the
 *     jet), fine spray near the top, mist near the lake surface, and
 *     spotlight glow at the base.
 *   - A mirrored, dimmer pass below the lake plane approximates the reflection.
 *   - The model is anchored in real mercator coordinates, so it stays
 *     coherent through pan, zoom, rotation and pitch.
 *
 * Lighting is separate from water:
 *   - `setLight(colour, brightness)` changes only the light uniforms.
 *   - With brightness 0 the water keeps running with its natural, faintly
 *     blue-white night appearance.
 *   Nothing is hard-coded to red; red is just the demo default in the config.
 */

const VERT = `#version 300 es
precision highp float;
uniform mat4 u_matrix;
uniform float u_time;
uniform float u_H;
uniform float u_pointScale;
uniform float u_maxPoint;
uniform float u_mirror;
in vec4 a_seed;
in float a_kind;
out float v_alpha;
out float v_light;
out float v_amb;
out float v_kind;

void main() {
  float r1 = a_seed.x, r2 = a_seed.y, r3 = a_seed.z, r4 = a_seed.w;
  float t = u_time;
  vec3 p = vec3(0.0);
  float size = 1.0;
  float alpha = 0.0;
  float light = 1.0;
  float amb = 1.0;

  if (a_kind < 0.5) {
    // Core column: water launched upwards, losing speed, then falling back and spreading.
    float life = fract(t * (0.26 + 0.10 * r2) + r1 * 13.7);
    float zmax = u_H * (0.5 + 0.5 * pow(r3, 0.3));
    float z = zmax * 4.0 * life * (1.0 - life);
    float h = z / u_H;
    float ang = r4 * 6.2832 + life * 0.8;
    float rad = (0.5 + 1.5 * r2) + life * life * (2.5 + 17.0 * r3) * (zmax / u_H);
    float sway = sin(t * 0.45 + z * 0.035) * z * 0.018;
    p = vec3(cos(ang) * rad + sway, sin(ang) * rad, z);
    size = (2.6 + 2.2 * r2) * (1.0 + 1.1 * h) * (0.85 + 0.3 * sin(t * 2.0 + r1 * 20.0));
    alpha = 0.30 * smoothstep(0.0, 0.05, life) * (1.0 - smoothstep(0.86, 1.0, life));
    light = mix(1.4, 0.5, h);
    amb = 0.95;
    v_kind = 0.0;
  } else if (a_kind < 1.5) {
    // Fine spray: breaks away near the top and drifts down and outwards.
    float life = fract(t * (0.18 + 0.10 * r2) + r1 * 9.3);
    float zmax = u_H * (0.78 + 0.24 * r3);
    float z = zmax * (1.0 - 0.93 * life * life);
    float ang = r4 * 6.2832 + t * 0.05;
    float rad = 1.0 + life * (6.0 + 24.0 * r2) * (0.4 + 0.6 * r3);
    p = vec3(cos(ang) * rad + sin(t * 0.45 + z * 0.035) * z * 0.02, sin(ang) * rad, z);
    size = 1.3 + 1.4 * r2;
    alpha = 0.50 * smoothstep(0.0, 0.1, life) * (1.0 - smoothstep(0.8, 1.0, life));
    light = mix(1.25, 0.45, z / u_H);
    amb = 1.0;
    v_kind = 1.0;
  } else if (a_kind < 2.5) {
    // Mist cloud hugging the lake surface.
    float ang = r4 * 6.2832 + t * 0.05;
    float rad = 6.0 + r3 * 44.0;
    float z = r1 * 12.0 + sin(t * 0.5 + r2 * 6.0) * 2.0;
    p = vec3(cos(ang) * rad, sin(ang) * rad, z);
    size = 30.0 + r2 * 34.0;
    alpha = 0.085;
    light = 1.0;
    amb = 0.9;
    v_kind = 2.0;
  } else {
    // Spotlight glow around the base (light only, no water colour).
    float ang = r4 * 6.2832;
    float rad = r3 * 6.0;
    p = vec3(cos(ang) * rad, sin(ang) * rad, 1.0 + r1 * 4.0);
    size = 34.0 + r2 * 26.0;
    alpha = 0.40 + 0.12 * sin(t * 1.3 + r1 * 9.0);
    light = 1.0;
    amb = 0.0;
    v_kind = 3.0;
  }

  if (u_mirror > 0.5) {
    p.z = -p.z;
    alpha *= 0.20;
  }

  vec4 pos = u_matrix * vec4(p, 1.0);
  gl_Position = pos;
  gl_PointSize = clamp(size * u_pointScale / max(pos.w, 0.0001), 1.0, u_maxPoint);
  v_alpha = alpha;
  v_light = light;
  v_amb = amb;
}`;

const FRAG = `#version 300 es
precision mediump float;
uniform vec3 u_colour;
uniform float u_bright;
in float v_alpha;
in float v_light;
in float v_amb;
in float v_kind;
out vec4 outColor;

void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float d = dot(c, c);
  if (d > 1.0) discard;
  float soft = exp(-d * 3.2);
  // Natural water: a faint blue-white that stays visible with the lights off.
  vec3 water = vec3(0.80, 0.90, 1.0) * 0.62 * v_amb;
  // Coloured light from the base spotlights, strongest low on the plume.
  vec3 lit = u_colour * u_bright * v_light * 1.25;
  float a = v_alpha * soft;
  outColor = vec4((water + lit) * a, a);
}`;

const hexToRgb = (hex) => {
  const h = String(hex || '#ffffff').replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.padEnd(6, '0').slice(0, 6);
  const n = parseInt(full, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** column-major 4x4 multiply: out = a * b */
const mul = (a, b) => {
  const o = new Float64Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      let v = 0;
      for (let k = 0; k < 4; k++) v += a[k * 4 + r] * b[c * 4 + k];
      o[c * 4 + r] = v;
    }
  }
  return o;
};

const SIZE_BOOST = 1.5;
const COUNTS = {core: 2800, spray: 1100, mist: 150, glow: 10};

const seedData = () => {
  const total = COUNTS.core + COUNTS.spray + COUNTS.mist + COUNTS.glow;
  const data = new Float32Array(total * 5);
  let n = 0;
  // Deterministic pseudo-random sequence so the fountain looks the same on every load.
  let s = 1234567;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const add = (kind, count) => {
    for (let i = 0; i < count; i++) {
      data[n++] = rnd(); data[n++] = rnd(); data[n++] = rnd(); data[n++] = rnd(); data[n++] = kind;
    }
  };
  add(0, COUNTS.core);
  add(1, COUNTS.spray);
  add(2, COUNTS.mist);
  add(3, COUNTS.glow);
  return {data, total};
};

export class JetLayer {
  /**
   * @param {object} ml     the maplibre-gl module (for MercatorCoordinate)
   * @param {object} opts   {lng, lat, heightM}
   */
  constructor(ml, {lng, lat, heightM = 150}) {
    this.id = 'jet-particles';
    this.type = 'custom';
    this.renderingMode = '3d';
    this._ml = ml;
    this._lng = lng;
    this._lat = lat;
    this._H = heightM;
    this._rgb = hexToRgb('#ff2038');
    this._bright = 1;
  }

  /** Lighting only. Never touches the water animation. */
  setLight(colour, brightness) {
    this._rgb = hexToRgb(colour);
    this._bright = Math.max(0, Math.min(1.5, brightness));
    this._map?.triggerRepaint();
  }

  onAdd(map, gl) {
    this._map = map;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(`Jet shader: ${gl.getShaderInfoLog(sh)}`);
      return sh;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(`Jet program: ${gl.getProgramInfoLog(prog)}`);
    this._prog = prog;
    this._u = Object.fromEntries(['u_matrix', 'u_time', 'u_H', 'u_pointScale', 'u_maxPoint', 'u_mirror', 'u_colour', 'u_bright']
      .map((n) => [n, gl.getUniformLocation(prog, n)]));

    const {data, total} = seedData();
    this._count = total;
    this._buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this._buf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    this._vao = gl.createVertexArray();
    gl.bindVertexArray(this._vao);
    const aSeed = gl.getAttribLocation(prog, 'a_seed');
    const aKind = gl.getAttribLocation(prog, 'a_kind');
    gl.enableVertexAttribArray(aSeed);
    gl.vertexAttribPointer(aSeed, 4, gl.FLOAT, false, 20, 0);
    gl.enableVertexAttribArray(aKind);
    gl.vertexAttribPointer(aKind, 1, gl.FLOAT, false, 20, 16);
    gl.bindVertexArray(null);

    const range = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
    this._maxPoint = Math.min(range?.[1] || 64, 160);
    this._t0 = performance.now();
  }

  render(gl, args) {
    if (!this._prog) return;
    const ml = this._ml;
    const map = this._map;
    const mc = ml.MercatorCoordinate.fromLngLat([this._lng, this._lat], 0);
    const mu = mc.meterInMercatorCoordinateUnits();

    // Model space: x east, y north, z up, in metres -> mercator units.
    const model = new Float64Array([
      mu, 0, 0, 0,
      0, -mu, 0, 0,
      0, 0, mu, 0,
      mc.x, mc.y, mc.z, 1
    ]);
    const matrix = mul(args.modelViewProjectionMatrix, model);

    const worldSize = 512 * Math.pow(2, map.getZoom());
    // SIZE_BOOST: modest visual exaggeration so the plume reads from the opening camera.
    const pointScale = SIZE_BOOST * (mu * worldSize * gl.drawingBufferHeight) / (2 * Math.tan(args.fov / 2));

    gl.useProgram(this._prog);
    gl.uniformMatrix4fv(this._u.u_matrix, false, Float32Array.from(matrix));
    gl.uniform1f(this._u.u_time, (performance.now() - this._t0) / 1000);
    gl.uniform1f(this._u.u_H, this._H);
    gl.uniform1f(this._u.u_pointScale, pointScale);
    gl.uniform1f(this._u.u_maxPoint, this._maxPoint);
    gl.uniform3f(this._u.u_colour, this._rgb[0], this._rgb[1], this._rgb[2]);
    gl.uniform1f(this._u.u_bright, this._bright);

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE); // additive light
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    gl.bindVertexArray(this._vao);
    gl.uniform1f(this._u.u_mirror, 0);
    gl.drawArrays(gl.POINTS, 0, this._count);
    gl.uniform1f(this._u.u_mirror, 1);
    gl.disable(gl.DEPTH_TEST);
    gl.drawArrays(gl.POINTS, 0, this._count);
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  onRemove(map, gl) {
    if (this._buf) gl.deleteBuffer(this._buf);
    if (this._vao) gl.deleteVertexArray(this._vao);
    if (this._prog) gl.deleteProgram(this._prog);
  }
}
