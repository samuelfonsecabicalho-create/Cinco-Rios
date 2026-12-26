// Cinco Rios: personagens realistas. Lê os arquivos modelo-*.glb e anima todos com o mesmo esqueleto.
// Nada aqui é animação gravada: os pés ficam plantados e dão passos, as mãos seguem a arma (IK) e o golpe
// percorre exatamente a linha do aviso que o jogador vê. Todos olham para +Z, pés em y = 0, em metros.
import * as THREE from 'three';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4, V = (x, y, z) => new V3(x, y, z);
const lim = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), mix = (a, b, k) => a + (b - a) * k, suave = (a, b, x) => { const k = lim((x - a) / (b - a)); return k * k * (3 - 2 * k); };
const TAU = Math.PI * 2, GRAU = Math.PI / 180;
export const PASTA = './modelo-', VERSAO = 'v=3';
let relogio = { value: 0 }; export const usarRelogio = (r) => { relogio = r; };
export const leve = { value: 0 }; // 1 = sem reflexos no metal, quando o headset não dá conta

/* ---------- leitura dos arquivos ---------- */

export const modelos = {};
async function ler(nome) {
  const r = await fetch(`${PASTA}${nome}.glb?${VERSAO}`); if (!r.ok) throw new Error(`${nome}.glb: ${r.status}`);
  const b = await r.arrayBuffer(), d = new DataView(b), n = d.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 20, n))), ini = 28 + n;
  const T = { 5120: Int8Array, 5121: Uint8Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array }, C = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
  const ac = (i) => { const a = j.accessors[i], v = j.bufferViews[a.bufferView], t = T[a.componentType], c = v.byteStride ? v.byteStride / t.BYTES_PER_ELEMENT : C[a.type]; return { a: new t(b, ini + v.byteOffset, a.count * c), c, norm: !!a.normalized, item: C[a.type] }; };
  const p = j.meshes[0].primitives[0], g = new THREE.BufferGeometry(), at = (nome, k) => { const x = ac(p.attributes[k]); if (x.c === x.item) g.setAttribute(nome, new THREE.BufferAttribute(x.a, x.c, x.norm)); else g.setAttribute(nome, new THREE.InterleavedBufferAttribute(new THREE.InterleavedBuffer(x.a, x.c), x.item, 0, x.norm)); };
  at('position', 'POSITION'); at('normal', 'NORMAL'); at('uv', 'TEXCOORD_0'); at('skinIndex', 'JOINTS_0'); at('skinWeight', 'WEIGHTS_0'); g.setIndex(new THREE.BufferAttribute(ac(p.indices).a, 1)); g.boundingSphere = new THREE.Sphere(V(0, 0, 0), 60);
  const tex = await Promise.all(j.images.map(async (im, i) => { const v = j.bufferViews[im.bufferView], bm = await createImageBitmap(new Blob([new Uint8Array(b, ini + v.byteOffset, v.byteLength)], { type: im.mimeType }), { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), t = new THREE.Texture(bm); t.flipY = false; t.colorSpace = i === 0 ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = i === 0 ? 4 : 1; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t; }));
  const ossos = [], R = {}; j.skins[0].joints.forEach((k) => { const o = j.nodes[k]; ossos.push(o.name); }); const pais = {}; for (const o of j.nodes) for (const f of o.children || []) pais[j.nodes[f].name] = o.name; for (const nome of ossos) { const o = j.nodes.find((x) => x.name === nome); R[nome] = V(...o.translation); if (pais[nome]) R[nome].add(R[pais[nome]]); }
  return { nome, geo: g, tex, ossos, R, ex: j.asset.extras || {}, alfa: j.materials[0].alphaCutoff || 0, triangulos: p.indices !== undefined ? j.accessors[p.indices].count / 3 : 0 };
}
export const NOMES = ['soldado', 'escudeiro', 'arremessador', 'minotauro', 'osso', 'estela', 'caronte'];
export let pronto = false; export const pedra = { value: null };
export async function carregar(aoAvancar = () => {}) {
  let n = 0; aoAvancar(0); const rp = await fetch(`${PASTA}pedra.webp?${VERSAO}`); if (!rp.ok) throw new Error(`pedra.webp: ${rp.status}`); const bm = await createImageBitmap(await rp.blob(), { colorSpaceConversion: 'none' }), tp = new THREE.Texture(bm); tp.wrapS = tp.wrapT = THREE.RepeatWrapping; tp.anisotropy = 8; tp.minFilter = THREE.LinearMipmapLinearFilter; tp.needsUpdate = true; pedra.value = tp;
  await Promise.all(NOMES.map(async (k) => { modelos[k] = await ler(k); aoAvancar(++n / NOMES.length); })); pronto = true;
}
export function subirTexturas(render) { for (const k in modelos) for (const t of modelos[k].tex) render.initTexture(t); }

/* ---------- material: luz própria e barata, com metal, relevo, olhos acesos e morte em brasa ---------- */

export function criarMaterialReal(nome, { contorno = 0x9adbd6 } = {}) {
  const m = modelos[nome], e = ESTILO[nome], cor = (c) => new THREE.Color(c), ol = e.olhos || { p: [V(0, -9, 0), V(0, -9, 0)], r: 0.01, cor: 0xffffff }, uv = m.ex.olhos || [9, 9, 0, 0];
  const u = { uT: relogio, uOrm: { value: m.tex[2] }, uContorno: { value: cor(contorno) }, uForca: { value: 1 }, uDesfaz: { value: 0 }, uFlash: { value: 0 }, uFrio: { value: 0 }, uCristal: { value: cor(contorno) }, uBase: { value: 0.5 }, uTonto: { value: 0 }, uOlho0: { value: ol.p[0] }, uOlho1: { value: ol.p[1] }, uOlhoR: { value: ol.r }, uOlhoCor: { value: cor(ol.cor) }, uOlhoUv: { value: new THREE.Vector4(...uv) }, uFuria: { value: 0 }, uLeve: leve };
  const criar = (morre) => {
    const mat = new THREE.MeshLambertMaterial({ map: m.tex[0], normalMap: m.tex[1], side: THREE.DoubleSide, alphaTest: m.alfa || 0 }); mat.normalScale.set(1, 1); mat.userData = u;
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRep; varying float vAlt;').replace('#include <project_vertex>', '#include <project_vertex>\nvRep = position; vAlt = (modelMatrix * vec4(transformed, 1.0)).y;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vRep; varying float vAlt; uniform sampler2D uOrm; uniform vec3 uContorno, uCristal, uOlho0, uOlho1, uOlhoCor; uniform vec4 uOlhoUv; uniform float uT, uForca, uDesfaz, uFlash, uFrio, uBase, uTonto, uOlhoR, uFuria, uLeve;
        ${morre ? `float hs(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 4375.85); }
        float rd(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hs(i), hs(i + vec3(1,0,0)), f.x), mix(hs(i + vec3(0,1,0)), hs(i + vec3(1,1,0)), f.x), f.y), mix(mix(hs(i + vec3(0,0,1)), hs(i + vec3(1,0,1)), f.x), mix(hs(i + vec3(0,1,1)), hs(i + vec3(1,1,1)), f.x), f.y), f.z); }` : ''}`)
        .replace('#include <opaque_fragment>', `
        vec3 orm = texture2D(uOrm, vMapUv).rgb; float met = orm.b, ru = clamp(orm.g, 0.14, 1.0), ao = orm.r;
        vec3 vis = normalize(vViewPosition), alb = diffuseColor.rgb, f0 = mix(vec3(0.04), alb, met); float nv = saturate(dot(normal, vis)), fr = pow(1.0 - nv, 5.0);
        vec3 fz = f0 + (max(vec3(1.0 - ru), f0) - f0) * fr, rm = inverseTransformDirection(reflect(-vis, normal), viewMatrix), nm = inverseTransformDirection(normal, viewMatrix);
        vec3 brilho = vec3(0.0), lzd = outgoingLight / max(alb, vec3(0.004)); lzd = mix(vec3(dot(lzd, vec3(0.3, 0.5, 0.2))), lzd, 0.38) * vec3(1.08, 1.0, 0.98); outgoingLight = alb * lzd;
        if (uLeve < 0.5) {
        #if NUM_HEMI_LIGHTS > 0
          float w = 0.25 + ru * 0.75; vec3 amb = mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, smoothstep(-w, w, rm.y)); amb += hemisphereLights[0].skyColor * exp(-pow((rm.y - 0.12) * 5.0, 2.0)) * (1.0 - ru) * 1.3; amb = mix(vec3(dot(amb, vec3(0.3, 0.5, 0.2))), amb, 0.45); brilho += fz * amb * 0.42 * (1.25 - ru * 0.6) * ao;
        #endif
        #if NUM_DIR_LIGHTS > 0
          vec3 sl = directionalLights[0].direction, hh = normalize(sl + vis); float sh = exp2(9.0 * (1.0 - ru) + 1.5); brilho += fz * directionalLights[0].color * saturate(dot(normal, sl)) * pow(saturate(dot(normal, hh)), sh) * (sh + 8.0) * 0.035;
        #endif
        } else outgoingLight *= 1.0 + met * 2.0;
        vec3 cor = outgoingLight * (1.0 - met * 0.88) * (0.25 + 0.75 * ao) + brilho;
        float borda = pow(1.0 - nv, 3.2), pe = 1.0 - smoothstep(0.0, 1.1, vAlt);
        cor += uContorno * borda * uForca * 0.21 * (0.3 + 0.7 * saturate(nm.y * 0.6 + 0.5)) * (0.4 + 0.6 * ao);
        cor += uCristal * (pe * pe * uBase * 0.05 * (0.4 + alb) + uTonto * borda * (0.32 + 0.22 * sin(uT * 9.0)));
        vec3 a0 = vRep - uOlho0, a1 = vRep - uOlho1; float oq = uOlhoR * uOlhoR, ol = max(exp(-dot(a0, a0) / oq), exp(-dot(a1, a1) / oq)); vec2 uq = (vMapUv - uOlhoUv.xy) / max(uOlhoUv.zw, vec2(1e-5)); float no = step(0.0, uq.x) * step(uq.x, 1.0) * step(0.0, uq.y) * step(uq.y, 1.0);
        float lz = max(smoothstep(0.12, 0.75, ol), no * smoothstep(0.08, 0.5, max(alb.r, max(alb.g, alb.b)))); cor = mix(cor, uOlhoCor * (1.5 + 0.3 * sin(uT * 5.0) + uFuria), lz); cor += uOlhoCor * ol * 0.35;
        cor = mix(cor, dot(cor, vec3(0.3, 0.59, 0.11)) * vec3(0.7, 1.05, 1.5) + vec3(0.02, 0.05, 0.09), uFrio * 0.65);
        cor += vec3(1.0, 0.93, 0.82) * uFlash * (0.07 + 0.75 * borda);
        ${morre ? `float nq = rd(vRep * 9.0) * 0.6 + rd(vRep * 27.0) * 0.4 + (vRep.y - 1.0) * -0.08, lq = (uDesfaz - 0.42) * 0.72; if (nq < lq) discard;
        float bq = 1.0 - smoothstep(0.0, 0.13, nq - lq); cor = mix(cor * (1.0 - 0.55 * smoothstep(0.1, 0.9, uDesfaz)), mix(uCristal, uCristal * 0.4 + vec3(0.6, 0.52, 0.4), smoothstep(0.75, 1.0, bq)) * (0.4 + 1.7 * bq), smoothstep(0.0, 0.5, bq) * step(0.02, uDesfaz));` : ''}
        outgoingLight = cor;
        #include <opaque_fragment>`);
    };
    mat.customProgramCacheKey = () => `real-${+morre}-${m.alfa ? 1 : 0}`; return mat;
  };
  const mat = criar(false); mat.morrendo = criar(true); return mat;
}

/* ---------- contas de esqueleto (sem criar objetos no laço) ---------- */

const a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V(), a6 = V(), b1 = V(), b2 = V(), b3 = V(), mm = new M4(), q1 = new Q4(), q2 = new Q4(), q3 = new Q4(), q4 = new Q4(), eu = new THREE.Euler(), UM = new Q4(), CIMA = V(0, 1, 0);
// rotação que leva o par (eixo, lado) de repouso para o desejado
function base(q, eixo, lado) { b1.copy(eixo).normalize(); b2.copy(lado).addScaledVector(b1, -lado.dot(b1)); if (b2.lengthSq() < 1e-6) { b2.set(b1.y, b1.z, b1.x); b2.addScaledVector(b1, -b2.dot(b1)); } b2.normalize(); b3.crossVectors(b1, b2); mm.makeBasis(b1, b2, b3); return q.setFromRotationMatrix(mm); }
const euler = (q, x, y, z, o = 'YXZ') => q.setFromEuler(eu.set(x, y, z, o));
const ESPINHA = ['quadril', 'coluna', 'peito', 'pescoco', 'cabeca'];

class Corpo {
  constructor(nome, mat) {
    const m = this.m = modelos[nome]; this.nome = nome; this.e = ESTILO[nome]; this.R = m.R; this.altura = m.ex.altura; this.triangulos = m.triangulos; this.mat = mat;
    this.grupo = new THREE.Group(); this.fig = new THREE.Group(); this.grupo.add(this.fig); this.o = {}; const inv = [], l = [];
    for (const n of m.ossos) { const b = new THREE.Bone(); b.name = n; b.position.copy(m.R[n]); this.o[n] = b; l.push(b); inv.push(new M4().makeTranslation(-m.R[n].x, -m.R[n].y, -m.R[n].z)); this.fig.add(b); }
    const s = this.malha = new THREE.SkinnedMesh(m.geo, mat); s.frustumCulled = false; s.boundingSphere = new THREE.Sphere(V(0, 1, 0), 2); s.name = 'fundida'; this.fig.add(s); this.fig.updateMatrixWorld(true); s.bind(new THREE.Skeleton(l, inv), new M4());
    this.lado = m.ex.arma && m.ex.arma.mao === 'E' ? 'E' : 'D'; this.sx = this.lado === 'D' ? -1 : 1; this.fixa = nome === 'osso'; // a espada do Cavaleiro de Osso é parte da mão
    // comprimentos e bases de repouso dos membros
    this.mb = {}; for (const x of ['D', 'E']) { this.mb['b' + x] = this.#membro('braco' + x, 'ante' + x, 'mao' + x, V(0, -0.15, -1)); this.mb['p' + x] = this.#membro('coxa' + x, 'canela' + x, 'pe' + x, V(x === 'D' ? -0.2 : 0.2, 0, 1)); const c = V(...(m.ex['palma' + x] || [0, 0, 0])); if (!m.ex['palma' + x]) c.copy(m.R['mao' + x]).add(a1.copy(m.R['mao' + x]).sub(m.R['ante' + x]).normalize().multiplyScalar(0.09)); if (m.ex.arma && m.ex.arma.mao === x && nome !== 'arremessador') c.copy(m.R.arma); const k = this.mb['b' + x]; k.palma = c.clone().sub(m.R['mao' + x]); k.h0 = k.palma.clone().normalize(); k.eixo = V(...(this.e['eixo' + x] || [0, 0, 1])); k.qe = base(new Q4(), k.eixo, k.h0).invert(); }
    this.alc = this.mb.bD.l1 + this.mb.bD.l2; this.perna = this.mb.pD.l1 + this.mb.pD.l2; if (m.ex.arma) { this.w0 = V(...m.ex.arma.dir).normalize(); this.e0 = V(...m.ex.arma.fio).normalize(); this.qw = base(new Q4(), this.w0, this.e0).invert(); }
    this.meio = m.R.bracoD.clone().add(m.R.bracoE).multiplyScalar(0.5); this.P = { q: V(), qr: V(), s: V(), c: V(), gD: V(), gE: V(), w: V(0, 1, 0), fio: V(0, 0, 1), pD: V(-1, -0.5, -0.4), pE: V(1, -0.5, -0.4), duas: 0, dist: 0.3, abre: 0, avanca: 0 };
    this.pes = { D: this.#pe(-1), E: this.#pe(1) }; this.novo = true; this.fase = Math.random() * 9; this.vx = this.vz = 0; this.ox = this.oz = 0; this.pano = [0, 0, 0, 0]; this.cab = { y: 0, x: 0 }; this.wa = V(0, 1, 0); this.fa = V(0, 0, 1); this.ga = V(); this.gb = V(); this.primeira = true; this.base = V(); this.ponta = V();
  }
  #membro(a, b, c, polo) { const R = this.R, d1 = R[b].clone().sub(R[a]), d2 = R[c].clone().sub(R[b]), t = R[c].clone().sub(R[a]).normalize(), dob = d1.clone().addScaledVector(t, -d1.dot(t)); if (dob.length() > 0.035) polo = dob; const p = polo.clone(); return { a, b, c, l1: d1.length(), l2: d2.length(), q1: base(new Q4(), d1, p).invert(), q2: base(new Q4(), d2, p).invert() }; }
  #pe(s) { return { s, x: 0, z: 0, y: 0, a: 0, x0: 0, z0: 0, a0: 0, x1: 0, z1: 0, a1: 0, t: -1, dur: 0.3 }; }
  // posição de repouso de um osso, levada pelo osso pai
  #liga(n, pai) { const o = this.o[n], p = this.o[pai]; o.position.copy(this.R[n]).sub(this.R[pai]).applyQuaternion(p.quaternion).add(p.position); return o; }
  espinha() {
    const P = this.P, o = this.o; o.quadril.position.copy(this.R.quadril).add(P.q); euler(o.quadril.quaternion, P.qr.x, P.qr.y, P.qr.z);
    euler(q1, P.s.x * 0.45, P.s.y * 0.4, P.s.z * 0.45); this.#liga('coluna', 'quadril').quaternion.copy(o.quadril.quaternion).multiply(q1); euler(q1, P.s.x * 0.55, P.s.y * 0.6, P.s.z * 0.55); this.#liga('peito', 'coluna').quaternion.copy(o.coluna.quaternion).multiply(q1);
    euler(q1, P.c.x * 0.4, P.c.y * 0.4, P.c.z * 0.4); this.#liga('pescoco', 'peito').quaternion.copy(o.peito.quaternion).multiply(q1); euler(q1, P.c.x * 0.6, P.c.y * 0.6, P.c.z * 0.6); this.#liga('cabeca', 'pescoco').quaternion.copy(o.pescoco.quaternion).multiply(q1);
    for (const x of ['D', 'E']) { this.#liga('ombro' + x, 'peito').quaternion.copy(o.peito.quaternion); this.#liga('braco' + x, 'ombro' + x); this.#liga('coxa' + x, 'quadril'); }
    this.centro = (this.centro || V()).copy(o.bracoD.position).add(o.bracoE.position).multiplyScalar(0.5);
  }
  // dois ossos até o alvo, com o cotovelo (ou joelho) puxado para o lado do polo
  dobra(k, alvo, polo) {
    const o = this.o, S = o[k.a].position; a1.copy(alvo).sub(S); let d = a1.length(); const mx = (k.l1 + k.l2) * 0.992, mn = Math.abs(k.l1 - k.l2) + 0.03; if (d > mx) d = mx; if (d < mn) d = mn; a1.normalize(); const a = (k.l1 * k.l1 - k.l2 * k.l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, k.l1 * k.l1 - a * a)); a2.copy(polo).addScaledVector(a1, -polo.dot(a1)); if (a2.lengthSq() < 1e-5) a2.set(0, 0, -1).addScaledVector(a1, a1.z); a2.normalize();
    a3.copy(S).addScaledVector(a1, a).addScaledVector(a2, h); a4.copy(S).addScaledVector(a1, d); a5.copy(a3).sub(S); base(o[k.a].quaternion, a5, a2).multiply(k.q1); o[k.b].position.copy(a3); a6.copy(a4).sub(a3); base(o[k.b].quaternion, a6, a2).multiply(k.q2); o[k.c].position.copy(a4); a6.normalize(); return a6; // direção do antebraço
  }
  ombro(x, alvo) { const o = this.o, S = o['braco' + x].position, C = o['ombro' + x]; a1.copy(alvo).sub(S); const d = a1.length() / this.alc; a1.normalize(); a2.copy(a1).multiplyScalar(this.alc * (0.05 + 0.07 * suave(0.75, 1.1, d))); a2.y = Math.max(a2.y, -0.01) + Math.max(0, a1.y) * this.alc * 0.07; a3.copy(S).sub(C.position); const l = a3.length(); a4.copy(a3).add(a2).setLength(l * 1.04); a3.normalize(); S.copy(C.position).add(a4); q1.setFromUnitVectors(a3, a4.normalize()); C.quaternion.premultiply(q1); }
  // mão que segura um cabo na direção w: o pulso dobra pouco e o resto gira dentro da mão
  segurar(x, g, w, polo) {
    const k = this.mb['b' + x], o = this.o, M = o['mao' + x]; this.ombro(x, g); q3.copy(M.quaternion); if (this.primeira) q3.copy(UM); let f = null;
    for (let i = 0; i < 3; i++) { b3.copy(k.palma).applyQuaternion(q3); this._t = (this._t || V()).copy(g).sub(b3); f = this.dobra(k, this._t, polo); const c = w.dot(f), lm = 0.62; this._w = (this._w || V()).copy(w).addScaledVector(f, -c); const r = this._w.length(); if (r < 1e-3) this._w.set(f.y, -f.x, 0.2); this._w.normalize(); const cc = lim(c, -lm, lm); this._w.multiplyScalar(Math.sqrt(1 - cc * cc)).addScaledVector(f, cc); base(q3, this._w, f).multiply(k.qe); }
    M.quaternion.copy(q3); this.torcer(x); return M;
  }
  // mão presa à arma (a espada faz parte dela)
  segurarFixa(x, g, w, fio, polo) {
    const k = this.mb['b' + x], M = this.o['mao' + x]; this.ombro(x, g); let f = null; this._w = this._w || V(); this._t = this._t || V(); this._w.copy(w); q3.copy(M.quaternion);
    for (let i = 0; i < 3; i++) { b3.copy(k.palma).applyQuaternion(q3); this._t.copy(g).sub(b3); f = this.dobra(k, this._t, polo); const c = w.dot(f); this._w.copy(w); if (c < 0.12) { this._w.addScaledVector(f, -c); if (this._w.lengthSq() < 1e-4) this._w.set(0, 1, 0); this._w.normalize().multiplyScalar(0.992).addScaledVector(f, 0.12).normalize(); } base(q3, this._w, fio).multiply(this.qw); }
    M.quaternion.copy(q3); return M;
  }
  // mão solta: segue o antebraço, com uma dobra opcional
  soltar(x, g, polo, dob = 0) { const k = this.mb['b' + x], M = this.o['mao' + x]; this.ombro(x, g); b3.copy(k.h0).multiplyScalar(k.palma.length()); q3.copy(this.primeira ? UM : M.quaternion); for (let i = 0; i < 2; i++) { b3.copy(k.palma).applyQuaternion(q3); this._t = (this._t || V()).copy(g).sub(b3); this.dobra(k, this._t, polo); q3.copy(this.o['ante' + x].quaternion); if (dob) { euler(q1, dob, 0, 0); q3.multiply(q1); } } M.quaternion.copy(q3); return M; }
  // metade da torção do pulso vai para o antebraço
  torcer(x) { const A = this.o['ante' + x], M = this.o['mao' + x], k = this.mb['b' + x]; q1.copy(A.quaternion).invert().multiply(M.quaternion); a1.copy(this.R['mao' + x]).sub(this.R['ante' + x]).normalize(); const d = a1.x * q1.x + a1.y * q1.y + a1.z * q1.z; q2.set(a1.x * d, a1.y * d, a1.z * d, q1.w); if (q2.lengthSq() < 1e-6) return; q2.normalize(); if (q2.w < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w); A.quaternion.multiply(q4.copy(UM).slerp(q2, 0.45)); }
  perna_(x, tx, ty, tz, giro, pin) { const k = this.mb['p' + x], s = x === 'D' ? -1 : 1; b3.set(Math.sin(giro) + s * 0.16, 0.05, Math.cos(giro)); this._t = (this._t || V()).set(tx, ty, tz); this._p = (this._p || V()).copy(b3); this.dobra(k, this._t, this._p); euler(this.o['pe' + x].quaternion, pin, giro, 0); }
  // passos: cada pé fica plantado no chão e só anda quando o corpo se afasta dele
  passos(dt, x, z, giro, esc, y) {
    const P = this.P, E = this.e, c = Math.cos(giro), s = Math.sin(giro), nx = dt > 0 ? (x - this.ox) / dt : 0, nz = dt > 0 ? (z - this.oz) / dt : 0; if (this.novo || Math.hypot(x - this.ox, z - this.oz) > 0.8) { this.vx = this.vz = 0; this.novo = true; } else { const q = Math.min(1, dt * 9); this.vx += (nx - this.vx) * q; this.vz += (nz - this.vz) * q; } this.ox = x; this.oz = z;
    const v = Math.hypot(this.vx, this.vz); this.vel = v; const lar = E.pes[0] * (1 + P.abre), fr = E.pes[1], pl = this.perna * esc;
    for (const n of ['D', 'E']) {
      const f = this.pes[n], o = this.pes[n === 'D' ? 'E' : 'D'], lx = f.s * lar, lz = (n === this.lado ? -1 : 1) * (fr + P.avanca * 0.32), hx = x + (lx * c + lz * s) * esc + this.vx * 0.17, hz = z + (-lx * s + lz * c) * esc + this.vz * 0.17, ha = giro + f.s * E.pes[2];
      if (this.novo) { f.x = f.x1 = hx; f.z = f.z1 = hz; f.a = f.a1 = ha; f.t = -1; f.y = 0; continue; }
      let da = ha - f.a; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; const d = Math.hypot(hx - f.x, hz - f.z);
      if (f.t < 0) { if ((d > 0.13 * pl + 0.02 || Math.abs(da) > 0.42) && (o.t < 0 || o.t > 0.62) && (d >= Math.hypot(o.dx || 0, o.dz || 0) * 0.7 || d > 0.4 * pl)) { f.t = 0; f.x0 = f.x; f.z0 = f.z; f.a0 = f.a; f.dur = lim(0.34 - v * 0.05, 0.17, 0.34) * (E.peso || 1); } f.dx = hx - f.x; f.dz = hz - f.z; }
      if (f.t >= 0) { f.t += dt / f.dur; const k = Math.min(1, f.t), q = k * k * (3 - 2 * k); f.x = mix(f.x0, hx, q); f.z = mix(f.z0, hz, q); f.a = f.a0 + da0(ha, f.a0) * q; f.y = Math.sin(k * Math.PI) * lim(0.05 + v * 0.055, 0.05, 0.17) * esc; f.dx = f.dz = 0; if (k >= 1) { f.t = -1; f.y = 0; this.pisou = n; } }
    }
    this.novo = false; let baixo = 0;
    for (const n of ['D', 'E']) { const f = this.pes[n], dx = f.x - x, dz = f.z - z, lx = (dx * c - dz * s) / esc, lz = (dx * s + dz * c) / esc; let g = f.a - giro; while (g > Math.PI) g -= TAU; while (g < -Math.PI) g += TAU; f.lx = lx; f.lz = lz; f.lg = g; f.ly = this.R['pe' + n].y + f.y / esc; }
    return baixo;
  }
  pernas() {
    const o = this.o; for (const n of ['D', 'E']) { const f = this.pes[n], pin = f.t >= 0 ? 0.55 * Math.sin(Math.min(1, f.t * 1.15) * Math.PI) * lim(this.vel * 0.7, 0.2, 1) : 0; this.perna_(n, f.lx, f.ly, f.lz, f.lg, pin); }
    if (o.panoF) { // saia da armadura: balança e sai da frente das pernas
      const p = this.pano, ang = (n) => { a1.copy(o['canela' + n].position).sub(o['coxa' + n].position); return Math.atan2(a1.z, -a1.y); }, d = ang('D'), e = ang('E'), dt = this.dt || 0.014, F = Math.max(d, e, 0) * 0.85, T = Math.min(d, e, 0) * 0.85; p[1] += ((F - p[0]) * 90 - p[1] * 9) * dt; p[0] += p[1] * dt; p[3] += ((T - p[2]) * 70 - p[3] * 7) * dt; p[2] += p[3] * dt; p[0] = Math.max(p[0], F * 0.8); p[2] = Math.min(p[2], T * 0.8);
      euler(q1, -p[0], 0, 0); this.#liga('panoF', 'quadril').quaternion.copy(o.quadril.quaternion).multiply(q1); euler(q1, -p[2], 0, 0); this.#liga('panoT', 'quadril').quaternion.copy(o.quadril.quaternion).multiply(q1);
    }
  }
  // arma na mão (osso próprio): fica no punho e aponta exatamente para w
  arma() {
    const o = this.o, x = this.lado, M = o['mao' + x], P = this.P; if (!o.arma || !this.w0) return; o.arma.position.copy(this.R.arma).sub(this.R['mao' + x]).applyQuaternion(M.quaternion).add(M.position);
    if (this.fixa) o.arma.quaternion.copy(M.quaternion); else base(o.arma.quaternion, P.w, P.fio).multiply(this.qw); a1.copy(this.w0).applyQuaternion(o.arma.quaternion); const A = this.m.ex.arma; this.base.copy(o.arma.position).addScaledVector(a1, A.frente * 0.3); this.ponta.copy(o.arma.position).addScaledVector(a1, A.frente);
  }
  bracos() {
    const P = this.P, x = this.lado, y = x === 'D' ? 'E' : 'D', G = x === 'D' ? P.gD : P.gE, H = x === 'D' ? P.gE : P.gD, p1 = x === 'D' ? P.pD : P.pE, p2 = x === 'D' ? P.pE : P.pD;
    if (this.nome === 'arremessador') this.soltar(x, G, p1, P.dobD || 0); else if (this.fixa) this.segurarFixa(x, G, P.w, P.fio, p1); else this.segurar(x, G, P.w, p1); this.arma();
    if (P.duas > 0.02 && this.o.arma) { a1.copy(this.w0).applyQuaternion(this.o.arma.quaternion); this._g = (this._g || V()).copy(this.o.arma.position).addScaledVector(a1, P.dist); this._h = (this._h || V()).copy(a1); if (P.duas < 0.99) this._g.lerp(H, 1 - P.duas); this.segurar(y, this._g, this._h, p2); } else this.soltar(y, H, p2, 0);
    if (this.o.escudo) { const A = this.o.anteE; this.#liga('escudo', 'anteE').quaternion.copy(A.quaternion); if (P.esc) { const S = this.o.escudo; if (!this.qs) { a1.set(...this.m.ex.escudo); a2.copy(this.R.anteE).sub(this.R.maoE); this.qs = base(new Q4(), a1, a2).invert(); } a3.copy(P.esc).normalize(); S.quaternion.copy(base(q1, a3, CIMA)).multiply(this.qs); a4.copy(this.mb.bE.palma).applyQuaternion(this.o.maoE.quaternion).add(this.o.maoE.position).sub(S.position); S.position.addScaledVector(a4, 0.35); const f = Math.max(a4.dot(a3) * 0.65 + 0.075, 0.03); S.position.addScaledVector(a3, f); } }
    this.primeira = false;
  }
}
const da0 = (a, b) => { let d = a - b; while (d > Math.PI) d -= TAU; while (d < -Math.PI) d += TAU; return d; };

/* ---------- o jeito de cada um: guarda, golpes e peso ---------- */
// pes: [meia largura, um pé à frente, ponta para fora]. As posições das mãos são medidas em alcances de braço a partir do meio dos ombros.

const cj = (f) => f; // atalho para ler melhor
const ESTILO = {
  soldado: { olhos: { p: [V(-0.047, 1.74, 0.14), V(0.049, 1.741, 0.128)], r: 0.016, cor: 0xe6c2ff }, pes: [0.17, 0.13, 0.35], agacha: 0.1, vivo: 1.25, duas: 0, lag: 0.75, contorno: 0.8,
    guarda: cj((B, P, t) => { const a = B.alc, s = B.sx, k = Math.sin(t * 2.1), tr = Math.sin(t * 13.7) * Math.max(0, Math.sin(t * 0.9) - 0.75) * 0.5; P.q.set(0.02 * k, -0.1 + 0.012 * Math.sin(t * 2.6), 0.02); P.qr.set(0.1, -s * 0.22, 0); P.s.set(0.42 + 0.03 * k, -s * 0.25, 0.05 * k); P.c.set(-0.35 + tr, s * 0.42 + tr * 2, 0.16 * Math.sin(t * 1.3)); P.gD.set(s * 0.44 * a, -0.62 * a, 0.08 * a); P.gE.set(-s * 0.3 * a, -0.48 * a + 0.02 * k, 0.42 * a); P.w.set(s * 0.45, -0.42, 0.62); P.fio.set(0, -1, 0.4); P.pD.set(s, 0.1, -0.9); P.pE.set(-s, -0.3, -0.5); }) },
  escudeiro: { olhos: { p: [V(-0.033, 1.798, 0.152), V(0.037, 1.798, 0.152)], r: 0.017, cor: 0x7fe9ff }, pes: [0.17, 0.12, 0.3], agacha: 0.07, vivo: 0.7, duas: 0, lag: 0.7, peso: 1.15, contorno: 0.9,
    guarda: cj((B, P, t, e) => { const a = B.alc, s = B.sx, k = Math.sin(t * 1.5), ab = e.aberto; P.q.set(0, -0.07 + 0.008 * k, 0); P.qr.set(0.02, s * -0.3, 0); P.s.set(0.1 + 0.015 * k + 0.12 * ab, -s * 0.12, 0); P.c.set(-0.04, s * 0.4, 0.03 * Math.sin(t * 0.9)); P.gD.set(s * 0.5 * a, mix(-0.05, -0.55, ab) * a, mix(0.12, 0.2, ab) * a); P.w.set(s * 0.25, mix(0.85, 0.1, ab), mix(0.2, 0.9, ab)); P.fio.set(0, 0, 1); P.gE.set(-s * mix(0.02, 0.62, ab) * a, mix(-0.6, -0.66, ab) * a + 0.012 * k, mix(0.46, 0.12, ab) * a); P.pD.set(s, -0.6, -0.3); P.pE.set(-s, -0.3, -0.1); P.esc = (P.esc || V()).set(mix(-s * 0.1, -s * 0.95, ab), mix(0.05, -0.05, ab), mix(1, 0.4, ab)); }) },
  arremessador: { olhos: { p: [V(-0.034, 1.884, 0.1), V(0.037, 1.884, 0.1)], r: 0.017, cor: 0xff8a2a }, pes: [0.12, 0.09, 0.3], agacha: 0.03, vivo: 0.9, duas: 0, lag: 0.6, contorno: 0.8,
    guarda: cj((B, P, t) => { const a = B.alc, k = Math.sin(t * 1.7), r = t * 1.9; P.q.set(0, -0.03 + 0.012 * k, 0); P.qr.set(0, 0.1, 0); P.s.set(0.12 + 0.02 * k, -0.08, 0); P.c.set(0.02, 0.05 * Math.sin(t * 0.7), 0.05 * Math.sin(t * 1.1)); P.gD.set(-0.2 * a + 0.05 * Math.sin(r) * a, -0.42 * a + 0.03 * k, 0.55 * a + 0.05 * Math.cos(r) * a); P.gE.set(0.2 * a - 0.05 * Math.sin(r) * a, -0.5 * a - 0.03 * k, 0.52 * a - 0.05 * Math.cos(r) * a); P.pD.set(-1, -0.7, -0.2); P.pE.set(1, -0.7, -0.2); P.dobD = -0.35; }) },
  minotauro: { olhos: { p: [V(-0.074, 1.987, 0.248), V(0.074, 1.987, 0.246)], r: 0.02, cor: 0xff4a26 }, pes: [0.27, 0.14, 0.4], agacha: 0.12, vivo: 0.55, curva: 0.5, duas: 1, dist: 0.42, lag: 0.55, peso: 1.35, contorno: 0.75,
    guarda: cj((B, P, t) => { const a = B.alc, s = B.sx, k = Math.sin(t * 1.7); P.q.set(0.02 * Math.sin(t * 0.85), -0.12 + 0.015 * k, 0); P.qr.set(0.05, -s * 0.3, 0); P.s.set(0.3 + 0.045 * k, -s * 0.1, 0.02 * k); P.c.set(-0.3 - 0.05 * k, s * 0.36, 0.05 * Math.sin(t * 0.6)); P.gD.set(s * 0.3 * a, -0.62 * a + 0.02 * k, 0.34 * a); P.w.set(-s * 0.62, 0.62, 0.42); P.fio.set(-s * 0.4, 0, 1); P.gE.set(-s * 0.3 * a, -0.3 * a, 0.5 * a); P.pD.set(s, -0.35, -0.5); P.pE.set(-s, -0.5, -0.2); P.duas = 1; P.dist = 0.42; }) },
  osso: { olhos: { p: [V(-0.029, 1.892, 0.186), V(0.069, 1.892, 0.186)], r: 0.023, cor: 0xffb648 }, pes: [0.2, 0.17, 0.35], agacha: 0.08, vivo: 0.6, curva: 0.75, duas: 0, lag: 0.45, peso: 1.15, contorno: 0.9,
    guarda: cj((B, P, t) => { const a = B.alc, s = B.sx, k = Math.sin(t * 1.4); P.q.set(0, -0.08 + 0.01 * k, 0); P.qr.set(0.03, -s * 0.38, 0); P.s.set(0.12 + 0.02 * k, -s * 0.2, 0); P.c.set(-0.08, s * 0.55, 0.05 * Math.sin(t * 0.8)); P.gD.set(s * 0.42 * a, -0.5 * a, 0.42 * a); P.w.set(-s * 0.5, 0.78 + 0.04 * k, 0.3); P.fio.set(0, 0.3, 1); P.gE.set(-s * 0.42 * a, -0.55 * a, 0.3 * a); P.pD.set(s, -0.5, -0.5); P.pE.set(-s, -0.3, -0.7); }) },
  estela: { olhos: { p: [V(-0.02, 1.996, 0.105), V(0.02, 1.996, 0.105)], r: 0.017, cor: 0xff3b30 }, pes: [0.17, 0.2, 0.3], agacha: 0.07, vivo: 0.6, curva: 0.7, duas: 1, dist: -0.55, lag: 0.4, peso: 1.1, contorno: 0.9,
    guarda: cj((B, P, t) => { const a = B.alc, s = B.sx, k = Math.sin(t * 1.3); P.q.set(0, -0.07 + 0.01 * k, 0); P.qr.set(0.02, -s * 0.5, 0); P.s.set(0.1 + 0.015 * k, -s * 0.15, 0); P.c.set(-0.06, s * 0.62, 0.03 * k); P.gE.set(s * 0.1 * a, -0.38 * a, 0.52 * a); P.w.set(-s * 0.72, 0.66 + 0.03 * k, 0.16); P.fio.set(0, 0, 1); P.gD.set(s * 0.45 * a, -0.62 * a, 0.3 * a); P.pE.set(s, -0.6, -0.3); P.pD.set(-s, -0.5, -0.6); P.duas = 1; P.dist = -0.5; }) },
  caronte: { olhos: { p: [V(-0.097, 2.267, 0.41), V(0.032, 2.267, 0.352)], r: 0.026, cor: 0x86ff9a }, pes: [0.2, 0, 0.2], agacha: 0, vivo: 0.5, duas: 0, lag: 0.5, contorno: 0.95, eixoD: [1, 0, 0], eixoE: [-1, 0, 0] },
};
export { ESTILO };

/* ---------- um inimigo pronto para o jogo ---------- */

const L = V(), F = V(0, 0, 1), W = V(), C = V(), T0 = V();
export function criarReal(nome, mat) {
  const B = new Corpo(nome, mat), E = B.e, P = B.P, est = { aberto: 0 };
  let g = 0, tipo = 'direto', t = 0, tq = 0, morte = 0, lx = 0;
  const r = {
    real: true, corpo: B, grupo: B.grupo, malha: B.malha, altura: B.altura, triangulos: B.triangulos, juntas: null, linha: 0, olharY: 1.6, olharD: 2, base: new V3(), ponta: new V3(), brasa: null, golpeando: 0,
    // o jogo chama animar() e depois vestir(); a pose só é montada em montar(), com tudo o que se sabe
    animar(tt, gg = 0, tp = 'direto', ab = 0) { t = tt; g = gg; tipo = tp; est.aberto = ab; },
    renascer() { B.novo = true; B.primeira = true; morte = 0; B.malha.material = mat; est.aberto = 0; for (const n in B.o) B.o[n].quaternion.set(0, 0, 0, 1); },
    morrer(lado) { morte = 0.001; lx = lado || 0; B.malha.material = mat.morrendo; },
    // d: { dt, x, y, z, giro, esc, mx, mz, my, q (guarda quebrada), cansado }
    montar(d) {
      const a = B.alc, s = B.sx, dt = B.dt = Math.min(0.05, d.dt || 0), viv = E.vivo; B.passos(dt, d.x, d.z, d.giro, d.esc, d.y); P.abre = 0; P.avanca = 0; P.duas = E.duas; P.dist = E.dist || 0; P.dobD = 0;
      E.guarda(B, P, t * viv, est); // guarda: mãos medidas a partir do peito
      const andar = lim(B.vel / 1.6), pas = Math.sin((B.pes.D.t >= 0 ? B.pes.D.t : B.pes.E.t >= 0 ? 1 - B.pes.E.t : 0) * Math.PI); P.q.y -= 0.025 * andar * pas; P.s.y += 0.1 * andar * ((B.pes.D.lz || 0) - (B.pes.E.lz || 0)); P.s.x += 0.1 * andar; P.qr.y += 0.12 * ((B.pes.E.lz || 0) - (B.pes.D.lz || 0)) * andar;
      let pesoG = 0; r.golpeando = 0; C.set(0, 0, 0);
      if (g > 0 && morte <= 0) { // golpe: preparar (0 a 0.46), cortar (0.46 a 0.55), acompanhar e recolher
        pesoG = suave(0, 0.2, g) * (1 - suave(0.74, 1, g)); const alto = tipo === 'alto', baixo = tipo === 'baixo', vert = tipo === 'vertical', joga = nome === 'arremessador', th = joga ? 72 * GRAU : vert ? 90 * GRAU : alto || baixo ? 0 : r.linha;
        L.set(Math.cos(th), Math.sin(th), 0); if (Math.abs(L.y) > 0.3 ? L.y < 0 : L.x * s < 0) L.negate(); if (vert) L.x = s * 0.12; if (joga) L.x = s * Math.abs(L.x); L.normalize();
        const arma = suave(0, 0.3, g), segura = suave(0.3, 0.46, g), kq = lim((g - 0.462) / 0.088), corta = kq * kq * (1.9 - 0.9 * kq), seg = suave(0.55, 0.72, g), tre = segura * (1 - corta) * Math.sin(t * 41) * 0.012; r.golpeando = kq > 0.02 && g < 0.66 ? 1 : 0;
        const fa = mix(mix(20, 108, arma) + 12 * segura, -34, corta) - 14 * seg, fw = mix(mix(20, 108, arma) + (16 + 62 * E.lag) * (0.4 + 0.6 * segura), -58, Math.pow(corta, 1 + E.lag * 0.7)) - 22 * seg, ca = Math.cos(fa * GRAU), sa = Math.sin(fa * GRAU), cw = Math.cos(fw * GRAU), sw = Math.sin(fw * GRAU), ra = a * mix(0.62, 0.86, suave(0.2, 0.8, corta));
        const alvoY = alto ? r.olharY * 0.95 / d.esc : baixo ? 0.32 : 0, desce = baixo ? 0.34 : vert ? 0.12 * corta : 0.05, hz = L.x * s; // quanto do golpe é de lado
        P.q.y -= pesoG * (0.05 * arma + desce * (baixo ? arma : 1)); P.q.z += pesoG * (-0.09 * arma * (1 - corta) + 0.2 * (E.curva || 1) * corta); P.avanca = pesoG * corta; P.abre = pesoG * 0.25;
        const yaw = hz * s, tor = mix(0.95 * arma + 0.12 * segura, -0.85, corta) - 0.1 * seg; P.qr.y = mix(P.qr.y, yaw * tor * 0.42 * (0.35 + 0.65 * Math.abs(hz)), pesoG); P.s.y = mix(P.s.y, yaw * tor * 0.75 * (0.3 + 0.7 * Math.abs(hz)), pesoG); P.s.x = mix(P.s.x, mix(-0.24 * arma * (0.4 + L.y), (0.34 + 0.32 * Math.max(0, L.y)) * (E.curva || 1), corta) + (baixo ? 0.62 * (E.curva || 1) : 0), pesoG); P.s.z = mix(P.s.z, -L.x * 0.12 * (arma - corta), pesoG); P.c.y = mix(P.c.y, -(yaw * tor * (0.42 + 0.75)) * 0.8 * (0.35 + 0.65 * Math.abs(hz)), pesoG); P.c.x = mix(P.c.x, -P.s.x * 0.7, pesoG);
        W.set(0, 0, cw).addScaledVector(L, sw).normalize(); if (baixo) { W.y -= 0.32; W.normalize(); } T0.set(s * 0.1 * a, alto || baixo ? 0 : 0.02 * a, 0.06 * a).addScaledVector(F, ca * ra).addScaledVector(L, sa * ra * (vert ? 0.95 : 0.88)); if (L.y > 0.3) T0.x += s * 0.16 * a * arma * (1 - corta); T0.x += tre; T0.y += tre;
        const G = s < 0 ? P.gD : P.gE, H = s < 0 ? P.gE : P.gD; G.lerp(T0, pesoG); if (P.w.dot(W) < -0.86) P.w.x += 0.4 * -s; P.w.lerp(W, pesoG).normalize(); P.fio.lerp(T0.set(0, 0, sw).addScaledVector(L, -cw), pesoG); C.y = alto || baixo ? alvoY : 0; r._h = alto || baixo ? pesoG : 0;
        const pb = s < 0 ? P.pD : P.pE; pb.lerp(T0.set(s * 1.0, -0.35 - 0.4 * L.y, mix(-0.5, -0.2, corta) + 0.5 * L.y * arma), pesoG); if (!E.duas) H.lerp(T0.set(-s * mix(0.3, 0.72, corta) * a, mix(-0.12, -0.5, corta) * a, mix(0.6, -0.12, corta) * a), pesoG * (nome === 'escudeiro' ? 0.6 : 1)); if (joga) P.dobD = mix(0.5, -0.5, corta) * pesoG;
      } else r._h = 0;
      const q = d.q || 0, imp = morte > 0 ? 0 : 1; // reação: o corpo cede para o lado do golpe, a cabeça vai junto e o braço da arma é jogado
      P.s.x += d.mx * 0.8 * imp; P.s.z += d.mz * 0.85 * imp; P.s.y += d.mz * 0.55 * imp; P.c.x += d.mx * 0.9 * imp; P.c.z += d.mz * 1.0 * imp; P.c.y += d.mz * 0.7 * imp; P.q.x -= d.mz * 0.16; P.q.z += d.mx * 0.2; P.q.y -= Math.abs(d.mx) * 0.08 + Math.max(0, d.my || 0) * 0.12;
      const G = s < 0 ? P.gD : P.gE, H = s < 0 ? P.gE : P.gD; G.x -= d.mz * 0.6 * a; G.z += d.mx * 0.5 * a; G.y += Math.abs(d.mz) * 0.15 * a; H.x -= d.mz * 0.7 * a; H.z += d.mx * 0.6 * a; P.w.x -= d.mz * 0.5; P.w.z += d.mx * 0.5; P.w.normalize();
      if (q > 0.01) { const b1_ = Math.sin(t * 3.3), b2_ = Math.sin(t * 2.1 + 1); P.q.y = mix(P.q.y, -0.2 * B.perna, q); P.q.x += 0.06 * b2_ * q; P.q.z += (0.05 * b1_ - 0.1) * q; P.qr.y = mix(P.qr.y, 0, q); P.qr.x = mix(P.qr.x, 0.1, q); P.s.set(mix(P.s.x, 0.5 + 0.08 * b1_, q), mix(P.s.y, 0.12 * b2_, q), mix(P.s.z, 0.2 * b1_, q)); P.c.set(mix(P.c.x, 0.45, q), mix(P.c.y, 0.2 * b1_, q), mix(P.c.z, 0.35 * b2_, q)); G.lerp(T0.set(s * 0.42 * a, -0.86 * a, (0.12 + 0.06 * b1_) * a), q); H.lerp(T0.set(-s * 0.4 * a, -0.84 * a, (0.16 - 0.05 * b1_) * a), q); P.w.lerp(nome === 'estela' ? T0.set(s * 0.95, -0.36, -0.1) : T0.set(s * 0.45, -0.75, 0.42), q).normalize(); P.fio.lerp(T0.set(0, 0, 1), q); P.duas *= 1 - q; if (P.esc) P.esc.lerp(T0.set(-s, -0.5, 0.2), q); P.abre += 0.3 * q; }
      if (morte > 0) { // joelhos cedem, o tronco cai e os braços largam
        morte += dt; const k = suave(0, 0.75, morte), c = suave(0.12, 0.95, morte), lado = lx; P.q.y = mix(P.q.y, -0.62 * B.perna, k); P.q.z += -0.12 * k; P.q.x += -lado * 0.12 * k; P.qr.x = mix(P.qr.x, -0.18, k); P.s.set(mix(P.s.x, 0.95, c), mix(P.s.y, lado * 0.4, c), mix(P.s.z, lado * 0.4, c)); P.c.set(mix(P.c.x, 0.7, c), mix(P.c.y, 0, c), mix(P.c.z, lado * 0.5, c)); G.lerp(T0.set(s * 0.5 * a, -0.8 * a, 0.3 * a), k); H.lerp(T0.set(-s * 0.5 * a, -0.82 * a, 0.25 * a), k); P.w.lerp(T0.set(s * 0.6, -0.5, 0.5), k).normalize(); P.duas *= 1 - k; P.abre = 0.3 * k;
      } else if (g <= 0 && q < 0.5) { const alt = B.R.cabeca.y * d.esc, inc = Math.atan2(alt - r.olharY, Math.max(0.6, r.olharD)); P.c.x += lim(inc, -0.35, 0.5) * 0.6; }
      // monta de baixo para cima
      const chao = Math.max(0, -(d.y || 0)) / d.esc; P.q.y -= E.agacha * 0.4; B.espinha(); const M = B.centro; P.gD.add(M); P.gE.add(M); if (r._h > 0) { const G2 = s < 0 ? P.gD : P.gE; G2.y = mix(G2.y, C.y, r._h * 0.85); }
      B.pernas(); B.bracos(); if (chao > 0) { /* ainda saindo do chão */ }
      r.base.copy(B.base); r.ponta.copy(B.ponta); if (r.brasa) { const m = B.o.maoD; r.brasa.position.copy(B.mb.bD.palma).multiplyScalar(1.15).applyQuaternion(m.quaternion).add(m.position); if (g <= 0) r.brasa.position.lerp(T0.copy(B.mb.bE.palma).applyQuaternion(B.o.maoE.quaternion).add(B.o.maoE.position), 0.5); const f = g > 0.5 ? 0.001 + suave(0.85, 1, g) * 0.8 : 0.8 + suave(0, 0.45, g) * 0.9 + Math.sin(t * 9) * 0.06; r.brasa.scale.setScalar(morte > 0 || q > 0.5 ? 0.001 : f); }
      if (B.pisou) { r.pisou = B.pisou; B.pisou = null; }
    },
  };
  if (nome === 'arremessador') { const b = r.brasa = new THREE.Mesh(new THREE.IcosahedronGeometry(0.115, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, vertexShader: 'varying float vN; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = abs(dot(normalize(normalMatrix * normal), normalize(p.xyz))); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float vN; void main() { float k = vN * vN; vec3 c = vec3(1.0, 0.42, 0.1) * k * 1.1 + vec3(1.0, 0.8, 0.45) * smoothstep(0.8, 0.93, vN) * 1.4; gl_FragColor = vec4(c, k); }' })); B.fig.add(b); }
  r.montar({ dt: 0, x: 0, y: 0, z: 0, giro: 0, esc: 1, mx: 0, mz: 0, my: 0, q: 0 }); return r;
}

/* ---------- Caronte: corpo na 'figura', remo no 'bd', barco no grupo ---------- */

export function criarCaronteReal(mat) {
  const B = new Corpo('caronte', mat), R = B.R, o = B.o, P = B.P, grupo = new THREE.Group(), figura = new THREE.Group(), bd = new THREE.Group(), lanterna = new THREE.Group(); grupo.add(figura, lanterna, B.malha);
  bd.position.copy(R.remo).sub(V(0, 0.2, 0)); lanterna.position.copy(R.lanterna); figura.add(bd); const EXTRA = ['remo', 'lanterna', 'barco']; for (const n in o) if (!EXTRA.includes(n)) figura.add(o[n]); bd.add(o.remo); o.remo.position.set(0, 0, 0); lanterna.add(o.lanterna); o.lanterna.position.set(0, 0, 0); grupo.add(o.barco); B.grupo = grupo; figura.position.y = 0.2;
  const m = new M4(), pd = V(), pe = V(), dir = V(), livre = V(), tmp = V(), S1 = V(), qm = new Q4(); let kE = 0, tAnt = 0; const RX = -0.45, RZ = 0.47, repE = R.maoE.clone();
  const alca = (ombro, alvo, alcance) => { let melhor = alvo, nota = 1e9; for (let s = -1.15; s <= 0.55; s += 0.05) { tmp.set(RX, s, RZ).applyMatrix4(m); const d = tmp.distanceTo(ombro), n = Math.abs(s - alvo) + Math.max(0, d - alcance) * 12; if (n < nota) { nota = n; melhor = s; } } return melhor; };
  const r = { real: true, corpo: B, grupo, malha: B.malha, altura: 3.2, triangulos: B.triangulos, figura, remo: bd, lanterna, luz: null, olhar: 0,
    posar(t, giro, remo, mao, curva) {
      const dt = lim(t - tAnt, 0, 0.05); tAnt = t; figura.rotation.set(curva, giro, 0); figura.position.y = 0.2 + Math.sin(t * 1.1) * 0.012; bd.rotation.set(remo, 0, Math.sin(t * 1.1) * 0.01); bd.updateMatrix(); m.copy(bd.matrix); lanterna.rotation.set(Math.sin(t * 1.4) * 0.09, 0, Math.sin(t * 1.1) * 0.12);
      const k = Math.sin(t * 1.2), alto = suave(0.2, 1.6, remo), tras = suave(0, -0.5, remo); const cc = Math.max(0, curva), kc = cc / 0.85, y0 = R.quadril.y, z0 = R.quadril.z, dy = y0 * (1 - 0.13 * kc), dz = z0 + 0.4 * kc; P.q.set(0, 0.012 * k, 0); if (cc > 0) { P.q.y += dy * Math.cos(cc) + dz * Math.sin(cc) - y0; P.q.z += -dy * Math.sin(cc) + dz * Math.cos(cc) - z0; } P.qr.set(-curva * 0.74, -giro * 0.4, 0); P.s.set(0.06 + 0.02 * k + 0.22 * alto + curva * 1.02 - 0.22 * tras, giro * 0.42 + 0.1 * alto, 0.03 * Math.sin(t * 0.7)); P.c.set(-0.1 * alto - curva * 0.5, -giro * 0.55 + 0.06 * Math.sin(t * 0.5), 0.05 * Math.sin(t * 0.9)); B.espinha();
      for (const n of ['D', 'E']) { o['coxa' + n].quaternion.copy(o.quadril.quaternion); a1.copy(R['canela' + n]).sub(R.quadril).applyQuaternion(o.quadril.quaternion).add(o.quadril.position); o['canela' + n].position.copy(a1); o['canela' + n].quaternion.copy(o.quadril.quaternion); o['pe' + n].position.copy(a1); o['pe' + n].scale.setScalar(0.001); }
      dir.set(0, 1, 0).transformDirection(m); const sD = alca(o.bracoD.position, -0.12, B.alc * 0.96); pd.set(RX, sD, RZ).applyMatrix4(m); B.segurar('D', pd, dir, tmp.set(-1, -0.6, -0.5));
      const quer = suave(0.12, 0.6, Math.abs(remo) + Math.abs(giro) * 0.4); kE += (quer - kE) * Math.min(1, dt * 7); if (dt === 0) kE = quer; const sE = alca(o.bracoE.position, sD - 0.5, B.alc * 0.98); pe.set(RX, sE, RZ).applyMatrix4(m);
      // mão esquerda livre: palma para cima, pedindo o pedágio
      livre.copy(repE).sub(R.peito).applyQuaternion(o.peito.quaternion).add(o.peito.position); livre.x += 0.03 * Math.sin(t * 0.8); livre.y += 0.03 * Math.sin(t * 1.1 + 1) + mao * 0.5; livre.z += 0.05;
      if (kE > 0.5) { S1.lerpVectors(livre, pe, suave(0.5, 1, kE) * 0.5 + 0.5); B.segurar('E', S1, dir, tmp.set(1, -0.6, -0.4)); } else { S1.lerpVectors(livre, pe, kE); B.ombro('E', S1); B.dobra(B.mb.bE, S1, tmp.set(0.8, -0.8, -0.2)); o.maoE.quaternion.copy(o.anteE.quaternion).slerp(o.peito.quaternion, 0.5); } B.primeira = false;
    }, animar(t) { r.posar(t, Math.sin(t * 0.5) * 0.06, 0, 0, 0); } };
  grupo.updateMatrixWorld(true); r.posar(0, 0, 0, 0, 0); return r;
}

/* ---------- o que o jogador segura: luva, espada e escudo recortados do Escudeiro ---------- */

// recorta os triângulos presos a certos ossos e leva para o espaço do controle
function recortar(m, ossos, matriz, espelha = false) {
  const g = m.geo, P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, J = g.attributes.skinIndex, W = g.attributes.skinWeight, I = g.index, ids = ossos.map((n) => m.ossos.indexOf(n)), novo = new Map(), ix = [], p = [], n = [], u = [], v = V(), nm = new THREE.Matrix3().getNormalMatrix(matriz);
  const peso = (i) => { let s = 0; for (let k = 0; k < 4; k++) if (ids.includes(J.getComponent(i, k))) s += W.getComponent(i, k); return s; };
  for (let i = 0; i < I.count; i += 3) { const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; if (t.some((k) => peso(k) < 0.55)) continue; if (espelha) t.reverse(); for (const k of t) { if (!novo.has(k)) { novo.set(k, p.length / 3); v.fromBufferAttribute(P, k).applyMatrix4(matriz); p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, k).applyMatrix3(nm).normalize(); n.push(v.x, v.y, v.z); u.push(U.getX(k), U.getY(k)); } ix.push(novo.get(k)); } }
  const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); o.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); o.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); o.setIndex(ix); return o;
}
// matriz que leva (origem, eixo a, eixo b) do modelo para (0, A, B), com escala
function encaixe(o, a, b, A, B, esc) { const q = base(new Q4(), A, B).multiply(base(new Q4(), a, b).invert()); return new M4().compose(V(0, 0, 0), q, V(esc, esc, esc)).multiply(new M4().makeTranslation(-o.x, -o.y, -o.z)); }
export function pecasDoJogador() {
  const m = modelos.escudeiro, R = m.R, mat = criarMaterialReal('escudeiro', { contorno: 0x9fe8ff }); mat.userData.uBase.value = 0; mat.userData.uForca.value = 0.35; mat.userData.uOlhoR.value = 1e-4;
  const matE = criarMaterialReal('escudeiro', { contorno: 0x7ff5e6 }); matE.userData.uBase.value = 0; matE.userData.uForca.value = 1.7; matE.userData.uOlhoR.value = 1e-4;
  const w = V(...m.ex.arma.dir).normalize(), fio = V(...m.ex.arma.fio), braco = R.anteD.clone().sub(R.maoD), g = m.ex.arma.frente;
  const mao = recortar(m, ['maoD', 'anteD'], encaixe(R.arma, w, braco, V(0, 0, -1), V(0, 1, 0), 0.92)), P = mao.attributes.position; // corta a manga antes do cotovelo
  { const ix = mao.index.array, f = []; for (let i = 0; i < ix.length; i += 3) if ([0, 1, 2].every((k) => P.getY(ix[i + k]) < 0.235)) f.push(ix[i], ix[i + 1], ix[i + 2]); mao.setIndex(f); }
  const espada = recortar(m, ['arma'], encaixe(R.arma, w, fio, V(0, 1, 0), V(1, 0, 0), 0.76 / g)), e = V(...m.ex.escudo), escudo = recortar(m, ['escudo'], encaixe(R.escudo.clone(), e, R.anteE.clone().sub(R.maoE), V(0, 0, 1), V(0, 1, 0), 0.8));
  const M = (geo, mt, nome) => { const o = new THREE.Mesh(geo, mt); o.name = nome; return o; }; return { mao: () => M(mao, mat, 'mao'), espada: () => M(espada, matE, 'espada'), escudo: () => M(escudo, mat, 'escudo') };
}

/* ---------- fogo dos braseiros: duas folhas viradas para quem olha, com ruído que sobe ---------- */

export function vestirChama(o) {
  const g = new THREE.PlaneGeometry(0.72, 1.15, 1, 6); g.translate(0, 0.46, 0); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false, uniforms: { uT: relogio, uDet: pedra, uF: { value: Math.random() * 9 } },
    vertexShader: 'varying vec2 vU; void main() { vU = uv; vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz, d = normalize(vec3(cameraPosition.x - c.x, 0.0, cameraPosition.z - c.z)), l = vec3(d.z, 0.0, -d.x); gl_Position = projectionMatrix * viewMatrix * vec4(c + l * position.x + vec3(0.0, position.y, 0.0), 1.0); }',
    fragmentShader: 'varying vec2 vU; uniform float uT, uF; uniform sampler2D uDet; void main() { float t = uT + uF; vec2 p = vec2(vU.x - 0.5, vU.y); float a = texture2D(uDet, vec2(p.x * 0.5 + uF, p.y * 0.34 - t * 0.42)).r, b = texture2D(uDet, vec2(p.x * 0.9 - uF, p.y * 0.6 - t * 0.71)).r; float n = a * 0.6 + b * 0.4 - 0.5; p.x += n * 0.5 * p.y; float w = 0.36 * sqrt(max(0.0, 1.0 - p.y)) * smoothstep(-0.02, 0.18, p.y); float k = 1.0 - abs(p.x) / max(w, 0.001); k = clamp(k * 1.25 + n * 2.2 - p.y * 0.85 + 0.12, 0.0, 1.0); vec3 c = mix(vec3(0.75, 0.09, 0.01), vec3(1.0, 0.42, 0.06), smoothstep(0.1, 0.5, k)); c = mix(c, vec3(1.0, 0.86, 0.5), smoothstep(0.5, 1.0, k)); gl_FragColor = vec4(c * smoothstep(0.0, 0.35, k) * 1.25, 1.0); }' });
  o.geometry = g; o.material = m; o.renderOrder = 3; o.frustumCulled = false;
}

/* ---------- créditos (licença CC BY 4.0: é obrigatório citar) ---------- */

export const CREDITOS = [
  ['caronte', 'Caronte', 'MORZHAK // The Graveborn Hexcaller', '6', 'https://sketchfab.com/3d-models/morzhak-the-graveborn-hexcaller-45551c557b85409db07a8ce5fe3521f8'],
  ['osso', 'Cavaleiro de Osso', 'Bone Knight - Horned Skull Greatsword', 'Pigcraft', 'https://sketchfab.com/3d-models/bone-knight-horned-skull-greatsword-7969777c567545e3a19732b8498be603'],
  ['estela', 'Guardião da Estela', 'Stelae knight', 'Muru', 'https://sketchfab.com/3d-models/stelae-knight-0a795ae613f2496e955974ca37bf1e94'],
  ['minotauro', 'Minotauro', 'Minotaur Berserker - Free Game-Ready Character', 'Yury Misiyuk', 'https://sketchfab.com/3d-models/minotaur-berserker-free-game-ready-character-42da47ae59574ed5a6b86b49734294cc'],
  ['escudeiro', 'Escudeiro', 'Skeleton Lord', 'DJMaesen', 'https://sketchfab.com/3d-models/skeleton-lord-a3f7b44275cf4c489ad62c535268ac16'],
  ['soldado', 'Condenado', 'Cursed Undead Soldier Rig', 'DM-913', 'https://sketchfab.com/3d-models/cursed-undead-soldier-rig-b2e39de76b834d978adee5716aec814d'],
];
// a versão "virando brasa" do material compila antes da luta, para o primeiro inimigo vencido não travar a imagem
export function aquecedores() { return ['osso', 'soldado'].map((n) => { const m = criarMaterialReal(n), c = new Corpo(n, m.morrendo); c.grupo.position.y = -30; c.grupo.visible = false; return c.grupo; }); }
