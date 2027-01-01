// Cinco Rios: personagens realistas. Lê os arquivos modelo-*.glb e anima todos com o mesmo esqueleto.
// Nada aqui é animação gravada: os pés ficam plantados e dão passos, as mãos seguem a arma (IK) e o golpe
// percorre exatamente a linha do aviso que o jogador vê. Todos olham para +Z, pés em y = 0, em metros.
import * as THREE from 'three';

import { Danca, C as K, clipes, carregarDancas } from './danca.js?v=1';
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
  const ossos = [], R = {}, ex = j.asset.extras || {}; j.skins[0].joints.forEach((k) => { const o = j.nodes[k]; ossos.push(o.name); }); const pais = {}; for (const o of j.nodes) for (const f of o.children || []) pais[j.nodes[f].name] = o.name; for (const nome of ossos) { const o = j.nodes.find((x) => x.name === nome); R[nome] = V(...o.translation); if (pais[nome]) R[nome].add(R[pais[nome]]); }
  if (ex.arma && ossos.includes('arma')) { const k = ossos.indexOf('arma'), P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight, l = new Float32Array(P.count), d = V(...ex.arma.dir).normalize(), v = V(); for (let i = 0; i < P.count; i++) { let w = 0; for (let c = 0; c < 4; c++) if (J.getComponent(i, c) === k) w += W.getComponent(i, c); l[i] = w > 0.5 ? lim(v.fromBufferAttribute(P, i).sub(R.arma).dot(d) / ex.arma.frente) : -1; } if (!l.some((x) => x > 0.5)) { const h = ossos.indexOf('mao' + (ex.arma.mao || 'D')); for (let i = 0; i < P.count; i++) { let w = 0; for (let c = 0; c < 4; c++) if (J.getComponent(i, c) === h) w += W.getComponent(i, c); const q = v.fromBufferAttribute(P, i).sub(R.arma).dot(d) / ex.arma.frente; l[i] = w > 0.5 && q > 0.17 ? lim((q - 0.17) / 0.83) : -1; } } g.setAttribute('aLam', new THREE.BufferAttribute(l, 1)); }
  return { nome, geo: g, tex, ossos, R, ex, alfa: j.materials[0].alphaCutoff || 0, triangulos: p.indices !== undefined ? j.accessors[p.indices].count / 3 : 0 };
}
export const NOMES = ['soldado', 'escudeiro', 'arremessador', 'minotauro', 'osso', 'estela', 'caronte'];
export let pronto = false; export const pedra = { value: null };
export async function carregar(aoAvancar = () => {}) {
  let n = 0; aoAvancar(0); const rp = await fetch(`${PASTA}pedra.webp?${VERSAO}`); if (!rp.ok) throw new Error(`pedra.webp: ${rp.status}`); const bm = await createImageBitmap(await rp.blob(), { colorSpaceConversion: 'none' }), tp = new THREE.Texture(bm); tp.wrapS = tp.wrapT = THREE.RepeatWrapping; tp.anisotropy = 8; tp.minFilter = THREE.LinearMipmapLinearFilter; tp.needsUpdate = true; pedra.value = tp;
  await Promise.all([carregarDancas(), ...NOMES.map(async (k) => { modelos[k] = await ler(k); aoAvancar(++n / NOMES.length); })]); pronto = true;
}
export const partesDe = (nome) => modelos[nome];
export function subirTexturas(render) { for (const k in modelos) for (const t of modelos[k].tex) render.initTexture(t); }

/* ---------- material: luz própria e barata, com metal, relevo, olhos acesos e morte em brasa ---------- */

export function criarMaterialReal(nome, { contorno = 0x9adbd6, duelo = null } = {}) { // duelo: { cubo, lua, fase } liga reflexo do lugar, luz da lua por trás, lâmina acesa e veias
  const m = modelos[nome], e = ESTILO[nome], cor = (c) => new THREE.Color(c), ol = e.olhos || { p: [V(0, -9, 0), V(0, -9, 0)], r: 0.01, cor: 0xffffff }, uv = m.ex.olhos || [9, 9, 0, 0];
  const u = { uT: relogio, uOrm: { value: m.tex[2] }, uContorno: { value: cor(contorno) }, uForca: { value: 1 }, uDesfaz: { value: 0 }, uFlash: { value: 0 }, uFrio: { value: 0 }, uCristal: { value: cor(contorno) }, uBase: { value: 0.5 }, uTonto: { value: 0 }, uOlho0: { value: ol.p[0] }, uOlho1: { value: ol.p[1] }, uOlhoR: { value: ol.r }, uOlhoCor: { value: cor(ol.cor) }, uOlhoUv: { value: new THREE.Vector4(...uv) }, uFuria: { value: 0 }, uLeve: leve };
  if (duelo) Object.assign(u, { uCubo: { value: duelo.cubo }, uLuaD: { value: duelo.lua }, uLuaC: { value: new THREE.Color(1.0, 0.52, 0.42) }, uFase: duelo.fase, uTomF: duelo.tom, uLamC: { value: new THREE.Color(1.0, 0.42, 0.1) }, uLamF: { value: 0 }, uVeias: { value: 0 }, uAro: { value: new THREE.Color(0.4, 0.9, 1) }, uDetV: { value: duelo.ondas || pedra.value }, uQueima: { value: 0 }, uNeb: duelo.neb || { value: 0 }, uNoite: duelo.noite || { value: 0 }, uMag: duelo.mag || { value: [new THREE.Vector4(), new THREE.Vector4()] }, uMagC: duelo.magC || { value: [new THREE.Color(0, 0, 0), new THREE.Color(0, 0, 0)] }, uSelo: { value: 0 }, uCorte: { value: Array.from({ length: 4 }, () => new THREE.Vector4(0, -9, 0, 0)) }, uCorteN: { value: Array.from({ length: 4 }, () => V(0, 1, 0)) }, uCorteS: { value: Array.from({ length: 4 }, () => V(1, 0, 0)) }, uCorteC: { value: Array.from({ length: 4 }, () => new THREE.Color(1, 1, 1)) } });
  const criar = (morre) => {
    const mat = new THREE.MeshLambertMaterial({ map: m.tex[0], normalMap: m.tex[1], side: THREE.DoubleSide, alphaTest: m.alfa || 0 }); mat.normalScale.set(1, 1); mat.userData = u; if (duelo) mat.defines = { ...mat.defines, DUELO: 1 };
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRep; varying float vAlt;\n#ifdef DUELO\nattribute float aLam; varying float vLam;\n#endif').replace('#include <project_vertex>', '#include <project_vertex>\nvRep = position; vAlt = (modelMatrix * vec4(transformed, 1.0)).y;\n#ifdef DUELO\nvLam = aLam;\n#endif');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vRep; varying float vAlt; uniform sampler2D uOrm; uniform vec3 uContorno, uCristal, uOlho0, uOlho1, uOlhoCor; uniform vec4 uOlhoUv; uniform float uT, uForca, uDesfaz, uFlash, uFrio, uBase, uTonto, uOlhoR, uFuria, uLeve;
        #ifdef DUELO
        uniform samplerCube uCubo; uniform vec3 uLuaD, uLuaC, uLamC, uTomF, uAro; uniform float uFase, uLamF, uVeias, uQueima, uNeb, uNoite, uSelo; uniform vec4 uMag[2]; uniform vec3 uMagC[2]; uniform sampler2D uDetV; varying float vLam; float lu0(vec3 n) { return 0.5 + 0.5 * dot(n, normalize(vec3(0.2, 0.7, 0.6))); } uniform vec4 uCorte[4]; uniform vec3 uCorteN[4], uCorteS[4], uCorteC[4];
        #endif
        ${morre ? `float hs(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 4375.85); }
        float rd(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(hs(i), hs(i + vec3(1,0,0)), f.x), mix(hs(i + vec3(0,1,0)), hs(i + vec3(1,1,0)), f.x), f.y), mix(mix(hs(i + vec3(0,0,1)), hs(i + vec3(1,0,1)), f.x), mix(hs(i + vec3(0,1,1)), hs(i + vec3(1,1,1)), f.x), f.y), f.z); }` : ''}`)
        .replace('#include <opaque_fragment>', `
        vec3 orm = texture2D(uOrm, vMapUv).rgb; float met = orm.b, ru = clamp(orm.g, 0.14, 1.0), ao = orm.r;
        vec3 vis = normalize(vViewPosition), alb = diffuseColor.rgb, f0 = mix(vec3(0.04), alb, met); float nv = saturate(dot(normal, vis)), fr = pow(1.0 - nv, 5.0);
        vec3 fz = f0 + (max(vec3(1.0 - ru), f0) - f0) * fr, rm = inverseTransformDirection(reflect(-vis, normal), viewMatrix), nm = inverseTransformDirection(normal, viewMatrix);
        vec3 brilho = vec3(0.0), lzd = outgoingLight / max(alb, vec3(0.004)); lzd = mix(vec3(dot(lzd, vec3(0.3, 0.5, 0.2))), lzd, 0.38) * vec3(1.08, 1.0, 0.98); outgoingLight = alb * lzd;
        if (uLeve < 0.5) {
        #if NUM_HEMI_LIGHTS > 0
          #ifdef DUELO
          vec3 amb = textureLod(uCubo, rm, ru * 6.5).rgb * 1.9; amb = mix(amb, vec3(dot(amb, vec3(0.3, 0.5, 0.2))) * (uTomF * 0.8 + 0.2), uFase * 0.8); brilho += fz * amb * (1.2 - ru * 0.5) * ao;
          #else
          float w = 0.25 + ru * 0.75; vec3 amb = mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, smoothstep(-w, w, rm.y)); amb += hemisphereLights[0].skyColor * exp(-pow((rm.y - 0.12) * 5.0, 2.0)) * (1.0 - ru) * 1.3; amb = mix(vec3(dot(amb, vec3(0.3, 0.5, 0.2))), amb, 0.45); brilho += fz * amb * 0.42 * (1.25 - ru * 0.6) * ao;
          #endif
        #endif
        #if NUM_DIR_LIGHTS > 0
          vec3 sl = directionalLights[0].direction, hh = normalize(sl + vis); float sh = exp2(9.0 * (1.0 - ru) + 1.5); brilho += fz * directionalLights[0].color * saturate(dot(normal, sl)) * pow(saturate(dot(normal, hh)), sh) * (sh + 8.0) * 0.035;
        #endif
        } else outgoingLight *= 1.0 + met * 2.0;
        vec3 cor = outgoingLight * (1.0 - met * 0.88) * (0.25 + 0.75 * ao) + brilho;
        float borda = pow(1.0 - nv, 3.2), pe = 1.0 - smoothstep(0.0, 1.1, vAlt);
        cor += uContorno * borda * uForca * 0.21 * (0.3 + 0.7 * saturate(nm.y * 0.6 + 0.5)) * (0.4 + 0.6 * ao);
        cor += uCristal * (pe * pe * uBase * 0.05 * (0.4 + alb) + uTonto * borda * (0.32 + 0.22 * sin(uT * 9.0)));
        #ifdef DUELO
          float lu = dot(nm, uLuaD); vec3 luaC = mix(mix(uLuaC, vec3(0.74, 0.86, 1.06), uNoite * 0.85), uTomF * 0.75 + 0.12, uFase); cor += luaC * (alb * max(0.0, lu) * 1.5 * (1.0 - met * 0.6) + smoothstep(-0.25, 0.55, lu) * pow(1.0 - nv, 2.2) * 0.85) * (0.45 + 0.55 * ao); cor += uAro * uFase * smoothstep(-0.35, 0.6, dot(nm, normalize(vec3(-uLuaD.z, 0.25, uLuaD.x)))) * pow(1.0 - nv, 3.0) * 0.55 * ao; float cl = max(cor.r, max(cor.g, cor.b)); cor /= 1.0 + max(0.0, cl - 0.7) * 0.8;
          cor *= 1.0 - 0.30 * uNoite; for (int i = 0; i < 2; i++) { vec3 e = (viewMatrix * vec4(uMag[i].xyz, 1.0)).xyz + vViewPosition; float q = dot(e, e); cor += uMagC[i] / (1.0 + q * uMag[i].w) * ((alb * 0.9 + 0.03) * max(0.0, dot(normal, e) / sqrt(q + 0.01) * 0.75 + 0.25) + pow(1.0 - nv, 2.5) * 0.30) * (0.4 + 0.6 * ao); }
          if (uVeias > 0.01) { vec2 qv = vRep.xy * vec2(1.0, 0.8) + vRep.zx * vec2(0.8, 0.3); float vb = texture2D(uDetV, qv * 0.95).b * (0.55 + 0.9 * texture2D(uDetV, qv * 0.31 + 0.37).b), pv = 0.55 + 0.45 * sin(vRep.y * 7.0 - uT * 4.2); cor += uLamC * (smoothstep(0.42, 0.72, vb) * 2.4 + smoothstep(0.16, 0.55, vb) * 0.32) * uVeias * pv * step(vLam, -0.5) * smoothstep(0.1, 0.5, ao); }
          for (int i = 0; i < 4; i++) { float vd = uCorte[i].w; if (vd > 0.01) { vec3 e = vRep - uCorte[i].xyz; float s = dot(e, uCorteS[i]) / 0.30, y = dot(e, uCorteN[i]), z = dot(e, cross(uCorteN[i], uCorteS[i])); if (abs(s) < 1.0 && z > -0.30 && z < 0.34) { float on = texture2D(uDetV, vRep.xy * 2.6 + vRep.zy).r - 0.5, l = 0.022 * (1.0 - s * s) * (0.5 + 0.5 * vd), d = abs(y + on * 0.020); cor += mix(uCorteC[i], vec3(1.0, 0.96, 0.9), smoothstep(0.55, 1.0, vd)) * (smoothstep(l, l * 0.3, d) * 2.4 + exp(-d * 60.0) * 0.45 * (1.0 - s * s)) * vd; } } }
          if (uQueima > 0.01) { float q0 = texture2D(uDetV, vRep.xy * vec2(1.1, 0.75) + vec2(vRep.z * 0.6, -uT * 0.55)).r, q1 = texture2D(uDetV, vRep.xy * vec2(2.3, 1.6) + vec2(-vRep.z, -uT * 1.0)).g, q = smoothstep(0.42, 0.85, q0 * 0.7 + q1 * 0.45 + 0.25 * pow(1.0 - nv, 2.0)); cor = mix(cor, cor * vec3(0.55, 0.32, 0.25), q * uQueima); cor += (vec3(0.95, 0.17, 0.015) * q * 0.62 + vec3(1.0, 0.48, 0.10) * q * q * q * 0.55 + vec3(0.9, 0.20, 0.03) * pow(1.0 - nv, 2.5) * 0.45) * uQueima; }
          if (vLam >= 0.0 && uLamF > 0.01) { float fl = texture2D(uDetV, vec2(vLam * 1.1 - uT * 0.55, vRep.x * 2.0 + vRep.z)).r, ch = smoothstep(0.0, 0.12, vLam); cor = mix(cor, uLamC * (0.30 + 1.5 * smoothstep(0.42, 0.72, fl)) + vec3(1.0, 0.85, 0.7) * pow(1.0 - nv, 2.0) * 0.8 + cor * 0.5, min(1.0, uLamF) * ch * 0.85); cor += uLamC * max(0.0, uLamF - 1.0) * ch * 0.8; }
        #endif
        vec3 a0 = vRep - uOlho0, a1 = vRep - uOlho1; float oq = uOlhoR * uOlhoR, ol = max(exp(-dot(a0, a0) / oq), exp(-dot(a1, a1) / oq)); vec2 uq = (vMapUv - uOlhoUv.xy) / max(uOlhoUv.zw, vec2(1e-5)); float no = step(0.0, uq.x) * step(uq.x, 1.0) * step(0.0, uq.y) * step(uq.y, 1.0);
        float lz = max(smoothstep(0.12, 0.75, ol), no * smoothstep(0.08, 0.5, max(alb.r, max(alb.g, alb.b)))); cor = mix(cor, uOlhoCor * (1.5 + 0.3 * sin(uT * 5.0) + uFuria), lz); cor += uOlhoCor * ol * 0.35;
        cor = mix(cor, dot(cor, vec3(0.3, 0.59, 0.11)) * vec3(0.7, 1.05, 1.5) + vec3(0.02, 0.05, 0.09), uFrio * 0.65);
        #ifdef DUELO
        if (uFrio > 0.31) { float gi = texture2D(uDetV, vRep.xy * 1.9 + vRep.zy * 0.7).b, g2 = texture2D(uDetV, vRep.xy * 5.0 - vRep.zx).r, k = smoothstep(0.31, 1.0, uFrio), cr = smoothstep(0.30, 0.62, gi + 0.35 * (g2 - 0.5) + 0.25 * nm.y); cor = mix(cor, vec3(0.30, 0.72, 1.0) * (0.35 + 0.75 * lu0(nm)) + vec3(0.9, 1.0, 1.0) * pow(1.0 - nv, 2.0) * 0.7 + vec3(1.0) * smoothstep(0.72, 0.80, g2) * 0.5, cr * k * 0.72); }
        #endif
        #ifdef DUELO
        if (uSelo > 0.01) { float gr = texture2D(uDetV, vRep.xy * vec2(1.4, 1.0) + vRep.z * 0.5).r; float fx = smoothstep(0.06, 0.0, abs(fract(vRep.y * 2.2 - uT * 0.25) - 0.5) - 0.02); cor = mix(cor, dot(cor, vec3(0.33)) * vec3(1.5, 1.05, 0.45) + vec3(0.05, 0.03, 0.0), uSelo * 0.6) + vec3(1.0, 0.68, 0.18) * uSelo * (pow(1.0 - nv, 2.0) * 1.2 + fx * 0.8 + smoothstep(0.66, 0.78, gr) * 0.5); }
        #endif
        cor += vec3(1.0, 0.93, 0.82) * uFlash * (0.07 + 0.75 * borda);
        ${morre ? `float nq = rd(vRep * 9.0) * 0.6 + rd(vRep * 27.0) * 0.4 + (vRep.y - 1.0) * -0.08, lq = (uDesfaz - 0.42) * 0.72; if (nq < lq) discard;
        float bq = 1.0 - smoothstep(0.0, 0.13, nq - lq); cor = mix(cor * (1.0 - 0.55 * smoothstep(0.1, 0.9, uDesfaz)), mix(uCristal, uCristal * 0.4 + vec3(0.6, 0.52, 0.4), smoothstep(0.75, 1.0, bq)) * (0.4 + 1.7 * bq), smoothstep(0.0, 0.5, bq) * step(0.02, uDesfaz));` : ''}
        #ifdef DUELO
        if (uNeb > 0.01) cor = mix(cor, vec3(0.010, 0.046, 0.044), uNeb * smoothstep(1.95, 2.74, length(vViewPosition)));
        #endif
        outgoingLight = cor;
        #include <opaque_fragment>`).replace('#include <dithering_fragment>', `#include <dithering_fragment>
        #ifdef DUELO
        if (vAlt < 0.03) gl_FragColor.a = 0.0;
        #endif`);
    };
    mat.customProgramCacheKey = () => `real-${+morre}-${m.alfa ? 1 : 0}-${duelo ? 1 : 0}`; return mat;
  };
  const mat = criar(false); mat.morrendo = criar(true); return mat;
}

/* ---------- contas de esqueleto (sem criar objetos no laço) ---------- */

const a1 = V(), a2 = V(), a3 = V(), a4 = V(), a5 = V(), a6 = V(), b1 = V(), b2 = V(), b3 = V(), mm = new M4(), q1 = new Q4(), q2 = new Q4(), q3 = new Q4(), q4 = new Q4(), eu = new THREE.Euler(), UM = new Q4(), CIMA = V(0, 1, 0);
// rotação que leva o par (eixo, lado) de repouso para o desejado
function base(q, eixo, lado) { b1.copy(eixo).normalize(); b2.copy(lado).addScaledVector(b1, -lado.dot(b1)); if (b2.lengthSq() < 1e-6) { b2.set(b1.y, b1.z, b1.x); b2.addScaledVector(b1, -b2.dot(b1)); } b2.normalize(); b3.crossVectors(b1, b2); mm.makeBasis(b1, b2, b3); return q.setFromRotationMatrix(mm); }
const euler = (q, x, y, z, o = 'YXZ') => q.setFromEuler(eu.set(x, y, z, o));
// [osso, pai, [rad/s, sumiço em s, rad/s durante o corte]]
const JUNTAS = [['quadril', null, [24, 0.06]], ['coluna', 'quadril', [18, 0.06]], ['peito', 'coluna', [18, 0.06]], ['pescoco', 'peito', [15, 0.07]], ['cabeca', 'pescoco', [15, 0.07]], ...['D', 'E'].flatMap((x) => [['ombro' + x, 'peito', [14, 0.06, 22]], ['braco' + x, 'ombro' + x, [25, 0.05, 38]], ['ante' + x, 'braco' + x, [27, 0.05, 42]], ['mao' + x, 'ante' + x, [30, 0.05, 140]], ['coxa' + x, 'quadril', [16, 0.06]], ['canela' + x, 'coxa' + x, [18, 0.06]], ['pe' + x, 'canela' + x, [26, 0.05]]]), ['arma', 'mao?', [30, 0.05, 120]]];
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
  // tronco vindo da dança: giros do clipe, com as reações e poses somadas por cima, de baixo para cima
  espinhaDanca(d) {
    const P = this.P, o = this.o, le = (q, i) => q.set(d[i], d[i + 1], d[i + 2], d[i + 3]), L = this.perna; o.quadril.position.set(this.R.quadril.x + d[0] * L + P.q.x, this.R.quadril.y + d[1] * L + P.q.y, this.R.quadril.z + d[2] * L + P.q.z); euler(q1, P.qr.x, P.qr.y, P.qr.z); o.quadril.quaternion.copy(q1).multiply(le(q2, K.qQuadril));
    euler(q4, P.s.x * 0.45, P.s.y * 0.4, P.s.z * 0.45); q1.multiply(q4); this.#liga('coluna', 'quadril').quaternion.copy(q1).multiply(le(q2, K.qColuna)); euler(q4, P.s.x * 0.55, P.s.y * 0.6, P.s.z * 0.55); q1.multiply(q4); this.#liga('peito', 'coluna').quaternion.copy(q1).multiply(le(q2, K.qPeito));
    euler(q4, P.c.x * 0.4, P.c.y * 0.4, P.c.z * 0.4); q1.multiply(q4); this.#liga('pescoco', 'peito').quaternion.copy(q1).multiply(le(q2, K.qPescoco)); euler(q4, P.c.x * 0.6, P.c.y * 0.6, P.c.z * 0.6); q1.multiply(q4); this.#liga('cabeca', 'pescoco').quaternion.copy(q1).multiply(le(q2, K.qCabeca));
    this.fixarOmbros();
  }
  fixarOmbros() { const o = this.o; for (const x of ['D', 'E']) { this.#liga('ombro' + x, 'peito').quaternion.copy(o.peito.quaternion); this.#liga('braco' + x, 'ombro' + x); this.#liga('coxa' + x, 'quadril'); } this.centro = (this.centro || V()).copy(o.bracoD.position).add(o.bracoE.position).multiplyScalar(0.5); }
  // rede de segurança contra saltos: nenhum osso gira mais rápido do que um corpo gira. O que passar do limite vira uma sobra que some em um décimo de segundo
  suavizar(dt, corte) {
    const o = this.o, E = this.sv || (this.sv = JUNTAS.filter((j) => o[j[0]]).map(([n, pai, v]) => ({ n, pai: pai === 'mao?' ? 'mao' + this.lado : pai, v, ant: new Q4(), sob: new Q4(), T: new Q4(), P: V(), novo: true }))), por = this._sp || (this._sp = Object.fromEntries(E.map((e) => [e.n, e]))), ini = this.primeiraS !== false || dt <= 0; this.primeiraS = dt <= 0;
    const q = o.quadril, D = this.dq || (this.dq = { ant: V(), sob: V() }); for (const e of E) { e.T.copy(o[e.n].quaternion); e.P.copy(o[e.n].position); }
    if (ini) { D.sob.set(0, 0, 0); D.ant.copy(q.position); } else { a1.copy(q.position).add(D.sob); a2.subVectors(a1, D.ant); const l = a2.length(), m = dt * 5.5; if (l > m) { a1.copy(D.ant).addScaledVector(a2, m / l); D.sob.subVectors(a1, q.position); } q.position.copy(a1); D.ant.copy(a1); D.sob.multiplyScalar(Math.exp(-dt / 0.07)); }
    for (const e of E) {
      const b = o[e.n], p = e.pai ? por[e.pai] : null, solto = this.fixa ? e.n === 'mao' + this.lado : e.n === 'arma'; if (p && !solto) q1.copy(p.T).invert().multiply(e.T); else q1.copy(e.T); if (ini) { e.sob.copy(UM); e.ant.copy(q1); }
      else { q2.copy(e.sob).multiply(q1); if (q2.dot(e.ant) < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w); const an = e.ant.angleTo(q2), m = dt * (corte && e.v[2] ? e.v[2] : e.v[0]); if (an > m) { q3.copy(e.ant).slerp(q2, m / an); q2.copy(q3); e.sob.copy(q3).multiply(q4.copy(q1).invert()); } e.ant.copy(q2); e.sob.slerp(UM, 1 - Math.exp(-dt / (corte && e.v[2] ? (e.v[2] > 100 ? 0.018 : 0.03) : e.v[1]))); q1.copy(q2); }
      if (p) { const B = o[e.pai]; a1.subVectors(e.P, p.P).applyQuaternion(q3.copy(p.T).invert()).applyQuaternion(B.quaternion); b.position.copy(B.position).add(a1); if (solto) b.quaternion.copy(q1); else b.quaternion.copy(B.quaternion).multiply(q1); } else b.quaternion.copy(q1);
    }
    if (o.arma && this.w0) { const A = this.m.ex.arma; a1.copy(this.w0).applyQuaternion(o.arma.quaternion); this.base.copy(o.arma.position).addScaledVector(a1, A.frente * 0.3); this.ponta.copy(o.arma.position).addScaledVector(a1, A.frente); }
  }
  // o limite de giro não pode arrastar um pé plantado: refaz a perna até o pé, com o joelho no plano já suavizado
  firmar(d, pes) {
    const o = this.o, S = this._sp; for (const n of ['D', 'E']) { const f = pes[n]; f.firme = f.preso || f.s >= 0 ? Math.min(1, (f.firme || 0) + this.dt / 0.07) : 0; if (f.firme <= 0) continue; const k = this.mb['p' + n], co = o['coxa' + n], ca = o['canela' + n], pe = o['pe' + n], pq = (this._pq || (this._pq = new Q4())).copy(pe.quaternion);
      this._t = (this._t || V()).set(f.lx, f.ly, f.lz); if (f.firme < 1) this._t.lerp(pe.position, 1 - f.firme); this._p = (this._p || V()).copy(ca.position).sub(co.position).addScaledVector(a1.copy(pe.position).sub(co.position).normalize(), -a1.dot(this._p.copy(ca.position).sub(co.position))); if (this._p.lengthSq() < 1e-4) this._p.set(d[K['j' + n]], d[K['j' + n] + 1], d[K['j' + n] + 2]); this.dobra(k, this._t, this._p.normalize()); pe.quaternion.copy(pq);
      if (S) { q1.copy(o.quadril.quaternion).invert().multiply(co.quaternion); S['coxa' + n].ant.copy(q1); q1.copy(co.quaternion).invert().multiply(ca.quaternion); S['canela' + n].ant.copy(q1); q1.copy(ca.quaternion).invert().multiply(pe.quaternion); S['pe' + n].ant.copy(q1); } }
  }
  // vira a cabeça para um ponto (no espaço do corpo), com o pescoço ajudando; k: quanto obedece
  olhar(alvo, k, max = 1.05) {
    const o = this.o; if (k < 0.01) return; a1.copy(alvo).sub(o.cabeca.position).normalize(); a2.set(0, 0, 1).applyQuaternion(o.cabeca.quaternion); const an = Math.acos(lim(a1.dot(a2), -1, 1)); if (an < 1e-3) return; q1.setFromUnitVectors(a2, a1); const f = k * Math.min(1, max / an); q2.copy(UM).slerp(q1, f * 0.45); o.pescoco.quaternion.premultiply(q2); q2.copy(UM).slerp(q1, f); q3.copy(o.cabeca.quaternion).premultiply(q2); this.#liga('cabeca', 'pescoco').quaternion.copy(q3);
  }
  // pernas até os pés da dança, com o quadril descendo se algum pé plantado ficar longe demais
  baixarQuadril(d, pes) { const o = this.o; let desce = 0; for (const n of ['D', 'E']) { const f = pes[n], k = this.mb['p' + n], S = o['coxa' + n].position, m = (k.l1 + k.l2) * 0.985, h = Math.hypot(f.lx - S.x, f.lz - S.z), mxy = f.ly + Math.sqrt(Math.max(0.01, m * m - h * h)); if (f.preso || f.s >= 0) desce = Math.min(desce, mxy - S.y); } this.desce = this.desce === undefined || !this.dt ? desce : this.desce + (desce - this.desce) * Math.min(1, this.dt * 22); return this.desce; }
  pernasDanca(d, pes) {
    for (const n of ['D', 'E']) { const f = pes[n], k = this.mb['p' + n], i = K['j' + n], q = K['qPe' + n]; this._t = (this._t || V()).set(f.lx, f.ly, f.lz); this._p = (this._p || V()).set(d[i], d[i + 1], d[i + 2]); this.dobra(k, this._t, this._p); q1.set(d[q], d[q + 1], d[q + 2], d[q + 3]); euler(q2, 0, f.lg, 0); this.o['pe' + n].quaternion.copy(q2).multiply(q1); }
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
    for (let i = 0; i < 8; i++) { b3.copy(k.palma).applyQuaternion(q3); this._t = (this._t || V()).copy(g).sub(b3); f = this.dobra(k, this._t, polo); const c = w.dot(f), lm = 0.62; this._w = (this._w || V()).copy(w).addScaledVector(f, -c); const r = this._w.length(); if (r < 1e-3) this._w.set(f.y, -f.x, 0.2); this._w.normalize(); const cc = lim(c, -lm, lm); this._w.multiplyScalar(Math.sqrt(1 - cc * cc)).addScaledVector(f, cc); base(this._qa || (this._qa = new Q4()), this._w, f).multiply(k.qe); q3.slerp(this._qa, 0.5); }
    M.quaternion.copy(q3); this.torcer(x); return M;
  }
  // mão presa à arma (a espada faz parte dela)
  segurarFixa(x, g, w, fio, polo) {
    const k = this.mb['b' + x], M = this.o['mao' + x]; this.ombro(x, g); let f = null; this._w = this._w || V(); this._t = this._t || V(); this._w.copy(w); q3.copy(M.quaternion);
    for (let i = 0; i < 8; i++) { b3.copy(k.palma).applyQuaternion(q3); this._t.copy(g).sub(b3); f = this.dobra(k, this._t, polo); const c = w.dot(f); this._w.copy(w); if (c < 0.12) { this._w.addScaledVector(f, -c); if (this._w.lengthSq() < 1e-4) this._w.set(0, 1, 0); this._w.normalize().multiplyScalar(0.992).addScaledVector(f, 0.12).normalize(); } base(this._qa || (this._qa = new Q4()), this._w, fio).multiply(this.qw); q3.slerp(this._qa, 0.5); }
    M.quaternion.copy(q3); return M;
  }
  /* braços dos chefes: conta direta, sem voltas, para a mão nunca tremer */
  // lado do cotovelo com memória: quando o pedido é ambíguo, fica onde estava
  cotovelo(k, S, g, polo) { const u = (this._u || (this._u = V())).copy(g).sub(S), d = u.length() || 1; u.multiplyScalar(1 / d); const n = (this._n || (this._n = V())).copy(polo).addScaledVector(u, -polo.dot(u)), l = n.length(), m = k.pl || (k.pl = V()); if (!k.pf || this.primeira) { k.pf = true; m.copy(l > 1e-3 ? n : CIMA).normalize(); } m.addScaledVector(u, -m.dot(u)); if (m.lengthSq() < 1e-4) m.copy(n); m.normalize(); if (l > 1e-3) { n.multiplyScalar(1 / l); if (m.dot(n) < -0.95) m.addScaledVector(this._z2 || (this._z2 = V(0, -0.3, -0.2)), 1); m.lerp(n, Math.min(1, (this.dt || 0.014) * 26 * Math.min(1, l * 2.2))).normalize(); } return m; }
  // direção do antebraço se o pulso estivesse no cabo: serve de base para girar a mão
  antebraco(k, S, g, m) { const u = this._u; const d = lim(u.copy(g).sub(S).length(), Math.abs(k.l1 - k.l2) + 0.05, (k.l1 + k.l2) * 0.98); u.normalize(); const a = (k.l1 * k.l1 - k.l2 * k.l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, k.l1 * k.l1 - a * a)), f = this._f || (this._f = V()); return f.copy(u).multiplyScalar(d - a).addScaledVector(m, -h).normalize(); }
  // o cabo não chega perto demais do ombro: o braço precisa de espaço para dobrar
  afastar(S, g) { const u = (this._u || (this._u = V())).copy(g).sub(S), d = u.length(), mn = this.alc * 0.46; if (d < mn) { const k = d / mn; g.copy(S).addScaledVector(d > 0.02 ? u.multiplyScalar(1 / d) : u.set(0, -0.4, 0.9), mn * (0.72 + 0.28 * k)); } return g; }
  maoArma(x, g0, w, fio, polo, fixa) {
    const k = this.mb['b' + x], o = this.o, M = o['mao' + x], g = (this['_gg' + x] || (this['_gg' + x] = V())).copy(g0); this.ombro(x, g); const S = o[k.a].position; this.afastar(S, g); const m = this.cotovelo(k, S, g, polo), f = this.antebraco(k, S, g, m), W_ = this._w || (this._w = V()); this._qa = this._qa || new Q4();
    if (fixa) { const c = w.dot(f); W_.copy(w); if (c < 0.12) { W_.addScaledVector(f, -c); if (W_.lengthSq() < 1e-4) W_.set(0, 1, 0); W_.normalize().multiplyScalar(0.992).addScaledVector(f, 0.12).normalize(); } base(this._qa, W_, fio).multiply(this.qw); }
    else { const c = w.dot(f), lm = 0.62; W_.copy(w).addScaledVector(f, -c); const r = W_.length(); if (r < 1e-3) W_.set(f.y, -f.x, 0.2); W_.normalize(); const cc = lim(c, -lm, lm) * suave(0, 0.25, r); W_.multiplyScalar(Math.sqrt(1 - cc * cc)).addScaledVector(f, cc); base(this._qa, W_, f).multiply(k.qe); }
    if (this.primeira || !k.qm) (k.qm = k.qm || new Q4()).copy(this._qa); else { const an = k.qm.angleTo(this._qa), mx = (this.dt || 0.014) * 34; k.qm.slerp(this._qa, Math.min(1, Math.min(0.75, an > 0 ? mx / an : 1))); } q3.copy(k.qm);
    b3.copy(k.palma).applyQuaternion(q3); this._t = (this._t || V()).copy(g).sub(b3); this._p2 = (this._p2 || V()).copy(m); this.dobra(k, this._t, this._p2); M.quaternion.copy(q3); if (!fixa) this.torcer(x); return M;
  }
  // mão solta: segue o antebraço, com uma dobra opcional
  soltar(x, g, polo, dob = 0) { const k = this.mb['b' + x], M = this.o['mao' + x]; this.ombro(x, g); b3.copy(k.h0).multiplyScalar(k.palma.length()); q3.copy(this.primeira ? UM : M.quaternion); for (let i = 0; i < 2; i++) { b3.copy(k.palma).applyQuaternion(q3); this._t = (this._t || V()).copy(g).sub(b3); this.dobra(k, this._t, polo); q3.copy(this.o['ante' + x].quaternion); if (dob) { euler(q1, dob, 0, 0); q3.multiply(q1); } } M.quaternion.copy(q3); return M; }
  // metade da torção do pulso vai para o antebraço
  torcer(x) { const A = this.o['ante' + x], M = this.o['mao' + x], k = this.mb['b' + x]; q1.copy(A.quaternion).invert().multiply(M.quaternion); a1.copy(this.R['mao' + x]).sub(this.R['ante' + x]).normalize(); const d = a1.x * q1.x + a1.y * q1.y + a1.z * q1.z; q2.set(a1.x * d, a1.y * d, a1.z * d, q1.w); if (q2.lengthSq() < 1e-6) return; q2.normalize(); if (q2.w < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w); A.quaternion.multiply(q4.copy(UM).slerp(q2, 0.45)); }
  perna_(x, tx, ty, tz, giro, pin) { const k = this.mb['p' + x], s = x === 'D' ? -1 : 1; b3.set(Math.sin(giro) + s * 0.16, 0.05, Math.cos(giro)); this._t = (this._t || V()).set(tx, ty, tz); this._p = (this._p || V()).copy(b3); this.dobra(k, this._t, this._p); euler(this.o['pe' + x].quaternion, pin, giro, 0); }
  // passos: cada pé fica plantado no chão e só anda quando o corpo se afasta dele
  passos(dt, x, z, giro, esc, y) {
    const P = this.P, E = this.e, c = Math.cos(giro), s = Math.sin(giro), nx = dt > 0 ? (x - this.ox) / dt : 0, nz = dt > 0 ? (z - this.oz) / dt : 0; if (this.novo || Math.hypot(x - this.ox, z - this.oz) > 0.8) { this.vx = this.vz = 0; this.novo = true; } else { const q = Math.min(1, dt * 9); this.vx += (nx - this.vx) * q; this.vz += (nz - this.vz) * q; } this.ox = x; this.oz = z;
    const v = Math.hypot(this.vx, this.vz); this.vel = v; if (this.e.flutua) { const l = this.lv || (this.lv = { x: 0, z: 0 }); l.x = this.vx * c - this.vz * s; l.z = this.vx * s + this.vz * c; } const lar = E.pes[0] * (1 + P.abre), fr = E.pes[1], pl = this.perna * esc;
    for (const n of ['D', 'E']) {
      const f = this.pes[n], o = this.pes[n === 'D' ? 'E' : 'D'], lx = f.s * lar, lz = (n === this.lado ? -1 : 1) * (fr + P.avanca * 0.32), hx = x + (lx * c + lz * s) * esc + this.vx * 0.17, hz = z + (-lx * s + lz * c) * esc + this.vz * 0.17, ha = giro + f.s * E.pes[2];
      if (this.novo) { f.x = f.x1 = hx; f.z = f.z1 = hz; f.a = f.a1 = ha; f.t = -1; f.y = 0; continue; }
      let da = ha - f.a; while (da > Math.PI) da -= TAU; while (da < -Math.PI) da += TAU; const d = Math.hypot(hx - f.x, hz - f.z);
      if (f.t < 0) { if ((d > 0.13 * pl + 0.02 || Math.abs(da) > 0.42) && (o.t < 0 || o.t > 0.62) && (d >= Math.hypot(o.dx || 0, o.dz || 0) * 0.7 || d > 0.4 * pl)) { f.t = 0; f.x0 = f.x; f.z0 = f.z; f.a0 = f.a; f.dur = lim(0.34 - v * 0.05, 0.17, 0.34) * (E.peso || 1); } f.dx = hx - f.x; f.dz = hz - f.z; }
      if (f.t >= 0) { f.t += dt / f.dur; const k = Math.min(1, f.t), q = k * k * (3 - 2 * k); f.x = mix(f.x0, hx, q); f.z = mix(f.z0, hz, q); f.a = f.a0 + da0(ha, f.a0) * q; f.y = Math.sin(k * Math.PI) * lim(0.05 + v * 0.055, 0.05, 0.17) * esc; f.dx = f.dz = 0; if (k >= 1) { f.t = -1; f.y = 0; if (!E.flutua) this.pisou = n; } }
    }
    this.novo = false; let baixo = 0;
    for (const n of ['D', 'E']) { const f = this.pes[n], dx = f.x - x, dz = f.z - z, lx = (dx * c - dz * s) / esc, lz = (dx * s + dz * c) / esc; let g = f.a - giro; while (g > Math.PI) g -= TAU; while (g < -Math.PI) g += TAU; f.lx = lx; f.lz = lz; f.lg = g; f.ly = this.R['pe' + n].y + f.y / esc; }
    return baixo;
  }
  pernas() {
    const o = this.o, tk = this.encolhe || 0;
    if (this.e.flutua) { const p = this.pano, dt = this.dt || 0.014, l = this.lv || (this.lv = { x: 0, z: 0 }), ax = lim(l.z * 0.24, -0.6, 0.6) + 0.05 * Math.sin(this.tf = (this.tf || 0) + dt * 1.7), az = lim(l.x * 0.20, -0.5, 0.5) + 0.04 * Math.sin(this.tf * 0.7 + 1); p[1] += ((ax - p[0]) * 34 - p[1] * 6.5) * dt; p[0] += p[1] * dt; p[3] += ((az - p[2]) * 34 - p[3] * 6.5) * dt; p[2] += p[3] * dt;
      for (const x of ['D', 'E']) { const q = o['coxa' + x]; euler(q1, p[0] * 0.45, 0, -p[2] * 0.45); q.quaternion.copy(o.quadril.quaternion).multiply(q1); euler(q1, p[0] * 0.75 + 0.03 * Math.sin(this.tf * 1.9 + (x === 'D' ? 0 : 1.4)), 0, -p[2] * 0.75); this.#liga('canela' + x, 'coxa' + x).quaternion.copy(q.quaternion).multiply(q1); euler(q1, p[0] * 0.4, 0, 0); this.#liga('pe' + x, 'canela' + x).quaternion.copy(o['canela' + x].quaternion).multiply(q1); } return; }
    for (const n of ['D', 'E']) { const f = this.pes[n]; if (tk > 0) { f.ly += tk * (n === 'D' ? 0.34 : 0.22); f.lz = mix(f.lz, n === 'D' ? -0.12 : 0.16, tk); f.lx = mix(f.lx, f.s * 0.16, tk); } const pin = f.t >= 0 ? 0.55 * Math.sin(Math.min(1, f.t * 1.15) * Math.PI) * lim(this.vel * 0.7, 0.2, 1) : 0; this.perna_(n, f.lx, f.ly, f.lz, f.lg, pin); }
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
    if (this.nome === 'arremessador') this.soltar(x, G, p1, P.dobD || 0); else if (this.danca) this.maoArma(x, G, P.w, P.fio, p1, this.fixa); else if (this.fixa) this.segurarFixa(x, G, P.w, P.fio, p1); else this.segurar(x, G, P.w, p1); this.arma();
    if (P.duas > 0.02 && this.o.arma) { a1.copy(this.w0).applyQuaternion(this.o.arma.quaternion); this._g = (this._g || V()).copy(this.o.arma.position).addScaledVector(a1, P.dist); this._h = (this._h || V()).copy(a1); if (P.duas < 0.99) this._g.lerp(H, 1 - P.duas); if (this.danca) this.maoArma(y, this._g, this._h, null, p2, false); else this.segurar(y, this._g, this._h, p2); } else this.soltar(y, H, p2, 0);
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
  // Caronte fora do barco: flutua sobre a água e luta com o remo nas duas mãos
  barqueiro: { olhos: { p: [V(-0.097, 2.267, 0.41), V(0.032, 2.267, 0.352)], r: 0.026, cor: 0x86ff9a }, pes: [0.2, 0.05, 0.2], agacha: 0, vivo: 0.7, curva: 0.85, duas: 1, dist: -0.62, lag: 0.5, contorno: 0.95, flutua: true, eixoD: [1, 0, 0], eixoE: [-1, 0, 0],
    guarda: cj((B, P, t) => { const a = B.alc, s = B.sx, k = Math.sin(t * 1.6), k2 = Math.sin(t * 1.1 + 1); P.q.set(0.02 * k2, 0.13 + 0.035 * k, 0); P.qr.set(0.05, -s * 0.30, 0.02 * k2); P.s.set(0.14 + 0.03 * k, -s * 0.16, 0.02 * k2); P.c.set(-0.10, s * 0.44, 0.05 * k2); P.gD.set(s * 0.50 * a, -0.42 * a + 0.02 * k, 0.72 * a); P.w.set(-s * 0.42, 0.88, 0.20 + 0.03 * k); P.fio.set(0, 0, 1); P.gE.set(-s * 0.2 * a, -0.75 * a, 0.6 * a); P.pD.set(s, -0.7, -0.4); P.pE.set(-s, -0.7, -0.3); P.duas = 1; P.dist = -0.62; }) },
  caronte: { olhos: { p: [V(-0.097, 2.267, 0.41), V(0.032, 2.267, 0.352)], r: 0.026, cor: 0x86ff9a }, pes: [0.2, 0, 0.2], agacha: 0, vivo: 0.5, duas: 0, lag: 0.5, contorno: 0.95, eixoD: [1, 0, 0], eixoE: [-1, 0, 0] },
};
export { ESTILO };

/* ---------- poses inteiras: entram por cima da guarda, com peso k ---------- */
// mãos em alcances de braço a partir do meio dos ombros; w = para onde a lâmina aponta

const VP = ['q', 'qr', 's', 'c', 'gD', 'gE', 'w', 'fio', 'pD', 'pE'], SP = ['duas', 'dist', 'abre', 'avanca'];
const vai = (v, x, y, z, k, T) => v.lerp(T.set(x, y, z), k);
const POSES = {
  // anda com a ponta da espada riscando a água atrás dele
  arrasta(P, a, s, t, k, T) { const b = Math.sin(t * 2.2); P.q.y = mix(P.q.y, -0.05, k); vai(P.qr, 0.06, s * 0.12, 0, k, T); vai(P.s, 0.20 + 0.02 * b, s * 0.22, 0.04 * b, k, T); vai(P.c, -0.12, -s * 0.30, 0, k, T); const G = s < 0 ? P.gD : P.gE, H = s < 0 ? P.gE : P.gD; vai(G, s * 0.52 * a, -0.86 * a, -0.26 * a, k, T); vai(H, -s * 0.40 * a, -0.82 * a, (0.10 + 0.10 * b) * a, k, T); vai(P.w, s * 0.30, -0.50, -0.80, k, T); P.w.normalize(); vai(P.fio, 0, -1, 0.3, k, T); },
  // braços abertos, peito para fora, treme
  grito(P, a, s, t, k, T) { const tr = Math.sin(t * 47) * 0.02, t2 = Math.sin(t * 39 + 1) * 0.02; P.q.y = mix(P.q.y, -0.10, k); P.q.z = mix(P.q.z, 0.05, k); vai(P.qr, -0.05, 0, 0, k, T); vai(P.s, -0.46 + tr, 0, t2, k, T); vai(P.c, -0.62 + tr * 2, t2 * 2, tr, k, T); const G = s < 0 ? P.gD : P.gE, H = s < 0 ? P.gE : P.gD; vai(G, s * 0.98 * a, (-0.16 + tr) * a, 0.16 * a, k, T); vai(H, -s * 0.98 * a, (-0.10 + t2) * a, 0.22 * a, k, T); vai(P.w, s * 0.55, 0.82, 0.10, k, T); P.w.normalize(); P.abre = mix(P.abre, 0.7, k); P.duas *= 1 - k; },
  // aponta a espada para o jogador
  desafio(P, a, s, t, k, T) { const b = Math.sin(t * 1.6) * 0.02; vai(P.qr, 0, s * 0.42, 0, k, T); vai(P.s, 0.02, s * 0.36, 0, k, T); vai(P.c, -0.06, -s * 0.72, 0.06, k, T); const G = s < 0 ? P.gD : P.gE, H = s < 0 ? P.gE : P.gD; vai(G, s * 0.12 * a, (-0.03 + b) * a, 0.90 * a, k, T); vai(H, -s * 0.42 * a, -0.74 * a, -0.10 * a, k, T); vai(P.w, -s * 0.05, 0.10 + b, 1, k, T); P.w.normalize(); vai(P.fio, 0, 1, 0, k, T); P.duas *= 1 - k; },
  // espada alta atrás do ombro, juntando força
  carrega(P, a, s, t, k, T) { const tr = Math.sin(t * 43) * 0.012; P.q.y = mix(P.q.y, -0.16, k); P.q.z = mix(P.q.z, -0.06, k); vai(P.qr, 0.02, -s * 0.55, 0, k, T); vai(P.s, 0.06, -s * 0.62, 0, k, T); vai(P.c, -0.02, s * 0.98, 0, k, T); const G = s < 0 ? P.gD : P.gE, H = s < 0 ? P.gE : P.gD; vai(G, (s * 0.60 + tr) * a, (0.12 + tr) * a, -0.16 * a, k, T); vai(H, -s * 0.10 * a, -0.05 * a, 0.78 * a, k, T); vai(P.w, s * 0.55, 0.62, -0.55, k, T); P.w.normalize(); P.abre = mix(P.abre, 0.45, k); },
  // agachado, pronto para saltar
  agacha(P, a, s, t, k, T) { P.q.y = mix(P.q.y, -0.34, k); P.q.z = mix(P.q.z, -0.05, k); vai(P.s, 0.62, -s * 0.2, 0, k, T); vai(P.c, -0.55, s * 0.2, 0, k, T); const G = s < 0 ? P.gD : P.gE, H = s < 0 ? P.gE : P.gD; vai(G, s * 0.62 * a, -0.55 * a, -0.35 * a, k, T); vai(H, -s * 0.45 * a, -0.62 * a, 0.35 * a, k, T); vai(P.w, s * 0.4, -0.05, -0.92, k, T); P.w.normalize(); P.abre = mix(P.abre, 0.5, k); },
  // mão livre erguida e a arma para o alto: chama as almas
  invoca(P, a, s, t, k, T) { const b = Math.sin(t * 2.4), tr = Math.sin(t * 31) * 0.01; P.q.y = mix(P.q.y, 0.24 + 0.03 * b, k); vai(P.qr, -0.04, 0, 0, k, T); vai(P.s, -0.22 + tr, 0, 0.03 * b, k, T); vai(P.c, -0.30, 0.05 * b, 0, k, T); const G = s < 0 ? P.gD : P.gE, H = s < 0 ? P.gE : P.gD; vai(G, s * 0.80 * a, (0.30 + tr) * a, 0.42 * a, k, T); vai(H, -s * 0.72 * a, (0.34 + 0.04 * b) * a, 0.58 * a, k, T); vai(P.w, s * 0.10, 0.98, -0.10, k, T); P.w.normalize(); P.duas *= 1 - k; },
  // arma atravessada na frente do peito, empurrando a de quem joga
  trava(P, a, s, t, k, T) { const tr = Math.sin(t * 51) * 0.012, t2 = Math.sin(t * 37 + 1) * 0.012; P.q.z = mix(P.q.z, 0.12, k); P.q.y = mix(P.q.y, -0.10, k); vai(P.qr, 0.04, s * 0.10, 0, k, T); vai(P.s, 0.34 + tr, -s * 0.10, t2, k, T); vai(P.c, -0.30 + t2, s * 0.10, tr * 2, k, T); const G = s < 0 ? P.gD : P.gE, H = s < 0 ? P.gE : P.gD; vai(G, (s * 0.36 + tr) * a, (-0.52 + t2) * a, 0.76 * a, k, T); vai(H, (-s * 0.32 + t2) * a, (-0.30 + tr) * a, 0.72 * a, k, T); vai(P.w, -s * 0.86, 0.40, 0.14, k, T); P.w.normalize(); vai(P.fio, 0, 0.2, 1, k, T); P.abre = mix(P.abre, 0.5, k); },
  // de joelhos, vencido: peito aberto, cabeça para trás e braços caídos
  ajoelha(P, a, s, t, k, T) { const b = Math.sin(t * 2.6); P.q.y = mix(P.q.y, 0.20 + 0.012 * b, k); P.q.z = mix(P.q.z, 0.04, k); vai(P.s, -0.62 + 0.05 * b, 0.03 * b, 0.04 * Math.sin(t * 1.7), k, T); vai(P.c, -0.55 + 0.06 * b, 0.10 * b, 0.22, k, T); const G = s < 0 ? P.gD : P.gE, H = s < 0 ? P.gE : P.gD; vai(G, s * 0.52 * a, -0.90 * a, 0.02 * a, k, T); vai(H, -s * 0.50 * a, -0.92 * a, 0.04 * a, k, T); vai(P.w, s * 0.55, -0.62, 0.45, k, T); P.w.normalize(); P.duas *= 1 - k; },
  // o remo em pé, como cajado, na mão da frente
  cajado(P, a, s, t, k, T) { const b = Math.sin(t * 2.0) * 0.02, G = s < 0 ? P.gD : P.gE, H = s < 0 ? P.gE : P.gD; vai(G, s * 0.52 * a, (-0.30 + b) * a, 0.62 * a, k, T); vai(H, -s * 0.36 * a, -0.84 * a, (0.10 - 2 * b) * a, k, T); vai(P.w, s * 0.05, 0.99, 0.10 + b, k, T); P.w.normalize(); P.duas *= 1 - k; },
  // depois de um golpe pesado: a espada fica baixa e ele ofega
  ofega(P, a, s, t, k, T) { const b = Math.sin(t * 5.2); P.q.y = mix(P.q.y, -0.13 + 0.012 * b, k); vai(P.qr, 0.12, -s * 0.1, 0, k, T); vai(P.s, 0.46 + 0.05 * b, s * 0.10, 0, k, T); vai(P.c, 0.02 - 0.05 * b, 0, 0.04 * b, k, T); const G = s < 0 ? P.gD : P.gE, H = s < 0 ? P.gE : P.gD; vai(G, s * 0.34 * a, -0.80 * a, 0.34 * a, k, T); vai(H, -s * 0.46 * a, -0.78 * a, 0.16 * a, k, T); vai(P.w, s * 0.25, -0.55, 0.78, k, T); P.w.normalize(); },
};

/* ---------- reflexo na água: o mesmo corpo de cabeça para baixo, com textura simples ---------- */

// grava no alfa quanto do reflexo a água deixa passar (ver a mistura da água em arena.js)
export function criarReflexo(corpo, mat, nivel = 0.03) {
  const m = corpo.m, u = mat.userData, b = new THREE.MeshBasicMaterial({ map: m.tex[0], toneMapped: false, fog: false });
  b.onBeforeCompile = (s) => {
    s.uniforms.uT = u.uT; s.uniforms.uDesfaz = u.uDesfaz; s.uniforms.uLamC = u.uLamC; s.uniforms.uLamF = u.uLamF; s.uniforms.uFase = u.uFase; s.uniforms.uTomF = u.uTomF; s.uniforms.uOlhoCor = u.uOlhoCor; s.uniforms.uOlho0 = u.uOlho0; s.uniforms.uOlho1 = u.uOlho1;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLam; varying float vLam, vH, vF; varying vec3 vRep; uniform float uT;').replace('#include <project_vertex>', `vec4 wq = modelMatrix * vec4(transformed, 1.0); vH = -wq.y; wq.x += (sin(wq.y * 11.0 + uT * 3.1) * 0.012 + sin(wq.y * 27.0 - uT * 4.7) * 0.006) * min(1.0, vH * 1.6); vec3 vq = normalize(cameraPosition - vec3(wq.x, 0.0, wq.z)); vF = pow(1.0 - clamp(vq.y, 0.0, 1.0), 1.6); vLam = aLam; vRep = position; vec4 mvPosition = viewMatrix * wq; gl_Position = projectionMatrix * mvPosition;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLam, vH, vF; varying vec3 vRep; uniform float uDesfaz, uLamF, uFase; uniform vec3 uLamC, uOlhoCor, uOlho0, uOlho1, uTomF;').replace('#include <opaque_fragment>', `if (uDesfaz > 1.25) discard; outgoingLight *= mix(vec3(0.42, 0.34, 0.52), uTomF * 0.42 + 0.10, uFase); if (vLam >= 0.0) outgoingLight += uLamC * uLamF * 0.8; vec3 a0 = vRep - uOlho0, a1 = vRep - uOlho1; outgoingLight += uOlhoCor * (exp(-dot(a0, a0) * 900.0) + exp(-dot(a1, a1) * 900.0)) * 1.5;\n#include <opaque_fragment>`).replace('#include <dithering_fragment>', 'gl_FragColor.a = clamp(vF * 0.95, 0.12, 0.72) * smoothstep(3.0, 0.2, vH) * (1.0 - smoothstep(0.7, 1.2, uDesfaz));');
  };
  b.customProgramCacheKey = () => 'reflexo'; const s = new THREE.SkinnedMesh(m.geo, b); s.bindMode = 'detached'; s.bind(corpo.malha.skeleton, new M4()); s.frustumCulled = false; s.matrixAutoUpdate = false; s.matrix.set(1, 0, 0, 0, 0, -1, 0, nivel * 2, 0, 0, 1, 0, 0, 0, 0, 1); return s;
}

// só a cabeça de um personagem, com o centro na origem: vira a alma que Caronte joga
export function cabecaDe(nome) {
  const m = modelos[nome]; if (!m) return null; const b = m.ossos.indexOf('cabeca'), J = m.geo.attributes.skinIndex, W = m.geo.attributes.skinWeight, P = m.geo.attributes.position, N = m.geo.attributes.normal, U = m.geo.attributes.uv, I = m.geo.index, de = new Map(), p = [], n = [], u = [], ix = [];
  const dela = (i) => { let q = 0, w = -1; for (let c = 0; c < 4; c++) if (W.getComponent(i, c) > w) { w = W.getComponent(i, c); q = J.getComponent(i, c); } return q === b; }, por = (i) => { let k = de.get(i); if (k === undefined) { k = p.length / 3; de.set(i, k); p.push(P.getX(i), P.getY(i), P.getZ(i)); n.push(N.getX(i), N.getY(i), N.getZ(i)); u.push(U.getX(i), U.getY(i)); } return k; };
  for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), c = I.getX(i + 1), d = I.getX(i + 2); if (dela(a) && dela(c) && dela(d)) ix.push(por(a), por(c), por(d)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); g.computeBoundingBox(); const c = new THREE.Vector3(), t = new THREE.Vector3(); g.boundingBox.getCenter(c); g.boundingBox.getSize(t); g.translate(-c.x, -c.y, -c.z); g.scale(1 / t.y, 1 / t.y, 1 / t.y); const ol = ESTILO[nome].olhos.p.map((q) => q.clone().sub(c).multiplyScalar(1 / t.y)); return { geo: g, olhos: ol, tex: m.tex, tri: ix.length / 3 };
}

// o modelo tem as mãos abertas, sem ossos nos dedos: dobra os dedos em duas juntas, em volta do cabo que passa pela palma (eixo X)
function fecharMaos(m, g) {
  const J = g.attributes.skinIndex, W = g.attributes.skinWeight, P = g.attributes.position, N = g.attributes.normal;
  for (const [x, t1, t2] of [['D', 68, 62], ['E', 60, 56]]) {
    const b = m.ossos.indexOf(`mao${x}`), pa = m.ex[`palma${x}`], l = [], z0 = pa[2] + 0.015, media = (z) => { let s = 0, n = 0; for (const i of l) if (Math.abs(P.getZ(i) - z) < 0.022 && P.getY(i) < pa[1] - 0.01) { s += P.getY(i); n++; } return n ? s / n : pa[1] - 0.07; }; for (let i = 0; i < P.count; i++) { let q = 0, w = -1; for (let c = 0; c < 4; c++) if (W.getComponent(i, c) > w) { w = W.getComponent(i, c); q = J.getComponent(i, c); } if (q === b) l.push(i); }
    const y1 = media(z0), y2 = media(z0 + 0.10); for (const i of l) {
      let y = P.getY(i), z = P.getZ(i); const s = z - z0; if (s <= -0.01 || (x === 'E' && s < 0.085 && y > pa[1] - 0.02)) continue; // o polegar fica
      const k2 = suave(0.07, 0.13, s) * t2 * GRAU, k1 = suave(-0.01, 0.05, s) * t1 * GRAU, gira = (cy, cz, a) => { const dy = y - cy, dz = z - cz, c = Math.cos(a), q = Math.sin(a); y = cy + dz * q + dy * c; z = cz + dz * c - dy * q; }; gira(y2, z0 + 0.10, k2); gira(y1, z0, k1); P.setXYZ(i, P.getX(i), y, z);
      const a = k1 + k2, c = Math.cos(a), q = Math.sin(a), ny = N.getY(i), nz = N.getZ(i); N.setXYZ(i, N.getX(i), nz * q + ny * c, nz * c - ny * q); }
  }
}

// Caronte sem barco, remo nem lanterna; ganha um osso de arma na mão direita
export function prepararBarqueiro() {
  const m = modelos.caronte; if (!m || modelos.barqueiro) return !!m; const fora = ['barco', 'remo', 'lanterna'].map((n) => m.ossos.indexOf(n)), J = m.geo.attributes.skinIndex, W = m.geo.attributes.skinWeight, I = m.geo.index, ix = [], solto = (i) => { let q = 0, w = -1; for (let c = 0; c < 4; c++) if (W.getComponent(i, c) > w) { w = W.getComponent(i, c); q = J.getComponent(i, c); } return fora.includes(q); };
  for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), b = I.getX(i + 1), c = I.getX(i + 2); if (!solto(a) && !solto(b) && !solto(c)) ix.push(a, b, c); }
  const g = new THREE.BufferGeometry(); for (const k in m.geo.attributes) g.setAttribute(k, k === 'position' || k === 'normal' ? m.geo.attributes[k].clone() : m.geo.attributes[k]); fecharMaos(m, g); g.setIndex(ix); g.boundingSphere = m.geo.boundingSphere; g.setAttribute('aLam', new THREE.BufferAttribute(new Float32Array(J.count).fill(-1), 1));
  modelos.barqueiro = { ...m, nome: 'barqueiro', geo: g, ossos: [...m.ossos, 'arma'], R: { ...m.R, arma: V(...m.ex.palmaD) }, ex: { ...m.ex, arma: { mao: 'D', dir: [0, 1, 0], fio: [0, 0, 1], frente: 1.62, tras: -1.0 } }, triangulos: ix.length / 3 }; return true;
}

/* ---------- um inimigo pronto para o jogo ---------- */

const L = V(), F = V(0, 0, 1), W = V(), C = V(), T0 = V();
export function criarReal(nome, mat) {
  const B = new Corpo(nome, mat), E = B.e, P = B.P, est = { aberto: 0 };
  let g = 0, tipo = 'direto', t = 0, tq = 0, morte = 0, lx = 0;
  const r = {
    real: true, corpo: B, grupo: B.grupo, malha: B.malha, altura: B.altura, triangulos: B.triangulos, juntas: null, linha: 0, olharY: 1.6, olharD: 2, base: new V3(), ponta: new V3(), brasa: null, golpeando: 0, sentido: 1, encolhe: 0, pose: null, poseK: 0, _mz: 1, _md: 0,
    // começa a próxima pose a partir da atual, em dur segundos, sem pulo
    mesclar(dur = 0.16) { if (!r._ant) return; for (const k of VP) r._de[k].copy(r._ant[k]); for (const k of SP) r._de[k] = r._ant[k]; r._de.h = r._ant.h; r._mz = 0; r._md = dur; },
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
        L.set(Math.cos(th), Math.sin(th), 0); if (Math.abs(L.y) > 0.3 ? L.y < 0 : L.x * s < 0) L.negate(); if (vert) L.x = r.mira ? 0 : s * 0.12; if (joga) L.x = s * Math.abs(L.x); if (r.sentido < 0 && !vert) L.negate(); L.normalize();
        const arma = suave(0, 0.3, g), segura = suave(0.3, 0.46, g), kq = lim((g - 0.462) / 0.088), corta = kq * kq * (1.9 - 0.9 * kq), seg = suave(0.55, 0.72, g), tre = segura * (1 - corta) * Math.sin(t * 41) * 0.012; r.golpeando = kq > (r.mira ? 0.09 : 0.02) && g < 0.66 && !r.rebate ? 1 : 0;
        const fa = mix(mix(20, 108, arma) + 12 * segura, -34, corta) - 14 * seg, fw = mix(mix(20, 108, arma) + (16 + 62 * E.lag) * (0.4 + 0.6 * segura), -58, Math.pow(corta, 1 + E.lag * 0.7)) - 22 * seg, ca = Math.cos(fa * GRAU), sa = Math.sin(fa * GRAU), cw = Math.cos(fw * GRAU), sw = Math.sin(fw * GRAU), ra = a * mix(0.62, 0.86, suave(0.2, 0.8, corta));
        const alvoY = alto ? r.olharY * 0.95 / d.esc : baixo ? 0.32 : 0, desce = baixo ? 0.34 : vert ? 0.12 * corta : 0.05, hz = L.x * s; // quanto do golpe é de lado
        P.q.y -= pesoG * (0.05 * arma + desce * (baixo ? arma : 1)); P.q.z += pesoG * (-0.09 * arma * (1 - corta) + (r.mira ? 0.22 : 0.2) * (E.curva || 1) * corta); P.avanca = pesoG * corta; P.abre = pesoG * 0.25;
        const yaw = hz * s, tor = mix(0.95 * arma + 0.12 * segura, -0.85, corta) - 0.1 * seg; P.qr.y = mix(P.qr.y, yaw * tor * 0.42 * (0.35 + 0.65 * Math.abs(hz)), pesoG); P.s.y = mix(P.s.y, yaw * tor * 0.75 * (0.3 + 0.7 * Math.abs(hz)), pesoG); P.s.x = mix(P.s.x, mix(-0.24 * arma * (0.4 + L.y), (0.34 + 0.32 * Math.max(0, L.y)) * (E.curva || 1), corta) + (baixo ? 0.62 * (E.curva || 1) : 0), pesoG); P.s.z = mix(P.s.z, -L.x * 0.12 * (arma - corta), pesoG); P.c.y = mix(P.c.y, -(yaw * tor * (0.42 + 0.75)) * 0.8 * (0.35 + 0.65 * Math.abs(hz)), pesoG); P.c.x = mix(P.c.x, -P.s.x * 0.7, pesoG);
        W.set(0, 0, cw).addScaledVector(L, sw).normalize(); if (baixo) { W.y -= 0.32; W.normalize(); } T0.set((vert && r.mira ? 0.015 : 0.1) * s * a, alto || baixo ? 0 : 0.02 * a, 0.06 * a).addScaledVector(F, ca * ra).addScaledVector(L, sa * ra * (vert ? 0.95 : 0.88)); if (L.y > 0.3) T0.x += s * 0.16 * a * arma * (1 - corta); T0.x += tre; T0.y += tre;
        const G = s < 0 ? P.gD : P.gE, H = s < 0 ? P.gE : P.gD; G.lerp(T0, pesoG); if (P.w.dot(W) < -0.86) P.w.x += 0.4 * -s; P.w.lerp(W, pesoG).normalize(); P.fio.lerp(T0.set(0, 0, sw).addScaledVector(L, -cw), pesoG); C.y = alto || baixo ? alvoY : 0; r._h = alto || baixo ? pesoG : 0; r._m = !alto && !baixo && !vert && r.mira ? pesoG * suave(0.1, 0.5, g) * r.mira : 0; if (r._m > 0) { P.q.y -= 0.12 * r._m * Math.abs(hz); P.s.x += 0.10 * r._m * Math.abs(hz); }
        const pb = s < 0 ? P.pD : P.pE; pb.lerp(T0.set(s * 1.0, -0.35 - 0.4 * L.y, mix(-0.5, -0.2, corta) + 0.5 * L.y * arma), pesoG); if (!E.duas) H.lerp(T0.set(-s * mix(0.3, 0.72, corta) * a, mix(-0.12, -0.5, corta) * a, mix(0.6, -0.12, corta) * a), pesoG * (nome === 'escudeiro' ? 0.6 : 1)); if (joga) P.dobD = mix(0.5, -0.5, corta) * pesoG;
      } else { r._h = 0; r._m = 0; }
      if (r.pose && r.poseK > 0.001) POSES[r.pose](P, a, s, t, r.poseK, T0);
      const q = d.q || 0, imp = morte > 0 ? 0 : 1; // reação: o corpo cede para o lado do golpe, a cabeça vai junto e o braço da arma é jogado
      P.s.x += d.mx * 0.8 * imp; P.s.z += d.mz * 0.85 * imp; P.s.y += d.mz * 0.55 * imp; P.c.x += d.mx * 0.9 * imp; P.c.z += d.mz * 1.0 * imp; P.c.y += d.mz * 0.7 * imp; P.q.x -= d.mz * 0.16; P.q.z += d.mx * 0.2; P.q.y -= Math.abs(d.mx) * 0.08 + Math.max(0, d.my || 0) * 0.12;
      const G = s < 0 ? P.gD : P.gE, H = s < 0 ? P.gE : P.gD; G.x -= d.mz * 0.6 * a; G.z += d.mx * 0.5 * a; G.y += Math.abs(d.mz) * 0.15 * a; H.x -= d.mz * 0.7 * a; H.z += d.mx * 0.6 * a; P.w.x -= d.mz * 0.5; P.w.z += d.mx * 0.5; P.w.normalize();
      if (q > 0.01) { const b1_ = Math.sin(t * 3.3), b2_ = Math.sin(t * 2.1 + 1); P.q.y = mix(P.q.y, -0.2 * B.perna, q); P.q.x += 0.06 * b2_ * q; P.q.z += (0.05 * b1_ - 0.1) * q; P.qr.y = mix(P.qr.y, 0, q); P.qr.x = mix(P.qr.x, 0.1, q); P.s.set(mix(P.s.x, 0.5 + 0.08 * b1_, q), mix(P.s.y, 0.12 * b2_, q), mix(P.s.z, 0.2 * b1_, q)); P.c.set(mix(P.c.x, 0.45, q), mix(P.c.y, 0.2 * b1_, q), mix(P.c.z, 0.35 * b2_, q)); G.lerp(T0.set(s * 0.42 * a, -0.86 * a, (0.12 + 0.06 * b1_) * a), q); H.lerp(T0.set(-s * 0.4 * a, -0.84 * a, (0.16 - 0.05 * b1_) * a), q); P.w.lerp(nome === 'estela' ? T0.set(s * 0.95, -0.36, -0.1) : T0.set(s * 0.45, -0.75, 0.42), q).normalize(); P.fio.lerp(T0.set(0, 0, 1), q); P.duas *= 1 - q; if (P.esc) P.esc.lerp(T0.set(-s, -0.5, 0.2), q); P.abre += 0.3 * q; }
      if (morte > 0) { // joelhos cedem, o tronco cai e os braços largam
        morte += dt; const k = suave(0, 0.75, morte), c = suave(0.12, 0.95, morte), lado = lx; P.q.y = mix(P.q.y, -0.62 * B.perna, k); P.q.z += -0.12 * k; P.q.x += -lado * 0.12 * k; P.qr.x = mix(P.qr.x, -0.18, k); P.s.set(mix(P.s.x, 0.95, c), mix(P.s.y, lado * 0.4, c), mix(P.s.z, lado * 0.4, c)); P.c.set(mix(P.c.x, 0.7, c), mix(P.c.y, 0, c), mix(P.c.z, lado * 0.5, c)); G.lerp(T0.set(s * 0.5 * a, -0.8 * a, 0.3 * a), k); H.lerp(T0.set(-s * 0.5 * a, -0.82 * a, 0.25 * a), k); P.w.lerp(T0.set(s * 0.6, -0.5, 0.5), k).normalize(); P.duas *= 1 - k; P.abre = 0.3 * k;
      } else if (g <= 0 && q < 0.5) { const alt = B.R.cabeca.y * d.esc, inc = Math.atan2(alt - r.olharY, Math.max(0.6, r.olharD)); P.c.x += lim(inc, -0.35, 0.5) * 0.6; }
      // transição: parte da última pose mostrada
      if (!r._ant) { r._ant = {}; r._de = {}; for (const k of VP) { r._ant[k] = V(); r._de[k] = V(); } for (const k of SP) r._ant[k] = r._de[k] = 0; r._ant.h = r._de.h = 0; r._mz = 1; }
      if (r._mz < r._md) { r._mz += dt; const k = suave(0, 1, r._mz / r._md); for (const n of VP) P[n].lerpVectors(r._de[n], P[n], k); for (const n of SP) P[n] = mix(r._de[n], P[n], k); r._h = mix(r._de.h, r._h, k); if (P.w.lengthSq() < 0.05) P.w.set(0.3 * s, 0.6, 0.6); P.w.normalize(); }
      for (const n of VP) r._ant[n].copy(P[n]); for (const n of SP) r._ant[n] = P[n]; r._ant.h = r._h;
      // monta de baixo para cima
      const chao = Math.max(0, -(d.y || 0)) / d.esc; P.q.y -= E.agacha * 0.4; B.espinha(); const M = B.centro; P.gD.add(M); P.gE.add(M); if (r._h > 0) { const G2 = s < 0 ? P.gD : P.gE; G2.y = mix(G2.y, C.y, r._h * 0.85); } if (r._m > 0) { const G2 = s < 0 ? P.gD : P.gE, dy = (r.olharY * 0.86 / d.esc - M.y) * r._m; if (dy < 0) G2.y += dy; }
      // a lâmina nunca atravessa o rosto de quem joga: a mão encurta o arco aos poucos e, se ainda assim passar perto demais, recua mais um tanto
      if (r.desvio) r.desvio.set(0, 0, 0); if (r.cabeca && g > 0.3 && g < 0.85 && morte <= 0) {
        const G2 = s < 0 ? P.gD : P.gE, H = r.cabeca, m = 0.50 / d.esc, L_ = B.m.ex.arma ? B.m.ex.arma.frente : 1.2; G2.z -= lim(M.z + a * 0.94 + L_ - (r.olharD / d.esc - m), 0, a * 0.62) * (B.fixa && L.y > 0.3 && L.x * s > 0 ? 0.25 : 1) * suave(0.36, 0.475, g) * (1 - suave(0.60, 0.78, g)); r.desvio = r.desvio || V(); a6.copy(G2);
        for (let v = 0; v < 3; v++) { a1.copy(H).sub(G2); const u = lim(a1.dot(P.w), 0, L_); a2.copy(P.w).multiplyScalar(u).sub(a1); const q = a2.length(), mm_ = 0.44 / d.esc; if (q >= mm_) break; if (q < 0.02) a2.set(0, 0, -1); else a2.multiplyScalar(1 / q); if (tipo === 'vertical' || Math.abs(Math.cos(r.linha)) < 0.2) a2.x *= 0.12; a2.z = Math.min(a2.z, -0.55); a2.y *= 0.4; a2.normalize(); G2.addScaledVector(a2, Math.min(0.5, (mm_ - q) * 1.05)); } r.desvio.subVectors(G2, a6); }
      B.encolhe = r.encolhe; B.pernas(); B.bracos(); if (chao > 0) { /* ainda saindo do chão */ }
      r.base.copy(B.base); r.ponta.copy(B.ponta); if (r.brasa) { const m = B.o.maoD; r.brasa.position.copy(B.mb.bD.palma).multiplyScalar(1.15).applyQuaternion(m.quaternion).add(m.position); if (g <= 0) r.brasa.position.lerp(T0.copy(B.mb.bE.palma).applyQuaternion(B.o.maoE.quaternion).add(B.o.maoE.position), 0.5); const f = g > 0.5 ? 0.001 + suave(0.85, 1, g) * 0.8 : 0.8 + suave(0, 0.45, g) * 0.9 + Math.sin(t * 9) * 0.06; r.brasa.scale.setScalar(morte > 0 || q > 0.5 ? 0.001 : f); }
      if (B.pisou) { r.pisou = B.pisou; B.pisou = null; }
    },
  };
  if (nome === 'arremessador') { const b = r.brasa = new THREE.Mesh(new THREE.IcosahedronGeometry(0.115, 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, vertexShader: 'varying float vN; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); vN = abs(dot(normalize(normalMatrix * normal), normalize(p.xyz))); gl_Position = projectionMatrix * p; }', fragmentShader: 'varying float vN; void main() { float k = vN * vN; vec3 c = vec3(1.0, 0.42, 0.1) * k * 1.1 + vec3(1.0, 0.8, 0.45) * smoothstep(0.8, 0.93, vN) * 1.4; gl_FragColor = vec4(c, k); }' })); B.fig.add(b); }
  r.montar({ dt: 0, x: 0, y: 0, z: 0, giro: 0, esc: 1, mx: 0, mz: 0, my: 0, q: 0 }); return r;
}

/* ---------- chefe do duelo: o corpo inteiro vem da dança, a lâmina é guiada na hora do corte ---------- */

// cada golpe usa um trecho de clipe: a = começo, b = corpo armado, c = lâmina no alvo, d = fim do embalo, e = até onde assenta
export const GOLPES = {
  frente: { clipe: 'combo', a: 0.06, b: 0.175, c: 0.265, d: 0.36, e: 0.47 },
  volta: { clipe: 'combo', a: 0.47, b: 0.64, c: 0.735, d: 0.84, e: 1.06 },
  giroAlto: { clipe: 'combo', a: 1.06, b: 1.46, c: 1.60, d: 1.72, e: 2.02 },
  talho: { clipe: 'ataque', a: 0.0, b: 0.27, c: 0.415, d: 0.52, e: 0.74 },
  varre: { clipe: 'pesado', a: 0.08, b: 0.37, c: 0.49, d: 0.56, e: 0.74 },
  rodopio: { clipe: 'pesado', a: 0.92, b: 1.70, c: 1.86, d: 1.94, e: 2.13 },
  crava: { clipe: 'pesado', a: 2.18, b: 2.49, c: 2.625, d: 2.68, e: 3.10 },
  investe: { clipe: 'investe', a: 0.04, b: 0.20, c: 0.30, d: 0.38, e: 0.80 },
  racha: { clipe: 'arremessa', a: 0.04, b: 0.33, c: 0.415, d: 0.48, e: 0.74 },
};
const tempoDoCorpo = (m, g) => g < 0.30 ? mix(m.a, m.b, suave(0, 1, g / 0.30) * 0.55 + (g / 0.30) * 0.45) : g < 0.462 ? mix(m.b, m.b + (m.c - m.b) * 0.12, (g - 0.30) / 0.162) : g < 0.53 ? mix(m.b + (m.c - m.b) * 0.12, m.c, (g - 0.462) / 0.068) : g < 0.60 ? mix(m.c, m.d, (g - 0.53) / 0.07) : mix(m.d, m.e, lim((g - 0.60) / 0.4));

export function criarChefe(nome, mat) {
  const r = criarReal(nome, mat), B = r.corpo; B.danca = true; const E = B.e, P = B.P, Dn = r.danca = new Danca('guarda'), H0 = { D: { x: B.R.coxaD.x, y: B.R.peD.y, z: B.R.coxaD.z }, E: { x: B.R.coxaE.x, y: B.R.peE.y, z: B.R.coxaE.z } }; let g = 0, tipo = 'direto', t = 0, cam = null, golpe = null, vx = 0, vz = 0, ox = 0, oz = 0, novo = true, ax = 0, az = 0, avx = 0, avz = 0, vgiro = 0, og = 0, morto = false; const s = B.sx, a = B.alc, G_ = s < 0 ? 'D' : 'E', H_ = s < 0 ? 'E' : 'D', MG = V(), MH = V(), oW = V(), SG = V(), SH = V();
  r.base.set(0, 0, 0); r.ponta.set(0, 0, 0); r.mola = { x: 0, vx: 0, z: 0, vz: 0, y: 0, vy: 0 };
  r.animar = (tt, gg = 0, tp = 'direto') => { t = tt; g = gg; tipo = tp; };
  // um golpe: o corpo toca o trecho escolhido e o tempo dele é o do golpe (g)
  r.golpear = (qual, mist = 0.16) => { golpe = GOLPES[qual]; r.mov = qual; cam = Dn.tocar(golpe.clipe, { de: golpe.a, mist, manual: true }); r.pose = null; };
  r.tocar = (n, op = {}) => { golpe = null; cam = null; return Dn.tocar(n, op); };
  r.emGuarda = (mist = 0.3) => { golpe = null; cam = null; if (Dn.topo.nome !== r.guarda_ || Dn.topo.manual || Dn.topo.w < 1) Dn.tocar(r.guarda_, { mist, de: clipes[r.guarda_].l ? Math.random() : 0 }); }; r.guarda_ = 'guarda';
  const renasce = r.renascer; r.renascer = () => { renasce(); morto = false; Dn.novo = true; Dn.cam.length = 0; Dn.tocar('guarda', { mist: 0 }); golpe = null; cam = null; novo = true; Dn.wl = 0; r.livre = false; B.primeiraS = true; r.encV = 0; r.dyV = 0; if (r.dv) r.dv.set(0, 0, 0); }; r.morrer = (lado, op = {}) => { morto = true; B.malha.material = mat.morrendo; r.livre = true; golpe = null; cam = null; if (op.clipe !== null) Dn.tocar(op.clipe || 'morre', { de: 0.35, mist: 0.22 }); };
  r.montar = (d) => {
    const dt = B.dt = Math.min(0.05, d.dt || 0), viv = E.vivo, cs = Math.cos(d.giro), sn = Math.sin(d.giro), pe = B.perna * d.esc;
    // velocidade e aceleração do corpo: o passo sai da primeira, o balanço do tronco sai da segunda
    if (novo || dt <= 0) { novo = dt <= 0; vx = vz = ax = az = avx = avz = 0; ox = d.x; oz = d.z; og = d.giro; } else { const nx = (d.x - ox) / dt, nz = (d.z - oz) / dt; if (Math.hypot(nx, nz) > 30) { vx = vz = 0; } else { const q = Math.min(1, dt * 16), ovx = vx, ovz = vz; vx += (nx - vx) * q; vz += (nz - vz) * q; ax += ((vx - ovx) / dt - ax) * Math.min(1, dt * 12); az += ((vz - ovz) / dt - az) * Math.min(1, dt * 12); } vgiro += (da0(d.giro, og) / dt - vgiro) * Math.min(1, dt * 10); og = d.giro; ox = d.x; oz = d.z; }
    B.vel = Math.hypot(vx, vz); const lx = vx * cs - vz * sn, lz = vx * sn + vz * cs, alx = ax * cs - az * sn, alz = ax * sn + az * cs, noAr = d.y > 0.04 || d.y < -0.05;
    if (cam && golpe) cam.t = r.tc ?? tempoDoCorpo(golpe, g); const solta = noAr || r.livre ? 0 : golpe ? 1 - suave(0.36, 0.47, g) * (1 - suave(0.72, 0.9, g)) : 1, o = Dn.quadro(dt, lx / pe, lz / pe, solta);
    if (r.teto !== undefined && r.teto !== null) { const ex = o[K.quadril + 1] - r.teto; if (ex > 0) { o[K.quadril + 1] -= ex; o[K.peD + 1] = Math.max(0, o[K.peD + 1] - ex); o[K.peE + 1] = Math.max(0, o[K.peE + 1] - ex); } }
    for (const k of ['q', 'qr', 's', 'c']) P[k].set(0, 0, 0); P.abre = P.avanca = 0; P.duas = E.duas * (r.maoLivre ? 0 : 1); P.dist = E.dist || 0;
    // o tronco atrasa quando o corpo arranca e passa do ponto quando ele para (peso)
    const m = r.mola, puxa = (e, v, alvo, k, c) => { m[v] += ((alvo - m[e]) * k - m[v] * c) * dt; m[e] += m[v] * dt; }; puxa('x', 'vx', lim(alz * 0.016, -0.30, 0.30), 130, 13); puxa('z', 'vz', lim(-alx * 0.014, -0.26, 0.26), 130, 13); puxa('y', 'vy', lim(-vgiro * 0.05, -0.3, 0.3), 110, 12);
    const inc = lim((Dn.passo - 1.4) * 0.07, 0, 0.26) * Dn.wl * (lz >= 0 ? 1 : -0.4), resp = Math.sin(t * viv * 1.9), resp2 = Math.sin(t * viv * 1.1 + 1); P.s.x += m.x * 0.7 + inc + 0.022 * resp; P.s.z += m.z * 0.8 + 0.014 * resp2; P.s.y += m.y + 0.10 * (Dn.balanco || 0) * Dn.wl; P.c.x -= m.x * 0.4 + inc * 0.8 + 0.018 * resp; P.c.z -= m.z * 0.4; P.c.y -= 0.06 * (Dn.balanco || 0) * Dn.wl; P.q.y += 0.006 * resp; P.q.x += 0.010 * resp2; P.q.z += 0.006 * resp;
    // braços: onde o clipe põe as mãos, medido a partir de cada ombro
    B.espinhaDanca(o); SG.copy(B.o['braco' + G_].position).sub(B.centro); SH.copy(B.o['braco' + H_].position).sub(B.centro); const G = P['g' + G_], H = P['g' + H_], iG = K['m' + G_], iH = K['m' + H_]; G.set(o[iG], o[iG + 1], o[iG + 2]).multiplyScalar(a * 0.97).add(SG); H.set(o[iH], o[iH + 1], o[iH + 2]).multiplyScalar(a * 0.97).add(SH); P['p' + G_].set(o[K['p' + G_]], o[K['p' + G_] + 1], o[K['p' + G_] + 2]); P['p' + H_].set(o[K['p' + H_]], o[K['p' + H_] + 1], o[K['p' + H_] + 2]); P.w.set(o[K.w], o[K.w + 1], o[K.w + 2]).normalize(); P.fio.set(o[K.fio], o[K.fio + 1], o[K.fio + 2]);
    { const c = Dn.topo, q = c.nome === 'voa' ? suave(0.40, 0.74, c.t) : c.nome === 'levanta' ? 1 - suave(0.12, 0.6, c.t) : 0; r._deita = (r._deita || 0) + (q - (r._deita || 0)) * Math.min(1, dt * 11); if (r._deita > 0.01) { if (P.w.x * s < -0.5) P.w.x += 0.5 * s; P.w.lerp(T0.set(s * 0.94, -0.02, 0.32), r._deita).normalize(); P.fio.lerp(T0.set(0, 1, 0.1), r._deita); } } // deitado, a arma também cai
    if (r.ajuste) r.ajuste(P, a, s, t, g, golpe, Dn);
    let arco = 0; r.golpeando = 0; C.set(0, 0, 0); r._h = r._m = 0;
    if (g > 0 && !morto) { // a lâmina: armar (até 0.46), cortar (0.46 a 0.55) e soltar o braço de volta para o clipe
      const alto = tipo === 'alto', baixo = tipo === 'baixo', vert = tipo === 'vertical', th = vert ? 90 * GRAU : alto || baixo ? 0 : r.linha; L.set(Math.cos(th), Math.sin(th), 0); if (Math.abs(L.y) > 0.3 ? L.y < 0 : L.x * s < 0) L.negate(); if (vert) L.x = 0; if (r.sentido < 0 && !vert) L.negate(); L.normalize(); r.lado = L.x * s;
      arco = r.rebate ? 1 - suave(0.62, 0.8, g) : suave(0.20, 0.44, g) * (1 - suave(0.585, 0.69, g)); const kq = lim((g - 0.462) / 0.088), corta = kq * kq * (1.9 - 0.9 * kq), seg = suave(0.55, 0.66, g), segura = suave(0.28, 0.46, g), tre = segura * (1 - corta) * Math.sin(t * 41) * 0.010; r.golpeando = kq > 0.09 && g < 0.66 && !r.rebate ? 1 : 0;
      const fa = mix(104 + 16 * segura, -36, corta) - 34 * seg, fw = mix(104 + (16 + 62 * E.lag) * (0.4 + 0.6 * segura), -58, Math.pow(corta, 1 + E.lag * 0.7)) - 44 * seg, ca = Math.cos(fa * GRAU), sa = Math.sin(fa * GRAU), cw = Math.cos(fw * GRAU), sw = Math.sin(fw * GRAU), ra = a * mix(0.66, 0.9, suave(0.2, 0.8, corta));
      W.set(0, 0, cw).addScaledVector(L, sw).normalize(); if (baixo) { W.y -= 0.32; W.normalize(); } T0.set((vert ? 0.015 : 0.1) * s * a, alto || baixo ? 0 : 0.02 * a, 0.06 * a).addScaledVector(F, ca * ra).addScaledVector(L, sa * ra * (vert ? 0.95 : 0.88)); if (L.y > 0.3) T0.x += s * 0.16 * a * (1 - corta); T0.x += tre; T0.y += tre;
      G.lerp(T0, arco); if (P.w.dot(W) < -0.86) P.w.x += 0.4 * -s; P.w.lerp(W, arco).normalize(); P.fio.lerp(T0.set(0, 0, sw).addScaledVector(L, -cw), arco); C.y = alto ? r.olharY * 0.95 / d.esc : baixo ? 0.32 : 0; r._h = alto || baixo ? arco : 0; r._m = !alto && !baixo && !vert ? arco * suave(0.1, 0.5, g) : 0; P['p' + G_].lerp(T0.set(s * 1.0, -0.35 - 0.4 * L.y, mix(-0.5, -0.2, corta) + 0.5 * L.y), arco);
      const junta = suave(0.16, 0.45, g) * (1 - corta); P.s.y += L.x * 0.26 * junta; P.c.y -= L.x * 0.24 * junta; P.q.y -= 0.05 * junta; P.s.x -= 0.05 * junta * L.y; // continua torcendo até soltar
      if (baixo) P.s.x += 0.30 * arco * (E.curva || 1); // a varredura baixa dobra mais o tronco
    }
    if (r.pose && r.poseK > 0.001) { r.poseV = (r.poseV || 0) + (1 - (r.poseV || 0)) * Math.min(1, dt * 7); POSES[r.pose](P, a, s, t, r.poseK * r.poseV, T0); } else r.poseV = 0;
    const q = d.q || 0, imp = morto ? 0 : 1; // reação: o corpo cede para o lado do golpe, a cabeça vai junto e os braços são jogados
    P.s.x += d.mx * 0.8 * imp; P.s.z += d.mz * 0.85 * imp; P.s.y += d.mz * 0.55 * imp; P.c.x += d.mx * 0.9 * imp; P.c.z += d.mz * 1.0 * imp; P.c.y += d.mz * 0.7 * imp; P.q.x -= d.mz * 0.16 * imp; P.q.z += d.mx * 0.2 * imp; P.q.y -= (Math.abs(d.mx) * 0.08 + Math.max(0, d.my || 0) * 0.12) * imp; G.x -= d.mz * 0.6 * a * imp; G.z += d.mx * 0.5 * a * imp; G.y += Math.abs(d.mz) * 0.15 * a * imp; H.x -= d.mz * 0.7 * a * imp; H.z += d.mx * 0.6 * a * imp; P.w.x -= d.mz * 0.5 * imp; P.w.z += d.mx * 0.5 * imp; P.w.normalize();
    if (q > 0.01 && !morto) { const b1_ = Math.sin(t * 2.6), b2_ = Math.sin(t * 1.7 + 1); P.q.x += 0.05 * b2_ * q; P.q.z += 0.04 * b1_ * q; P.s.x += (0.10 + 0.07 * b1_) * q; P.s.z += 0.17 * b2_ * q; P.s.y += 0.12 * b1_ * q; P.c.x += 0.12 * q; P.c.z += 0.26 * b2_ * q; P.c.y += 0.16 * b1_ * q; P.duas *= 1 - q; G.lerp(T0.set(s * 0.46 * a, -0.86 * a, (0.10 + 0.08 * b1_) * a), q * 0.7); P.w.lerp(T0.set(s * 0.45, -0.75, 0.42), q * 0.8).normalize(); }
    else if (g <= 0 && !morto) { const alt = B.R.cabeca.y * d.esc, inc2 = Math.atan2(alt - r.olharY, Math.max(0.6, r.olharD)); if (!r.alvo) P.c.x += lim(inc2, -0.35, 0.5) * 0.5; }
    // transição só dos braços e das somas: o resto já vem misturado da dança
    if (!r._ant) { r._ant = {}; r._de = {}; for (const k of VP) { r._ant[k] = V(); r._de[k] = V(); } for (const k of SP) r._ant[k] = r._de[k] = 0; r._ant.h = r._de.h = 0; r._mz = 1; }
    if (r._mz < r._md) { r._mz += dt; const k = suave(0, 1, r._mz / r._md); for (const n of VP) P[n].lerpVectors(r._de[n], P[n], k); for (const n of SP) P[n] = mix(r._de[n], P[n], k); r._h = mix(r._de.h, r._h, k); if (P.w.lengthSq() < 0.05) P.w.set(0.3 * s, 0.6, 0.6); P.w.normalize(); }
    for (const n of VP) r._ant[n].copy(P[n]); for (const n of SP) r._ant[n] = P[n]; r._ant.h = r._h;
    // monta de baixo para cima: tronco, pés no chão, quadril na altura que os pés permitem
    if (r.encolhe > 0.01 && noAr) { const e = r.encolhe; o[K.peD + 1] += e * 0.30; o[K.peE + 1] += e * 0.18; o[K.peE + 2] += e * 0.12; o[K.peD + 2] -= e * 0.18; }
    B.espinhaDanca(o); r.pisou = Dn.pisar(dt, d.x, d.z, d.giro, d.esc, noAr ? 1 : 0, H0, B.perna, r.livre || noAr) || r.pisou; const de = noAr || r.livre ? (B.desce = (B.desce || 0) * Math.max(0, 1 - dt * 12)) : B.baixarQuadril(o, Dn.pes); if (de < -0.001) { P.q.y += de; B.espinhaDanca(o); }
    const quer = morto || r.livre || !r.alvo || q > 0.3 ? 0 : g > 0 ? mix(0.92, 0.4, suave(0.36, 0.5, g) * (1 - suave(0.7, 0.95, g))) : r.pose === 'grito' ? 0.25 : 0.95; r.olha = (r.olha || 0) + (quer - (r.olha || 0)) * Math.min(1, dt * 7); if (r.alvo) B.olhar(r.alvo, r.olha);
    const M = B.centro; P.gD.add(M); P.gE.add(M); const G2 = P['g' + G_]; if (r._h > 0) G2.y = mix(G2.y, C.y, r._h * 0.85); { const dy = r._m > 0 ? Math.min(0, (r.olharY * 0.86 / d.esc - M.y) * r._m) : 0; r.dyV = dy <= (r.dyV || 0) ? dy : (r.dyV || 0) + (dy - (r.dyV || 0)) * Math.min(1, dt * 14); G2.y += r.dyV; }
    // a lâmina nunca atravessa o rosto de quem joga: a mão encurta o arco aos poucos e, se ainda assim passar perto demais, recua mais um tanto
    if (r.desvio) r.desvio.set(0, 0, 0); if (r.cabeca && g > 0.3 && g < 0.85 && !morto) {
      const Hc = r.cabeca, mm0 = 0.50 / d.esc, L_ = B.m.ex.arma ? B.m.ex.arma.frente : 1.2; r.encV = lim(M.z + a * 0.94 + L_ - (r.olharD / d.esc - mm0), 0, a * 0.62) * (B.fixa && L.y > 0.3 && L.x * s > 0 ? 0.25 : 1) * suave(0.36, 0.475, g) * (1 - suave(0.60, 0.78, g)); G2.z -= r.encV; r.desvio = r.desvio || V(); a6.copy(G2);
      for (let v = 0; v < 3; v++) { a1.copy(Hc).sub(G2); const u = lim(a1.dot(P.w), 0, L_); a2.copy(P.w).multiplyScalar(u).sub(a1); const q_ = a2.length(), mm_ = 0.44 / d.esc; if (q_ >= mm_) break; if (q_ < 0.02) a2.set(0, 0, -1); else a2.multiplyScalar(1 / q_); if (tipo === 'vertical' || Math.abs(Math.cos(r.linha)) < 0.2) a2.x *= 0.12; a2.z = Math.min(a2.z, -0.55); a2.y *= 0.4; a2.normalize(); G2.addScaledVector(a2, Math.min(0.5, (mm_ - q_) * 1.05)); } r.dv = r.dv || V(); r.dv.lerp(a1.subVectors(G2, a6), Math.min(1, dt * 48)); G2.copy(a6).add(r.dv); r.desvio.copy(r.dv); } else { if (r.encV) { r.encV *= Math.max(0, 1 - dt * 14); G2.z -= r.encV; } if (r.dv) { r.dv.multiplyScalar(Math.max(0, 1 - dt * 14)); G2.add(r.dv); } }
    B.pernasDanca(o, Dn.pes); B.bracos(); B.suavizar(dt, g > 0.45 && g < 0.61 && !morto); if (!noAr && !r.livre) B.firmar(o, Dn.pes); r.base.copy(B.base); r.ponta.copy(B.ponta);
  };
  return r;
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
// a luva do modelo segura frouxo: fecha cada dedo em duas juntas, em volta do cabo (que corre pelo eixo Z), e aproxima o polegar
function fecharLuva(geo) {
  const P = geo.attributes.position, N = geo.attributes.normal, D = [[-0.062, -0.027], [-0.027, 0.0025], [0.0025, 0.0355], [0.0355, 0.063]], gira = (i, cx, cy, a) => { const c = Math.cos(a), q = Math.sin(a), x = P.getX(i) - cx, y = P.getY(i) - cy, nx = N.getX(i), ny = N.getY(i); P.setX(i, cx + x * c - y * q); P.setY(i, cy + x * q + y * c); N.setX(i, nx * c - ny * q); N.setY(i, nx * q + ny * c); };
  const dedo = (i) => { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); return y < 0.0305 && x < 0.03 ? D.findIndex((d) => z >= d[0] && z < d[1]) : -1; }, qual = Array.from({ length: P.count }, (_, i) => dedo(i));
  D.forEach((d, k) => { const meio = (x) => { let a = 9, b = -9; for (let i = 0; i < P.count; i++) if (qual[i] === k && Math.abs(P.getX(i) - x) < 0.011) { a = Math.min(a, P.getY(i)); b = Math.max(b, P.getY(i)); } return (a + b) / 2; }, y1 = meio(LUVA.x1), y2 = meio(LUVA.x2); for (let i = 0; i < P.count; i++) if (qual[i] === k) { const x = P.getX(i); gira(i, LUVA.x2, y2, -LUVA.t2 * GRAU * suave(LUVA.x2 + 0.007, LUVA.x2 - 0.007, x)); gira(i, LUVA.x1, y1, -LUVA.t1 * GRAU * suave(LUVA.x1 + 0.009, LUVA.x1 - 0.009, x)); } });
  for (let i = 0; i < P.count; i++) { if (qual[i] >= 0) continue; const x = P.getX(i), y = P.getY(i); if (x < -0.02 && y > 0.03 && P.getZ(i) < 0.02) gira(i, -0.03, 0.095, LUVA.p * GRAU * suave(-0.02, -0.055, x)); }
  P.needsUpdate = N.needsUpdate = true; geo.computeBoundingSphere();
}
const LUVA = { x1: -0.004, x2: -0.028, t1: 58, t2: 62, p: 12 };
export function pecasDoJogador() {
  const m = modelos.escudeiro, R = m.R, mat = criarMaterialReal('escudeiro', { contorno: 0x9fe8ff }); mat.userData.uBase.value = 0; mat.userData.uForca.value = 0.35; mat.userData.uOlhoR.value = 1e-4;
  const matE = criarMaterialReal('escudeiro', { contorno: 0x7ff5e6 }); matE.userData.uBase.value = 0; matE.userData.uForca.value = 1.7; matE.userData.uOlhoR.value = 1e-4;
  const w = V(...m.ex.arma.dir).normalize(), fio = V(...m.ex.arma.fio), braco = R.anteD.clone().sub(R.maoD), g = m.ex.arma.frente;
  const mao = recortar(m, ['maoD', 'anteD'], encaixe(R.arma, w, braco, V(0, 0, -1), V(0, 1, 0), 0.92)), P = mao.attributes.position; // corta a manga antes do cotovelo
  { const ix = mao.index.array, f = []; for (let i = 0; i < ix.length; i += 3) if ([0, 1, 2].every((k) => P.getY(ix[i + k]) < 0.235)) f.push(ix[i], ix[i + 1], ix[i + 2]); mao.setIndex(f); }
  fecharLuva(mao);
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
  ['danca', 'Movimento dos chefes no duelo', 'Universal Animation Library 1 e 2', 'Quaternius (CC0)', 'https://quaternius.com/packs/universalanimationlibrary2.html'],
];
// a versão "virando brasa" do material compila antes da luta, para o primeiro inimigo vencido não travar a imagem
export function aquecedores() { return ['osso', 'soldado'].map((n) => { const m = criarMaterialReal(n), c = new Corpo(n, m.morrendo); c.grupo.position.y = -30; c.grupo.visible = false; return c.grupo; }); }
