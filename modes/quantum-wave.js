// Równanie Schrödingera w 2D liczone na karcie graficznej (Tryb 16 „Kwanty”).
// Jednostki: ħ = m = 1, krok siatki = 1. Schemat Visschera („żabka”): część rzeczywista R i urojona I
// liczone na przemian, o pół kroku czasu przesunięte – stabilny i zachowuje normę (poza pochłaniającym brzegiem).
//   R(t+dt)      = R(t)      + dt·H I(t+dt/2)
//   I(t+3dt/2)   = I(t+dt/2) − dt·H R(t+dt)          H = −½∇² + V
// Stan trzymany w teksturze RGBA (r = Re ψ, g = Im ψ), potencjał w drugiej (r = V, g = maska pochłaniająca brzegu).
import * as THREE from 'three';

const VS = `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
const HEAD = `precision highp float;
uniform sampler2D uPsi, uPot; uniform vec2 uTx, uN; uniform float uDt;
varying vec2 vUv;
`;

export function waveSupported(renderer) {
  return renderer.capabilities.isWebGL2 && (renderer.extensions.has('EXT_color_buffer_float') || renderer.extensions.has('EXT_color_buffer_half_float'));
}

export function createWave(renderer, NX, NY, dt = 0.25) {
  const type = renderer.extensions.has('EXT_color_buffer_float') ? THREE.FloatType : THREE.HalfFloatType;
  const mk = () => new THREE.WebGLRenderTarget(NX, NY, { type, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter,
    depthBuffer: false, stencilBuffer: false, generateMipmaps: false });
  let A = mk(), B = mk();
  const pot = new Float32Array(NX * NY * 4);
  const potTex = new THREE.DataTexture(pot, NX, NY, THREE.RGBAFormat, THREE.FloatType);
  potTex.minFilter = potTex.magFilter = THREE.NearestFilter; potTex.needsUpdate = true;
  const common = () => ({ uPsi: { value: null }, uPot: { value: potTex }, uTx: { value: new THREE.Vector2(1 / NX, 1 / NY) }, uN: { value: new THREE.Vector2(NX, NY) }, uDt: { value: dt } });
  const mat = (frag, extra = {}) => new THREE.ShaderMaterial({ uniforms: Object.assign(common(), extra), vertexShader: VS, fragmentShader: HEAD + frag, depthTest: false, depthWrite: false });
  const lap = ch => `(texture2D(uPsi, vUv - vec2(uTx.x, 0.0)).${ch} + texture2D(uPsi, vUv + vec2(uTx.x, 0.0)).${ch} + texture2D(uPsi, vUv - vec2(0.0, uTx.y)).${ch} + texture2D(uPsi, vUv + vec2(0.0, uTx.y)).${ch} - 4.0 * c.${ch})`;
  const stepR = mat(`void main() {
  vec4 c = texture2D(uPsi, vUv); vec4 p = texture2D(uPot, vUv);
  float HI = -0.5 * ${lap('g')} + p.r * c.g;
  gl_FragColor = vec4(c.r + uDt * HI, c.g, 0.0, 1.0);
}`);
  const stepI = mat(`void main() {
  vec4 c = texture2D(uPsi, vUv); vec4 p = texture2D(uPot, vUv);
  float HR = -0.5 * ${lap('r')} + p.r * c.r;
  gl_FragColor = vec4(c.r * p.g, (c.g - uDt * HR) * p.g, 0.0, 1.0);
}`);
  // paczka gaussowska: środek, szerokości, pęd
  const init = mat(`uniform vec4 uP; uniform vec2 uK;
void main() {
  vec2 g = vUv * uN - 0.5, d = g - uP.xy;
  float env = exp(-(d.x * d.x / (4.0 * uP.z * uP.z) + d.y * d.y / (4.0 * uP.w * uP.w)));
  float ph = dot(uK, g);
  float wall = step(texture2D(uPot, vUv).r, 1.0);
  gl_FragColor = vec4(env * cos(ph) * wall, env * sin(ph) * wall, 0.0, 1.0);
}`, { uP: { value: new THREE.Vector4() }, uK: { value: new THREE.Vector2() } });
  // „pomiar”: zostaje tylko część fali po jednej stronie prostej x = uX (łagodny brzeg), pomnożona przez uS
  const proj = mat(`uniform float uX, uSide, uS;
void main() {
  vec4 c = texture2D(uPsi, vUv);
  float x = vUv.x * uN.x - 0.5;
  float k = uS * smoothstep(-3.0, 3.0, (x - uX) * uSide);
  gl_FragColor = vec4(c.rg * k, 0.0, 1.0);
}`, { uX: { value: 0 }, uSide: { value: 1 }, uS: { value: 1 } });
  const scene = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), stepR); quad.frustumCulled = false; scene.add(quad);

  function pass(m) {
    m.uniforms.uPsi.value = A.texture;
    quad.material = m;
    renderer.setRenderTarget(B);
    renderer.render(scene, cam);
    const t = A; A = B; B = t;
  }
  // rysowanie do własnych tekstur w trakcie sesji VR: na chwilę wyłączamy XR (inaczej three.js podmieni kamerę)
  function gpu(fn) {
    const rt = renderer.getRenderTarget(), xr = renderer.xr.enabled, ac = renderer.autoClear;
    renderer.xr.enabled = false; renderer.autoClear = false;
    fn();
    renderer.xr.enabled = xr; renderer.autoClear = ac;
    renderer.setRenderTarget(rt);
  }
  const api = {
    NX, NY, dt, pot, potTex,
    get texture() { return A.texture; },
    t: 0,
    // ψ = exp(−Δx²/4σx² − Δy²/4σy²)·e^{i k·r}
    init(x0, y0, sx, sy, kx, ky = 0) {
      init.uniforms.uP.value.set(x0, y0, sx, sy); init.uniforms.uK.value.set(kx, ky);
      gpu(() => pass(init));
      api.t = 0;
    },
    run(n) {
      if (n <= 0) return;
      gpu(() => { for (let i = 0; i < n; i++) { pass(stepR); pass(stepI); } });
      api.t += n * dt;
    },
    collapse(x, side, scale) {
      proj.uniforms.uX.value = x; proj.uniforms.uSide.value = side; proj.uniforms.uS.value = scale;
      gpu(() => pass(proj));
    },
    // potencjał: f(i, j) → V; maska pochłaniająca szerokości `edge` komórek przy brzegach
    setPotential(f, edge = 18) {
      for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
        const k = (j * NX + i) * 4, e = Math.min(i, NX - 1 - i, j, NY - 1 - j);
        pot[k] = f(i, j);
        pot[k + 1] = e >= edge ? 1 : 1 - 0.06 * Math.pow(1 - e / edge, 2);
        pot[k + 3] = 1;
      }
      potTex.needsUpdate = true;
    },
    dispose() { A.dispose(); B.dispose(); potTex.dispose(); for (const m of [stepR, stepI, init, proj]) m.dispose(); quad.geometry.dispose(); },
  };
  return api;
}

// Przejście przez prostokątną barierę na tej samej siatce (dokładnie dla siatki: metoda przeniesienia w 1D).
// Zwraca prawdopodobieństwo przejścia fali o liczbie falowej k (energia E = 1 − cos k).
export function latticeTransmission(k, V, i0, i1) {
  const E = 1 - Math.cos(k);
  // po prawej: ψ_n = e^{ikn}; cofamy się: ψ_{n−1} = 2(1 + V_n − E)ψ_n − ψ_{n+1}
  let n = i1 + 2;
  let a = [Math.cos(k * (n + 1)), Math.sin(k * (n + 1))], b = [Math.cos(k * n), Math.sin(k * n)];   // ψ_{n+1}, ψ_n
  for (; n > i0 - 2; n--) {
    const Vn = n >= i0 && n <= i1 ? V : 0, f = 2 * (1 + Vn - E);
    const c = [f * b[0] - a[0], f * b[1] - a[1]];
    a = b; b = c;
  }
  // b = ψ_{m}, a = ψ_{m+1}, m = i0 − 2: rozkład na A e^{ikm} + B e^{−ikm}
  const m = n;
  const s = Math.sin(k);
  // A = (ψ_{m+1} − ψ_m e^{−ik}) / (e^{ik(m+1)} − e^{ik(m−1)}) …  liczone w liczbach zespolonych
  const cm = (x, y) => [x[0] * y[0] - x[1] * y[1], x[0] * y[1] + x[1] * y[0]];
  const ex = t => [Math.cos(t), Math.sin(t)];
  const num = [a[0] - cm(b, ex(-k))[0], a[1] - cm(b, ex(-k))[1]];
  const den = cm(ex(k * m), [2 * 0 - 0, 2 * s]);           // e^{ikm}·(e^{ik} − e^{−ik}) = e^{ikm}·2i sin k
  const d2 = den[0] * den[0] + den[1] * den[1];
  const A = [(num[0] * den[0] + num[1] * den[1]) / d2, (num[1] * den[0] - num[0] * den[1]) / d2];
  return 1 / (A[0] * A[0] + A[1] * A[1]);
}
