// Cinco Rios: modelos 3D gerados por código (Three.js, sem arquivos externos).
// Cada personagem devolve { grupo, animar(t, golpe), triangulos, altura }.
//   t      = tempo em segundos
//   golpe  = 0 parado; de 0 a 1 durante o ataque (0 a 0.45 é o aviso)
// Todos olham para +Z, com os pés em y = 0, em metros reais.
// Versão 1 do jogo: material com as cinco cores separadas, fundir() (1 personagem = 1 draw call)
// e os modelos que faltavam (Arremessador, Bigorna, Deméter, armas, oficina e peças de cena).
import * as THREE from 'three';

/* ---------- material único: facetado, contorno de luz, mundo cinza ---------- */

export const relogio = { value: 0 };

// As cinco cores do mundo, cada uma de 0 (cinza) a 1 (devolvida):
// [azul, verde, vermelho, violeta, dourado]. Todos os materiais leem este mesmo valor.
export const coresDoMundo = { value: new Float32Array(5) };

export const MAX_PARTES = 12; // quantas partes móveis um personagem fundido pode ter
const PARADA = new THREE.Matrix4();

// pedra: textura que dá grão e relevo ao cenário (versão 3). Sem ela, tudo volta ao desenho liso de antes.
export const texturaDetalhe = { value: null };
export const qualidadeLeve = { value: 0 }; // 1 = sem reflexos, quando o headset não dá conta
// real: { mundo, esc, rel, sat, tinta, metal, liso } = como a textura entra: por posição no mundo ou no objeto, tamanho, relevo,
// quanto da cor original fica, para que tom ela puxa, metal e polimento
// cor: saturação mínima (0 a 1), ou um uniforme { value } para vários materiais dividirem
// partes: material de personagem fundido (ver fundir). agua: ondas. torcida: almas que pulam.
export function criarMaterial({ cor = 1, corBrilho = 1, contorno = 0x9adbd6, forca = 0.5, partes = false, agua = false, torcida = false, real = null } = {}) {
  if (!texturaDetalhe.value) real = null; const F = (x) => Number(x).toFixed(4), tn = real ? new THREE.Color(real.tinta === undefined ? 0xffffff : real.tinta) : null;
  const uniforms = {
    uT: relogio,
    uCores: coresDoMundo,
    uCor: typeof cor === 'object' ? cor : { value: cor },
    uCorBrilho: { value: corBrilho },
    uContorno: { value: new THREE.Color(contorno) },
    uForca: { value: forca },
  };
  if (real) uniforms.uDet = texturaDetalhe;
  if (partes) Object.assign(uniforms, {
    uPartes: { value: Array.from({ length: MAX_PARTES }, () => PARADA) },
    uDesfaz: { value: 0 },  // segundos desde que o personagem começou a se desfazer
    uFlash: { value: 0 },   // clarão ao ser atingido
    uFrio: { value: 0 },    // tom gelado (pacto Geada)
    uCristal: { value: new THREE.Color(contorno) }, // cor em que ele vira cristal ao ser vencido
    uBase: { value: 0.5 },  // luz que sobe dos pés
    uTonto: { value: 0 },   // guarda quebrada: pulsa
  });
  if (torcida) Object.assign(uniforms, { uPulo: { value: 0 }, uAnimo: { value: 0 } });
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  mat.userData = uniforms;
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', `#include <common>
        attribute float brilho; attribute float pano; varying float vBrilho; varying float vSat; ${real ? 'varying vec3 vDet; varying vec3 vNd;' : ''}
        uniform float uT; uniform float uCor; uniform float uCores[5];
        ${partes ? `attribute float parte; attribute vec3 centro; varying float vPe; uniform mat4 uPartes[${MAX_PARTES}]; uniform float uDesfaz;` : ''}
        ${torcida ? 'attribute float fase; uniform float uPulo; uniform float uAnimo;' : ''}
        float corDaFaixa(vec3 c) { // a qual das cinco cores este tom pertence, e quanto dela já voltou
          float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), d = mx - mn;
          if (d < 0.0005) return 1.0;
          float h = mx == c.r ? mod((c.g - c.b) / d, 6.0) : (mx == c.g ? (c.b - c.r) / d + 2.0 : (c.r - c.g) / d + 4.0);
          float az = smoothstep(2.45, 2.75, h) * (1.0 - smoothstep(4.1, 4.35, h));
          float vi = smoothstep(4.1, 4.35, h) * (1.0 - smoothstep(5.5, 5.75, h));
          float ve = smoothstep(1.1, 1.35, h) * (1.0 - smoothstep(2.45, 2.75, h));
          float dou = smoothstep(0.42, 0.55, h) * (1.0 - smoothstep(1.1, 1.35, h));
          float vm = max(0.0, 1.0 - az - vi - ve - dou);
          return az * uCores[0] + ve * uCores[1] + vm * uCores[2] + vi * uCores[3] + dou * uCores[4];
        }`)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
        ${partes ? 'mat4 mParte = uPartes[int(parte)]; objectNormal = mat3(mParte) * objectNormal;' : ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vBrilho = brilho;
        vSat = max(uCor, corDaFaixa(color.rgb));
        transformed += pano * vec3(sin(uT*1.7 + position.y*4.0 + position.x*3.0), 0.0,
                                   cos(uT*1.3 + position.y*3.5 + position.z*3.0));
        ${agua ? `float onda = sin(uT*0.9 + position.x*1.3 + position.z*0.7) + sin(uT*1.4 - position.x*0.8 + position.z*1.9);
        transformed.y += onda * 0.035; vColor.rgb *= 0.92 + 0.3 * onda * 0.5 + 0.35 * smoothstep(1.2, 1.9, onda);` : ''}
        ${torcida ? `transformed.y += max(0.0, sin(uPulo + fase)) * (${real ? '0.015 + uAnimo * 0.09' : '0.03 + uAnimo * 0.28'});` : ''}
        ${partes ? `transformed = (mParte * vec4(transformed, 1.0)).xyz;
        if (uDesfaz > 0.0) {
          vec3 c = (mParte * vec4(centro, 1.0)).xyz, r = transformed - c;
          float h = fract(sin(dot(centro, vec3(12.99, 78.23, 37.72))) * 4375.85);
          if (fract(parte) > 0.2) { // sombra: cada face vira cinza e sobe
            float k = clamp(uDesfaz * 1.5 - h * 0.7 - 0.1, 0.0, 1.0);
            c += vec3(sin(h * 40.0) * 0.35, 0.35 + h * 0.8, cos(h * 57.0) * 0.35) * k * k; r *= 1.0 - k;
          } else {                  // esqueleto: cada osso cai inteiro, como blocos
            float t = max(0.0, uDesfaz - h * 0.12), y0 = c.y, vy = 0.7 + h * 1.6;
            float cai = (vy + sqrt(vy * vy + 19.6 * max(0.0, y0 - 0.05))) / 9.8, ta = min(t, cai), g = ta * (2.0 + h * 6.0);
            c.xz += vec2(cos(h * 41.0), sin(h * 41.0)) * (0.25 + h * 0.7) * ta;
            c.y = y0 + vy * ta - 4.9 * ta * ta;
            float q = max(0.0, t - cai); c.y += abs(sin(q * 9.0)) * 0.07 * exp(-q * 6.0);
            r.yz = mat2(cos(g), sin(g), -sin(g), cos(g)) * r.yz;
            r *= 1.0 - smoothstep(1.5, 2.0, uDesfaz);
          }
          transformed = c + r;
        }
        vPe = 1.0 - smoothstep(0.0, 1.05, transformed.y);` : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        ${real ? (real.mundo ? 'vDet = (modelMatrix * vec4(transformed, 1.0)).xyz; vNd = mat3(modelMatrix) * objectNormal;' : `vDet = position; vNd = normal;`) : ''}`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying float vBrilho; varying float vSat; ${real ? 'varying vec3 vDet; varying vec3 vNd; uniform sampler2D uDet; float rugosa = 1.0, metal = 0.0; uniform float uTr, uLeve; uniform mat3 normalMatrix;' : ''} uniform float uCorBrilho; uniform vec3 uContorno; uniform float uForca;
        ${partes ? 'uniform float uFlash; uniform float uFrio; uniform vec3 uCristal; uniform float uBase; uniform float uTonto; uniform float uDesfaz; uniform float uT; varying float vPe;' : ''}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        ${real ? `{ vec3 nd = normalize(vNd), ab = abs(nd), t1 = vec3(1.0, 0.0, 0.0), t2 = vec3(0.0, 1.0, 0.0); vec2 ud = vDet.xy; if (ab.y > max(ab.x, ab.z)) { ud = vDet.xz; t2 = vec3(0.0, 0.0, 1.0); } else if (ab.x > ab.z) { ud = vDet.zy; t1 = vec3(0.0, 0.0, 1.0); }
          ud *= ${F(real.esc)}; ${agua ? 'vec3 dt = texture2D(uDet, ud + vec2(uTr * 0.013, uTr * 0.009)).rgb, d2 = texture2D(uDet, ud * 0.43 - vec2(uTr * 0.008, -uTr * 0.011)).rgb;' : 'vec3 dt = texture2D(uDet, ud).rgb, d2 = texture2D(uDet, ud * 0.23 + 0.37).rgb;'}
          vec2 nx = (0.5 - dt.gb) * ${F(real.rel)} + (0.5 - d2.gb) * ${F(real.rel * 0.7)}; vec3 pn = t1 * nx.x + t2 * nx.y; normal = normalize(normal + ${real.mundo ? '(viewMatrix * vec4(pn, 0.0)).xyz' : 'normalMatrix * pn'});
          float lc = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); metal = ${F(real.metal || 0)} * smoothstep(0.1, 0.3, lc); diffuseColor.rgb = mix(lc * vec3(${F(tn.r)}, ${F(tn.g)}, ${F(tn.b)}) * 1.5, diffuseColor.rgb, ${F(real.sat === undefined ? 0.4 : real.sat)}) * mix(1.0, (0.25 + 1.3 * dt.r) * (0.4 + 1.05 * d2.r), ${F(real.mancha === undefined ? 1 : real.mancha)}); rugosa = clamp(${F(1 - (real.liso || 0))} + (dt.r - 0.5) * 0.5, 0.12, 1.0); }` : ''}`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
        ${real ? `if (uLeve < 0.5) { vec3 vi = normalize(vViewPosition), rr = inverseTransformDirection(reflect(-vi, normal), viewMatrix), f0 = mix(vec3(0.04), diffuseColor.rgb, metal); float nv = saturate(dot(normal, vi)); vec3 fz = f0 + (max(vec3(1.0 - rugosa), f0) - f0) * pow(1.0 - nv, 5.0), am = mix(hemisphereLights[0].groundColor, hemisphereLights[0].skyColor, smoothstep(-0.3 - rugosa * 0.6, 0.3 + rugosa * 0.6, rr.y));
          vec3 sl = directionalLights[0].direction, hh = normalize(sl + vi); float sh = exp2(9.0 * (1.0 - rugosa) + 1.5); gl_FragColor.rgb = gl_FragColor.rgb * (1.0 - metal * 0.75) + fz * am * (1.25 - rugosa) * ${F(real.espelho || 0.7)} + fz * directionalLights[0].color * saturate(dot(normal, sl)) * pow(saturate(dot(normal, hh)), sh) * (sh + 8.0) * 0.03; }` : ''}
        float borda = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.6);
        vec3 base = gl_FragColor.rgb + uContorno * borda * uForca * (0.35 + 0.65 * saturate(normal.y * 0.6 + 0.5));
        float cinza = dot(base, vec3(0.30, 0.59, 0.11));
        base = mix(cinza * vec3(0.92, 0.98, 1.06), base, vSat);
        vec3 luz = vColor.rgb * (1.0 + vBrilho);
        luz = mix(vec3(dot(luz, vec3(0.30, 0.59, 0.11))), luz, uCorBrilho);
        gl_FragColor.rgb = mix(base, luz, saturate(vBrilho));
        ${partes ? `gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(cinza + 0.1) * vec3(0.55, 0.85, 1.25), uFrio * 0.6);
        gl_FragColor.rgb += uCristal * (vPe * vPe * uBase + uTonto * (0.10 + 0.08 * sin(uT * 9.0)));
        float cr = smoothstep(0.0, 0.09, uDesfaz);
        gl_FragColor.rgb = mix(gl_FragColor.rgb, uCristal * (0.55 + 1.3 * borda + 0.5 * saturate(normal.y)), cr);
        gl_FragColor.rgb += vec3(1.0, 0.95, 0.85) * uFlash;` : ''}`);
  };
  if (real) { uniforms.uTr = relogio; uniforms.uLeve = qualidadeLeve; }
  mat.customProgramCacheKey = () => `cinco-rios3-${+partes}${+agua}${+torcida}${real ? JSON.stringify(real) : ''}`;
  return mat;
}

/* ---------- ferramentas de modelagem ---------- */

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const TAU = Math.PI * 2;
const sorteio = (s) => () => { s |= 0; s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const lim = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const suave = (a, b, x) => { const t = lim((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

// matriz: posição, rotação (rad) e escala
const m4 = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) =>
  new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));

class Malha {
  constructor(semente = 1, { cinza = false } = {}) { this.p = []; this.c = []; this.b = []; this.w = []; this.o = []; this.z = []; this.r = sorteio(semente); this.cinza = cinza; this.peca = null; }
  // cor: hex, [hexBaixo, hexAlto] ou função(centro, normal) -> hex
  add(geo, cor, { m = null, brilho = 0, pano = 0, varia = 0.07, cinza = this.cinza } = {}) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const pos = g.attributes.position;
    let y0 = Infinity, y1 = -Infinity;
    const pts = [], meio = V(0, 0, 0);
    for (let i = 0; i < pos.count; i++) {
      const v = V(pos.getX(i), pos.getY(i), pos.getZ(i));
      if (m) v.applyMatrix4(m);
      y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      pts.push(v); meio.add(v);
    }
    meio.multiplyScalar(1 / pts.length);
    const grad = Array.isArray(cor) ? cor.map((h) => new THREE.Color(h)) : null;
    const col = new THREE.Color(), n = V(0, 0, 0), e1 = V(0, 0, 0), e2 = V(0, 0, 0), ce = V(0, 0, 0);
    for (let i = 0; i < pts.length; i += 3) {
      const [a, b, c] = [pts[i], pts[i + 1], pts[i + 2]];
      n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a));
      if (n.lengthSq() < 1e-14) continue;
      n.normalize(); ce.copy(a).add(b).add(c).multiplyScalar(1 / 3);
      if (grad) col.lerpColors(grad[0], grad[1], lim((ce.y - y0) / (y1 - y0 || 1)));
      else col.set(typeof cor === 'function' ? cor(ce, n) : cor);
      if (!brilho) col.multiplyScalar(1 + (this.r() - 0.5) * 2 * varia);
      const o = cinza ? ce : (this.peca || meio);
      for (const v of [a, b, c]) {
        this.o.push(o.x, o.y, o.z); this.z.push(cinza ? 0.4 : 0);
        this.p.push(v.x, v.y, v.z); this.c.push(col.r, col.g, col.b); this.b.push(brilho);
        this.w.push(typeof pano === 'function' ? pano(v) : pano);
      }
    }
    return this;
  }
  mesh(mat, nome = '') {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('brilho', new THREE.Float32BufferAttribute(this.b, 1));
    g.setAttribute('pano', new THREE.Float32BufferAttribute(this.w, 1));
    g.computeVertexNormals();
    g.userData = { centro: this.o, cinza: this.z };
    const o = new THREE.Mesh(g, mat); o.name = nome;
    return o;
  }
}

// Junta todas as malhas de um personagem em uma só, sem perder a animação: cada vértice
// guarda a parte a que pertence, e o material lê a matriz de cada parte. 1 personagem = 1 draw call.
export function fundir(grupo, mat) {
  const nos = [], arr = { position: [], normal: [], color: [], brilho: [], pano: [], parte: [], centro: [] }, malhas = [];
  grupo.updateMatrixWorld(true);
  grupo.traverse((o) => { if (o.isMesh && o.geometry.attributes.brilho) malhas.push(o); });
  for (const m of malhas) {
    m.updateMatrix();
    let no = m.parent;
    if (!m.matrix.equals(PARADA)) { no = new THREE.Object3D(); no.position.copy(m.position); no.quaternion.copy(m.quaternion); no.scale.copy(m.scale); m.parent.add(no); }
    let i = nos.indexOf(no); if (i < 0) { i = nos.length; nos.push(no); }
    const g = m.geometry, n = g.attributes.position.count;
    for (const k of ['position', 'normal', 'color', 'brilho', 'pano']) { const a = g.attributes[k].array; for (let j = 0; j < a.length; j++) arr[k].push(a[j]); }
    for (let j = 0; j < n; j++) arr.parte.push(i + g.userData.cinza[j]);
    for (let j = 0; j < n * 3; j++) arr.centro.push(g.userData.centro[j]);
    m.parent.remove(m); g.dispose();
  }
  if (nos.length > MAX_PARTES) throw new Error(`personagem com ${nos.length} partes; o limite é ${MAX_PARTES}`);
  const geo = new THREE.BufferGeometry();
  for (const [k, t] of [['position', 3], ['normal', 3], ['color', 3], ['brilho', 1], ['pano', 1], ['parte', 1], ['centro', 3]]) geo.setAttribute(k, new THREE.Float32BufferAttribute(arr[k], t));
  const malha = new THREE.Mesh(geo, mat);
  malha.name = 'fundida'; malha.matrixAutoUpdate = false; malha.matrixWorldAutoUpdate = false; // os vértices já saem em coordenadas do mundo
  malha.boundingSphere = new THREE.Sphere(V(0, 0, 0), 60);
  mat.userData.uPartes.value = Array.from({ length: MAX_PARTES }, (_, i) => (nos[i] ? nos[i].matrixWorld : PARADA));
  grupo.add(malha);
  return malha;
}

function grade(linhas, fecha) { // linhas de pontos -> superfície
  const p = [], n = linhas[0].length;
  const q = (a, b, c) => p.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
  for (let i = 0; i < linhas.length - 1; i++) for (let j = 0; j < (fecha ? n : n - 1); j++) {
    const k = (j + 1) % n, a = linhas[i][j], b = linhas[i][k], c = linhas[i + 1][k], d = linhas[i + 1][j];
    if ((i + j) % 2) { q(a, b, c); q(a, c, d); } else { q(a, b, d); q(b, c, d); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  return g;
}
// superfície de revolução; ângulo 0 aponta para +Z
function torno(perfil, seg, { ini = 0, arco = TAU, deforma = null } = {}) {
  const fecha = arco >= TAU - 1e-6, col = fecha ? seg : seg + 1;
  return grade(perfil.map(([r, y], i) => Array.from({ length: col }, (_, j) => {
    const a = ini + (arco * j) / seg, v = V(Math.sin(a) * r, y, Math.cos(a) * r);
    if (deforma) deforma(v, a, i, j);
    return v;
  })), fecha);
}
// tubo afinando ao longo de pontos, com pontas fechadas
function tubo(pts, raios, seg = 6) {
  const P = pts.map((p) => (p.isVector3 ? p : V(...p)));
  const R = P.map((_, i) => (Array.isArray(raios) ? raios[i] : raios));
  let nrm = null; const linhas = [];
  P.forEach((p, i) => {
    const t = V(0, 0, 0).subVectors(P[Math.min(i + 1, P.length - 1)], P[Math.max(i - 1, 0)]).normalize();
    if (!nrm) nrm = Math.abs(t.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0);
    nrm = nrm.clone().addScaledVector(t, -nrm.dot(t)).normalize();
    const bi = V(0, 0, 0).crossVectors(t, nrm);
    const anel = (r) => Array.from({ length: seg }, (_, j) => { const a = (-TAU * j) / seg; return p.clone().addScaledVector(nrm, Math.cos(a) * r).addScaledVector(bi, Math.sin(a) * r); });
    if (i === 0) linhas.push(anel(0));
    linhas.push(anel(R[i]));
    if (i === P.length - 1) linhas.push(anel(0));
  });
  return grade(linhas, true);
}
function placa(pts, esp, { buracos = [], chanfro = 0.006, dobra = null } = {}) {
  const f = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  buracos.forEach((b) => f.holes.push(new THREE.Path(b.map(([x, y]) => new THREE.Vector2(x, y)))));
  const g = new THREE.ExtrudeGeometry(f, { depth: esp, bevelEnabled: chanfro > 0, bevelSize: chanfro, bevelThickness: chanfro, bevelSegments: 1, curveSegments: 1 });
  g.translate(0, 0, -esp / 2);
  if (dobra) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + dobra(p.getX(i), p.getY(i))); }
  return g;
}
function caixa(w, h, d, tx = 1, tz = tx) {
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) { p.setX(i, p.getX(i) * tx); p.setZ(i, p.getZ(i) * tz); }
  return g;
}
const bola = (r, det = 1) => new THREE.IcosahedronGeometry(r, det);
const oval = (rx, ry, n, x0 = 0, y0 = 0, ini = 0) => Array.from({ length: n }, (_, i) => { const a = ini + (TAU * i) / n; return [x0 + Math.cos(a) * rx, y0 + Math.sin(a) * ry]; });

// punho fechado em volta de um cabo no eixo Y
function punho(M, m, s, cor) {
  const p = (x, y, z, rx, ry, rz) => m.clone().multiply(m4(x * s, y * s, z * s, rx, ry, rz));
  M.add(caixa(0.075 * s, 0.105 * s, 0.05 * s, 0.9), cor, { m: p(0, 0, -0.035) });
  for (let i = 0; i < 4; i++) M.add(caixa(0.085 * s, 0.024 * s, 0.04 * s, 0.92), cor, { m: p(0, 0.039 - i * 0.026, 0.028) });
  M.add(caixa(0.026 * s, 0.06 * s, 0.03 * s, 0.8), cor, { m: p(0.045, 0.04, 0.0, 0, 0, 0.5) });
}
// mão aberta: dedos para +Z, palma para +Y
function mao(M, m, s, cor, { dedo = 0.1, curva = 0.03, garra = false } = {}) {
  const ap = (g) => M.add(g, cor, { m });
  ap(tubo([[0, 0, -0.03 * s], [0, 0, 0.05 * s]], [0.026 * s, 0.04 * s], 6));
  for (let i = 0; i < 4; i++) {
    const x = (i - 1.5) * 0.021 * s, l = dedo * s * [0.86, 1, 0.96, 0.78][i], r = 0.0105 * s;
    ap(tubo([[x, 0, 0.04 * s], [x * 1.35, curva * 0.35 * s, 0.04 * s + l * 0.55], [x * 1.5, curva * 1.5 * s, 0.04 * s + l]], [r, r * 0.95, garra ? r * 0.25 : r * 0.7], 5));
  }
  ap(tubo([[0.03 * s, 0, 0], [0.062 * s, curva * 0.5 * s, 0.03 * s], [0.07 * s, curva * 1.3 * s, 0.07 * s]], [0.013 * s, 0.011 * s, garra ? 0.003 * s : 0.008 * s], 5));
}
const triangulos = (g) => { let n = 0; g.traverse((o) => { if (o.isMesh && o.geometry.attributes.brilho) n += o.geometry.attributes.position.count / 3; }); return n; };

// aviso de ataque: cor pura, transparente, soma de luz
function aviso(geo, cor) {
  const o = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: cor, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
  o.visible = false; o.renderOrder = 5;
  o.userData.mostrar = (k) => { o.material.opacity = k; o.visible = k > 0.01; };
  return o;
}

/* ---------- desenho de giz: o sol da Íris ---------- */

export function solDeGiz(r = 0.1, cor = 0xffcf4a, semente = 3) {
  const rnd = sorteio(semente), M = new Malha(1);
  const risco = (pts) => M.add(tubo(pts, r * 0.055, 4), cor, { brilho: 0.95 });
  risco(Array.from({ length: 15 }, (_, i) => { const a = (TAU * i) / 13.6 + 1.2, k = r * 0.52 * (1 + (rnd() - 0.5) * 0.1); return [Math.cos(a) * k, Math.sin(a) * k, 0]; }));
  for (let i = 0; i < 9; i++) { const a = (TAU * i) / 9 + 0.15, k = 0.74 + rnd() * 0.05, l = 1.05 + rnd() * 0.2, d = (rnd() - 0.5) * 0.14; risco([[Math.cos(a) * r * k, Math.sin(a) * r * k, 0], [Math.cos(a + d) * r * l, Math.sin(a + d) * r * l, 0]]); }
  return desenhoDeGiz(M);
}
// desenho qualquer de Íris: linhas = lista de traços, cada traço uma lista de pontos [x, y]
export function rabisco(linhas, espessura = 0.008, cor = 0xffcf4a) {
  const M = new Malha(2);
  linhas.forEach((l) => M.add(tubo(l.map(([x, y]) => [x, y, 0]), espessura, 4), cor, { brilho: 0.95 }));
  return desenhoDeGiz(M);
}
function desenhoDeGiz(M) {
  const g = new THREE.Group(), o = M.mesh(criarMaterial({ forca: 0 }), 'risco'), n = o.geometry.attributes.position.count;
  g.add(o);
  g.userData.revelar = (k) => { o.geometry.setDrawRange(0, Math.floor((lim(k) * n) / 24) * 24); o.visible = k > 0.01; };
  return g;
}

/* ================= CARONTE ================= */

export function criarCaronte(mat = criarMaterial(), { comLuz = true } = {}) {
  const grupo = new THREE.Group(), figura = new THREE.Group();
  const rnd = sorteio(11);
  const PANO = [0x0b1720, 0x234759], MANTO = [0x12303f, 0x37707f], OSSO = [0x7d9188, 0xb9c8ba], LUZ = 0x9ff5df;
  const corcunda = (v) => { const k = Math.max(0, v.y) / 2; v.z += 0.42 * k * k * k; };

  // túnica
  const M = new Malha(5), hem = Array.from({ length: 26 }, () => rnd());
  M.add(torno([[0.58, 0.02], [0.5, 0.22], [0.4, 0.6], [0.32, 1.0], [0.33, 1.35], [0.34, 1.62], [0.2, 1.84], [0.1, 1.92]], 26, {
    deforma: (v, a, i, j) => {
      const f = 1 + (0.13 * Math.cos(a * 8 + v.y * 0.8) + 0.05 * Math.cos(a * 13 + 1)) * (1 - v.y / 2.1);
      v.x *= f * 1.08; v.z *= f * 0.88; if (i === 0) v.y += hem[j] * 0.16; corcunda(v);
    },
  }), PANO, { pano: (v) => 0.012 * lim(1 - v.y) });
  // manto rasgado por cima
  const pon = Array.from({ length: 22 }, () => rnd());
  M.add(torno([[0.5, 0.98], [0.48, 1.2], [0.47, 1.42], [0.43, 1.64], [0.27, 1.83], [0.13, 1.92]], 22, {
    deforma: (v, a, i, j) => {
      const f = 1 + 0.08 * Math.cos(a * 7 + 0.6) * (1 - (i / 6));
      v.x *= f * 1.04; v.z *= f * 0.82; if (i === 0) v.y -= (j % 2 ? 0.3 : 0.02) * (0.45 + pon[j]); corcunda(v);
    },
  }), MANTO, { pano: (v) => 0.014 * lim((1.45 - v.y) * 1.6) });
  // corda na cintura e chaves de âncora
  M.add(torno([[0.33, 0.93], [0.365, 0.96], [0.33, 0.99]], 18, { deforma: (v) => { v.x *= 1.1; v.z *= 0.92; corcunda(v); } }), 0x8a7a5a);
  for (const [x, l] of [[0.14, 0.42], [0.2, 0.33]]) M.add(tubo([[x, 0.95, 0.36], [x + 0.02, 0.95 - l * 0.6, 0.41], [x, 0.95 - l, 0.42]], [0.014, 0.014, 0.02], 5), 0x8a7a5a, { pano: 0.006 });
  // moedas penduradas: o pedágio
  for (let i = 0; i < 5; i++) M.add(torno([[0, -0.006], [0.036, -0.006], [0.036, 0.006], [0, 0.006]], 8), 0xb08d3c, { m: m4(-0.2 + i * 0.062, 0.86 - Math.abs(i - 2) * -0.018, 0.385, 1.35, 0, i * 0.3) });

  // capuz pontudo
  const CX = 0, CY = 1.8, CZ = 0.4;
  M.add(torno([[0.2, -0.08], [0.25, 0.04], [0.265, 0.18], [0.24, 0.32], [0.17, 0.44], [0.075, 0.55], [0.012, 0.64]], 15, {
    ini: 1.02, arco: TAU - 2.04,
    deforma: (v, a, i, j) => {
      const borda = Math.min(j, 15 - j), k = i / 6;
      if (borda === 0) { v.z += 0.05 * (1 - k); v.x *= 0.98 - 0.62 * k * k; }
      if (borda === 1) { v.z += 0.03 * (1 - k); v.x *= 1 - 0.12 * k; }
      v.z -= 0.24 * k * k; v.x += Math.sin(j * 2.1) * 0.008;
    },
  }), [0x14384a, 0x437f8d], { m: m4(CX, CY, CZ, 0.18) });
  M.add(bola(0.19, 1), 0x04080b, { m: m4(CX, CY + 0.13, CZ - 0.05, 0, 0, 0, 1, 1.25, 0.9), varia: 0 });
  // rosto de osso, comprido
  const F = (x, y, z, ...r) => m4(CX + x, CY + 0.13 + y, CZ + 0.135 + z, ...r);
  M.add(placa([[-0.052, -0.17], [0.052, -0.17], [0.088, -0.05], [0.1, 0.03], [0.078, 0.14], [-0.078, 0.14], [-0.1, 0.03], [-0.088, -0.05]], 0.03, { chanfro: 0.02, dobra: (x) => -x * x * 7 }), OSSO, { m: F(0, 0, 0) });
  M.add(tubo([[0, 0.07, 0.02], [0, -0.01, 0.055], [0, -0.055, 0.05]], [0.012, 0.021, 0.017], 4), 0xb7c7b8, { m: F(0, 0, 0) });
  for (const s of [-1, 1]) {
    M.add(bola(0.036, 1), 0x06110f, { m: F(s * 0.047, 0.022, 0.022, 0, 0, s * 0.25, 1.05, 0.72, 0.5), varia: 0 });
    M.add(bola(0.013, 1), LUZ, { m: F(s * 0.045, 0.018, 0.04, 0, 0, s * 0.25, 1.35, 0.6, 0.6), brilho: 1 });
    M.add(caixa(0.1, 0.026, 0.05, 0.85), 0xa9bbae, { m: F(s * 0.05, 0.055, 0.036, 0.35, s * 0.25, s * 0.3) });
    M.add(caixa(0.03, 0.05, 0.02, 0.7), 0x90a497, { m: F(s * 0.07, -0.04, 0.012, 0, s * 0.5, s * 0.3) });
  }
  // barba de algas
  for (let i = 0; i < 13; i++) {
    const u = (i - 6) / 6, l = 0.8 - Math.abs(u) * 0.36 + rnd() * 0.1, x = u * 0.088, d = (rnd() - 0.5) * 0.05;
    M.add(tubo([[x, 0.02, 0.0], [x * 1.5, -l * 0.35, 0.06 - Math.abs(u) * 0.03], [x * 1.7 + d, -l * 0.72, 0.05], [x * 1.3 + d * 2, -l, 0.0]], [0.026, 0.027, 0.018, 0.003], 5), i % 3 === 1 ? [0x5b8577, 0xb7c9b8] : [0x86a295, 0xdfe7d6], { m: F(0, -0.12, 0.03), pano: (v) => 0.02 * lim((1.8 - v.y) * 1.6) });
  }
  // haste nas costas com a lanterna de almas
  M.add(tubo([[0.1, 1.2, -0.1], [0.16, 1.95, -0.2], [0.2, 2.55, -0.16], [0.22, 2.86, 0.1], [0.23, 2.94, 0.46], [0.23, 2.84, 0.74], [0.23, 2.75, 0.72]], [0.034, 0.034, 0.03, 0.027, 0.023, 0.018, 0.01], 6), [0x3c2c22, 0x7a5d43]);
  figura.add(M.mesh(mat, 'corpo'));

  const lanterna = new THREE.Group(); lanterna.position.set(0.23, 2.75, 0.73);
  const L = new Malha(8);
  L.add(tubo([[0, 0, 0], [0, -0.12, 0]], 0.007, 4), 0x9a8a6c);
  L.add(torno([[0.012, -0.11], [0.06, -0.15], [0.105, -0.19], [0.1, -0.205]].reverse(), 6), 0x5b4a35);
  L.add(torno([[0.0, -0.45], [0.055, -0.44], [0.092, -0.41], [0.092, -0.39]], 6), 0x5b4a35);
  for (let i = 0; i < 6; i++) { const a = (TAU * i) / 6; L.add(tubo([[Math.sin(a) * 0.09, -0.2, Math.cos(a) * 0.09], [Math.sin(a) * 0.1, -0.3, Math.cos(a) * 0.1], [Math.sin(a) * 0.088, -0.4, Math.cos(a) * 0.088]], 0.008, 4), 0x6d5940); }
  L.add(torno([[0, -0.39], [0.045, -0.35], [0.05, -0.31], [0.026, -0.25], [0, -0.2]], 7), LUZ, { brilho: 1 });
  lanterna.add(L.mesh(mat, 'lanterna'));
  const luz = new THREE.PointLight(0x7cf0d8, 2.4, 5, 1.4); luz.position.y = -0.3; if (comLuz) lanterna.add(luz);
  figura.add(lanterna);

  // braço direito com o remo (pivô no ombro)
  const bd = new THREE.Group(); bd.position.set(-0.33, 1.6, 0.24);
  const B = new Malha(21), manga = (pts, r) => tubo(pts, r, 9);
  B.add(manga([[0.05, 0.06, 0], [-0.16, -0.08, 0.06], [-0.32, -0.2, 0.22], [-0.38, -0.24, 0.3]], [0.13, 0.15, 0.17, 0.185]), MANTO, { pano: (v) => 0.008 * lim(-v.x * 2) });
  B.add(tubo([[-0.3, -0.18, 0.22], [-0.42, -0.2, 0.42]], [0.034, 0.028], 6), OSSO);
  const RX = -0.45, RZ = 0.47;
  punho(B, m4(RX, -0.19, RZ, 0, 0.35, 0), 1.45, 0xa9baac);
  B.add(tubo([[RX, -1.52, RZ], [RX + 0.012, -0.8, RZ], [RX - 0.01, 0, RZ], [RX, 0.72, RZ]], [0.03, 0.034, 0.032, 0.03], 7), [0x4a3324, 0x8a6644]);
  B.add(placa([[-0.03, 0], [0.03, 0], [0.1, 0.16], [0.135, 0.42], [0.12, 0.74], [0.07, 0.86], [0.02, 0.8], [-0.03, 0.9], [-0.1, 0.8], [-0.135, 0.44], [-0.1, 0.16]], 0.026, { chanfro: 0.014 }), [0x6b4a30, 0xa67c52], { m: m4(RX, 0.66, RZ, 0, 0.35, 0) });
  B.add(tubo([[0, 0.02, 0.026], [0, 0.72, 0.026]], [0.014, 0.006], 4), 0x5a3d28, { m: m4(RX, 0.66, RZ, 0, 0.35, 0) });
  for (let i = 0; i < 4; i++) B.add(torno([[0.036, 0], [0.043, 0.015], [0.036, 0.03]], 7), 0xb7a47a, { m: m4(RX, 0.52 + i * 0.034, RZ) });
  for (let i = 0; i < 7; i++) B.add(bola(0.014 + rnd() * 0.012, 0), 0xb9c7b5, { m: m4(RX - 0.09 + rnd() * 0.14, 0.95 + rnd() * 0.42, RZ + 0.028) });
  bd.add(B.mesh(mat, 'remo')); figura.add(bd);

  // braço esquerdo: palma para cima, pedindo o pedágio
  const be = new THREE.Group(); be.position.set(0.33, 1.6, 0.24);
  const E = new Malha(22);
  E.add(manga([[-0.05, 0.06, 0], [0.12, -0.14, 0.06], [0.16, -0.32, 0.24], [0.14, -0.36, 0.36]], [0.13, 0.15, 0.165, 0.185]), MANTO, { pano: (v) => 0.008 * lim(v.z * 2) });
  E.add(tubo([[0.15, -0.34, 0.26], [0.1, -0.3, 0.55]], [0.034, 0.027], 6), OSSO);
  mao(E, m4(0.095, -0.295, 0.58, -0.12, -0.12, 0), 1.75, 0xb4c4b4, { dedo: 0.11, curva: 0.035 });
  be.add(E.mesh(mat, 'mao')); figura.add(be);

  figura.position.y = 0.2;
  grupo.add(figura);

  // barco
  const K = new Malha(31), N = 18, C = 1.95;
  const larg = (u) => 0.62 * Math.pow(1 - Math.pow(Math.abs(u), 2.4), 0.75), borda = (u) => 0.44 + 0.62 * Math.pow(Math.abs(u), 3.2), quilha = (u) => 0.0 + 0.42 * Math.pow(Math.abs(u), 4);
  const casco = (k) => Array.from({ length: N + 1 }, (_, i) => {
    const u = -1 + (2 * i) / N, w = larg(u) + 0.015, yb = borda(u), yq = quilha(u);
    return [[-1, 1], [-0.96, 0.62], [-0.78, 0.3], [-0.4, 0.06], [0, 0], [0.4, 0.06], [0.78, 0.3], [0.96, 0.62], [1, 1]].map(([s, h]) => V(u * C, mix(yq, yb, h) + (k ? 0.03 : 0), -s * w * (k ? 0.93 : 1)));
  });
  const tabua = (c) => { const u = Math.abs(c.x / C), h = (c.y - quilha(u)) / (borda(u) - quilha(u)); return h > 0.62 ? 0x7d5a3c : h > 0.3 ? 0x654529 : 0x4b3322; };
  K.add(grade(casco(0), false), tabua, { varia: 0.13 });
  K.add(grade(casco(1), false), 0x3a281c, { varia: 0.1 });
  for (const s of [-1, 1]) K.add(tubo(Array.from({ length: N + 1 }, (_, i) => { const u = -1 + (2 * i) / N; return V(u * C, borda(u) + 0.02, s * (larg(u) + 0.015)); }), 0.032, 5), 0x9a744e);
  for (const s of [-1, 1]) { // proa e popa em espiral
    const esp = Array.from({ length: 13 }, (_, i) => { const k = i / 12, a = -0.6 + k * 5.2, r = 0.25 * (1 - k * 0.72); return V(s * (C + 0.05 - 0.02 + Math.cos(a) * r - 0.2), 1.36 + Math.sin(a) * r, 0); });
    K.add(tubo([V(s * C * 0.985, 0.95, 0), ...esp], [0.06, 0.06, 0.058, 0.056, 0.053, 0.05, 0.046, 0.042, 0.038, 0.034, 0.03, 0.028, 0.026, 0.03], 6), [0x7d5a3c, 0xb58a5c]);
  }
  for (const x of [-1.05, 1.05]) K.add(caixa(0.2, 0.035, 0.98), 0x8a6644, { m: m4(x, 0.42, 0) });
  grupo.add(K.mesh(mat, 'barco'));
  const sol = solDeGiz(0.17); sol.position.set(1.02, 0.42, 0.575); sol.rotation.set(-0.12, 0.32, 0); grupo.add(sol);

  // aviso do ataque alto: faixa azul na altura da cabeça
  const faixa = aviso(new THREE.RingGeometry(1.3, 2.15, 40, 1, Math.PI + 0.5, Math.PI - 1.0), 0x3f9dff);
  faixa.rotation.x = -Math.PI / 2; faixa.position.y = 1.62; faixa.scale.y = 1; grupo.add(faixa);

  const tri = triangulos(grupo);
  return {
    grupo, triangulos: tri, altura: 3.2, luz, figura, lanterna, remo: bd,
    // o jogo controla cada articulação: giro do corpo, altura do remo e inclinação
    posar(t, giro, remo, mao, curva) {
      figura.rotation.set(curva, giro, 0); figura.position.y = 0.2 + Math.sin(t * 1.1) * 0.012;
      bd.rotation.set(remo, 0, Math.sin(t * 1.1) * 0.01); be.rotation.x = Math.sin(t * 1.1 + 1) * 0.03 + mao;
      lanterna.rotation.set(Math.sin(t * 1.4) * 0.08 - curva, 0, Math.sin(t * 1.1) * 0.1);
    },
    animar(t, g = 0) {
      const sobe = suave(0, 0.3, g) * (1 - suave(0.78, 1, g)), arma = suave(0.05, 0.4, g), varre = suave(0.5, 0.64, g), volta = 1 - suave(0.78, 1, g);
      figura.rotation.y = g ? (-1.15 * arma + 2.3 * varre) * volta : Math.sin(t * 0.5) * 0.05;
      figura.position.y = 0.2 + Math.sin(t * 1.1) * 0.012;
      bd.rotation.x = 1.5 * sobe; bd.rotation.z = Math.sin(t * 1.1) * 0.01;
      be.rotation.x = Math.sin(t * 1.1 + 1) * 0.03 + 0.4 * sobe;
      lanterna.rotation.set(Math.sin(t * 1.4) * 0.08, 0, Math.sin(t * 1.1) * 0.1 - (g ? 0.7 * (varre - arma * 0.3) * volta : 0));
      grupo.rotation.z = Math.sin(t * 0.9) * 0.012;
      luz.intensity = 2.4 + Math.sin(t * 7) * 0.2 + Math.sin(t * 13) * 0.12;
      faixa.userData.mostrar(g ? suave(0, 0.12, g) * (1 - suave(0.6, 0.72, g)) * (0.4 + 0.22 * Math.sin(g * 40)) : 0);
    },
  };
}

/* ================= SOMBRA ================= */

export function criarSombra(mat = criarMaterial(), { humor = 'triste', semente = 4 } = {}) {
  const grupo = new THREE.Group(), corpo = new THREE.Group(), rnd = sorteio(semente);
  const NOITE = [0x120d1c, 0x57456f], MARFIM = [0xb9ab8c, 0xf3ead2], BRASA = 0xe9b6ff;
  const M = new Malha(semente, { cinza: true });
  const curva = (v) => { const k = lim(1 - v.y / 1.25); v.x += Math.sin(k * 5) * 0.2 * k; v.z -= k * k * 0.5; };
  M.add(torno([[0.004, 0.04], [0.03, 0.18], [0.065, 0.38], [0.11, 0.6], [0.165, 0.85], [0.205, 1.08], [0.25, 1.28], [0.23, 1.42], [0.13, 1.53], [0.08, 1.6]], 16, {
    deforma: (v, a, i) => { const f = 1 + (0.17 * Math.cos(a * 5 + v.y * 3) + 0.07 * Math.cos(a * 9)) * (i < 7 ? 1 : 0.35); v.x *= f * 1.12; v.z *= f * 0.8; curva(v); },
  }), NOITE, { pano: (v) => 0.03 * lim(1.1 - v.y) });
  // farrapos soltos
  for (let i = 0; i < 9; i++) {
    const a = (TAU * i) / 9 + rnd(), r = 0.2 + rnd() * 0.05, y = 1.12 + rnd() * 0.16, l = 0.5 + rnd() * 0.5;
    const p = [0, 0.4, 0.75, 1].map((k) => { const v = V(Math.sin(a) * r * (1.1 - k * 0.45), y - l * k, Math.cos(a) * r * 0.85 * (1.1 - k * 0.45)); curva(v); return v; });
    M.add(tubo(p, [0.035, 0.045, 0.026, 0.002], 4), i % 2 ? [0x1c1429, 0x473760] : [0x2a1f3d, 0x6b5688], { pano: (v) => 0.04 * lim(1.1 - v.y) });
  }
  // gola e capuz
  const H = Array.from({ length: 13 }, () => rnd());
  M.add(torno([[0.33, 1.2], [0.3, 1.34], [0.22, 1.47], [0.12, 1.57]], 13, { deforma: (v, a, i, j) => { v.x *= 1.12; v.z *= 0.86; if (i === 0) v.y -= (j % 2) * 0.12 * (0.5 + H[j]); } }), [0x2d2142, 0x7a639a], { pano: (v) => 0.012 * lim((1.35 - v.y) * 5) });
  corpo.add(M.mesh(mat, 'manto'));

  // cabeça: capuz + máscara de teatro grego
  const cabeca = new THREE.Group(); cabeca.position.set(0, 1.56, 0.03);
  const C = new Malha(semente + 1, { cinza: true });
  C.add(torno([[0.17, -0.1], [0.22, 0.04], [0.24, 0.2], [0.21, 0.34], [0.12, 0.45], [0.01, 0.54]], 13, { ini: 0.82, arco: TAU - 1.64, deforma: (v, a, i) => { const k = i / 5; v.z -= 0.2 * k * k + 0.02; } }), [0x241a36, 0x6d588c]);
  C.add(bola(0.17, 1), 0x07050b, { m: m4(0, 0.15, -0.02, 0, 0, 0, 1, 1.2, 0.8), varia: 0 });
  C.cinza = false; C.peca = V(0, 0.15, 0.19); // a máscara cai inteira no chão
  const alegre = humor === 'alegre', dob = (x, y) => -x * x * 2.6 - (y + 0.02) * (y + 0.02) * 0.9;
  const olho = (s) => (alegre ? [[0.018, 0.035], [0.05, 0.068], [0.09, 0.05], [0.1, 0.022], [0.06, 0.04], [0.03, 0.022]] : [[0.02, 0.065], [0.055, 0.062], [0.1, 0.022], [0.088, 0.005], [0.05, 0.012], [0.022, 0.03]]).map(([x, y]) => [x * s, y]);
  const boca = alegre ? [[-0.082, -0.06], [-0.04, -0.082], [0, -0.088], [0.04, -0.082], [0.082, -0.06], [0.055, -0.118], [0.02, -0.142], [-0.02, -0.142], [-0.055, -0.118]]
    : [[-0.02, -0.066], [0.02, -0.066], [0.052, -0.088], [0.076, -0.142], [0.04, -0.12], [0, -0.112], [-0.04, -0.12], [-0.076, -0.142], [-0.052, -0.088]];
  C.add(placa([[0.04, -0.212], [0.095, -0.165], [0.13, -0.08], [0.146, 0.02], [0.136, 0.11], [0.085, 0.168], [0, 0.182], [-0.085, 0.168], [-0.136, 0.11], [-0.146, 0.02], [-0.13, -0.08], [-0.095, -0.165], [-0.04, -0.212]], 0.018, { buracos: [olho(1), olho(-1), boca], chanfro: 0.008, dobra: dob }), MARFIM, { m: m4(0, 0.16, 0.185) });
  C.add(tubo([[0, 0.075, -0.002], [0, 0.015, 0.03], [0, -0.03, 0.036]], [0.012, 0.019, 0.022], 4), 0xf5ecd6, { m: m4(0, 0.16, 0.19) });
  for (const s of [-1, 1]) {
    C.add(tubo(alegre ? [[0.018 * s, 0.092, 0], [0.06 * s, 0.112, -0.008], [0.108 * s, 0.085, -0.03]] : [[0.016 * s, 0.108, 0.002], [0.06 * s, 0.088, -0.008], [0.116 * s, 0.042, -0.034]], [0.011, 0.014, 0.006], 4), 0xd8caa8, { m: m4(0, 0.16, 0.203) });
    C.add(bola(0.015, 1), BRASA, { m: m4(s * 0.058, 0.196, 0.148), brilho: 1 });
  }
  for (let i = 0; i < 9; i++) { const u = (i - 4) / 4; C.add(bola(0.031, 0), [0x9c5a3a, 0xc98256], { m: m4(u * 0.13, 0.335 - u * u * 0.075, 0.175 - u * u * 0.05, i, i * 2, 0) }); }
  C.add(tubo([[0.06, 0.335, 0.198], [0.085, 0.29, 0.196], [0.07, 0.262, 0.199], [0.092, 0.235, 0.188]], [0.003, 0.005, 0.004, 0.001], 4), 0x2a1f2c); // rachadura
  cabeca.add(C.mesh(mat, 'mascara')); corpo.add(cabeca);

  const bracos = [-1, 1].map((s) => {
    const b = new THREE.Group(); b.position.set(s * 0.22, 1.4, 0.03);
    const B = new Malha(semente + 5 + s, { cinza: true });
    B.add(tubo([[0, 0.02, 0], [s * 0.15, -0.16, 0.05], [s * 0.19, -0.27, 0.27], [s * 0.15, -0.24, 0.4]], [0.075, 0.056, 0.064, 0.085], 8), [0x1c1429, 0x5b4877], { pano: 0.006 });
    B.add(tubo([[s * 0.18, -0.26, 0.28], [s * 0.13, -0.23, 0.48]], [0.026, 0.02], 6), 0x8f7bb0);
    mao(B, m4(s * 0.125, -0.225, 0.5, 0.35, -s * 0.2, s > 0 ? Math.PI : Math.PI), 1.5, 0xa48fc6, { dedo: 0.15, curva: 0.06, garra: true });
    b.add(B.mesh(mat, 'braco')); corpo.add(b); return b;
  });
  grupo.add(corpo);

  const alvo = aviso(new THREE.RingGeometry(0.2, 0.27, 28), 0xff8a2a); alvo.position.set(0, 1.32, 0.95); grupo.add(alvo);
  const fase = rnd() * 6, tri = triangulos(grupo);
  return {
    grupo, triangulos: tri, altura: 2.1, juntas: { cabeca, tronco: corpo, bd: bracos[0], be: bracos[1] },
    animar(t, g = 0, tipo = 'direto') { // tipo 'alto': varrida das garras na altura da cabeça
      const prep = suave(0, 0.35, g) * (1 - suave(0.46, 0.54, g)), bate = suave(0.48, 0.56, g) * (1 - suave(0.7, 1, g)), alto = tipo === 'alto' ? 1 : 0;
      corpo.position.set(Math.sin(t * 0.8 + fase) * 0.04, 0.05 + Math.sin(t * 1.5 + fase) * 0.06 + prep * 0.2 - bate * 0.1, -0.34 * prep + 0.48 * bate);
      corpo.rotation.x = -0.3 * prep + 0.42 * bate * (1 - alto); corpo.rotation.y = alto * (1.25 * prep - 1.35 * bate); corpo.rotation.z = Math.sin(t * 0.8 + fase) * 0.04;
      cabeca.rotation.set(0.05 + bate * -0.2, Math.sin(t * 0.7 + fase) * 0.16 * (g ? 0 : 1), Math.sin(t * 0.9 + fase) * 0.07);
      bracos.forEach((b, i) => { const s = i ? 1 : -1; b.rotation.set(Math.sin(t * 1.5 + fase + i) * 0.08 - (1.45 - 0.5 * alto) * prep + (0.45 - 0.7 * alto) * bate, s * (0.25 * prep - 0.35 * bate) + alto * 0.5 * (prep - bate), 0); });
      alvo.scale.setScalar(1.7 - suave(0, 0.45, g) * 0.8);
      alvo.userData.mostrar(g ? suave(0, 0.1, g) * (1 - suave(0.5, 0.58, g)) * 0.85 : 0);
    },
  };
}

/* ================= ESCUDEIRO ================= */

export function criarEscudeiro(mat = criarMaterial()) {
  const grupo = new THREE.Group();
  const OSSO = [0xb9a888, 0xf0e6cf], OSSO1 = 0xe2d5b8, BRONZE = [0x6e4a22, 0xd59a4e], COURO = [0x4a2a1f, 0x8a4f35], CRISTA = [0x7d1f22, 0xd1473c], FOGO = 0xffb04a;
  const osso = (M, a, b, r, cor = OSSO1) => {
    const A = V(...a), B = V(...b), d = B.clone().sub(A), p = (k) => A.clone().addScaledVector(d, k);
    M.add(tubo([p(0), p(0.1), p(0.24), p(0.5), p(0.76), p(0.9), p(1)], [r * 1.25, r * 1.5, r * 0.85, r * 0.72, r * 0.85, r * 1.5, r * 1.2], 6), cor);
  };
  // pernas
  const P = new Malha(3);
  for (const s of [-1, 1]) {
    const jx = s * 0.17, jz = s < 0 ? 0.02 : 0.16, px = s * 0.2, pz = s < 0 ? -0.12 : 0.13;
    osso(P, [s * 0.1, 0.8, 0], [jx, 0.46, jz], 0.036);
    osso(P, [jx, 0.45, jz], [px, 0.08, pz], 0.032);
    P.add(bola(0.05, 1), OSSO1, { m: m4(jx, 0.455, jz + 0.02) });
    // greva de bronze
    P.add(torno([[0.056, 0], [0.07, 0.1], [0.076, 0.2], [0.066, 0.29], [0.072, 0.34]], 9, { ini: -2.0, arco: 4.0 }), BRONZE, { m: m4(px, 0.1, pz, Math.atan2(jz - pz, 0.37), 0, -Math.atan2(jx - px, 0.37)) });
    P.add(caixa(0.075, 0.05, 0.1, 0.8), OSSO1, { m: m4(px, 0.04, pz) });
    for (let i = 0; i < 4; i++) P.add(tubo([[px + (i - 1.5) * 0.02, 0.04, pz + 0.04], [px + (i - 1.5) * 0.03, 0.03, pz + 0.12], [px + (i - 1.5) * 0.034, 0.014, pz + 0.19 - Math.abs(i - 1.3) * 0.014]], [0.014, 0.013, 0.009], 5), OSSO1);
  }
  grupo.add(P.mesh(mat, 'pernas'));

  const tronco = new THREE.Group(); tronco.position.y = 0.82; grupo.add(tronco);
  const T = new Malha(6);
  T.add(caixa(0.23, 0.1, 0.13, 1.15), OSSO1, { m: m4(0, 0, 0) });
  for (let i = 0; i < 8; i++) T.add(caixa(0.062, 0.038, 0.062, 0.8), OSSO1, { m: m4(0, 0.075 + i * 0.052, -0.03 - Math.sin(i / 7 * 3) * 0.025, 0.1) });
  for (let i = 0; i < 5; i++) { // costelas
    const y = 0.225 + i * 0.055, r = [0.12, 0.148, 0.16, 0.155, 0.128][i];
    for (const s of [-1, 1]) T.add(tubo(Array.from({ length: 7 }, (_, k) => { const a = 0.32 + (k / 6) * 2.6; return V(s * Math.sin(a) * r, y - Math.cos(a) * 0.028, Math.cos(a) * r * 0.8); }), [0.013, 0.018, 0.02, 0.02, 0.02, 0.018, 0.014], 5), OSSO1);
  }
  T.add(caixa(0.045, 0.24, 0.028, 1.4), OSSO1, { m: m4(0, 0.35, 0.115, -0.08) });
  for (const s of [-1, 1]) T.add(tubo([[0, 0.485, 0.09], [s * 0.1, 0.51, 0.06], [s * 0.21, 0.5, 0]], [0.016, 0.018, 0.022], 5), OSSO1);
  // cinto e saiote de couro
  T.add(torno([[0.15, -0.04], [0.165, 0.0], [0.155, 0.045]], 14, { deforma: (v) => { v.z *= 0.82; } }), BRONZE);
  for (let i = 0; i < 13; i++) {
    const a = (TAU * i) / 13, falta = i === 4 || i === 9;
    T.add(caixa(0.062, falta ? 0.13 : 0.24, 0.014, 0.8), COURO, { m: m4(Math.sin(a) * 0.17, falta ? -0.09 : -0.145, Math.cos(a) * 0.15, -0.16 * Math.cos(a), a, 0.0), pano: (v) => 0.01 * lim(-v.y * 4), varia: 0.16 });
    if (!falta) T.add(caixa(0.03, 0.03, 0.02), BRONZE[1], { m: m4(Math.sin(a) * 0.192, -0.235, Math.cos(a) * 0.178, 0, a) });
  }
  // ombreira
  T.add(torno([[0.115, -0.05], [0.12, 0.0], [0.09, 0.06], [0.03, 0.09], [0, 0.093]], 9), BRONZE, { m: m4(-0.235, 0.5, 0, 0, 0, 0.42) });
  tronco.add(T.mesh(mat, 'tronco'));

  // cabeça
  const cabeca = new THREE.Group(); cabeca.position.set(0, 0.56, 0.0); tronco.add(cabeca);
  const C = new Malha(9);
  C.add(bola(0.155, 2), OSSO, { m: m4(0, 0.17, 0, 0, 0, 0, 0.94, 1.02, 1.05) });
  C.add(caixa(0.17, 0.07, 0.08, 1.12), OSSO1, { m: m4(0, 0.085, 0.105) });
  for (const s of [-1, 1]) {
    C.add(bola(0.047, 1), 0x1a0f0c, { m: m4(s * 0.06, 0.16, 0.128, 0, 0, s * -0.2, 1, 1.05, 0.6), varia: 0 });
    C.add(bola(0.015, 1), FOGO, { m: m4(s * 0.056, 0.15, 0.153, 0, 0, s * 0.3, 1.25, 0.8, 0.7), brilho: 1 });
    C.add(caixa(0.075, 0.02, 0.035, 0.8), OSSO1, { m: m4(s * 0.056, 0.196, 0.15, 0.3, s * 0.2, s * 0.24) });
    C.add(caixa(0.04, 0.03, 0.05, 0.7), OSSO1, { m: m4(s * 0.1, 0.1, 0.095, 0, s * 0.5, 0) });
  }
  C.add(placa([[0, 0.028], [0.017, -0.012], [0, -0.004], [-0.017, -0.012]], 0.01, { chanfro: 0 }), 0x1a0f0c, { m: m4(0, 0.112, 0.152), varia: 0 });
  for (let i = 0; i < 6; i++) C.add(caixa(0.02, 0.026, 0.016, 0.85), 0xf6eeda, { m: m4((i - 2.5) * 0.0235, 0.046, 0.146 - Math.abs(i - 2.5) * 0.004) });
  // elmo coríntio lascado
  C.add(torno([[0.172, -0.02], [0.182, 0.08], [0.186, 0.17], [0.17, 0.26], [0.12, 0.33], [0.05, 0.365], [0, 0.37]], 16, {
    ini: 0.62, arco: TAU - 1.24, deforma: (v, a, i, j) => { v.z *= 1.07; if (i === 0) v.y += (j === 3 || j === 4) ? 0.09 : (j % 3) * 0.012; if (i === 0 && (j < 2 || j > 14)) v.y -= 0.045; },
  }), BRONZE, { m: m4(0, 0.0, -0.005), varia: 0.12 });
  C.add(torno([[0.176, 0.225], [0.19, 0.24], [0.182, 0.262]], 8, { ini: -0.75, arco: 1.5, deforma: (v) => { v.z *= 1.07; } }), BRONZE[1]);
  C.add(torno([[0.178, 0.22], [0.172, 0.27], [0.122, 0.335], [0.05, 0.368], [0, 0.372]], 7, { ini: -0.66, arco: 1.32, deforma: (v) => { v.z *= 1.07; } }), BRONZE, { varia: 0.12 });
  C.add(tubo([[0, 0.24, 0.198], [0, 0.17, 0.205], [0, 0.115, 0.196]], [0.018, 0.014, 0.009], 4), BRONZE[1]);
  // crista
  for (let i = 0; i < 17; i++) {
    if (i === 6) continue;
    const a = -1.05 + (i / 16) * 3.1, r = 0.2, h = 0.165 + 0.03 * Math.sin(i * 2.3) - (i > 13 ? 0.02 : 0);
    C.add(caixa(0.062, h, 0.046, 0.6, 1.3), CRISTA, { m: m4(0, 0.17 + Math.cos(a) * (r + h * 0.42), -Math.sin(a) * (r + h * 0.42) * 1.02, -a, 0, Math.sin(i * 5) * 0.06), pano: (v) => 0.006 * lim((v.y - 0.4) * 5), varia: 0.14 });
  }
  C.add(tubo(Array.from({ length: 11 }, (_, i) => { const a = -1 + (i / 10) * 3.1; return V(0, 0.17 + Math.cos(a) * 0.203, -Math.sin(a) * 0.207); }), 0.016, 5), BRONZE[1]);
  cabeca.add(C.mesh(mat, 'cabeca'));
  const queixo = new THREE.Group(); queixo.position.set(0, 0.06, 0.02);
  const Q = new Malha(10);
  Q.add(caixa(0.105, 0.04, 0.06, 1.25), OSSO1, { m: m4(0, -0.052, 0.09) });
  for (const s of [-1, 1]) Q.add(tubo([[s * 0.095, 0.0, 0.0], [s * 0.085, -0.05, 0.05], [s * 0.045, -0.055, 0.1]], [0.016, 0.02, 0.018], 5), OSSO1);
  for (let i = 0; i < 6; i++) Q.add(caixa(0.018, 0.022, 0.014, 0.85), 0xf6eeda, { m: m4((i - 2.5) * 0.02, -0.024, 0.112) });
  queixo.add(Q.mesh(mat, 'queixo')); cabeca.add(queixo);

  // braço direito com espada curva
  const bd = new THREE.Group(); bd.position.set(-0.235, 0.47, 0); tronco.add(bd);
  const D = new Malha(12);
  osso(D, [0, 0, 0], [-0.1, -0.24, -0.03], 0.03); osso(D, [-0.1, -0.24, -0.03], [-0.1, -0.2, 0.22], 0.026);
  punho(D, m4(-0.1, -0.19, 0.27, 0.35, 0, 0), 1.15, OSSO1);
  const esp = m4(-0.1, -0.19, 0.27, 0.35, 0, 0);
  D.add(tubo([[0, -0.1, 0], [0, 0.07, 0]], [0.022, 0.016], 6), 0x5a3524, { m: esp });
  D.add(caixa(0.05, 0.022, 0.14), BRONZE[1], { m: esp.clone().multiply(m4(0, 0.075, 0)) });
  D.add(placa([[-0.022, 0], [0.024, 0], [0.028, 0.18], [0.05, 0.34], [0.072, 0.46], [0.058, 0.58], [0.0, 0.68], [-0.012, 0.56], [-0.016, 0.42], [-0.03, 0.24]], 0.008, { chanfro: 0.007 }), [0x7f8f97, 0xe6eef0], { m: esp.clone().multiply(m4(0, 0.08, 0, 0, -Math.PI / 2, 0)) });
  bd.add(D.mesh(mat, 'espada'));

  // braço esquerdo com escudo redondo
  const be = new THREE.Group(); be.position.set(0.235, 0.47, 0); tronco.add(be);
  const es = m4(0.13, -0.2, 0.24, Math.PI / 2 - 0.05, 0, -0.42, 0.88);
  // o escudo é pintado por anel
  const S = new Malha(14);
  const pintura = (geo, cor, op) => S.add(geo, cor, { m: es, ...op });
  pintura(torno([[0.4, 0.0], [0.42, 0.022], [0.402, 0.046], [0.352, 0.052]], 22), [0x7a5226, 0xd59a4e], { varia: 0.14 });
  pintura(torno([[0.352, 0.05], [0.25, 0.084], [0.13, 0.108], [0, 0.116]], 22), 0x7b2a2a, { varia: 0.12 });
  for (let i = 0; i < 12; i++) { const a = (TAU * i) / 12; pintura(bola(0.016, 0), 0xe0b066, { m: es.clone().multiply(m4(Math.sin(a) * 0.378, 0.05, Math.cos(a) * 0.378)) }); }
  // emblema: olho fechado, o reino sem manhã
  const em = (pts, r) => S.add(tubo(pts.map(([x, z]) => { const d = Math.hypot(x, z); return V(x, 0.128 - d * d * 0.56, z); }), r, 4), 0xecdcb6, { m: es });
  em(Array.from({ length: 9 }, (_, i) => { const u = -1 + i / 4; return [u * 0.2, -0.04 + 0.1 * (1 - u * u)]; }), [0.006, 0.013, 0.017, 0.019, 0.02, 0.019, 0.017, 0.013, 0.006]);
  for (let i = 0; i < 5; i++) { const u = (i - 2) / 2, x = u * 0.15, z = -0.02 + 0.1 * (1 - u * u * 0.6); em([[x, z + 0.02], [x * 1.35, z + 0.1 - Math.abs(u) * 0.02]], [0.013, 0.005]); }
  em(Array.from({ length: 7 }, (_, i) => { const u = -1 + i / 3; return [u * 0.17, -0.13 - 0.05 * (1 - u * u)]; }), [0.004, 0.011, 0.014, 0.015, 0.014, 0.011, 0.004]);
  const B2 = new Malha(13);
  osso(B2, [0, 0, 0], [0.07, -0.23, 0.05], 0.03); osso(B2, [0.07, -0.23, 0.05], [0.1, -0.18, 0.24], 0.026);
  be.add(B2.mesh(mat, 'braco'), S.mesh(mat, 'escudo'));

  const linha = aviso(new THREE.PlaneGeometry(0.05, 1.9), 0xffffff); linha.position.set(-0.1, 1.05, 0.95); grupo.add(linha);
  const tri = triangulos(grupo);
  return {
    grupo, triangulos: tri, altura: 1.85, juntas: { cabeca, tronco, bd, be },
    animar(t, g = 0, tipo = 'vertical', aberto = 0) { // tipo 'baixo': rasteira. aberto: guarda caída, de 0 a 1
      const prep = suave(0, 0.35, g) * (1 - suave(0.47, 0.55, g)), bate = suave(0.47, 0.55, g) * (1 - suave(0.72, 1, g)), r = Math.sin(t * 1.8), bx = tipo === 'baixo' ? 1 : 0;
      tronco.position.y = 0.82 + r * 0.008 - bate * 0.05 - bx * 0.16 * (prep + bate); tronco.rotation.set(-0.22 * prep + 0.46 * bate + 0.3 * bx * (prep + bate) - 0.16 * aberto, 0.12 - (0.3 + 0.7 * bx) * prep + (0.35 + 0.75 * bx) * bate, 0.1 * aberto * Math.sin(t * 5));
      cabeca.rotation.set(0.04 - bate * 0.2, Math.sin(t * 0.8) * 0.14 * (g ? 0 : 1) - 0.1, Math.sin(t * 1.1) * 0.05);
      queixo.rotation.x = 0.06 + Math.max(0, Math.sin(t * 5)) * 0.06 * (Math.sin(t * 0.7) > 0.4 ? 1 : 0) + prep * 0.3;
      bd.rotation.x = r * 0.03 + (bx ? 1.35 * (prep + bate) : -1.75 * prep + 1.3 * bate) + 0.35 * aberto; bd.rotation.z = -0.25 * prep + 0.1 * bate - 0.4 * bx * prep - 0.35 * aberto;
      be.rotation.set(r * 0.02 + 0.25 * prep + 0.75 * aberto, -0.1 + 0.9 * (prep + bate) * 0.6 + 1.0 * aberto, 0);
      linha.userData.mostrar(g ? suave(0, 0.1, g) * (1 - suave(0.52, 0.62, g)) * 0.9 : 0);
      linha.scale.y = 0.3 + 0.7 * suave(0, 0.4, g);
    },
  };
}

/* ================= ÍRIS ================= */

export function criarIris({ comSol = true, mat: material = null } = {}) {
  const mat = material || criarMaterial({ cor: 1, contorno: 0xffd98a, forca: 0.55 }); // sempre colorida
  const grupo = new THREE.Group(), rnd = sorteio(17);
  const PELE = 0xd0905f, PELE2 = 0xdc9f6e, CABELO = [0x2a160f, 0x6b3b22], OURO = 0xffc93c;
  const RIOS = [0x3f8fd6, 0x4fa86a, 0xd9503f, 0x8a5cc0, 0xf2b92e];

  const M = new Malha(2);
  for (const s of [-1, 1]) { // pernas e sandálias
    const x = s * 0.062, z = s < 0 ? 0.03 : -0.02;
    M.add(tubo([[x, 0.46, 0], [x, 0.25, z + 0.012], [x, 0.07, z]], [0.046, 0.04, 0.03], 7), PELE);
    M.add(caixa(0.07, 0.045, 0.15, 0.8, 0.86), PELE2, { m: m4(x, 0.045, z + 0.035) });
    M.add(caixa(0.084, 0.018, 0.172), 0x7a4a2c, { m: m4(x, 0.012, z + 0.036) });
    for (const [y, r] of [[0.1, 0.037], [0.16, 0.04]]) M.add(torno([[r, 0], [r + 0.006, 0.008], [r, 0.016]], 7), 0x7a4a2c, { m: m4(x, y, z + 0.002) });
  }
  // túnica com as cinco cores dos rios na barra
  const f = (v, a) => { const k = lim(1 - (v.y - 0.33) / 0.5); const q = 1 + 0.09 * Math.cos(a * 7) * k; v.x *= q; v.z *= q * 0.86; };
  const raio = (y) => mix(0.215, 0.112, suave(0.33, 0.78, y));
  RIOS.forEach((c, i) => { const y = 0.335 + i * 0.026; M.add(torno([[raio(y), y], [raio(y + 0.026), y + 0.026]], 21, { deforma: f }), c, { pano: 0.007, varia: 0.05 }); });
  M.add(torno([0.465, 0.55, 0.63].map((y) => [raio(y), y]).concat([[0.112, 0.7], [0.128, 0.71], [0.138, 0.76], [0.135, 0.81], [0.09, 0.86], [0.045, 0.875]]), 21, { deforma: f }), [0xe9dcc0, 0xfff6e2], { pano: (v) => 0.007 * lim((0.62 - v.y) * 5) });
  M.add(torno([[0.116, 0.685], [0.124, 0.697], [0.116, 0.71]], 14, { deforma: (v) => { v.z *= 0.88; } }), OURO);
  for (const s of [-1, 1]) M.add(tubo([[s * 0.02, 0.7, 0.108], [s * 0.05, 0.6, 0.15], [s * 0.04, 0.52, 0.165]], [0.008, 0.011, 0.004], 4), OURO, { pano: (v) => 0.02 * lim((0.7 - v.y) * 4) });
  M.add(tubo([[0, 0.84, 0], [0, 0.93, 0]], [0.036, 0.034], 7), PELE);
  // braço esquerdo com o cavalinho
  M.add(tubo([[0.125, 0.81, 0], [0.185, 0.69, 0.01], [0.15, 0.6, 0.12]], [0.036, 0.03, 0.023], 6), PELE);
  M.add(bola(0.03, 1), PELE2, { m: m4(0.145, 0.595, 0.14) });
  M.add(torno([[0.04, -0.035], [0.056, 0.03], [0.05, 0.045]], 8), 0xfff3da, { m: m4(0.13, 0.8, 0, 0, 0, 0.5) });
  const cv = m4(0.15, 0.61, 0.185, 0, -0.55, 0.1, 0.95), pc = (g, c, m) => M.add(g, c, { m: cv.clone().multiply(m) }), MAD = 0xb77b46;
  pc(caixa(0.13, 0.055, 0.045, 0.94), MAD, m4(0, 0, 0)); pc(caixa(0.04, 0.09, 0.038, 0.8), MAD, m4(0.062, 0.05, 0, 0, 0, -0.45)); pc(caixa(0.07, 0.036, 0.034, 0.8), MAD, m4(0.105, 0.088, 0, 0, 0, -0.35));
  for (const x of [-0.045, 0.045]) for (const z of [-0.014, 0.014]) pc(caixa(0.018, 0.06, 0.015, 1.2), 0x9a6436, m4(x, -0.052, z));
  pc(caixa(0.1, 0.03, 0.014), 0x6b3b22, m4(0.045, 0.09, 0, 0, 0, 1.1)); pc(tubo([[-0.065, 0.015, 0], [-0.1, -0.01, 0], [-0.105, -0.05, 0]], [0.012, 0.014, 0.004], 5), 0x6b3b22, m4());
  grupo.add(M.mesh(mat, 'corpo'));

  // cabeça
  const cabeca = new THREE.Group(); cabeca.position.set(0, 0.92, 0.0);
  const C = new Malha(4);
  C.add(bola(0.15, 3), (c) => (c.z > 0.08 && c.y < 0.115 && c.y > 0.05 && Math.abs(c.x) > 0.055 ? 0xe08a64 : PELE2), { m: m4(0, 0.135, 0.005, 0, 0, 0, 0.98, 1, 0.96), varia: 0.02 });
  C.add(bola(0.017, 1), 0xdf9a6c, { m: m4(0, 0.108, 0.15) });
  for (const s of [-1, 1]) {
    C.add(bola(0.024, 2), 0x2b1712, { m: m4(s * 0.052, 0.142, 0.131, 0, s * 0.35, 0, 0.92, 1.25, 0.5), varia: 0 });
    C.add(bola(0.007, 1), 0xffffff, { m: m4(s * 0.052 + 0.008, 0.155, 0.146), brilho: 0.9 });
    C.add(tubo([[s * 0.028, 0.184, 0.137], [s * 0.052, 0.193, 0.13], [s * 0.08, 0.183, 0.114]], [0.004, 0.007, 0.003], 4), 0x3a2016);
    C.add(bola(0.026, 1), PELE, { m: m4(s * 0.147, 0.125, 0, 0, 0, 0, 0.5, 1, 0.8) });
  }
  C.add(tubo([[-0.036, 0.081, 0.133], [-0.018, 0.069, 0.142], [0, 0.065, 0.1445], [0.018, 0.069, 0.142], [0.036, 0.081, 0.133]], [0.003, 0.0055, 0.0065, 0.0055, 0.003], 5), 0x9c3f35);
  // cachos
  const cacho = (x, y, z, r) => C.add(bola(r, 1), CABELO, { m: m4(x, y, z, rnd() * 3, rnd() * 3, 0), varia: 0.16 });
  for (let i = 0; i < 64; i++) {
    const y = 1 - (i / 63) * 1.55, a = i * 2.39996, q = Math.sqrt(Math.max(0, 1 - y * y)), z = Math.cos(a) * q, x = Math.sin(a) * q;
    if (z > 0.28 + (y > 0.55 ? 0.6 : 0) && y < 0.86) continue;
    if (y < 0.1 && z > -0.05) continue;
    cacho(x * 0.158, 0.148 + y * 0.148, z * 0.15 - 0.012, 0.042 + rnd() * 0.022);
  }
  for (const s of [-1, 1]) { cacho(s * 0.148, 0.13, 0.045, 0.036); cacho(s * 0.155, 0.075, 0.03, 0.034); cacho(s * 0.15, 0.02, 0.01, 0.03); cacho(s * 0.115, 0.232, 0.085, 0.042); }
  for (let i = 0; i < 5; i++) cacho(-0.075 + i * 0.037, 0.262 - Math.abs(i - 2) * 0.008, 0.095, 0.036);
  // fita dourada
  C.add(torno([[0.176, -0.011], [0.186, 0], [0.176, 0.011]], 20, { deforma: (v) => { v.z *= 0.98; } }), OURO, { m: m4(0, 0.225, -0.012, -0.32, 0, 0), brilho: 0.25 });
  for (const s of [-1, 1]) C.add(tubo([[0, 0, 0], [s * 0.035, 0.03, 0], [s * 0.066, 0.014, 0], [s * 0.035, -0.012, 0], [0, 0, 0]], [0.008, 0.014, 0.012, 0.012, 0.006], 5), OURO, { m: m4(0.155, 0.27, 0.05, 0, 0.9, 0.2), brilho: 0.25 });
  C.add(tubo([[0.155, 0.265, 0.045], [0.215, 0.19, 0.0], [0.23, 0.08, -0.06], [0.27, -0.02, -0.1]], [0.008, 0.013, 0.012, 0.002], 4), OURO, { pano: (v) => 0.03 * lim((0.27 - v.y) * 4), brilho: 0.25 });
  cabeca.add(C.mesh(mat, 'cabeca')); grupo.add(cabeca);

  // braço direito erguido com o giz
  const bd = new THREE.Group(); bd.position.set(-0.125, 0.81, 0);
  const D = new Malha(6);
  D.add(tubo([[0, 0, 0], [-0.105, -0.015, 0.05], [-0.155, 0.1, 0.12]], [0.036, 0.03, 0.023], 6), PELE);
  D.add(torno([[0.045, -0.05], [0.056, 0.02], [0.045, 0.04]], 8), 0xfff3da, { m: m4(-0.012, -0.005, 0.005, 0, 0, 1.2) });
  D.add(bola(0.03, 1), PELE2, { m: m4(-0.16, 0.118, 0.13) });
  D.add(tubo([[-0.165, 0.115, 0.13], [-0.185, 0.17, 0.165]], [0.009, 0.008], 5), OURO, { brilho: 0.9 });
  bd.add(D.mesh(mat, 'giz')); grupo.add(bd);
  const sol = solDeGiz(0.15); sol.position.set(-0.45, 1.13, 0.2); sol.rotation.y = 0.25; if (comSol) grupo.add(sol);
  const luz = new THREE.PointLight(0xffc85a, 1.6, 3, 1.6); luz.position.set(-0.45, 1.13, 0.42); if (comSol) grupo.add(luz);

  const tri = triangulos(grupo);
  return {
    grupo, triangulos: tri, altura: 1.25, luz,
    animar(t, g = 0) {
      const a = g ? g * 9 : 0, risca = g ? suave(0, 0.1, g) * (1 - suave(0.85, 1, g)) : 0;
      grupo.position.y = Math.abs(Math.sin(t * 2.1)) * 0.012;
      cabeca.rotation.set(0.02, Math.sin(t * 0.7) * 0.16 + 0.08 - risca * 0.35, Math.sin(t * 1.0) * 0.06);
      bd.rotation.set(Math.cos(a * 2) * 0.12 * risca, Math.sin(a * 2) * 0.16 * risca, Math.sin(t * 1.6) * 0.04 - 0.1 * risca);
      sol.rotation.z = Math.sin(t * 0.8) * 0.06; sol.userData.revelar(g ? lim((g - 0.08) / 0.75) : 1);
      sol.scale.setScalar(1 + Math.sin(t * 2.2) * 0.03);
      luz.intensity = (g ? lim((g - 0.08) / 0.75) : 1) * 1.6 + Math.sin(t * 3) * 0.1;
    },
  };
}

/* ================= ANFITEATRO ================= */

// rio: abre o anel de água por onde o barco passa (colunas e bloco caído vão para a arquibancada)
export function criarAnfiteatro(mat = criarMaterial({ forca: 0.25 }), { rio = false, matTorcida = null, luzes = true } = {}) {
  const grupo = new THREE.Group(), rnd = sorteio(77), PEDRA = rio ? [0x17414f, 0x6fb3a6] : [0x2c3a3e, 0x6b7a78];
  const M = new Malha(40), X = new Malha(41), yBR = rio ? 0.14 : 0;
  // piso em anéis de lajes
  [[0, 0.9, 6], [0.9, 1.75, 11], [1.75, 2.7, 16], [2.7, 3.8, 21]].forEach(([r0, r1, n], k) => {
    for (let i = 0; i < n; i++) {
      const a0 = (TAU * i) / n + k * 0.3 + 0.012, a1 = (TAU * (i + 1)) / n + k * 0.3 - 0.012, h = -0.02 - rnd() * 0.035 - k * 0.006;
      const c = (r, a, y) => V(Math.sin(a) * r, y, Math.cos(a) * r), am = (a0 + a1) / 2, g = 0.018;
      const topo = [c(r0 + (r0 ? g : 0), a0, h), c(r1 - g, a0, h), c(r1 - g, am, h), c(r1 - g, a1, h), c(r0 + (r0 ? g : 0), a1, h)];
      const base = topo.map((v) => V(v.x, -0.3, v.z)), p = [], q = (...t) => t.forEach((v) => p.push(v.x, v.y, v.z));
      for (let j = 1; j < 4; j++) q(topo[0], topo[j], topo[j + 1]);
      for (let j = 0; j < 5; j++) { const l = (j + 1) % 5; q(base[j], base[l], topo[l]); q(base[j], topo[l], topo[j]); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      const t = 0.8 + rnd() * 0.4, cor = new THREE.Color(rio ? (rnd() < 0.18 ? 0x5a6f96 : 0x43838a) : 0x5c6c6c).multiplyScalar(t).getHex();
      (rio && k === 3 ? X : M).add(geo, cor, { varia: 0.03 });
    }
  });
  // arquibancada em degraus
  for (let d = 0; d < 6; d++) {
    const r = 6.2 + d * 0.85, y = 0.1 + d * 0.5;
    M.add(torno([[r, y - 0.55], [r, y], [r + 0.85, y]], 44, { ini: 1.15, arco: TAU - 2.3, deforma: (v, a, i, j) => { v.y += Math.sin(j * 7.3 + d * 2) * 0.03 - (Math.sin(j * 1.7 + d) > 0.93 ? 0.25 : 0); } }), rio ? (d % 2 ? [0x14384a, 0x3f8c8c] : [0x1b3358, 0x4a7f9c]) : [0x26343a, 0x4b5c60], { varia: 0.16 });
  }
  // colunas quebradas
  const coluna = (x, z, h, quebrada, y0 = 0) => {
    const n = 12, est = Array.from({ length: 7 }, (_, i) => [0.3 - 0.05 * (i / 6), (h * i) / 6]);
    M.add(torno(est, n * 2, { deforma: (v, a, i, j) => { if (j % 2) { v.x *= 0.88; v.z *= 0.88; } if (quebrada && i === 6) v.y += Math.sin(j * 1.3) * 0.18 - 0.05; } }), PEDRA, { m: m4(x, y0 - 0.05, z), varia: 0.1 });
    M.add(caixa(0.82, 0.16, 0.82), 0x44545a, { m: m4(x, y0, z) });
    if (!quebrada) { M.add(torno([[0.25, 0], [0.4, 0.14], [0.42, 0.18]], 14), 0x7d8b87, { m: m4(x, y0 + h - 0.05, z) }); M.add(caixa(0.9, 0.14, 0.9), 0x7d8b87, { m: m4(x, y0 + h + 0.2, z) }); }
  };
  const chao = rio ? 2.55 : 0, longe = rio ? 10.95 : 5.1; // no rio, a colunata coroa o último degrau
  const colunas = rio ? Array.from({ length: 15 }, (_, i) => [-1.9 + i * 0.2714, [4.3, 3.1, 4.3, 4.3, 1.7][i % 5], i % 5 === 1 || i % 5 === 4]) : [[-0.95, 3.4, 1], [-0.52, 4.3, 0], [0.05, 1.6, 1], [0.55, 4.3, 0], [1.02, 2.6, 1]];
  colunas.forEach(([a, h, q]) => coluna(Math.sin(Math.PI + a) * longe, Math.cos(Math.PI + a) * longe, h, !!q, chao));
  if (rio) { for (const i of [2, 7, 12]) { const a = Math.PI - 1.9 + (i + 0.5) * 0.2714; M.add(caixa(3.1, 0.3, 0.85), 0x5c6b6b, { m: m4(Math.sin(a) * longe * 0.99, chao + 4.62, Math.cos(a) * longe * 0.99, 0, a, 0) }); }
    M.add(caixa(2.4, 0.4, 0.7), 0x55656a, { m: m4(-6.9, 0.75, 1.5, 0.1, 1.2, 0.35) }); } else
  M.add(caixa(2.9, 0.34, 0.6), 0x5c6b6b, { m: m4(-3.3, 0.1, -2.7, 0, 0.5, 0.12) });
  // braseiros
  const BR = rio ? [-2.42, 1.42, 2.42, -1.42].map((a) => [Math.sin(a) * 6.55, Math.cos(a) * 6.55]) : [[-2.75, -1.35], [2.75, -1.35]];
  BR.forEach(([x, z]) => {
    M.add(torno([[0.16, 0], [0.06, 0.12], [0.05, 0.7], [0.1, 0.78], [0.3, 0.98], [0.33, 1.06], [0.28, 1.06], [0.2, 0.98], [0, 0.95]], 9), [0x3a2a1e, 0x9a6a38], { m: m4(x, yBR - 0.04, z) });
  });
  grupo.add(M.mesh(mat, 'pedras'));
  const anel = rio ? X.mesh(mat, 'anel') : null; if (anel) grupo.add(anel);
  const matFogo = criarMaterial({ forca: 0 }), quente = new THREE.Color(0xff8b3d), frio = new THREE.Color(0x8d8d8d);
  const chamas = BR.map(([x, z], k) => {
    const F = new Malha(60 + k);
    for (let i = 0; i < 7; i++) { const a = (TAU * i) / 6, r = i === 6 ? 0 : 0.13, h = i === 6 ? 0.55 : 0.26 + rnd() * 0.16; F.add(torno([[0.0, 0], [0.085, 0.05], [0.07, h * 0.45], [0, h]], 5), i === 6 ? 0xffd27a : 0xff8a34, { m: m4(Math.sin(a) * r, 0, Math.cos(a) * r), brilho: 0.75, pano: (v) => 0.07 * lim(v.y * 2) }); }
    const f = F.mesh(matFogo, 'fogo'); f.position.set(x, yBR + 0.96, z); grupo.add(f);
    if (!luzes || k > 1) return { f, l: null };                 // só os dois primeiros braseiros iluminam
    const l = new THREE.PointLight(0xff8b3d, 9, rio ? 15 : 9, rio ? 1.2 : 1.5); l.position.set(x, yBR + 1.56, z); if (!rio) grupo.add(l); return { f, l }; // no jogo, a cena guarda a luz
  });
  // torcida de almas: uma malha só, repetida
  const A = new Malha(70);
  if (texturaDetalhe.value) {
    A.add(torno([[0.27, 0], [0.23, 0.3], [0.19, 0.62], [0.24, 0.86], [0.16, 0.99], [0.1, 1.02]], 7, { deforma: (v, a, i) => { const f = 1 + 0.08 * Math.cos(a * 4 + i); v.x *= f * 1.1; v.z *= f * 0.8; } }), [0x0b1013, 0x39454a], { varia: 0.2 });
    A.add(torno([[0.12, 0.93], [0.145, 1.06], [0.13, 1.2], [0.07, 1.3], [0.0, 1.34]], 7, { ini: 0.75, arco: TAU - 1.5, deforma: (v) => { v.z = v.z * 1.1 - 0.02; } }), [0x10171a, 0x3e4b50], { varia: 0.15 }); A.add(bola(0.1, 0), 0x020304, { m: m4(0, 1.12, -0.01, 0, 0, 0, 1, 1.2, 0.8), varia: 0 });
    for (const s of [-1, 1]) A.add(bola(0.013, 0), 0xb8ffe6, { m: m4(s * 0.036, 1.14, 0.082), brilho: 1 });
  } else {
  A.add(torno([[0.2, 0], [0.19, 0.2], [0.13, 0.42], [0.1, 0.5]], 6), rio ? [0x0f5a78, 0x4fd8d0] : [0x1f3238, 0x6fa5a5]);
  A.add(bola(0.115, 0), rio ? 0x7ff0e0 : 0x8fc2bd, { m: m4(0, 0.6, 0) });
  for (const s of [-1, 1]) A.add(bola(0.02, 0), 0xd6fff4, { m: m4(s * 0.045, 0.62, 0.1), brilho: 0.9 });
  }
  const nA = 150, alma = A.mesh(matTorcida || mat), almas = new THREE.InstancedMesh(alma.geometry, matTorcida || mat, nA), lug = [];
  for (let i = 0; i < nA; i++) { const d = Math.floor(rnd() * 6), a = 1.2 + rnd() * (TAU - 2.4), r = 6.2 + d * 0.85 + 0.42; lug.push([Math.sin(a) * r, 0.1 + d * 0.5, Math.cos(a) * r, Math.atan2(-Math.sin(a), -Math.cos(a)), rnd() * 6, 0.9 + rnd() * 0.35]); }
  almas.frustumCulled = false; grupo.add(almas);
  const O = new THREE.Object3D(), fases = new Float32Array(nA);
  lug.forEach(([x, y, z, ry, f, s], i) => { O.position.set(x, y, z); O.rotation.set(0, ry, 0); O.scale.setScalar(s); O.updateMatrix(); almas.setMatrixAt(i, O.matrix); fases[i] = f; });
  if (matTorcida) alma.geometry.setAttribute('fase', new THREE.InstancedBufferAttribute(fases, 1)); // os pulos rodam na placa de vídeo
  let fase = 0, antes = 0;
  return {
    grupo, almas, chamas, anel, triangulos: triangulos(grupo) - alma.geometry.attributes.position.count / 3 + nA * alma.geometry.attributes.position.count / 3,
    cor(k) { mat.userData.uCor.value = k; matFogo.userData.uCor.value = k; matFogo.userData.uCorBrilho.value = k; chamas.forEach(({ l }) => l && l.color.lerpColors(frio, quente, k)); },
    animar(t, animo = 0) {
      if (matTorcida) { fase += Math.min(0.1, Math.max(0, t - antes)) * (2 + animo * 5); antes = t; matTorcida.userData.uPulo.value = fase; matTorcida.userData.uAnimo.value = animo; }
      else { for (let i = 0; i < nA; i++) { const [x, y, z, ry, f, s] = lug[i]; O.position.set(x, y + Math.max(0, Math.sin(t * (2 + animo * 5) + f)) * (0.03 + animo * 0.28), z); O.rotation.set(0, ry, Math.sin(t + f) * 0.08); O.scale.setScalar(s); O.updateMatrix(); almas.setMatrixAt(i, O.matrix); } almas.instanceMatrix.needsUpdate = true; }
      for (let k = 0; k < chamas.length; k++) { const { f, l } = chamas[k]; if (l) l.intensity = 9 + Math.sin(t * 9 + k * 2) * 0.9 + Math.sin(t * 17 + k) * 0.6; f.scale.set(1, 1 + Math.sin(t * 8 + k) * 0.08, 1); }
    },
  };
}

/* =====================================================================
   PEÇAS NOVAS DA VERSÃO 1: Arremessador, Bigorna, Deméter, armas, oficina
   ===================================================================== */

export { Malha, torno, tubo, placa, caixa, bola, oval, m4, V, sorteio, lim, suave, mix, TAU, triangulos };

function osso(M, a, b, r, cor = 0xe2d5b8) {
  const A = V(...a), B = V(...b), d = B.clone().sub(A), p = (k) => A.clone().addScaledVector(d, k);
  M.add(tubo([p(0), p(0.1), p(0.24), p(0.5), p(0.76), p(0.9), p(1)], [r * 1.25, r * 1.5, r * 0.85, r * 0.72, r * 0.85, r * 1.5, r * 1.2], 6), cor);
}
// crânio virado para +Z, com a base em y = 0
function caveira(C, { osso: cor = [0xb9a888, 0xf0e6cf], olho = 0xffb04a, larg = 1, sobrancelha = 0.24 } = {}) {
  C.add(bola(0.155, 2), cor, { m: m4(0, 0.17, 0, 0, 0, 0, 0.94 * larg, 1.02, 1.05) });
  C.add(caixa(0.17 * larg, 0.07, 0.08, 1.12), cor[1], { m: m4(0, 0.085, 0.105) });
  for (const s of [-1, 1]) {
    C.add(bola(0.047, 1), 0x1a0f0c, { m: m4(s * 0.06 * larg, 0.16, 0.128, 0, 0, s * -0.2, 1, 1.05, 0.6), varia: 0 });
    C.add(bola(0.016, 1), olho, { m: m4(s * 0.056 * larg, 0.15, 0.153, 0, 0, s * 0.3, 1.25, 0.8, 0.7), brilho: 1 });
    C.add(caixa(0.075, 0.02, 0.035, 0.8), cor[1], { m: m4(s * 0.056 * larg, 0.196, 0.15, 0.3, s * 0.2, s * sobrancelha) });
    C.add(caixa(0.04, 0.03, 0.05, 0.7), cor[1], { m: m4(s * 0.1 * larg, 0.1, 0.095, 0, s * 0.5, 0) });
  }
  C.add(placa([[0, 0.028], [0.017, -0.012], [0, -0.004], [-0.017, -0.012]], 0.01, { chanfro: 0 }), 0x1a0f0c, { m: m4(0, 0.112, 0.152), varia: 0 });
  for (let i = 0; i < 6; i++) C.add(caixa(0.02, 0.026, 0.016, 0.85), 0xf6eeda, { m: m4((i - 2.5) * 0.0235, 0.046, 0.146 - Math.abs(i - 2.5) * 0.004) });
}
function queixada(Q, larg = 1) {
  Q.add(caixa(0.105 * larg, 0.04, 0.06, 1.25), 0xe2d5b8, { m: m4(0, -0.052, 0.09) });
  for (const s of [-1, 1]) Q.add(tubo([[s * 0.095, 0.0, 0.0], [s * 0.085, -0.05, 0.05], [s * 0.045, -0.055, 0.1]], [0.016, 0.02, 0.018], 5), 0xe2d5b8);
  for (let i = 0; i < 6; i++) Q.add(caixa(0.018, 0.022, 0.014, 0.85), 0xf6eeda, { m: m4((i - 2.5) * 0.02, -0.024, 0.112) });
}
function caixaToracica(T, y0 = 0.225, larg = 1) {
  for (let i = 0; i < 8; i++) T.add(caixa(0.058, 0.038, 0.058, 0.8), 0xe2d5b8, { m: m4(0, 0.07 + i * 0.052, -0.03 - Math.sin((i / 7) * 3) * 0.025, 0.1) });
  for (let i = 0; i < 5; i++) {
    const y = y0 + i * 0.055, r = [0.11, 0.136, 0.148, 0.143, 0.118][i] * larg;
    for (const s of [-1, 1]) T.add(tubo(Array.from({ length: 7 }, (_, k) => { const a = 0.32 + (k / 6) * 2.6; return V(s * Math.sin(a) * r, y - Math.cos(a) * 0.028, Math.cos(a) * r * 0.8); }), [0.012, 0.017, 0.019, 0.019, 0.019, 0.017, 0.013], 5), 0xe2d5b8);
  }
  T.add(caixa(0.042, 0.24, 0.028, 1.4), 0xe2d5b8, { m: m4(0, y0 + 0.125, 0.106, -0.08) });
  for (const s of [-1, 1]) T.add(tubo([[0, y0 + 0.26, 0.085], [s * 0.1, y0 + 0.285, 0.06], [s * 0.21, y0 + 0.275, 0]], [0.015, 0.017, 0.02], 5), 0xe2d5b8);
}

/* ================= ARREMESSADOR ================= */

// Esqueleto magro de chapéu de viajante e capa rasgada. Lança brasas com uma concha de ferreiro.
export function criarArremessador(mat = criarMaterial()) {
  const grupo = new THREE.Group(), rnd = sorteio(29);
  const CAPA = [0x232c22, 0x66704c], PALHA = [0x5c4424, 0xb08c52], COURO = [0x3f2419, 0x7c4a30], FERRO = [0x24282c, 0x69737a], BRASA = 0xff9a3c;
  const P = new Malha(3);
  for (const s of [-1, 1]) {
    const jx = s * 0.13, jz = s < 0 ? 0.17 : -0.02, px = s * 0.16, pz = s < 0 ? 0.24 : -0.2;
    osso(P, [s * 0.085, 0.86, 0], [jx, 0.48, jz], 0.03); osso(P, [jx, 0.47, jz], [px, 0.07, pz], 0.027);
    P.add(bola(0.042, 1), 0xe2d5b8, { m: m4(jx, 0.475, jz + 0.016) });
    for (let i = 0; i < 4; i++) P.add(torno([[0.034, 0], [0.042, 0.02], [0.034, 0.04]], 7), COURO, { m: m4(mix(px, jx, 0.16 + i * 0.13), 0.12 + i * 0.052, mix(pz, jz, 0.16 + i * 0.13), 0, i, s * 0.15) });
    P.add(caixa(0.065, 0.045, 0.09, 0.8), 0xe2d5b8, { m: m4(px, 0.036, pz) });
    for (let i = 0; i < 4; i++) P.add(tubo([[px + (i - 1.5) * 0.018, 0.036, pz + 0.035], [px + (i - 1.5) * 0.027, 0.026, pz + 0.11], [px + (i - 1.5) * 0.031, 0.013, pz + 0.17 - Math.abs(i - 1.3) * 0.012]], [0.013, 0.012, 0.008], 5), 0xe2d5b8);
  }
  grupo.add(P.mesh(mat, 'pernas'));

  const tronco = new THREE.Group(); tronco.position.y = 0.88; grupo.add(tronco);
  const T = new Malha(6);
  T.add(caixa(0.2, 0.09, 0.12, 1.15), 0xe2d5b8, { m: m4(0, 0, 0) });
  caixaToracica(T, 0.215, 0.95);
  // capa jogada sobre um ombro
  const pt = Array.from({ length: 19 }, () => rnd());
  T.add(torno([[0.33, -0.02], [0.3, 0.16], [0.26, 0.34], [0.2, 0.47], [0.09, 0.55]], 18, { ini: 0.75, arco: 4.4, deforma: (v, a, i, j) => { const f = 1 + 0.12 * Math.cos(a * 6); v.x *= f; v.z = v.z * f * 0.78 - 0.02; if (i === 0) v.y -= (j % 2 ? 0.2 : 0.02) * (0.4 + pt[j]); } }), CAPA, { pano: (v) => 0.02 * lim((0.35 - v.y) * 2), cinza: true });
  T.add(tubo([[0.17, 0.44, 0.13], [0.0, 0.25, 0.18], [-0.16, 0.05, 0.12]], [0.018, 0.018, 0.018], 4), COURO);
  // bolsa de brasas no quadril
  T.add(torno([[0.0, -0.13], [0.085, -0.11], [0.11, -0.02], [0.085, 0.045], [0.095, 0.06]], 9), COURO, { m: m4(-0.2, -0.02, 0.04, 0, 0, 0.12) });
  for (let i = 0; i < 5; i++) T.add(bola(0.03 + rnd() * 0.012, 0), i % 2 ? BRASA : 0xffc46a, { m: m4(-0.2 + (rnd() - 0.5) * 0.09, 0.045 + rnd() * 0.02, 0.04 + (rnd() - 0.5) * 0.09, i, i), brilho: 0.9 });
  tronco.add(T.mesh(mat, 'tronco'));

  const cabeca = new THREE.Group(); cabeca.position.set(0, 0.56, 0.02); tronco.add(cabeca);
  const C = new Malha(9);
  caveira(C, { larg: 0.92, sobrancelha: -0.18 });
  // chapéu largo, com um rasgo na aba
  C.add(torno([[0.0, 0.41], [0.05, 0.405], [0.1, 0.36], [0.13, 0.27], [0.145, 0.245], [0.26, 0.232], [0.37, 0.2], [0.375, 0.188]], 18, { deforma: (v, a, i, j) => { if (i > 4) { v.y += Math.sin(a * 2 + 0.6) * 0.03 * ((i - 4) / 3); if (j === 5 || j === 6) { v.x *= 0.8; v.z *= 0.8; } } v.z -= 0.015; } }), PALHA, { varia: 0.16 });
  C.add(torno([[0.132, 0.25], [0.14, 0.268], [0.128, 0.29]], 14, { deforma: (v) => { v.z -= 0.015; } }), 0x7d1f22);
  cabeca.add(C.mesh(mat, 'cabeca'));
  const queixo = new THREE.Group(); queixo.position.set(0, 0.06, 0.02); const Q = new Malha(10); queixada(Q, 0.92); queixo.add(Q.mesh(mat, 'queixo')); cabeca.add(queixo);

  // braço direito com a concha de ferro
  const bd = new THREE.Group(); bd.position.set(-0.22, 0.47, 0); tronco.add(bd);
  const D = new Malha(12);
  osso(D, [0, 0, 0], [-0.1, -0.22, 0.02], 0.027); osso(D, [-0.1, -0.22, 0.02], [-0.08, -0.12, 0.27], 0.023);
  const cb = m4(-0.08, -0.1, 0.32, 0.5, 0, 0);
  punho(D, cb, 1.05, 0xe2d5b8);
  D.add(tubo([[0, -0.16, 0], [0, 0.2, 0], [0, 0.55, 0]], [0.013, 0.012, 0.011], 6), COURO, { m: cb });
  D.add(torno([[0, -0.06], [0.05, -0.05], [0.085, 0.0], [0.09, 0.035], [0.075, 0.03], [0.04, -0.03], [0, -0.04]], 9), FERRO, { m: cb.clone().multiply(m4(0, 0.6, 0.02, 0.35)) });
  bd.add(D.mesh(mat, 'concha'));
  const brasa = new THREE.Group(); brasa.position.setFromMatrixPosition(cb.clone().multiply(m4(0, 0.63, 0.03))); bd.add(brasa);
  const F = new Malha(13); F.add(bola(0.07, 1), (c) => (c.y > 0 ? 0xffd27a : BRASA), { brilho: 1 }); brasa.add(F.mesh(mat, 'brasa'));

  const be = new THREE.Group(); be.position.set(0.22, 0.47, 0); tronco.add(be);
  const E = new Malha(14);
  osso(E, [0, 0, 0], [0.16, -0.16, 0.08], 0.027); osso(E, [0.16, -0.16, 0.08], [0.22, -0.06, 0.32], 0.023);
  mao(E, m4(0.225, -0.05, 0.35, 0.1, 0.1, Math.PI), 1.2, 0xe2d5b8, { dedo: 0.12, curva: 0.03 });
  be.add(E.mesh(mat, 'braco'));

  const tri = triangulos(grupo);
  return {
    grupo, triangulos: tri, altura: 1.9, brasa, juntas: { cabeca, tronco, bd, be },
    animar(t, g = 0) {
      const prep = suave(0, 0.4, g) * (1 - suave(0.45, 0.54, g)), bate = suave(0.45, 0.54, g) * (1 - suave(0.7, 1, g)), r = Math.sin(t * 2.1);
      tronco.position.y = 0.88 + r * 0.008 - 0.05 * prep; tronco.rotation.set(0.06 - 0.24 * prep + 0.42 * bate, 0.1 - 0.5 * prep + 0.4 * bate, 0.04);
      cabeca.rotation.set(-0.04 + 0.1 * prep - 0.25 * bate, 0.3 * prep - 0.2 * bate + Math.sin(t * 0.9) * 0.1 * (g ? 0 : 1), Math.sin(t * 1.3) * 0.06);
      queixo.rotation.x = 0.05 + prep * 0.32;
      bd.rotation.set(r * 0.04 - 2.15 * prep + 0.75 * bate, 0, -0.3 * prep);
      be.rotation.set(-0.5 * prep + 0.4 * bate, 0.25 * prep, r * 0.03);
      brasa.scale.setScalar(g > 0.5 ? 0.001 + suave(0.85, 1, g) : 1 + prep * 0.5 + Math.sin(t * 9) * 0.05);
    },
  };
}

/* ================= BIGORNA, O FERREIRO ================= */

export function criarBigorna(mat = criarMaterial()) {
  const grupo = new THREE.Group();
  const COURO = [0x3b2218, 0x8a5636], FERRO = [0x1f2428, 0x6f7b83], BIGODE = [0x2b3036, 0x8b959c];
  const B = new Malha(4);
  for (const s of [-1, 1]) { // perninhas arqueadas
    osso(B, [s * 0.09, 0.42, 0], [s * 0.17, 0.23, 0.05], 0.034); osso(B, [s * 0.17, 0.22, 0.05], [s * 0.12, 0.05, 0], 0.03);
    B.add(caixa(0.1, 0.07, 0.19, 0.8, 0.8), COURO, { m: m4(s * 0.125, 0.035, 0.04) });
  }
  B.add(caixa(0.22, 0.09, 0.14, 1.1), 0xe2d5b8, { m: m4(0, 0.43, 0) });
  const T = new Malha(5); caixaToracica(T, 0.13, 1.08);
  for (let i = 0; i < T.p.length; i += 3) { T.p[i + 1] += 0.42; T.o[i + 1] += 0.42; }
  // avental de couro
  B.add(placa([[-0.12, 0.38], [0.12, 0.38], [0.17, 0.16], [0.19, -0.26], [0.09, -0.3], [0, -0.27], [-0.1, -0.31], [-0.19, -0.26], [-0.17, 0.16]], 0.018, { chanfro: 0.006, dobra: (x, y) => -x * x * 2.4 - Math.max(0, y) * 0.05 }), COURO, { m: m4(0, 0.5, 0.17), pano: (v) => 0.006 * lim((0.4 - v.y) * 4), varia: 0.12 });
  B.add(caixa(0.13, 0.09, 0.02), 0x5f3a26, { m: m4(0.02, 0.42, 0.185) });
  B.add(tubo([[0.0, 0.46, 0.2], [0.005, 0.56, 0.205]], [0.007, 0.007], 4), FERRO); B.add(tubo([[0.04, 0.46, 0.195], [0.045, 0.54, 0.2]], [0.006, 0.01], 4), 0x8a6644);
  for (const s of [-1, 1]) B.add(tubo([[s * 0.11, 0.87, 0.14], [s * 0.08, 0.93, 0.02], [s * 0.04, 0.88, -0.1]], [0.014, 0.014, 0.014], 4), COURO);
  grupo.add(B.mesh(mat, 'corpo'), T.mesh(mat, 'torax'));

  const cabeca = new THREE.Group(); cabeca.position.set(0, 0.92, 0.03); cabeca.scale.setScalar(1.28); grupo.add(cabeca);
  const C = new Malha(6);
  caveira(C, { larg: 1.12, olho: 0xffb04a, sobrancelha: 0.1 });
  for (const s of [-1, 1]) { // sobrancelhas e bigode de limalha
    C.add(tubo([[s * 0.012, 0.192, 0.17], [s * 0.055, 0.212, 0.178], [s * 0.105, 0.226, 0.15], [s * 0.125, 0.25, 0.13]], [0.012, 0.022, 0.018, 0.003], 5), BIGODE);
    C.add(tubo([[0, 0.078, 0.172], [s * 0.05, 0.07, 0.185], [s * 0.105, 0.045, 0.165], [s * 0.15, 0.06, 0.135], [s * 0.16, 0.095, 0.13]], [0.02, 0.028, 0.024, 0.014, 0.003], 6), BIGODE);
  }
  // touca de couro e óculos de forja
  C.add(torno([[0.172, 0.2], [0.168, 0.27], [0.12, 0.335], [0.05, 0.362], [0, 0.366]], 14, { deforma: (v) => { v.z *= 1.05; } }), [0x4b2b1c, 0x7d4d33]);
  C.add(torno([[0.176, 0.222], [0.184, 0.236], [0.176, 0.25]], 14, { deforma: (v) => { v.z *= 1.05; } }), 0x2b1a12);
  for (const s of [-1, 1]) { C.add(torno([[0.032, 0], [0.04, 0.012], [0.032, 0.026]], 9), 0xb08a4a, { m: m4(s * 0.048, 0.258, 0.163, 1.15) }); C.add(torno([[0, 0.012], [0.03, 0.012]], 9), 0x5a7f86, { m: m4(s * 0.048, 0.258, 0.163, 1.15) }); }
  cabeca.add(C.mesh(mat, 'cabeca'));
  const queixo = new THREE.Group(); queixo.position.set(0, 0.05, 0.02); const Q = new Malha(10); queixada(Q, 1.1); queixo.add(Q.mesh(mat, 'queixo')); cabeca.add(queixo);

  const bd = new THREE.Group(); bd.position.set(-0.2, 0.83, 0.02); grupo.add(bd);
  const D = new Malha(12);
  osso(D, [0, 0, 0], [-0.13, -0.16, 0.05], 0.034); osso(D, [-0.13, -0.16, 0.05], [-0.06, -0.14, 0.27], 0.03);
  const mt = m4(-0.05, -0.13, 0.32, 0.9, 0, 0);
  punho(D, mt, 1.2, 0xe2d5b8);
  D.add(tubo([[0, -0.1, 0], [0, 0.28, 0]], [0.016, 0.014], 6), [0x5a3d28, 0x8a6644], { m: mt });
  D.add(caixa(0.09, 0.09, 0.19), FERRO, { m: mt.clone().multiply(m4(0, 0.3, 0)) });
  bd.add(D.mesh(mat, 'martelo'));
  const be = new THREE.Group(); be.position.set(0.2, 0.83, 0.02); grupo.add(be);
  const E = new Malha(13);
  osso(E, [0, 0, 0], [0.12, -0.17, 0.06], 0.034); osso(E, [0.12, -0.17, 0.06], [0.07, -0.24, 0.28], 0.03);
  mao(E, m4(0.065, -0.245, 0.31, 0.2, -0.1, Math.PI), 1.4, 0xe2d5b8, { dedo: 0.1, curva: 0.05 });
  be.add(E.mesh(mat, 'braco'));

  // bigorna sobre um toco
  const K = new Malha(16);
  K.add(torno([[0, 0], [0.23, 0], [0.21, 0.2], [0.22, 0.4], [0, 0.41]], 11, { deforma: (v, a) => { const f = 1 + 0.05 * Math.cos(a * 4); v.x *= f; v.z *= f; } }), [0x3b2a1c, 0x7a5a3a], { m: m4(0, 0, 0.58) });
  K.add(caixa(0.26, 0.07, 0.17, 0.7), FERRO, { m: m4(0, 0.44, 0.58) }); K.add(caixa(0.13, 0.07, 0.1), FERRO, { m: m4(0, 0.5, 0.58) });
  K.add(caixa(0.3, 0.075, 0.14, 1.06), FERRO, { m: m4(0.02, 0.572, 0.58) });
  K.add(torno([[0.055, 0], [0.045, 0.08], [0.012, 0.2]], 8), 0x6f7b83, { m: m4(-0.13, 0.575, 0.58, 0, 0, Math.PI / 2) });
  K.add(caixa(0.05, 0.012, 0.24), 0xffa04a, { m: m4(0.03, 0.617, 0.58, 0, 0.5), brilho: 0.8 });
  K.add(torno([[1.0, -0.42], [0.95, -0.03], [0.9, 0], [0, 0.002]], 13, { deforma: (v, a, i, j) => { v.y += i < 3 ? Math.sin(j * 4.1) * 0.012 : 0; } }), [0x33434a, 0x5f7075], { m: m4(0, 0, 0.18), varia: 0.12 }); // degrau de pedra: ele é baixinho
  grupo.add(K.mesh(mat, 'bigorna'));

  return {
    grupo, triangulos: triangulos(grupo), altura: 1.45, faisca: V(0.03, 0.63, 0.58),
    animar(t, g = 0) { // g > 0: resmunga balançando a cabeça
      const c = (t * 0.8) % 1, sobe = suave(0, 0.55, c) * (1 - suave(0.62, 0.7, c));
      bd.rotation.x = g ? -0.2 : -0.95 * sobe; bd.rotation.z = -0.1 * sobe;
      cabeca.rotation.set(g ? 0.05 : 0.16 - 0.1 * sobe, g ? Math.sin(t * 9) * 0.22 : Math.sin(t * 0.6) * 0.1, Math.sin(t * 1.2) * 0.05);
      queixo.rotation.x = g ? 0.1 + Math.abs(Math.sin(t * 11)) * 0.25 : 0.05;
      be.rotation.x = Math.sin(t * 1.4) * 0.05;
    },
  };
}

/* ================= DEMÉTER ================= */

export function criarDemeter(mat = criarMaterial()) {
  const grupo = new THREE.Group(), rnd = sorteio(41);
  const LINHO = [0x8a7852, 0xe6d8b0], MANTO = [0x26351f, 0x6f8a4a], PELE = 0xc48a5e, PELE2 = 0xd29a6c, CABELO = [0x4a2f1a, 0x9a6a3a], TRIGO = [0x8a6a2c, 0xdcbc66];
  const M = new Malha(2), bar = Array.from({ length: 24 }, () => rnd());
  M.add(torno([[0.36, 0.01], [0.31, 0.3], [0.23, 0.72], [0.175, 1.0], [0.19, 1.12], [0.215, 1.3], [0.18, 1.42], [0.07, 1.48]], 26, { deforma: (v, a, i, j) => { const k = lim(1 - v.y / 1.1), f = 1 + 0.12 * Math.cos(a * 9 + v.y) * k; v.x *= f; v.z *= f * 0.82; } }), LINHO, { pano: (v) => 0.01 * lim(0.8 - v.y) });
  M.add(torno([[0.185, 0.98], [0.2, 1.0], [0.185, 1.03]], 16, { deforma: (v) => { v.z *= 0.84; } }), 0x7a5a30);
  // manto de folhas nos ombros
  M.add(torno([[0.4, 0.42], [0.36, 0.75], [0.31, 1.08], [0.27, 1.32], [0.16, 1.47], [0.08, 1.5]], 22, { ini: 0.95, arco: TAU - 1.9, deforma: (v, a, i, j) => { const f = 1 + 0.07 * Math.cos(a * 7); v.x *= f; v.z = v.z * f * 0.86 - 0.02; if (i === 0) v.y -= (j % 2) * 0.12 * (0.5 + bar[j]); } }), MANTO, { pano: (v) => 0.014 * lim(1.1 - v.y) });
  for (let i = 0; i < 26; i++) { const a = 1.1 + rnd() * (TAU - 2.2), y = 0.75 + rnd() * 0.62, r = mix(0.375, 0.24, (y - 0.75) / 0.62); M.add(placa([[0, 0.06], [0.026, 0.01], [0, -0.05], [-0.026, 0.01]], 0.004, { chanfro: 0 }), i % 3 ? 0x8aa352 : 0xc08a3a, { m: m4(Math.sin(a) * r * 1.05, y, Math.cos(a) * r * 0.9 - 0.02, 0.2, a, rnd() - 0.5) }); }
  M.add(tubo([[0, 1.45, 0], [0, 1.57, 0.005]], [0.05, 0.044], 8), PELE);
  grupo.add(M.mesh(mat, 'corpo'));

  const cabeca = new THREE.Group(); cabeca.position.set(0, 1.56, 0.01); grupo.add(cabeca);
  const C = new Malha(4);
  C.add(bola(0.12, 3), PELE2, { m: m4(0, 0.12, 0.005, 0, 0, 0, 0.88, 1.1, 0.94), varia: 0.02 });
  C.add(tubo([[0, 0.15, 0.108], [0, 0.115, 0.125], [0, 0.1, 0.122]], [0.008, 0.012, 0.012], 5), 0xd59f72);
  for (const s of [-1, 1]) {
    C.add(bola(0.0165, 2), 0x2b1712, { m: m4(s * 0.04, 0.135, 0.103, 0, s * 0.35, 0, 1.15, 0.85, 0.5), varia: 0 });
    C.add(tubo([[s * 0.02, 0.146, 0.111], [s * 0.042, 0.152, 0.108], [s * 0.064, 0.142, 0.094]], [0.003, 0.0055, 0.002], 4), 0x5a3420);
    C.add(tubo([[s * 0.018, 0.172, 0.108], [s * 0.043, 0.18, 0.104], [s * 0.068, 0.168, 0.088]], [0.003, 0.006, 0.002], 4), 0x5a3a20);
  }
  C.add(tubo([[-0.026, 0.066, 0.106], [0, 0.062, 0.114], [0.026, 0.066, 0.106]], [0.003, 0.0065, 0.003], 5), 0x9c4a3c);
  // cabelo preso, duas tranças e coroa de trigo
  C.add(torno([[0.115, 0.05], [0.13, 0.13], [0.128, 0.2], [0.09, 0.262], [0, 0.285]], 14, { ini: 0.95, arco: TAU - 1.9, deforma: (v) => { v.z -= 0.012; } }), CABELO);
  C.add(torno([[0.12, 0.2], [0.09, 0.262], [0, 0.287]], 8, { ini: -1, arco: 2 }), CABELO);
  C.add(bola(0.062, 1), CABELO, { m: m4(0, 0.17, -0.15) });
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) C.add(bola(0.026 - i * 0.0016, 1), CABELO, { m: m4(s * (0.108 + i * 0.004), 0.06 - i * 0.052, 0.03 + i * 0.012, 0, i, 0, 1, 1.25, 1), pano: 0.004 });
  for (let i = 0; i < 17; i++) { const a = (i / 17) * TAU, x = Math.sin(a) * 0.128, z = Math.cos(a) * 0.126 - 0.01; const h = m4(x, 0.205, z, 0, a, 0).multiply(m4(0, 0, 0, 0.35, 0, 0.5)); C.add(torno([[0.004, 0], [0.014, 0.03], [0.012, 0.06], [0.001, 0.1]], 5), TRIGO, { m: h }); }
  cabeca.add(C.mesh(mat, 'cabeca'));

  const bracos = [-1, 1].map((s) => {
    const b = new THREE.Group(); b.position.set(s * 0.19, 1.36, 0.01); grupo.add(b);
    const B = new Malha(20 + s);
    B.add(tubo([[0, 0.02, 0], [s * 0.09, -0.2, 0.05], [s * 0.05, -0.3, 0.24]], [0.066, 0.062, 0.075], 8), LINHO, { pano: 0.004 });
    B.add(tubo([[s * 0.06, -0.29, 0.2], [s * 0.0, -0.27, 0.38]], [0.03, 0.022], 7), PELE);
    mao(B, m4(-s * 0.005, -0.268, 0.4, 0, -s * 0.3, 0), 1.05, PELE2, { dedo: 0.085, curva: 0.03 });
    b.add(B.mesh(mat, 'braco')); return b;
  });
  return {
    grupo, triangulos: triangulos(grupo), altura: 1.85, maos: V(0, 1.12, 0.42),
    animar(t, g = 0) {
      cabeca.rotation.set(0.1 + g * 0.12, Math.sin(t * 0.5) * 0.06, Math.sin(t * 0.7) * 0.03);
      for (let i = 0; i < 2; i++) { const s = i ? 1 : -1; bracos[i].rotation.set(-0.1 - g * 0.5 + Math.sin(t * 1.1 + i) * 0.02, -s * 0.12 * g, 0); }
      grupo.children[0].rotation.y = Math.sin(t * 0.5) * 0.015;
    },
  };
}

/* ================= VULTO DE HADES (só a silhueta, no prólogo) ================= */

export function criarVulto(mat = criarMaterial({ forca: 0.35 })) {
  const grupo = new THREE.Group(), M = new Malha(8, { cinza: true });
  M.add(torno([[0.62, 0], [0.5, 0.5], [0.42, 1.1], [0.5, 1.55], [0.46, 1.82], [0.2, 1.98], [0.13, 2.05]], 20, { deforma: (v, a) => { const f = 1 + 0.12 * Math.cos(a * 7 + v.y * 2) * lim(1.6 - v.y); v.x *= f; v.z *= f * 0.7; } }), [0x050608, 0x20242b], { pano: (v) => 0.03 * lim(1.4 - v.y) });
  M.add(bola(0.16, 1), [0x0a0c10, 0x23272e], { m: m4(0, 2.2, 0.03, 0, 0, 0, 0.9, 1.2, 0.9) });
  for (let i = 0; i < 9; i++) { const a = -1.9 + (i / 8) * 3.8, h = 0.2 + 0.12 * Math.cos(a * 0.8); M.add(torno([[0.026, 0], [0.02, h * 0.5], [0.001, h]], 4), [0x2a2e36, 0x6d747e], { m: m4(Math.sin(a) * 0.145, 2.32, Math.cos(a) * 0.145, Math.cos(a) * 0.22, 0, -Math.sin(a) * 0.22) }); }
  for (const s of [-1, 1]) M.add(bola(0.014, 1), 0xdfe6ee, { m: m4(s * 0.05, 2.22, 0.165, 0, 0, 0, 1.6, 0.6, 0.6), brilho: 1 });
  grupo.add(M.mesh(mat, 'vulto'));
  return { grupo, triangulos: triangulos(grupo), altura: 2.6 };
}

/* ================= ARMAS E MÃOS =================
   Armas: o cabo passa pela origem e a ponta aponta para +Y. */

const MADEIRA = [0x5a3b22, 0xa9784a], BRONZE2 = [0x6e4a22, 0xd59a4e];

// comp = comprimento total; pega = fração do cabo que fica abaixo da mão
export function criarCajado(mat, { comp = 1.5, pega = 0.32, duplo = false } = {}) {
  const M = new Malha(51), a = -comp * pega, b = comp * (1 - pega), n = 9;
  M.add(tubo(Array.from({ length: n }, (_, i) => { const k = i / (n - 1); return [Math.sin(k * 7) * 0.006, mix(a, b, k), Math.cos(k * 5) * 0.006]; }), Array.from({ length: n }, (_, i) => 0.0175 + 0.003 * Math.sin(i * 2.1)), 7), (c) => (Math.sin(c.y * 31 + c.x * 90) > 0.35 ? 0x7a5030 : 0xa9784a), { varia: 0.1 });
  for (const [y0, k] of [[-0.09, 7], [0.36 * comp, 5]]) for (let i = 0; i < k; i++) M.add(torno([[0.0205, 0], [0.024, 0.011], [0.0205, 0.022]], 7), i % 2 ? 0x5a2f20 : 0x74422c, { m: m4(0, y0 + i * 0.024, 0, 0.12, 0, 0.05) });
  for (const [y, s] of [[a, -1], [b, 1]]) for (let i = 0; i < 3; i++) M.add(torno([[0.0215, 0], [0.0255, 0.006], [0.0215, 0.012]], 7), 0x7ff5e6, { m: m4(0, y - s * (0.1 + i * 0.05), 0), brilho: 0.95 }); // runas acesas
  for (const [y, s] of [[a, -1], [b, 1]]) {
    if (duplo) {
      M.add(torno([[0.02, -0.14], [0.034, -0.11], [0.03, -0.05], [0.046, -0.01], [0.044, 0.03], [0.02, 0.07], [0, 0.09]], 8), BRONZE2, { m: m4(0, y, 0, s < 0 ? Math.PI : 0) });
      for (let i = 0; i < 4; i++) M.add(caixa(0.012, 0.09, 0.02, 0.5), 0xe6b066, { m: m4(Math.sin(i * TAU / 4) * 0.044, y + s * -0.02, Math.cos(i * TAU / 4) * 0.044, 0, i * TAU / 4) });
      M.add(torno([[0.036, 0], [0.038, 0.008], [0.036, 0.016]], 8), 0xf6f2e4, { m: m4(0, y - s * 0.085, 0), brilho: 0.8 });
    } else M.add(torno([[0.0205, -0.06], [0.026, -0.05], [0.027, 0], [0.018, 0.016], [0, 0.018]], 7), [0x3a2718, 0x6b4a2e], { m: m4(0, y, 0, s < 0 ? Math.PI : 0) });
  }
  return M.mesh(mat, 'cajado');
}
export function criarEspada(mat, { vento = false } = {}) {
  const M = new Malha(52);
  M.add(tubo([[0, -0.075, 0], [0, 0, 0], [0, 0.06, 0]], [0.015, 0.018, 0.015], 7), 0x5a2f20);
  for (let i = 0; i < 5; i++) M.add(torno([[0.0175, 0], [0.0205, 0.008], [0.0175, 0.016]], 7), 0x7a452e, { m: m4(0, -0.055 + i * 0.022, 0) });
  M.add(bola(0.028, 1), BRONZE2, { m: m4(0, -0.095, 0) });
  M.add(placa([[-0.075, 0.03], [-0.05, 0], [0.05, 0], [0.075, 0.03], [0.05, 0.036], [0.02, 0.026], [-0.02, 0.026], [-0.05, 0.036]], 0.026, { chanfro: 0.005 }), BRONZE2, { m: m4(0, 0.055, 0) });
  M.add(placa([[-0.02, 0], [0.02, 0], [0.024, 0.12], [0.022, 0.26], [0.034, 0.42], [0.036, 0.5], [0.024, 0.6], [0, 0.68], [-0.024, 0.6], [-0.036, 0.5], [-0.034, 0.42], [-0.022, 0.26], [-0.024, 0.12]], 0.007, { chanfro: 0.007 }), [0x8e9ba2, 0xeaf1f3], { m: m4(0, 0.075, 0) });
  M.add(tubo([[0, 0.1, 0], [0, 0.4, 0], [0, 0.66, 0]], [0.011, 0.012, 0.002], 4), 0x7ff5e6, { brilho: 0.95 });
  for (const s of [-1, 1]) M.add(placa([[s * 0.021, 0], [s * 0.025, 0.12], [s * 0.023, 0.26], [s * 0.035, 0.42], [s * 0.037, 0.5], [s * 0.025, 0.6], [0, 0.69], [s * 0.017, 0.59], [s * 0.029, 0.5], [s * 0.027, 0.42], [s * 0.016, 0.26], [s * 0.017, 0.12]], 0.016, { chanfro: 0 }), 0xc9fff4, { m: m4(0, 0.075, 0), brilho: 0.7 });
  if (vento) for (const s of [-1, 1]) M.add(tubo(Array.from({ length: 9 }, (_, i) => { const k = i / 8; return [Math.sin(k * 11) * 0.012, 0.14 + k * 0.42, s * 0.0135]; }), 0.0035, 4), 0xf4fbff, { brilho: 0.9 });
  return M.mesh(mat, 'espada');
}
// escudo do carpinteiro: disco de madeira com um cavalinho em relevo; a face olha para +Z
export function criarEscudo(mat) {
  const M = new Malha(53), r = 0.29, e = m4(0, 0, 0, Math.PI / 2);
  M.add(torno([[r, 0], [r + 0.012, 0.014], [r, 0.03], [r - 0.035, 0.034]], 20), BRONZE2, { m: e, varia: 0.12 });
  M.add(torno([[r - 0.035, 0.03], [r * 0.6, 0.05], [0, 0.062]], 20), (c) => (Math.sin(c.x * 52) > 0 ? 0x8a5f3a : 0xa5764a), { m: e, varia: 0.1 });
  M.add(torno([[r, 0], [r * 0.6, 0.02], [0, 0.03]], 14), 0x4a3020, { m: e });
  for (let i = 0; i < 10; i++) { const a = (TAU * i) / 10; M.add(bola(0.011, 0), 0xe0b066, { m: m4(Math.sin(a) * (r - 0.018), Math.cos(a) * (r - 0.018), 0.036) }); }
  const cav = [[-0.13, -0.02], [-0.11, 0.045], [0.02, 0.04], [0.06, 0.1], [0.085, 0.13], [0.09, 0.105], [0.14, 0.07], [0.13, 0.045], [0.085, 0.055], [0.075, -0.01], [0.085, -0.11], [0.055, -0.11], [0.045, -0.04], [-0.06, -0.04], [-0.075, -0.11], [-0.105, -0.11], [-0.1, -0.02]];
  M.add(placa(cav.map(([x, y]) => [x * 1.15, y * 1.15]), 0.016, { chanfro: 0.005 }), 0xf0dcae, { m: m4(-0.01, 0.0, 0.066) });
  M.add(tubo([[0, -0.1, -0.02], [0, 0, -0.045], [0, 0.1, -0.02]], [0.014, 0.016, 0.014], 6), 0x5a2f20);
  return M.mesh(mat, 'escudo');
}
export function criarMarreta(mat) { // a marretinha de carpinteiro, usada nos menus
  const M = new Malha(54);
  M.add(tubo([[0, -0.08, 0], [0, 0.1, 0], [0, 0.25, 0]], [0.015, 0.014, 0.013], 7), MADEIRA);
  M.add(torno([[0, -0.075], [0.043, -0.075], [0.048, -0.05], [0.044, 0], [0.048, 0.05], [0.043, 0.075], [0, 0.075]], 10), (c) => (Math.abs(c.x) > 0.045 ? 0x7a5a3a : 0xb98d5c), { m: m4(0, 0.27, 0, 0, 0, Math.PI / 2) });
  return M.mesh(mat, 'marreta');
}
// mão fechada em coordenadas do controle (gripSpace): o cabo corre no eixo Z e o braço sai em +Y
export function criarMao(mat, lado = 1) {
  const M = new Malha(55), PELE = [0xa86c44, 0xd39a6a], s = lado;
  M.add(caixa(0.036, 0.09, 0.084, 0.9), PELE, { m: m4(s * 0.03, 0.012, 0) });
  for (let i = 0; i < 4; i++) { const z = -0.032 + i * 0.0215; M.add(caixa(0.056, 0.027, 0.019, 0.92), PELE, { m: m4(s * 0.004, -0.034, z) }); M.add(caixa(0.022, 0.046, 0.018, 0.9), PELE, { m: m4(s * -0.027, -0.014, z) }); }
  M.add(tubo([[s * 0.022, 0.032, -0.042], [s * -0.004, 0.01, -0.055], [s * -0.028, -0.012, -0.05]], [0.015, 0.0135, 0.011], 6), PELE);
  M.add(tubo([[s * 0.022, 0.045, 0], [s * 0.018, 0.085, 0.004]], [0.03, 0.027], 8), 0xc08a5c);
  M.add(torno([[0.03, 0], [0.037, 0.01], [0.045, 0.1], [0.05, 0.17], [0.0, 0.175]], 9), [0x5f5a48, 0xb9ad8a], { m: m4(s * 0.018, 0.082, 0.004), pano: 0.0015 });
  return M.mesh(mat, 'mao');
}
// fio dourado enrolado no pulso; revelar(k) mostra quanto ainda resta
export function criarFio(mat, voltas = 7, raio = 0.04) {
  const M = new Malha(56), n = voltas * 12;
  M.add(tubo(Array.from({ length: n + 1 }, (_, i) => { const k = i / n, a = k * voltas * TAU; return [Math.sin(a) * raio * (1 + 0.05 * Math.sin(k * 40)), (k - 0.5) * 0.05, Math.cos(a) * raio]; }), 0.0036, 4), 0xf5a312, { brilho: 0.75 });
  const o = M.mesh(mat, 'fio'), total = o.geometry.attributes.position.count, porAnel = total / (n + 2);
  o.userData.revelar = (k) => o.geometry.setDrawRange(0, Math.max(3, Math.floor(Math.round((n + 2) * k) * porAnel / 3) * 3));
  return o;
}

/* ================= PEÇAS DE CENA ================= */

// placa de pedra em pé, com a base em y = 0 e a face em +Z
export function criarLapide(mat, w = 0.5, h = 0.72, semente = 1, esp = 0.07) {
  const M = new Malha(semente), r = sorteio(semente * 7), j = () => (r() - 0.5) * 0.03, x = w / 2, k = Math.min(w, h) * 0.14;
  M.add(placa([[-x + j(), 0], [x + j(), 0], [x, h * 0.4], [x + j(), h - k], [x - k, h + j()], [0, h + 0.015], [-x + k, h + j()], [-x, h - k], [-x + j(), h * 0.5]], esp, { chanfro: 0.014 }), [0x33434a, 0x5f7075], { varia: 0.1 });
  return M.mesh(mat, 'lapide');
}
export function criarPortao(mat, { largo = 1, grande = false } = {}) {
  const M = new Malha(61), w = 0.5 * largo, h = grande ? 2.15 : 1.75, P = [0x2b383d, 0x6b7a78];
  for (const s of [-1, 1]) {
    M.add(caixa(0.22, h, 0.24, 0.9), P, { m: m4(s * w, h / 2, 0), varia: 0.1 });
    M.add(caixa(0.29, 0.1, 0.31), 0x4b5b60, { m: m4(s * w, 0.05, 0) }); M.add(caixa(0.28, 0.09, 0.3), 0x71807f, { m: m4(s * w, h + 0.03, 0) });
  }
  const n = 9;
  for (let i = 0; i < n; i++) { const a = -Math.PI / 2 + ((i + 0.5) / n) * Math.PI; M.add(caixa(0.235 * largo + 0.03, 0.24, 0.26, 0.82), i === 4 ? 0x8b9996 : P, { m: m4(Math.sin(a) * (w + 0.02), h + 0.08 + Math.cos(a) * (w * 0.62), 0, 0, 0, -a * 0.86), varia: 0.12 }); }
  // folhas de madeira escura, com ferragens e uma aldrava redonda
  M.add(caixa(w * 2 - 0.2, h + w * 0.42, 0.07), (c) => (Math.sin(c.x * 34) > 0 ? 0x3a2a20 : 0x4d3829), { m: m4(0, (h + w * 0.42) / 2, -0.02), varia: 0.14 });
  for (const y of [0.4, h * 0.82]) M.add(caixa(w * 2 - 0.2, 0.06, 0.09), [0x2a2f33, 0x5f6a70], { m: m4(0, y, -0.02) });
  M.add(caixa(0.012, h + w * 0.42, 0.075), 0x14100d, { m: m4(0, (h + w * 0.42) / 2, -0.015) });
  M.add(tubo(Array.from({ length: 17 }, (_, i) => { const a = (i / 16) * TAU; return [Math.sin(a) * 0.13, h * 0.6 - 0.04 + Math.cos(a) * 0.13, 0.055]; }), 0.02, 6), BRONZE2);
  M.add(bola(0.05, 1), 0xd59a4e, { m: m4(0, h * 0.6 + 0.09, 0.045) });
  return M.mesh(mat, 'portao');
}
export function criarBoneco(mat) { // boneco de treino
  const grupo = new THREE.Group(), M = new Malha(71), CORDA = 0xb59a63;
  M.add(torno([[0.26, 0], [0.24, 0.06], [0.07, 0.1], [0.055, 0.7]], 9), MADEIRA);
  M.add(torno([[0.1, 0.62], [0.19, 0.74], [0.215, 0.98], [0.23, 1.2], [0.17, 1.36], [0.07, 1.42]], 12, { deforma: (v, a) => { v.z *= 0.8; const f = 1 + 0.03 * Math.cos(a * 11); v.x *= f; } }), [0x8a7040, 0xd1b071], { varia: 0.14 });
  for (const y of [0.76, 0.98, 1.2]) M.add(torno([[0.21, y], [0.235, y + 0.014], [0.21, y + 0.03]], 12, { deforma: (v) => { v.z *= 0.82; } }), CORDA);
  M.add(tubo([[-0.56, 1.18, 0], [0, 1.24, 0], [0.56, 1.18, 0]], [0.032, 0.036, 0.032], 7), MADEIRA);
  M.add(bola(0.135, 1), [0x9a7d48, 0xdabb7c], { m: m4(0, 1.56, 0, 0, 0, 0, 0.95, 1.12, 0.95), varia: 0.14 });
  M.add(torno([[0.09, 1.42], [0.1, 1.435], [0.09, 1.455]], 9), CORDA);
  if (!texturaDetalhe.value) for (const s of [-1, 1]) for (const k of [-1, 1]) M.add(caixa(0.05, 0.011, 0.012), 0x3a2718, { m: m4(s * 0.05, 1.59, 0.124, 0, s * 0.35, k * 0.8) });
  if (!texturaDetalhe.value) M.add(tubo([[-0.05, 1.5, 0.115], [0, 1.488, 0.128], [0.05, 1.5, 0.115]], [0.006, 0.007, 0.006], 4), 0x3a2718);
  // alvo pintado no peito
  for (const [r, c] of [[0.13, 0xe9dcc0], [0.09, 0x9c3f35], [0.045, 0xe9dcc0]]) M.add(torno([[r, 0], [r * 0.6, 0.006], [0, 0.009]], 12), c, { m: m4(0, 1.03, 0.175 + (0.13 - r) * 0.06, Math.PI / 2) });
  const o = M.mesh(mat, 'boneco'); grupo.add(o);
  return { grupo, corpo: o, triangulos: triangulos(grupo), altura: 1.7 };
}
export function criarPoste(mat) { // poste giratório: o braço alto e o braço baixo saem de pivôs separados
  const grupo = new THREE.Group(), M = new Malha(72);
  M.add(caixa(0.44, 0.09, 0.44, 0.85), [0x33434a, 0x5f7075], { m: m4(0, 0.045, 0) });
  M.add(torno([[0.065, 0.08], [0.058, 1.0], [0.062, 1.9], [0.09, 1.93], [0.06, 2.0], [0, 2.04]], 9), MADEIRA);
  grupo.add(M.mesh(mat, 'poste'));
  const braco = (y, cor) => {
    const g = new THREE.Group(); g.position.y = y; const B = new Malha(73);
    B.add(torno([[0.08, -0.06], [0.095, 0], [0.08, 0.06]], 9), [0x2a2f33, 0x69737a]);
    B.add(tubo([[0, 0, 0.05], [0, 0, 1.0], [0, 0, 1.75]], [0.03, 0.028, 0.026], 7), MADEIRA);
    for (let i = 0; i < 5; i++) B.add(torno([[0.05, -0.05], [0.062, 0], [0.05, 0.05]], 8), i % 2 ? 0xd9ccb0 : cor, { m: m4(0, 0, 1.3 + i * 0.1, Math.PI / 2) });
    g.add(B.mesh(mat, 'braco')); grupo.add(g); return g;
  };
  return { grupo, alto: braco(1.55, 0x3f6fa8), baixo: braco(0.16, 0xc79a3a), triangulos: triangulos(grupo), altura: 2.04 };
}
export function criarAlvo(mat) { // alvo redondo de madeira, pendurado; a face olha para +Z
  const M = new Malha(74), e = m4(0, 0, 0, Math.PI / 2);
  M.add(torno([[0, -0.03], [0.17, -0.03], [0.18, 0], [0.17, 0.03]], 16), MADEIRA, { m: e });
  for (const [r, c] of [[0.168, 0xe9dcc0], [0.12, 0x9c3f35], [0.07, 0xe9dcc0], [0.03, 0x9c3f35]]) M.add(torno([[r, 0.03 + (0.17 - r) * 0.05], [0, 0.034 + (0.17 - r) * 0.05]], 16), c, { m: e, varia: 0.04 });
  for (const s of [-1, 1]) M.add(tubo([[s * 0.1, 0.14, 0], [s * 0.1, 1.6, 0]], [0.007, 0.007], 4), 0xb59a63);
  return M.mesh(mat, 'alvo');
}
export function criarViga(mat) { // viga pendurada por cordas, ao longo do eixo X
  const M = new Malha(75);
  M.add(caixa(2.3, 0.15, 0.15), (c) => (Math.sin(c.x * 9 + c.y * 40) > 0 ? 0x6b4a2e : 0x8a6440), { varia: 0.12 });
  for (const s of [-1, 1]) { M.add(caixa(0.07, 0.18, 0.18), [0x2a2f33, 0x5f6a70], { m: m4(s * 0.85, 0, 0) }); M.add(tubo([[s * 0.85, 0.08, 0], [s * 0.85, 2.4, 0]], [0.012, 0.012], 5), 0xb59a63); }
  return M.mesh(mat, 'viga');
}
export function criarRaiz(mat) {
  const M = new Malha(76), r = sorteio(5);
  M.add(tubo(Array.from({ length: 12 }, (_, i) => [-1.25 + i * 0.227, 0.07 + Math.sin(i * 1.3) * 0.035, Math.sin(i * 0.9) * 0.07]), Array.from({ length: 12 }, (_, i) => 0.05 + 0.022 * Math.sin(i * 1.9 + 1)), 7), [0x2b2018, 0x6d5138], { varia: 0.14 });
  for (let i = 0; i < 9; i++) { const x = -1.05 + i * 0.26, s = i % 2 ? 1 : -1; M.add(tubo([[x, 0.07, 0], [x + r() * 0.1, 0.09 + r() * 0.05, s * 0.1], [x + (r() - 0.3) * 0.25, 0.02, s * (0.2 + r() * 0.12)]], [0.03, 0.02, 0.003], 5), [0x2b2018, 0x7a5c40]); }
  return M.mesh(mat, 'raiz');
}

/* ---------- oficina do prólogo ---------- */

export function criarCavalinho(mat) { // quatro peças que aparecem conforme o jogador trabalha
  const MAD = [0x9a6a3c, 0xd09a5e], g = new THREE.Group(), pecas = [];
  const p = (f) => { const M = new Malha(80 + pecas.length); f(M); const o = M.mesh(mat, 'peca'); g.add(o); pecas.push(o); };
  p((M) => M.add(caixa(0.26, 0.11, 0.09, 0.94), MAD));
  p((M) => { for (const x of [-0.09, 0.09]) for (const z of [-0.028, 0.028]) M.add(caixa(0.034, 0.13, 0.03, 1.2), MAD, { m: m4(x, -0.11, z) }); });
  p((M) => { M.add(caixa(0.08, 0.18, 0.076, 0.8), MAD, { m: m4(0.124, 0.1, 0, 0, 0, -0.45) }); M.add(caixa(0.14, 0.072, 0.068, 0.8), MAD, { m: m4(0.21, 0.176, 0, 0, 0, -0.35) }); for (const s of [-1, 1]) M.add(bola(0.009, 1), 0x2b1712, { m: m4(0.2, 0.195, s * 0.032) }); });
  p((M) => { M.add(caixa(0.2, 0.06, 0.028), 0x6b3b22, { m: m4(0.09, 0.18, 0, 0, 0, 1.1) }); M.add(tubo([[-0.13, 0.03, 0], [-0.2, -0.02, 0], [-0.21, -0.1, 0]], [0.024, 0.028, 0.008], 5), 0x6b3b22); });
  return { grupo: g, pecas };
}

export function criarOficina(mat) {
  const grupo = new THREE.Group(), M = new Malha(90), r = sorteio(12);
  const X = 2.3, Z0 = -2.5, Z1 = 2.1, H = 2.7, CAL = [0x8d7450, 0xd8c39a], VIGA = [0x3b2617, 0x7a5434];
  for (let i = 0; i < 14; i++) { const x = -X + (i + 0.5) * (X * 2 / 14); M.add(caixa(X * 2 / 14 - 0.012, 0.05, Z1 - Z0), i % 3 ? 0x7a5636 : 0x684629, { m: m4(x, -0.025 - r() * 0.006, (Z0 + Z1) / 2), varia: 0.12 }); }
  const muro = (x0, y0, x1, y1, m) => { const w = x1 - x0, h = y1 - y0, nx = Math.max(1, Math.round(w / 0.8)), ny = Math.max(1, Math.round(h / 0.8)); for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const g = new THREE.PlaneGeometry(w / nx, h / ny); M.add(g, (c) => { const k = lim(c.y / H); return new THREE.Color(CAL[0]).lerp(new THREE.Color(CAL[1]), 0.35 + 0.5 * k).multiplyScalar(0.94 + r() * 0.12).getHex(); }, { m: m.clone().multiply(m4(x0 + w * (i + 0.5) / nx, y0 + h * (j + 0.5) / ny, 0)), varia: 0 }); } };
  // parede do fundo, com janela
  const fundo = m4(0, 0, Z0);
  muro(-X, 0, 0.35, H, fundo); muro(1.45, 0, X, H, fundo); muro(0.35, 0, 1.45, 1.05, fundo); muro(0.35, 2.05, 1.45, H, fundo);
  muro(-Z1, 0, -Z0, H, m4(-X, 0, 0, 0, Math.PI / 2)); muro(Z0, 0, Z1, H, m4(X, 0, 0, 0, -Math.PI / 2)); muro(-X, 0, X, H, m4(0, 0, Z1, 0, Math.PI));
  for (const [x, y, w, h] of [[0.9, 1.03, 1.26, 0.07], [0.9, 2.08, 1.26, 0.07], [0.33, 1.55, 0.07, 1.06], [1.47, 1.55, 0.07, 1.06], [0.9, 1.55, 0.04, 1.0]]) M.add(caixa(w, h, 0.12), VIGA, { m: m4(x, y, Z0 + 0.02) });
  for (const x of [-X + 0.06, X - 0.06]) for (const z of [Z0 + 0.06, 0, Z1 - 0.06]) M.add(caixa(0.14, H, 0.14), VIGA, { m: m4(x, H / 2, z), varia: 0.1 });
  for (let i = 0; i < 5; i++) M.add(caixa(X * 2, 0.16, 0.13), VIGA, { m: m4(0, H - 0.05, Z0 + 0.4 + i * 1.0), varia: 0.1 });
  M.add(caixa(X * 2, 0.05, Z1 - Z0), 0x4a3321, { m: m4(0, H + 0.06, (Z0 + Z1) / 2) });
  // noite lá fora: vila, lua e estrelas
  M.add(new THREE.PlaneGeometry(4, 3), (c) => new THREE.Color(0x0d1c3a).lerp(new THREE.Color(0x1b3a63), lim(1.6 - c.y * 0.5)).getHex(), { m: m4(1.0, 1.6, Z0 - 2.2), brilho: 0.7, varia: 0 });
  M.add(bola(0.17, 2), 0xf3ead0, { m: m4(1.5, 2.25, Z0 - 2.1, 0, 0, 0, 1, 1, 0.2), brilho: 0.9 });
  for (let i = 0; i < 16; i++) M.add(bola(0.011 + r() * 0.01, 0), 0xe9f0ff, { m: m4(-0.4 + r() * 2.9, 1.7 + r() * 1.1, Z0 - 2.12), brilho: 1 });
  for (let i = 0; i < 6; i++) { const x = -0.2 + i * 0.47, h = 0.42 + r() * 0.28, z = Z0 - 1.7 + r() * 0.3; M.add(caixa(0.44, h, 0.3), 0x16233c, { m: m4(x, 0.75 + h / 2, z), brilho: 0.2 }); if (i % 2 === 0) M.add(caixa(0.07, 0.09, 0.02), 0xffc46a, { m: m4(x, 0.78 + h * 0.5, z + 0.16), brilho: 1 }); }
  // bancada à frente
  M.add(caixa(1.5, 0.07, 0.55), (c) => (Math.sin(c.x * 21) > 0 ? 0x8a6440 : 0x9c7449), { m: m4(0.05, 0.76, -1.15), varia: 0.1 });
  for (const x of [-0.6, 0.7]) for (const z of [-1.35, -0.96]) M.add(caixa(0.09, 0.74, 0.09), VIGA, { m: m4(x, 0.37, z) });
  M.add(caixa(1.3, 0.04, 0.4), 0x6b4a2e, { m: m4(0.05, 0.22, -1.15) });
  for (let i = 0; i < 9; i++) M.add(torno([[0.02, 0], [0.03, 0.006]], 8, { arco: 4.2 }), 0xe0bd84, { m: m4(-0.55 + r() * 1.2, 0.8 + r() * 0.01, -1.3 + r() * 0.3, r(), r() * 3, r()) }); // aparas
  M.add(torno([[0.05, 0], [0.055, 0.12]], 9), 0x9c5a3a, { m: m4(0.62, 0.795, -1.28) }); for (let i = 0; i < 4; i++) M.add(tubo([[0, 0, 0], [(r() - 0.5) * 0.06, 0.2, (r() - 0.5) * 0.06]], [0.007, 0.012], 5), MADEIRA, { m: m4(0.62, 0.82, -1.28) });
  // prateleira com brinquedos e ferramentas na parede direita
  for (const y of [1.25, 1.7]) M.add(caixa(0.26, 0.04, 1.7), VIGA, { m: m4(X - 0.18, y, -0.9) });
  for (let i = 0; i < 7; i++) { const z = -1.6 + i * 0.23, y = i % 2 ? 1.27 : 1.72, c = [0xb8543c, 0x4f8f6a, 0x3f78b0, 0xc9983e][i % 4]; if (i % 3 === 0) { M.add(bola(0.075, 1), c, { m: m4(X - 0.18, y + 0.075, z) }); } else if (i % 3 === 1) { M.add(caixa(0.1, 0.1, 0.1), c, { m: m4(X - 0.18, y + 0.05, z, 0, 0.4) }); M.add(caixa(0.07, 0.07, 0.07), 0xe0bd84, { m: m4(X - 0.18, y + 0.135, z, 0, 0.9) }); } else { M.add(torno([[0, 0], [0.012, 0.03], [0.07, 0.09], [0.05, 0.14], [0.01, 0.15], [0.008, 0.2]], 9), c, { m: m4(X - 0.18, y, z) }); } }
  M.add(placa([[0, 0], [0.5, 0.05], [0.5, 0.16], [0, 0.13]], 0.008, { chanfro: 0.002 }), 0x9aa6ac, { m: m4(X - 0.06, 1.5, 0.75, 0, -Math.PI / 2) }); M.add(caixa(0.1, 0.16, 0.03), 0x7a4a2c, { m: m4(X - 0.06, 1.57, 0.7, 0, -Math.PI / 2) });
  M.add(tubo([[X - 0.07, 1.2, 1.5], [X - 0.07, 1.6, 1.5]], [0.016, 0.014], 6), MADEIRA); M.add(caixa(0.07, 0.07, 0.17), [0x2a2f33, 0x69737a], { m: m4(X - 0.07, 1.62, 1.5) });
  // caixote, banquinho e lampião
  M.add(caixa(0.5, 0.45, 0.5), (c) => (Math.sin(c.y * 40) > 0 ? 0x7a5636 : 0x8f6742), { m: m4(1.75, 0.225, 1.45, 0, 0.2), varia: 0.1 });
  for (let i = 0; i < 5; i++) M.add(caixa(0.07 + r() * 0.03, 1.5 + r() * 0.5, 0.03), MADEIRA, { m: m4(-2.05 + i * 0.1, 0.85, 1.85, -0.12, 0, 0.02 * i), varia: 0.1 });
  M.add(tubo([[0, H - 0.1, -0.7], [0, 2.18, -0.7]], [0.006, 0.006], 4), 0x2a2f33);
  M.add(torno([[0.02, 0.24], [0.09, 0.2], [0.1, 0.18]], 8), [0x6e4a22, 0xd59a4e], { m: m4(0, 1.95, -0.7) }); M.add(torno([[0, 0], [0.08, 0], [0.085, 0.02]], 8), [0x6e4a22, 0xd59a4e], { m: m4(0, 1.95, -0.7) });
  M.add(torno([[0, 0.02], [0.045, 0.05], [0.05, 0.1], [0.02, 0.16], [0, 0.19]], 8), 0xffc46a, { m: m4(0, 1.95, -0.7), brilho: 1 });
  grupo.add(M.mesh(mat, 'oficina'));
  return { grupo, triangulos: triangulos(grupo), parede: V(-X + 0.04, 0, 0), lampiao: V(0, 2.05, -0.7) };
}

/* ---------- submundo em volta da arena ---------- */

export function criarAgua(mat) {
  const M = new Malha(95), raios = [2.45, 3.2, 4.0, 4.6, 5.2, 5.9, 6.6, 8, 10.5, 14, 20, 32];
  const linhas = raios.map((r, i) => Array.from({ length: 48 }, (_, j) => { const a = (TAU * (j + (i % 2) * 0.5)) / 48; return V(Math.sin(a) * r, 0, Math.cos(a) * r); }));
  M.add(grade(linhas, true), (c) => { const k = lim((Math.hypot(c.x, c.z) - 3.4) / 6); return (texturaDetalhe.value ? new THREE.Color(0x143238).lerp(new THREE.Color(0x0a141c), k) : new THREE.Color(0x0c8f96).lerp(new THREE.Color(0x0a2f6a), k)).getHex(); }, { varia: texturaDetalhe.value ? 0.05 : 0.22, brilho: texturaDetalhe.value ? 0 : 0.38 });
  const o = M.mesh(mat, 'agua'); o.position.y = -0.2; return o;
}
// abóbada escura com estalactites; a cor é multiplicada pela cor da névoa no jogo
export function criarCaverna() {
  const M = new Malha(96), r = sorteio(8), R = 40;
  const tom = (c) => { const k = lim(c.y / 26); return new THREE.Color(1, 1, 1).lerp(new THREE.Color(0.1, 0.12, 0.16), Math.pow(k, 0.55)).getHex(); };
  M.add(torno([[R, -3], [R, 2], [R * 0.97, 7], [R * 0.86, 15], [R * 0.6, 23], [R * 0.25, 28], [0, 29]], 28, { deforma: (v, a, i, j) => { const f = 1 - 0.05 * Math.sin(j * 5.1 + i * 2); v.x *= f; v.z *= f; } }), tom, { varia: 0.05 });
  for (let i = 0; i < 46; i++) { const a = r() * TAU, d = 12 + r() * 22, y = Math.sqrt(Math.max(0, 1 - (d / 40) ** 2)) * 27, h = 3 + r() * 7, w = 0.5 + r() * 1.1; M.add(torno([[0, -h], [w * 0.4, -h * 0.55], [w, 0], [w * 1.8, 3]], 5), [0x9aa6ad, 0x222a30], { m: m4(Math.sin(a) * d, y, Math.cos(a) * d, 0, r() * 3) }); }
  for (let i = 0; i < 16; i++) { const a = -1.0 + r() * 2.0, d = 19 + r() * 10, h = 2 + r() * 5, w = 0.8 + r() * 1.4; M.add(torno([[w * 1.5, -1], [w, h * 0.3], [w * 0.5, h * 0.75], [0, h]], 5), [0x59656c, 0xb4c0c6], { m: m4(Math.sin(a) * d, 0, Math.cos(a) * d, 0, r() * 3) }); }
  const g = M.mesh(null, 'caverna').geometry;
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false, side: THREE.DoubleSide }));
}
// obstáculos de cada portão, na beira da arena. Devolve também os círculos que o jogador e os inimigos contornam.
export function criarObstaculos(mat, tipo) {
  const M = new Malha(97), r = sorteio({ moedas: 3, descanso: 5, forja: 7, furia: 9 }[tipo] || 1), P = [0x2b383d, 0x6b7a78], circulos = [];
  const em = (a, d) => [Math.sin(a) * d, Math.cos(a) * d];
  if (tipo === 'moedas') for (const a of [0.45, 2.35, 4.1]) { const [x, z] = em(a, 3.05); circulos.push([x, z, 0.38]); M.add(caixa(0.55, 0.3, 0.36), [0x4d3222, 0x8a5f3a], { m: m4(x, 0.15, z, 0, a) }); M.add(caixa(0.57, 0.05, 0.38), BRONZE2, { m: m4(x, 0.3, z, 0, a) }); for (let i = 0; i < 26; i++) M.add(torno([[0, 0], [0.034, 0], [0.034, 0.01], [0, 0.01]], 7), 0xc9983e, { m: m4(x + (r() - 0.5) * 0.7, i < 14 ? 0.33 + r() * 0.07 : 0.01, z + (r() - 0.5) * (i < 14 ? 0.3 : 0.7), r() * 0.8, 0, r() * 0.8) }); }
  if (tipo === 'descanso') for (const a of [1.2, 3.3, 5.2]) { const [x, z] = em(a, 3.15); circulos.push([x, z, 0.4]); M.add(caixa(0.9, 0.1, 0.34), P, { m: m4(x, 0.36, z, 0, a) }); for (const s of [-1, 1]) M.add(caixa(0.14, 0.32, 0.3), P, { m: m4(x + Math.cos(a) * s * 0.3, 0.16, z - Math.sin(a) * s * 0.3, 0, a) }); for (let i = 0; i < 9; i++) { const fx = x + (r() - 0.5) * 1.3, fz = z + (r() - 0.5) * 0.7, h = 0.25 + r() * 0.3; M.add(tubo([[fx, 0, fz], [fx + 0.02, h, fz]], [0.008, 0.005], 4), 0x5d7a58, { pano: 0.01 }); for (let k = 0; k < 5; k++) M.add(placa([[0, 0], [0.018, 0.035], [0, 0.06], [-0.018, 0.035]], 0.003, { chanfro: 0 }), 0xe6ecf2, { m: m4(fx + 0.02, h, fz, 0.9, k * TAU / 5, 0), brilho: 0.25, pano: 0.01 }); } }
  if (tipo === 'forja') for (const a of [0.8, 2.9, 5.0]) { const [x, z] = em(a, 3.1); circulos.push([x, z, 0.36]); M.add(torno([[0.3, 0], [0.26, 0.3], [0.32, 0.42], [0.26, 0.42], [0.2, 0.34], [0, 0.34]], 9), [0x24282c, 0x5f6a70], { m: m4(x, 0, z) }); for (let i = 0; i < 9; i++) M.add(bola(0.05 + r() * 0.025, 0), i % 2 ? 0xff8a34 : 0xffb65a, { m: m4(x + (r() - 0.5) * 0.3, 0.38 + r() * 0.03, z + (r() - 0.5) * 0.3, i, i), brilho: 0.7 }); for (let i = 0; i < 3; i++) M.add(tubo([[x + 0.34, 0.0, z + i * 0.05], [x + 0.36 + i * 0.03, 1.1 + r() * 0.3, z + 0.1]], [0.012, 0.014], 5), [0x24282c, 0x8a959c]); }
  if (tipo === 'furia') for (const a of [0.3, 1.7, 3.0, 4.4]) { const [x, z] = em(a, 3.1); circulos.push([x, z, 0.36]); for (let i = 0; i < 6; i++) { const h = 0.5 + r() * 1.1; M.add(torno([[0.11, 0], [0.08, h * 0.5], [0, h]], 5), [0x2b1c1e, 0x8a5a58], { m: m4(x + (r() - 0.5) * 0.5, -0.03, z + (r() - 0.5) * 0.5, (r() - 0.5) * 0.7, r() * 3, (r() - 0.5) * 0.7), varia: 0.14 }); } }
  return { malha: M.mesh(mat, `obstaculos-${tipo}`), circulos };
}

/* ================= CÉU E HORIZONTE DO SUBMUNDO =================
   O céu é colorido por vértice, para custar quase nada na placa de vídeo. */
export function criarCeu() {
  const g = new THREE.Group(), u = { uT: relogio, uBaixo: { value: new THREE.Color(0x0f5a4a) }, uMeio: { value: new THREE.Color(0x1d7a4d) }, uAlto: { value: new THREE.Color(0x1a1440) }, uAurora: { value: new THREE.Color(0x6bff9a) } }; if (texturaDetalhe.value) u.uDet = texturaDetalhe;
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false, uniforms: u,
    vertexShader: `varying vec3 vC; varying vec3 vD; uniform float uT; uniform vec3 uBaixo, uMeio, uAlto, uAurora;
      void main() { vec3 d = normalize(position); vD = d; float h = d.y, a = atan(d.x, d.z);
        vec3 c = mix(uBaixo, uMeio, smoothstep(-0.02, 0.26, h)); c = mix(c, uAlto, smoothstep(0.2, 0.82, h));
        float f = max(0.0, sin(a * 3.0 + sin(h * 7.0 + uT * 0.12) * 1.1 + uT * 0.06)), f2 = max(0.0, sin(a * 5.0 - uT * 0.05 + h * 9.0));
        c += uAurora * (f * f * f * 0.75 + f2 * f2 * 0.18) * smoothstep(0.06, 0.26, h) * (1.0 - smoothstep(0.42, 0.85, h));
        vC = c; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: (texturaDetalhe.value ? 'varying vec3 vC; varying vec3 vD; uniform float uT; uniform sampler2D uDet; void main() { vec2 q = vD.xz / (max(vD.y, 0.0) + 0.32); float a = texture2D(uDet, q * 0.11 + vec2(uT * 0.0016, 0.0)).r, b = texture2D(uDet, q * 0.31 - vec2(0.0, uT * 0.0024)).r, n = a * 0.68 + b * 0.32; float k = smoothstep(0.38, 0.74, n); vec3 c = vC * mix(0.42, 1.55, k); c += vC * vC * pow(k, 3.0) * 0.6; gl_FragColor = vec4(c, 1.0); #include <colorspace_fragment>\n }' : 'varying vec3 vC; void main() { gl_FragColor = vec4(vC, 1.0); #include <colorspace_fragment>\n }').replace(' #include', '\n#include') });
  const o = new THREE.Mesh(new THREE.SphereGeometry(62, 56, 30, 0, TAU, 0, Math.PI * 0.62), m); o.renderOrder = -10; o.frustumCulled = false; g.add(o);
  // montanhas recortadas, em duas camadas
  const M = new Malha(98), r = sorteio(12);
  for (const [R, h0, h1, k] of [[44, 5, 15, 0.62], [31, 2, 8.5, 1.0]]) { const n = 46, alt = Array.from({ length: n }, (_, i) => h0 + (h1 - h0) * Math.pow(Math.abs(Math.sin(i * 1.7 + R) * 0.6 + r() * 0.5), 1.5));
    M.add(grade([[-3, 1.02], [0, 1], [1, 0.97]].map(([y, f], l) => Array.from({ length: n }, (_, j) => { const a = (TAU * j) / n; return V(Math.sin(a) * R * f, l === 2 ? alt[j] : y, Math.cos(a) * R * f); })), true), (c) => { const q = lim(c.y / 9); return new THREE.Color(k * 0.42, k * 0.46, k * 0.5).lerp(new THREE.Color(k * 0.16, k * 0.2, k * 0.26), q).getHex(); }, { varia: 0.1 }); }
  const mont = new THREE.Mesh(M.mesh(null, 'montanhas').geometry, new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false, side: THREE.DoubleSide })); mont.renderOrder = -9; g.add(mont);
  return { grupo: g, u, montanhas: mont };
}

// cristais, árvores de folha acesa e capim: uma malha só
export function criarFlora(mat) {
  const M = new Malha(120), r = sorteio(31), REAL = !!texturaDetalhe.value, TONS = REAL ? [[0x0a0f12, 0x3c4a50], [0x0c0f14, 0x445058], [0x12090c, 0x7a2a1e]] : [[0x04566e, 0x27e0d6], [0x0a3f9a, 0x3fb0ff], [0x5a0f8a, 0xf04fe0]];
  const cristal = (x, y, z, h, tom, inc = 0.35) => { const w = h * (0.13 + r() * 0.07); M.add(torno([[w * 0.75, -0.1], [w, h * 0.12], [w * 0.8, h * 0.74], [0, h]], 6), TONS[tom], { m: m4(x, y, z, (r() - 0.5) * inc * 2, r() * 3, (r() - 0.5) * inc * 2), brilho: REAL ? (tom === 2 ? 0.25 : 0) : 0.5, varia: 0.2 }); };
  const moita = (a, d, y, h, tom, n = 5) => { const x = Math.sin(a) * d, z = Math.cos(a) * d; for (let i = 0; i < n; i++) cristal(x + (r() - 0.5) * h * 0.7, y, z + (r() - 0.5) * h * 0.7, h * (i ? 0.35 + r() * 0.5 : 1), tom); };
  for (let i = 0; i < 13; i++) { const a = 1.22 + i * 0.32; if ([1.42, 2.42, TAU - 1.42, TAU - 2.42].some((b) => Math.abs(a - b) < 0.1)) continue; moita(a, 6.42 + r() * 0.3, 0.08, 0.5 + r() * 0.75, i % 4 === 2 ? 2 : i % 2, 4); }
  for (let i = 0; i < 12; i++) { const a = 1.3 + r() * 3.7, d = 1 + Math.floor(r() * 5); moita(a, 6.2 + d * 0.85 + 0.6, 0.1 + d * 0.5, 0.45 + r() * 0.6, r() < 0.3 ? 2 : 0, 3); }
  for (const [a, d, h] of [[-0.82, 10.5, 2.6], [0.75, 9.6, 2.2], [0.2, 15, 3.8], [-0.35, 13, 2.4], [1.0, 14, 3.2], [-1.05, 15.5, 3.6]]) { M.add(bola(h * 0.62, 1), REAL ? [0x15191b, 0x4a4f50] : [0x0f3a48, 0x3f8f8c], { m: m4(Math.sin(a) * d, -0.45, Math.cos(a) * d, 0, a, 0, 1.4, 0.35, 1.2) }); moita(a, d, -0.1, h, d > 14 ? 2 : 0, 6); }
  const arvore = (a, d, y, h, tom) => { const x = Math.sin(a) * d, z = Math.cos(a) * d, tr = REAL ? [0x0f0d0c, 0x4c433c] : [0x1a1430, 0x4a3b6e], lado = r() < 0.5 ? 1 : -1;
    M.add(tubo([[x, y - 0.2, z], [x + 0.12 * lado, y + h * 0.3, z], [x - 0.1 * lado, y + h * 0.58, z], [x + 0.18 * lado, y + h * 0.85, z]], [0.2, 0.14, 0.11, 0.05], 6), tr);
    for (let i = 0; i < 5; i++) { const b = r() * TAU, y0 = y + h * (0.5 + r() * 0.25), l = h * (0.26 + r() * 0.2), px = x + Math.sin(b) * l, pz = z + Math.cos(b) * l, py = y0 + l * (0.5 + r() * 0.4); M.add(tubo([[x, y0, z], [mix(x, px, 0.5), mix(y0, py, 0.35), mix(z, pz, 0.5)], [px, py, pz]], [0.08, 0.05, 0.02], 5), tr);
      if (REAL) { for (let k = 0; k < 4; k++) { const b2 = b + (r() - 0.5) * 2.2, l2 = l * (0.5 + r() * 0.5), q = 0.45 + r() * 0.5, sx = mix(x, px, q), sy = mix(y0, py, q * 0.9), sz = mix(z, pz, q); M.add(tubo([[sx, sy, sz], [sx + Math.sin(b2) * l2 * 0.5, sy + l2 * 0.2, sz + Math.cos(b2) * l2 * 0.5], [sx + Math.sin(b2 + 0.5) * l2, sy + l2 * (0.35 + r() * 0.4), sz + Math.cos(b2 + 0.5) * l2]], [0.032, 0.02, 0.005], 4), tr); } continue; }
      for (let k = 0; k < 5; k++) M.add(bola(h * (0.075 + r() * 0.06), 0), tom ? [0x9a1f86, 0xff6fd8] : [0x0c7a6a, 0x4ff5b0], { m: m4(px + (r() - 0.5) * h * 0.26, py + (r() - 0.3) * h * 0.16, pz + (r() - 0.5) * h * 0.26, r() * 3, r() * 3, 0, 1.2, 0.7, 1.2), brilho: 0.42, pano: 0.03, varia: 0.2 }); } };
  [[-1.75, 1], [-1.2, 0], [-0.68, 1], [-0.13, 0], [0.41, 1], [0.95, 0], [1.5, 1]].forEach(([a, t]) => arvore(Math.PI + a, 11.9, 2.5, 3.6 + r() * 1.4, t)); arvore(-0.82, 10.2, -0.1, 4.2, 1); arvore(0.72, 9.4, -0.1, 3.7, 0);
  const capim = (M2, d, n, y, h) => { for (let i = 0; i < n; i++) { const a = r() * TAU, dd = d + (r() - 0.5) * 0.24, x = Math.sin(a) * dd, z = Math.cos(a) * dd; for (let k = 0; k < 5; k++) { const b = r() * TAU, l = h * (0.6 + r() * 0.6), w = 0.013, px = x + (r() - 0.5) * 0.12, pz = z + (r() - 0.5) * 0.12, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([px - Math.cos(b) * w, y, pz + Math.sin(b) * w, px + Math.cos(b) * w, y, pz - Math.sin(b) * w, px + Math.sin(b) * l * 0.35, y + l, pz + Math.cos(b) * l * 0.35], 3)); M2.add(g, REAL ? [0x1c1a10, 0x6b6038] : [0x5f9a14, 0xe6f04a], { brilho: REAL ? 0 : 0.4, pano: (v) => 0.05 * lim((v.y - y) * 4) }); } } };
  capim(M, 6.27, 70, 0.1, 0.3);
  const B = new Malha(121); capim(B, 3.68, 60, -0.05, 0.24); // na borda do anel que afunda
  return { malha: M.mesh(mat, 'flora'), borda: B.mesh(mat, 'capim') };
}

// grega acesa no piso. Devolve a parte fixa e a do anel que afunda; a cor vem do material.
export function criarGlifos() {
  const mat = new THREE.MeshBasicMaterial({ color: 0x7ff5e6, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, blending: THREE.AdditiveBlending });
  const faixa = (r0, r1, n) => { const p = [], pt = (u, v) => { const a = u * TAU, d = mix(r0, r1, v); return [Math.sin(a) * d, 0, Math.cos(a) * d]; }, e = 0.09, cel = 1 / n;
    const ret = (u0, v0, u1, v1) => { const k = Math.max(1, Math.round(Math.abs(u1 - u0) * 90)); for (let i = 0; i < k; i++) { const a = mix(u0, u1, i / k), b = mix(u0, u1, (i + 1) / k); p.push(...pt(a, v0), ...pt(b, v0), ...pt(b, v1), ...pt(a, v0), ...pt(b, v1), ...pt(a, v1)); } };
    for (let i = 0; i < n; i++) { const o = i * cel, H = (a, b, v) => ret(o + a * cel, v - e / 2, o + b * cel, v + e / 2), W = (a, v0, v1) => ret(o + a * cel - e * cel * 0.5, v0, o + a * cel + e * cel * 0.5, v1); W(0.08, 0.05, 0.95); H(0.08, 0.88, 0.95); W(0.88, 0.3, 0.95); H(0.36, 0.88, 0.3); W(0.36, 0.3, 0.66); H(0.36, 0.62, 0.66); H(0.08, 1.08, 0.05); }
    return p; };
  const anel = (r, w, n = 72) => { const p = []; for (let i = 0; i < n; i++) { const a = (TAU * i) / n, b = (TAU * (i + 1)) / n, q = (x, d) => [Math.sin(x) * d, 0, Math.cos(x) * d]; p.push(...q(a, r), ...q(b, r), ...q(b, r + w), ...q(a, r), ...q(b, r + w), ...q(a, r + w)); } return p; };
  const malha = (p, y) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); const o = new THREE.Mesh(g, mat); o.position.y = y; o.renderOrder = 1; return o; };
  const raios = []; for (let i = 0; i < 5; i++) { const a = (TAU * i) / 5 + Math.PI, c = Math.cos(a), s = Math.sin(a), w = 0.012, q = (d, l) => [s * d + c * l, 0, c * d - s * l]; raios.push(...q(0.62, -w), ...q(0.62, w), ...q(1.55, w), ...q(0.62, -w), ...q(1.55, w), ...q(1.55, -w)); }
  return { mat, centro: malha([...faixa(1.72, 2.12, 30), ...anel(1.62, 0.018), ...anel(2.2, 0.018), ...anel(0.56, 0.015), ...raios], 0.004), fora: malha([...anel(2.86, 0.02), ...faixa(3.05, 3.4, 44), ...anel(3.5, 0.02)], 0.004) };
}
