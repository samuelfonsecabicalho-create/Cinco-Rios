// Cinco Rios: o Cais do Crepúsculo, a arena do duelo.
// A luz da lua, do céu e do fogo foi calculada no Blender e gravada nas texturas; aqui o headset só mostra o resultado.
// Vivos de verdade: a água (relevo, ondas, reflexo, fundo), o fogo, os cristais, a névoa e a poeira. Distâncias em metros.
import * as THREE from 'three';
import { LuzMagica, LUZ_GLSL } from './magia.js?v=1';

const PASTA = './arena-', VS = 'v=4', V3 = THREE.Vector3, TAU = Math.PI * 2;
export const LUA = new V3(Math.sin(0.0698) * Math.cos(0.2356), Math.sin(0.2356), -Math.cos(0.0698) * Math.cos(0.2356)); // direção da lua: 4 graus à direita, 13,5 de altura
const ESPELHO = 0.03; // altura da água
export const TAM = 1.3; // tamanho do lugar: tudo cresce junto, então a luz gravada continua certa

/* ---------- leitura ---------- */

async function imagem(nome) { const r = await fetch(`${PASTA}${nome}.webp?${VS}`); if (!r.ok) throw new Error(`arena-${nome}: ${r.status}`); return createImageBitmap(await r.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', imageOrientation: 'none' }); }
function textura(bm, { repete = false, aniso = 1, mip = true } = {}) { const t = new THREE.Texture(bm); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = repete ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.generateMipmaps = mip; t.minFilter = mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t; }
export async function carregarArena(aoAvancar = () => {}) {
  let n = 0; const nomes = ['A', 'A-luz', 'B', 'B-luz', 'C', 'C-luz', 'ceu', 'piso', 'piso-luz', 'ondas'], I = {}, passo = () => aoAvancar(++n / (nomes.length + 1));
  const [bin] = await Promise.all([fetch(`${PASTA.slice(0, -1)}.bin?${VS}`).then((r) => { if (!r.ok) throw new Error(`arena.bin: ${r.status}`); return r.arrayBuffer(); }).then((b) => { passo(); return b; }), ...nomes.map((k) => imagem(k).then((b) => { I[k] = b; passo(); }))]);
  const k = new DataView(bin).getUint32(0, true), cab = JSON.parse(new TextDecoder().decode(new Uint8Array(bin, 4, k))), ini = 4 + k; return { imagens: I, cab, bin, ini };
}

/* ---------- pedaços de shader usados por todos ---------- */

const GLSL = `
  vec3 lin(vec3 c) { return c * (c * (c * 0.305306011 + 0.682171111) + 0.012522878); }
  uniform float uFase, uRaio, uNoite; uniform vec3 uTomF; ${LUZ_GLSL}
  // a segunda metade da luta: o céu fecha em vinho e a lua fica vermelha
  vec3 clima(vec3 c) { float l = dot(c, vec3(0.32, 0.52, 0.16)); float k = l * l * 1.15 + l * 0.30; vec3 f = uTomF * (k * 1.12 + l * 0.09) + vec3(l * 0.035, l * 0.012, l * 0.07); c = mix(c, f, uFase * 0.80); float g = dot(c, vec3(0.3, 0.5, 0.2)); c = mix(c, g * vec3(0.72, 0.90, 1.26), uNoite * mix(0.80, 0.50, uFase)) * (1.0 - 0.68 * uNoite); return c + uRaio * vec3(0.50, 0.58, 0.84) * (mix(0.12, 0.035, uNoite) + l * mix(1.0, 1.35, uNoite)); }
  float pontilho(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))) - 0.5; }
  vec3 fechar(vec3 c) { return max(c, vec3(0.0)); }
`;

export class Arena {
  constructor(render, dados, relogio) {
    this.render = render; this.grupo = new THREE.Group(); this.grupo.name = 'cais'; this.raio = 6.2 * TAM; const { imagens: I, bin, ini } = dados, cab = { ...dados.cab, fogo: dados.cab.fogo.map((p) => [p[0] * TAM, p[1] * TAM, p[2] * TAM]), cristais: dados.cab.cristais.map((p) => [p[0] * TAM, p[1] * TAM, p[2] * TAM, p[3] * TAM]) }; this.cab = cab;
    this.u = { uT: relogio, uFase: { value: 0 }, uRaio: { value: 0 }, uTomF: { value: new THREE.Color(1.0, 0.13, 0.20) }, uOlho: { value: new V3(0, 1.6, 0) }, uLua: { value: LUA }, uFogo: { value: new THREE.Color(1.0, 0.46, 0.13) }, uGelo: { value: new THREE.Color(0.1, 0.72, 1.0) }, uTreme: { value: 1 }, uPulso: { value: 1 }, uEscuro: { value: 0 }, uNeb: { value: 0 }, uNoite: { value: 0 } }; this.magia = new LuzMagica(); Object.assign(this.u, this.magia.u); this.escuro = 0; this.noite = 0;
    this.ondasTex = textura(I.ondas, { repete: true }); this.ceuTex = textura(I.ceu, { aniso: 2 }); this.ceuTex.wrapS = THREE.RepeatWrapping;
    this.#ceu(); this.pedras = []; for (const p of cab.partes) if (p.nome !== 'cristais') this.#pedra(p, bin, ini, this.#juntar(I[p.nome], I[`${p.nome}-luz`], 4)); else this.#cristais(p, bin, ini);
    this.#espelhar(); this.#agua(this.#juntar(I.piso, I['piso-luz'], 8)); this.#fogo(); this.#brilhos(); this.#nevoa(); this.#poeira(); this.#coroas(); this.t = 0; this.fase = 0; this.faseAlvo = 0; this.proxRaio = 9;
    this.triangulos = 0; this.grupo.traverse((o) => { if (o.geometry && o.geometry.index) this.triangulos += o.geometry.index.count / 3; });
  }

  // cor em RGB e luz do fogo no alfa, numa textura só: metade das leituras por pixel no headset
  #juntar(cor, luz, aniso) {
    const w = cor.width, h = cor.height, a = textura(cor, { mip: false }), b = textura(luz, { mip: false }), rt = new THREE.WebGLRenderTarget(w, h, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false, anisotropy: aniso }), c = new THREE.Scene(), m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, toneMapped: false, uniforms: { a: { value: a }, b: { value: b } }, vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'varying vec2 v; uniform sampler2D a, b; void main() { gl_FragColor = vec4(texture2D(a, v).rgb, texture2D(b, v).r); }' });
    c.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m)); const antes = this.render.getRenderTarget(), xr = this.render.xr.enabled; this.render.xr.enabled = false; this.render.setRenderTarget(rt); this.render.render(c, new THREE.Camera()); this.render.setRenderTarget(antes); this.render.xr.enabled = xr; a.dispose(); b.dispose(); m.dispose(); return rt.texture;
  }

  #ceu() {
    // a imagem vai de -1 a 96,2 graus de altura; abaixo do horizonte repete a última linha, já coberta pela água
    const g = new THREE.SphereGeometry(62, 72, 40, 0, TAU, 0, Math.PI), P = g.attributes.position, U = g.attributes.uv; for (let i = 0; i < P.count; i++) { const el = Math.asin(Math.max(-1, Math.min(1, P.getY(i) / 62))) * 180 / Math.PI; U.setY(i, Math.min(0.9985, (96.2 - el) / 97.2)); } // u: a esfera do three começa em -X
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { ...this.u, uCeu: { value: this.ceuTex }, uOndas: { value: this.ondasTex } }, vertexShader: 'varying vec2 v; varying vec3 d; void main() { d = position; v = uv; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }',
      fragmentShader: `varying vec2 v; varying vec3 d; uniform sampler2D uCeu, uOndas; uniform vec3 uLua; uniform float uT; ${GLSL}
        void main() { vec3 n = normalize(d); vec2 q = v; float m = max(0.0, dot(n, uLua)); q.x += (texture2D(uOndas, vec2(v.x * 5.0 + uT * 0.004, v.y * 2.0)).r - 0.5) * 0.0011 * smoothstep(0.990, 0.970, m); vec3 c = lin(texture2D(uCeu, q).rgb); c += vec3(1.0, 0.62, 0.5) * (pow(m, 900.0) * 0.10 + pow(m, 60.0) * 0.07);
          float dl = smoothstep(0.99235, 0.99285, m), lc = dot(c, vec3(0.33)), fr = uNoite * (1.0 - uFase); c = clima(c); c = mix(c, vec3(0.92, 0.97, 1.08) * (0.14 + 0.74 * lc * lc + 0.20 * lc), dl * fr * 0.92); c += vec3(0.50, 0.66, 1.0) * (pow(m, 420.0) * 0.16 + pow(m, 50.0) * 0.07) * fr; c = mix(c, uTomF * (0.30 + 1.35 * lc * lc) + vec3(0.26, 0.12, 0.12) * lc * lc, dl * uFase * 0.9); c += uRaio * vec3(0.7, 0.6, 1.0) * smoothstep(0.75, 1.0, dot(n, normalize(vec3(-0.6, 0.35, -0.7)))) * (0.8 - 0.35 * uNoite); gl_FragColor = vec4(fechar(c), 0.0);
          #include <colorspace_fragment>
          gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
        }` });
    // último desenho do quadro: devolve alfa 1 à imagem inteira (a água usa o alfa para o reflexo do chefe), sem mexer nas cores
    const f = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'void main() { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); }' })); f.frustumCulled = false; f.renderOrder = 1000; this.grupo.add(f);
    const o = this.ceu = new THREE.Mesh(g, m); o.rotation.y = 0; o.frustumCulled = false; o.renderOrder = -10; this.grupo.add(o);
    // liga o meio da imagem (frente) ao eixo -Z
    for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i); let az = Math.atan2(x, -z) / TAU + 0.5; const col = i % 73; if (Math.hypot(x, z) < 1e-3) az = col / 72; U.setX(i, az); }
    for (let l = 0; l * 73 < P.count; l++) for (let c = 1; c < 73; c++) { const i = l * 73 + c; let a = U.getX(i), b = U.getX(i - 1); while (a - b > 0.5) a -= 1; while (a - b < -0.5) a += 1; U.setX(i, a); }
  }

  #pedra(p, bin, ini, tex) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Uint16Array(bin, ini + p.pos, p.verts * 4), 4), 3, 0, true)); g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bin, ini + p.uv, p.verts * 2), 2, true)); g.setAttribute('tom', new THREE.BufferAttribute(new Uint8Array(bin, ini + p.tom, p.verts), 1, true)); g.setIndex(new THREE.BufferAttribute(p.larg === 2 ? new Uint16Array(bin, ini + p.idx, p.ind) : new Uint32Array(bin, ini + p.idx, p.ind), 1)); g.boundingSphere = new THREE.Sphere(new V3(0.5, 0.5, 0.5), 1);
    const m = new THREE.ShaderMaterial({ toneMapped: false, uniforms: { ...this.u, uTex: { value: tex }, uOndas: { value: this.ondasTex } },
      vertexShader: 'attribute float tom; varying vec2 v; varying vec3 vP; varying float vT, vN; void main() { vec4 w = modelMatrix * vec4(position, 1.0); v = uv; vP = w.xyz; vT = tom; float d = length(w.xyz - cameraPosition); vN = (1.0 - exp(-max(0.0, d - 9.0) * 0.016)) * (0.35 + 0.65 * exp(-max(0.0, w.y) * 0.16)); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 v; varying vec3 vP; varying float vT, vN; uniform sampler2D uTex, uOndas; uniform vec3 uFogo, uGelo, uLua; uniform float uT, uTreme, uPulso; ${GLSL}
        void main() { vec4 t = texture2D(uTex, v); vec3 c = max(lin(t.rgb), vec3(0.034, 0.021, 0.046)); float l = t.a * t.a; vec3 q = mix(uFogo * uTreme, uGelo * uPulso, vT);
          // luz que a água devolve, dançando na pedra perto dela
          float b = exp(-max(vP.y, 0.0) * 0.75); vec2 s = vec2(vP.x + vP.z * 0.7, vP.y * 1.2 + vP.z * 0.4) * 0.26; float a1 = texture2D(uOndas, s + uT * vec2(0.013, 0.021)).b * texture2D(uOndas, s * 1.27 - uT * vec2(0.017, 0.009)).b;
          float mol = exp(-max(vP.y, 0.0) * 3.2); c = c * (1.0 + 1.7 * mol) + vec3(0.078, 0.047, 0.102) * mol * (0.55 + 0.9 * b); c = clima(c) + q * l * (1.05 + 0.5 * mol); c = mix(c, clima(vec3(0.018, 0.028, 0.065)), smoothstep(0.02, -0.30, vP.y)); c += (c * 1.8 + vec3(0.03, 0.02, 0.035)) * a1 * b * 2.0; c += luzMagica(vP) * (lin(t.rgb) * 1.3 + 0.045); vec3 h = mix(vec3(0.62, 0.17, 0.33), vec3(0.17, 0.09, 0.32), smoothstep(-0.2, 0.9, -vP.y * 0.0 + 1.0 - (dot(normalize(vP.xz), normalize(uLua.xz)) * 0.5 + 0.5))); c = mix(c, clima(h), vN);
          gl_FragColor = vec4(fechar(c), 1.0);
          #include <colorspace_fragment>
          gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
        }` });
    const o = new THREE.Mesh(g, m); o.position.fromArray(p.min).multiplyScalar(TAM); o.scale.set(p.max[0] - p.min[0], p.max[1] - p.min[1], p.max[2] - p.min[2]).multiplyScalar(TAM); o.matrixAutoUpdate = false; o.updateMatrix(); o.frustumCulled = false; this.grupo.add(o); this.pedras.push(o);
  }

  #cristais(p, bin, ini) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(bin, ini + p.pos, p.verts * 3).map((v) => v * TAM), 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(new Int8Array(bin, ini + p.nor, p.verts * 4), 4), 3, 0, true)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(bin, ini + p.idx, p.ind), 1));
    const m = new THREE.ShaderMaterial({ toneMapped: false, uniforms: { ...this.u }, vertexShader: 'varying vec3 vP, vN; void main() { vP = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 vP, vN; uniform vec3 uGelo, uLua; uniform float uT, uPulso; ${GLSL}
        void main() { vec3 n = normalize(vN), v = normalize(cameraPosition - vP); float nv = abs(dot(n, v)), f = pow(1.0 - nv, 2.2), h = clamp(vP.y * 0.75, 0.0, 1.0); vec3 r = refract(-v, n, 0.72); float dentro = 0.5 + 0.5 * sin(dot(vP + r * 0.35, vec3(9.0, 4.0, 7.0)) + uT * 0.6); vec3 rf = reflect(-v, n); float lua = pow(max(0.0, dot(rf, uLua)), 24.0);
          vec3 c = uGelo * (0.10 + 0.42 * dentro * dentro + 0.75 * (1.0 - h) * uPulso) + mix(uGelo, vec3(0.8, 0.95, 1.0), 0.45) * f * 0.85 + vec3(1.0, 0.72, 0.62) * lua * 1.6 + vec3(0.42, 0.18, 0.62) * max(0.0, dot(n, uLua)) * 0.6; gl_FragColor = vec4(fechar(mix(c, dot(c, vec3(0.33)) * (uTomF * 1.5 + 0.35), uFase * 0.08)), 1.0);
          #include <colorspace_fragment>
          gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
        }` });
    const o = this.cristais = new THREE.Mesh(g, m); o.frustumCulled = false; this.grupo.add(o);
  }

  // fotografa a arena em volta, uma vez, para a água e o metal refletirem
  #espelhar() {
    const rt = new THREE.WebGLCubeRenderTarget(512, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cam = new THREE.CubeCamera(0.2, 90, rt), c = new THREE.Scene(), xr = this.render.xr.enabled; cam.position.set(0, 0.12, 0); c.add(this.grupo); this.grupo.updateMatrixWorld(true); this.render.xr.enabled = false; cam.update(this.render, c); this.render.xr.enabled = xr; c.remove(this.grupo); this.cubo = rt.texture;
  }

  /* ---------- água ---------- */
  #agua(piso) {
    this.ondas = Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -99, 0)); this.iOnda = 0; this.luzes = [0, 1].map(() => ({ p: new THREE.Vector4(0, -9, 0, 0), c: new THREE.Color(0, 0, 0) }));
    const uni = { ...this.u, uCubo: { value: this.cubo }, uCeu: { value: this.ceuTex }, uPiso: { value: piso }, uOndas: { value: this.ondasTex }, uOnda: { value: this.ondas }, uLeve: { value: 0 }, uSombra: { value: new THREE.Vector4(0, 0, 0.5, 0) }, uPe: { value: new THREE.Vector4(0, 0, 0.3, 0.6) }, uLz: { value: this.luzes.map((l) => l.p) }, uLc: { value: this.luzes.map((l) => l.c) } }; this.uAgua = uni;
    const vs = 'varying vec3 vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
    const fs = (perto) => `varying vec3 vP; uniform samplerCube uCubo; uniform sampler2D uPiso, uOndas, uCeu; uniform vec3 uLua, uFogo; uniform vec4 uOnda[8], uSombra, uPe, uLz[2]; uniform vec3 uLc[2]; uniform float uT, uLeve, uEscuro; ${GLSL}
      vec3 ceuDe(vec3 d) { float az = atan(d.x, -d.z) / 6.2831853 + 0.5, el = asin(clamp(d.y / length(d), 0.004, 1.0)) * 57.29578; return lin(textureLod(uCeu, vec2(az, (96.2 - el) / 97.2), 2.0).rgb); }
      void main() {
        vec2 p = vP.xz; vec3 v = cameraPosition - vP; float dist = length(v); v /= dist; float r = length(p) / ${TAM.toFixed(2)};
        vec2 a = texture2D(uOndas, p * 0.115 + uT * vec2(0.011, 0.016)).rg - 0.5, b = texture2D(uOndas, p * 0.31 - uT * vec2(0.021, 0.013)).rg - 0.5; vec2 s = (a * 0.62 + b * 0.38) * ${perto ? '0.15' : '0.16 / (1.0 + dist * 0.045)'}; float cr = 0.0;
        ${perto ? `if (uLeve < 1.5) for (int i = 0; i < 8; i++) { vec4 o = uOnda[i]; float t = uT - o.z; if (t < 0.0 || t > 3.2) continue; vec2 d = p - o.xy; float l = length(d) + 1e-3, w = l - t * 1.55 - 0.05, e = o.w * exp(-w * w * 26.0) * exp(-t * 1.25) / (0.55 + l * 0.7); s += d / l * cos(w * 24.0) * e; cr += e * smoothstep(0.35, 1.0, sin(w * 24.0)); }` : ''}
        vec3 n = normalize(vec3(-s.x, 1.0, -s.y)); float nv = max(0.0, dot(n, v)), F = 0.045 + 0.955 * pow(1.0 - nv, 4.0); F = clamp(F * 1.15 + 0.05, 0.0, 1.0);
        // o reflexo é uma foto redonda do lugar: corrige pela distância de quem está em volta
        vec3 q = reflect(-v, n); q.y = abs(q.y) + 0.004; vec2 qd = normalize(q.xz); float R = mix(11.0, 26.0, smoothstep(0.62, 0.95, -qd.y)) * ${TAM.toFixed(2)}; float pb = dot(p, qd), k = -pb + sqrt(max(0.0, pb * pb - dot(p, p) + R * R)); float hz = length(q.xz); vec3 hit = vec3(p.x, 0.0, p.y) + q * (k / max(hz, 0.05)); vec3 refl = textureCube(uCubo, hit).rgb; ${perto ? '' : 'refl = mix(ceuDe(q), refl, max(smoothstep(0.62, 0.95, -qd.y), 1.0 - smoothstep(9.0, 11.5, r)));'} refl = clima(refl);
        float lua = max(0.0, dot(q, uLua)); vec3 br = mix(mix(vec3(1.0, 0.74, 0.55), vec3(0.72, 0.86, 1.12), uNoite * 0.85), uTomF * 0.85 + 0.15, uFase) * (pow(lua, 700.0) * 3.2 + pow(lua, 90.0) * 0.42 + pow(lua, 14.0) * 0.07);
        ${perto ? `vec2 f = p + s * 0.24 - v.xz / max(v.y, 0.25) * 0.05; vec4 t = texture2D(uPiso, f / ${(12.8 * TAM).toFixed(3)} + 0.5); vec3 fundo = lin(t.rgb); vec2 cq = f * 0.30; float ca = texture2D(uOndas, cq + uT * vec2(0.017, 0.011) + s * 0.3).b * texture2D(uOndas, cq * 1.31 - uT * vec2(0.013, 0.019)).b;
        fundo = clima(fundo * 0.50); fundo += (fundo * 3.4 + vec3(0.02, 0.05, 0.06)) * ca * 2.0; fundo += t.a * t.a * mix(vec3(1.0, 0.55, 0.16), uTomF, uFase) * (0.10 + 0.10 * sin(uT * 1.3 + r * 1.7) + 0.35 * uFase + uRaio * 0.4);
        fundo *= mix(vec3(1.0), vec3(0.42, 0.72, 0.86), 0.55); float som = uSombra.w * (1.0 - smoothstep(0.15, 1.0, length((p - uSombra.xy) / uSombra.z))); som = max(som, uPe.w * (1.0 - smoothstep(0.1, 1.0, length((p - uPe.xy) / uPe.z)))); fundo *= 1.0 - 0.75 * som; refl *= 1.0 - 0.35 * som;
        float raso = 1.0 - smoothstep(5.6, 7.3, r); fundo = mix(clima(vec3(0.018, 0.030, 0.075)), fundo, raso);` : 'vec3 fundo = clima(vec3(0.018, 0.030, 0.075));'}
        vec3 c = mix(fundo, refl, F) + br * (0.35 + 0.65 * F) * (1.0 - 0.30 * uNoite);
        ${perto ? `c += (refl * 0.9 + vec3(0.25, 0.2, 0.3)) * min(cr, 0.8) * 0.55; if (uLeve < 1.5) for (int i = 0; i < 2; i++) { vec3 d = uLz[i].xyz - vP; float d2 = dot(d, d); vec3 h = normalize(d); float g = pow(max(0.0, dot(q, h)), 18.0); c += uLc[i] * (uLz[i].w / (0.35 + d2 * 1.6)) * (0.16 + 1.7 * g); }
        { vec3 lm = vec3(0.0); for (int i = 0; i < 2; i++) { vec3 d = uMag[i].xyz - vP; lm += uMagC[i] / (1.0 + dot(d, d) * uMag[i].w) * (0.10 + 0.9 * pow(max(0.0, dot(q, normalize(d))), 9.0)); } c += lm * (0.55 + 0.45 * (lin(t.rgb) * 6.0)); }
        float esp = smoothstep(7.25, 7.62, r + b.x * 0.35) * smoothstep(0.42, 0.75, texture2D(uOndas, p * 0.7 + uT * 0.012).b + 0.35 * smoothstep(7.4, 7.7, r)); c += esp * vec3(0.32, 0.22, 0.32);` : `float nev = 1.0 - exp(-max(0.0, dist - 9.0) * 0.020); vec3 hh = ceuDe(vec3(-v.x, 0.006, -v.z)); c = mix(c, clima(hh), nev);`}
        c *= 1.0 - 0.70 * uEscuro; gl_FragColor = vec4(fechar(c), 1.0);
        #include <colorspace_fragment>
          gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
      }`;
    // mistura: onde o reflexo do chefe já foi desenhado (alfa gravado por ele), a água deixa passar
    const mat = (perto) => new THREE.ShaderMaterial({ transparent: true, depthWrite: true, toneMapped: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneMinusDstAlphaFactor, blendDst: THREE.DstAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor, uniforms: uni, vertexShader: vs, fragmentShader: fs(perto) });
    const g1 = new THREE.CircleGeometry(7.75 * TAM, 72).rotateX(-Math.PI / 2), g2 = new THREE.RingGeometry(7.7 * TAM, 61, 64, 3).rotateX(-Math.PI / 2); this.agua = [new THREE.Mesh(g1, mat(true)), new THREE.Mesh(g2, mat(false))]; for (const o of this.agua) { o.position.y = ESPELHO; o.renderOrder = -4; o.frustumCulled = false; this.grupo.add(o); }
  }
  // uma pedra na água: força de 0,2 (passo) a 3 (pancada)
  onda(x, z, forca = 1) { const o = this.ondas[this.iOnda]; this.iOnda = (this.iOnda + 1) % 8; o.set(x, z, this.u.uT.value, forca * 0.5); }
  sombra(x, z, raio, forca) { this.uAgua.uSombra.value.set(x, z, raio, forca); }
  pes(x, z) { this.uAgua.uPe.value.set(x, z, 0.42, 0.5); }
  luz(i, x, y, z, cor, forca) { const l = this.luzes[i]; l.p.set(x, y, z, forca); if (cor !== null) l.c.set(cor); }

  /* ---------- fogo dos braseiros ---------- */
  #fogo() {
    const F = this.cab.fogo, g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(1, 1, 1, 6).translate(0, 0.42, 0); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv); const c = []; F.forEach((p, i) => c.push(p[0], 1.27 * TAM, p[2], i * 1.73)); g.setAttribute('lugar', new THREE.InstancedBufferAttribute(new Float32Array(c), 4)); g.instanceCount = F.length;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, toneMapped: false, uniforms: { ...this.u, uOndas: { value: this.ondasTex } },
      vertexShader: 'attribute vec4 lugar; varying vec2 v; varying float f; uniform vec3 uOlho; void main() { v = uv; f = lugar.w; vec3 d = normalize(vec3(uOlho.x - lugar.x, 0.0, uOlho.z - lugar.z)), l = vec3(d.z, 0.0, -d.x); gl_Position = projectionMatrix * viewMatrix * vec4(lugar.xyz + l * position.x * 1.2 + vec3(0.0, position.y * 1.8, 0.0) + d * 0.1, 1.0); }',
      fragmentShader: `varying vec2 v; varying float f; uniform float uT, uFase; uniform vec3 uTomF; uniform sampler2D uOndas; void main() { float t = uT * 0.95 + f; vec2 p = vec2(v.x - 0.5, v.y); float a = texture2D(uOndas, vec2(p.x * 0.42 + f, p.y * 0.26 - t * 0.36)).r - 0.5, b = texture2D(uOndas, vec2(p.x * 0.8 - f, p.y * 0.5 - t * 0.66)).g - 0.5; float n = a * 0.95 + b * 0.55; p.x += n * 0.42 * (0.15 + p.y); float w = 0.30 * pow(max(0.0, 1.0 - p.y), 0.62) * smoothstep(-0.03, 0.16, p.y), k = clamp(1.0 - abs(p.x) / max(w, 0.001), 0.0, 1.0); k = clamp(k * 1.35 + n * 1.5 - p.y * 0.72, 0.0, 1.0); k *= smoothstep(0.0, 0.05, v.y) * smoothstep(1.0, 0.8, v.y) * smoothstep(0.5, 0.36, abs(v.x - 0.5));
        vec3 c = mix(vec3(0.62, 0.06, 0.01), vec3(1.0, 0.36, 0.05), smoothstep(0.05, 0.45, k)); c = mix(c, vec3(1.0, 0.86, 0.52), smoothstep(0.42, 0.95, k)); vec3 r = uTomF * mix(0.5, 1.0, smoothstep(0.05, 0.45, k)); r = mix(r, uTomF * 0.3 + 0.7, smoothstep(0.42, 0.95, k)); float op = smoothstep(0.02, 0.30, k); gl_FragColor = vec4(mix(c, r, uFase * 0.22) * op, op * 0.8);
        #include <colorspace_fragment>
      }` }); const o = this.chamas = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; this.grupo.add(o);
  }

  /* ---------- halos: fazem o papel do brilho que vaza da luz forte ---------- */
  #brilhos() {
    const L = [], C = []; for (const p of this.cab.fogo) { L.push(p[0], 1.6 * TAM, p[2], 2.2); C.push(1, 0.42, 0.13, 0.16); } for (const p of this.cab.cristais) { L.push(p[0], p[1], p[2], 1.5 * p[3] + 0.4); C.push(0.12, 0.6, 1, 0.09); } L.push(LUA.x * 30, LUA.y * 30 + 0.8, LUA.z * 30, 17); C.push(1, 0.5, 0.5, 0.085); this.nHalo = L.length / 4; this.haloCor = new Float32Array(C); this.haloBase = Float32Array.from(C);
    const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(2, 2); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv); g.setAttribute('lugar', new THREE.InstancedBufferAttribute(new Float32Array(L), 4)); this.haloAt = new THREE.InstancedBufferAttribute(this.haloCor, 4); g.setAttribute('cor', this.haloAt); g.instanceCount = this.nHalo;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { ...this.u }, vertexShader: 'attribute vec4 lugar, cor; varying vec2 v; varying vec4 c; uniform vec3 uOlho; void main() { v = position.xy; c = cor; vec3 d = normalize(uOlho - lugar.xyz), l = normalize(cross(vec3(0.0, 1.0, 0.0), d)), u = cross(d, l); bool lua = cor.b > 0.45 && cor.b < 0.55; gl_Position = projectionMatrix * viewMatrix * vec4(lugar.xyz + (lua ? vec3(0.0) : d * 1.1) + (l * position.x + u * position.y) * lugar.w, 1.0); if (lua) gl_Position.z = -gl_Position.w * 0.999; }',
      fragmentShader: `varying vec2 v; varying vec4 c; ${GLSL} void main() { float d = max(0.0, 1.0 - length(v)); d = d * d * (0.35 + 0.65 * d); if (c.b > 0.45 && c.b < 0.55) d *= smoothstep(0.10, 0.34, length(v)) * (1.2 - 0.75 * uFase); vec3 k = c.rgb * c.a * d; k = mix(k, (k.r + k.b * 0.5) * uTomF, uFase * (c.b > 0.45 && c.b < 0.55 ? 1.0 : 0.15)); gl_FragColor = vec4(k, 1.0);
        #include <colorspace_fragment>
      }` }); const o = this.halos = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 2; this.grupo.add(o);
  }

  /* ---------- névoa rasteira e poeira de luz ---------- */
  #nevoa() {
    const L = []; for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.35, r = (12.5 + (i % 3) * 2.2) * TAM; L.push(Math.sin(a) * r, 0.75 + (i % 2) * 0.35, -Math.cos(a) * r, i * 0.37); } L.push(-2.5 * TAM, 0.8, -16.5 * TAM, 4.1, 3.2 * TAM, 0.9, -19 * TAM, 5.3);
    const g = new THREE.InstancedBufferGeometry(), b = new THREE.PlaneGeometry(2, 2); g.index = b.index; g.setAttribute('position', b.attributes.position); g.setAttribute('uv', b.attributes.uv); g.setAttribute('lugar', new THREE.InstancedBufferAttribute(new Float32Array(L), 4)); g.instanceCount = L.length / 4;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, uniforms: { ...this.u, uOndas: { value: this.ondasTex } }, vertexShader: 'attribute vec4 lugar; varying vec2 v; varying float f, a; uniform vec3 uOlho, uLua; void main() { v = position.xy; f = lugar.w; vec3 d = normalize(vec3(uOlho.x - lugar.x, 0.0, uOlho.z - lugar.z)), l = vec3(d.z, 0.0, -d.x); a = dot(-d.xz, normalize(uLua.xz)) * 0.5 + 0.5; gl_Position = projectionMatrix * viewMatrix * vec4(lugar.xyz + l * position.x * 7.0 + vec3(0.0, position.y * 1.15, 0.0), 1.0); }',
      fragmentShader: `varying vec2 v; varying float f, a; uniform sampler2D uOndas; uniform float uT; ${GLSL} void main() { float n = texture2D(uOndas, v * vec2(0.24, 0.07) + vec2(f + uT * 0.006, f * 1.7)).r + texture2D(uOndas, v * vec2(0.11, 0.05) - vec2(uT * 0.004, f)).g - 0.62; float k = smoothstep(0.0, 0.65, n) * smoothstep(1.0, 0.25, abs(v.x)) * smoothstep(1.0, 0.0, abs(v.y + 0.25) * 1.05); vec3 c = mix(vec3(0.20, 0.11, 0.38), vec3(0.95, 0.40, 0.44), a * a); gl_FragColor = vec4(clima(c), k * 0.34);
        #include <colorspace_fragment>
      }` }); const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 1; this.grupo.add(o); this.nevoa = o;
  }
  #poeira() {
    const n = 150, p = new Float32Array(n * 3), s = new Float32Array(n * 2); for (let i = 0; i < n; i++) { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random(); s[i * 2] = Math.random(); s[i * 2 + 1] = 0.4 + Math.random() * 0.6; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('s', new THREE.BufferAttribute(s, 2)); this.uPx = { value: 900 };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, uniforms: { ...this.u, uPx: this.uPx }, vertexShader: 'attribute vec2 s; varying float a, b; uniform float uT, uPx, uFase; void main() { vec3 p = fract(position + vec3(0.004, 0.012 + s.x * 0.014 + uFase * 0.03, 0.003) * uT * vec3(1.0, 1.0, s.x - 0.5)); p = (p - vec3(0.5, 0.0, 0.5)) * vec3(20.0, 5.2, 20.0); p.x += sin(uT * 0.5 + s.x * 40.0) * 0.3; p.z += cos(uT * 0.4 + s.x * 30.0) * 0.3; vec4 v = viewMatrix * vec4(p, 1.0); float d = -v.z; a = smoothstep(0.5, 1.6, d) * smoothstep(5.2, 4.0, p.y) * smoothstep(0.0, 0.5, p.y) * (0.45 + 0.55 * sin(uT * (0.8 + s.x) + s.x * 50.0)); b = s.x; gl_PointSize = clamp(uPx * 0.019 * s.y / max(d, 0.3), 1.0, 16.0); gl_Position = projectionMatrix * v; }',
      fragmentShader: `varying float a, b; uniform float uFase; uniform vec3 uTomF; void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float k = pow(max(0.0, 1.0 - d), 1.8) * max(a, 0.0); vec3 c = b < 0.6 ? vec3(1.0, 0.55, 0.42) : vec3(0.35, 0.75, 1.0); gl_FragColor = vec4(mix(c, uTomF, uFase * 0.85) * k * 0.9, 1.0);
        #include <colorspace_fragment>
      }` }); const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 4; this.grupo.add(o); this.poeira = o;
  }

  /* ---------- coroa de água: sobe quando algo pesado bate no chão ---------- */
  #coroas() {
    const n = 40, p = [], u = [], ix = []; for (let i = 0; i <= n; i++) for (let j = 0; j <= 5; j++) { const a = (i / n) * TAU; p.push(Math.cos(a), j / 5, Math.sin(a)); u.push(i / n, j / 5); } for (let i = 0; i < n; i++) for (let j = 0; j < 5; j++) { const k = i * 6 + j; ix.push(k, k + 1, k + 6, k + 1, k + 7, k + 6); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix);
    this.coroas = Array.from({ length: 3 }, () => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, uniforms: { ...this.u, uOndas: { value: this.ondasTex }, uK: { value: 1 }, uR: { value: 1 }, uH: { value: 1 }, uF: { value: 0 } },
      vertexShader: 'varying vec2 v; varying float s; uniform float uK, uR, uH; uniform vec3 uLua; void main() { v = uv; float e = 1.0 - (1.0 - uK) * (1.0 - uK), h = position.y; float r = uR * (0.35 + 0.65 * e) * (1.0 + h * h * 0.45 * e); float alt = uH * h * (2.6 * uK * (1.0 - uK) + 0.25 * (1.0 - uK)) * 1.5; vec4 w = modelMatrix * vec4(position.x * r, alt, position.z * r, 1.0); s = 0.5 + 0.5 * dot(normalize(vec3(position.x, 0.2, position.z)), uLua); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `varying vec2 v; varying float s; uniform sampler2D uOndas; uniform float uK, uF; ${GLSL} void main() { float a = texture2D(uOndas, vec2(v.x * 3.0 + uF, v.y * 0.35 - uK * 0.5 + uF)).r, b = texture2D(uOndas, vec2(v.x * 7.0, v.y * 0.6 - uK * 0.9)).g; float n = a * 0.6 + b * 0.55, k = smoothstep(0.38 + v.y * 0.40 + uK * 0.22, 0.62 + v.y * 0.38 + uK * 0.22, n + 0.25 * (1.0 - v.y)); k *= (1.0 - uK) * (1.0 - v.y * 0.35); vec3 c = mix(vec3(0.36, 0.30, 0.62), vec3(1.0, 0.78, 0.76), s * (0.35 + 0.65 * v.y)); gl_FragColor = vec4(clima(c), k * 0.85);
        #include <colorspace_fragment>
      }` }), o = new THREE.Mesh(g, m); o.visible = false; o.frustumCulled = false; o.renderOrder = 4; this.grupo.add(o); return { o, m, t: 0, dur: 0 }; }); this.iCoroa = 0;
  }
  coroa(x, z, raio = 1, altura = 1, dur = 0.8) { const c = this.coroas[this.iCoroa]; this.iCoroa = (this.iCoroa + 1) % 3; c.t = 0; c.dur = dur; c.o.position.set(x, ESPELHO, z); c.o.visible = true; const u = c.m.uniforms; u.uR.value = raio; u.uH.value = altura; u.uF.value = Math.random(); u.uK.value = 0; this.onda(x, z, 1.2 * raio + altura); }

  // 0 alta; 1 média: sem névoa nem halo da lua; 2 leve: também sem ondas, luzes na água e poeira
  mudarQualidade(q) { this.qualidade = q; this.nevoa.visible = q < 1; this.halos.geometry.instanceCount = q < 1 ? this.nHalo : this.nHalo - 1; this.poeira.visible = q < 2; this.uAgua.uLeve.value = q; }
  mudarFase(v, ja = false) { this.faseAlvo = v; if (ja) { this.fase = v; this.u.uFase.value = v; } }
  // apaga o lugar aos poucos (névoa de Caronte). esconder: com a névoa fechada nada de longe aparece, então nem desenha
  escurecer(v) { this.escuro = v; }
  anoitecer(v, ja = false) { this.noite = v; if (ja) this.velNoite = 0.5; if (ja) this.u.uNoite.value = v; }
  esconder(v) { if (!!v === !!this.oculto) return; if (v) { this.oculto = this.grupo.children.filter((o) => o !== this.agua[0] && o.visible && !this.coroas.some((c) => c.o === o)); for (const o of this.oculto) o.visible = false; } else { for (const o of this.oculto) o.visible = true; this.oculto = null; } }
  relampago(f = 1) { this.u.uRaio.value = Math.max(this.u.uRaio.value, f); }
  // dt do jogo (fica lento junto com a câmera lenta); olho = cabeça do jogador
  atualizar(dt, dtReal, olho) {
    const u = this.u, t = (this.t += dt); u.uOlho.value.copy(olho); this.ceu.position.set(olho.x, 0, olho.z); this.fase += Math.max(-dtReal * 0.6, Math.min(dtReal * 0.6, this.faseAlvo - this.fase)); u.uFase.value = this.fase * this.fase * (3 - 2 * this.fase); this.magia.atualizar(dtReal); u.uNoite.value += Math.max(-dtReal * (this.velNoite || 0.5), Math.min(dtReal * (this.velNoite || 0.5), this.noite - u.uNoite.value)); u.uEscuro.value += Math.max(-dtReal * 1.6, Math.min(dtReal * 1.1, this.escuro - u.uEscuro.value));
    u.uTreme.value = 1 + 0.10 * Math.sin(t * 9.1) + 0.07 * Math.sin(t * 14.7 + 1) + 0.05 * Math.sin(t * 23.3 + 2); u.uPulso.value = 0.85 + 0.25 * Math.sin(t * 1.1); u.uFogo.value.setRGB(1, 0.46, 0.13).lerp(u.uTomF.value, this.fase); u.uRaio.value *= Math.exp(-dtReal * (7 + 3 * u.uNoite.value)); if (u.uRaio.value < 0.004) u.uRaio.value = 0;
    const n = this.cab.fogo.length; for (let i = 0; i < this.nHalo - 1; i++) this.haloCor[i * 4 + 3] = this.haloBase[i * 4 + 3] * (i < n ? 0.9 + 0.35 * (u.uTreme.value - 1) * 3 + 0.05 * Math.sin(t * 11 + i * 2) : u.uPulso.value); this.haloAt.needsUpdate = true;
    for (const c of this.coroas) if (c.o.visible) { c.t += dt; const k = c.t / c.dur; if (k >= 1) c.o.visible = false; else c.m.uniforms.uK.value = k; }
  }
}
