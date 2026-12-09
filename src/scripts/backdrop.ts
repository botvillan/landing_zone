// A full-screen shader behind every page: soft indigo, violet and teal light, folded through
// a few layers of noise so it flows slowly. Scrolling moves through the field, the pointer
// carries a gentle glow, and the dot-grid spotlight follows the pointer too.
// Drawn at reduced resolution (it is all soft gradients) and only while the tab is visible.
const FRAG = `
precision mediump float;
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uMouse;
uniform float uScroll;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + 0.7; a *= 0.5; }
  return v;
}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * aspect, uv.y + uScroll);
  float t = uTime * 0.035;
  vec2 q = vec2(fbm(p * 1.3 + t), fbm(p * 1.3 - t + 3.1));
  vec2 r = vec2(fbm(p * 1.1 + 2.2 * q + vec2(1.7, 9.2) + t * 1.4), fbm(p * 1.1 + 2.2 * q + vec2(8.3, 2.8) - t));
  float f = fbm(p * 1.05 + 2.4 * r);

  vec3 indigo = vec3(0.24, 0.29, 0.78);
  vec3 violet = vec3(0.45, 0.25, 0.80);
  vec3 teal = vec3(0.05, 0.45, 0.55);
  vec3 col = mix(indigo, violet, clamp(r.x * 1.5 - 0.2, 0.0, 1.0));
  col = mix(col, teal, clamp(q.y * q.y * 2.0 - 0.35, 0.0, 1.0));
  float light = smoothstep(0.42, 1.0, f);

  vec2 m = vec2(uMouse.x * aspect, uMouse.y);
  vec2 d = vec2(uv.x * aspect, uv.y) - m;
  float glow = exp(-dot(d, d) * 7.0);

  vec3 c = vec3(0.035, 0.035, 0.045) + col * (light * 0.30 + glow * 0.11 + 0.015);
  // Darker towards the edges, and a touch darker behind the middle where text sits.
  c *= 1.0 - 0.45 * length((uv - 0.5) * vec2(1.0, 1.2));
  gl_FragColor = vec4(c, 1.0);
}`;
const VERT = `attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }`;

const canvas = document.querySelector<HTMLCanvasElement>('#backdrop');
const root = document.documentElement;
const still = matchMedia('(prefers-reduced-motion: reduce)');

// The dot-grid spotlight works even without WebGL.
addEventListener('pointermove', (e) => {
  root.style.setProperty('--mx', `${e.clientX}px`);
  root.style.setProperty('--my', `${e.clientY}px`);
}, { passive: true });

if (canvas) start(canvas);

function start(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext('webgl', { antialias: false, depth: false, alpha: false, powerPreference: 'low-power' });
  if (!gl) return;
  const sh = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null; };
  const v = sh(gl.VERTEX_SHADER, VERT), f = sh(gl.FRAGMENT_SHADER, FRAG);
  if (!v || !f) return;
  const prog = gl.createProgram()!;
  gl.attachShader(prog, v); gl.attachShader(prog, f); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, 'a');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const uRes = gl.getUniformLocation(prog, 'uRes'), uTime = gl.getUniformLocation(prog, 'uTime');
  const uMouse = gl.getUniformLocation(prog, 'uMouse'), uScroll = gl.getUniformLocation(prog, 'uScroll');

  // Soft content, so a fraction of the pixels is plenty; the browser scales it up smoothly.
  const SCALE = 0.4;
  const resize = () => {
    canvas.width = Math.max(1, Math.round(innerWidth * SCALE));
    canvas.height = Math.max(1, Math.round(innerHeight * SCALE));
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(uRes, canvas.width, canvas.height);
  };
  resize();
  addEventListener('resize', resize);

  const mouse = { x: 0.7, y: 0.75, tx: 0.7, ty: 0.75 };
  addEventListener('pointermove', (e) => { mouse.tx = e.clientX / innerWidth; mouse.ty = 1 - e.clientY / innerHeight; }, { passive: true });

  const t0 = performance.now() - 20000; // start mid-flow, not from the initial pattern
  let scroll = scrollY, frame = 0, last = 0;
  const draw = (now: number) => {
    mouse.x += (mouse.tx - mouse.x) * 0.05; mouse.y += (mouse.ty - mouse.y) * 0.05;
    scroll += (scrollY - scroll) * 0.08;
    gl.uniform1f(uTime, (now - t0) / 1000);
    gl.uniform2f(uMouse, mouse.x, mouse.y);
    gl.uniform1f(uScroll, scroll / innerHeight * 0.35);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  const loop = (now: number) => {
    frame = requestAnimationFrame(loop);
    if (now - last < 32) return; // about 30 frames a second is plenty for slow light
    last = now;
    draw(now);
  };
  const run = () => {
    cancelAnimationFrame(frame);
    if (still.matches) { draw(performance.now()); return; }
    if (!document.hidden) frame = requestAnimationFrame(loop);
  };
  draw(performance.now());
  canvas.classList.add('on');
  run();
  document.addEventListener('visibilitychange', run);
  still.addEventListener('change', run);
}
