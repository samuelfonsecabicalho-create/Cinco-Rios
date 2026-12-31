// Cinco Rios: o movimento de corpo inteiro dos chefes.
// Clipes de animação (Universal Animation Library 1 e 2, de Quaternius, CC0) gravados em dancas.bin.
// Aqui ficam: leitura, camadas com transição, andar e correr conforme a velocidade e o pé preso no chão.
const lim = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), mix = (a, b, k) => a + (b - a) * k, suave = (a, b, x) => { const k = lim((x - a) / (b - a)); return k * k * (3 - 2 * k); }, TAU = Math.PI * 2;
const volta = (d) => { d %= TAU; return d > Math.PI ? d - TAU : d < -Math.PI ? d + TAU : d; };

/* ---------- arquivo ---------- */
export const clipes = {}; let D = null, NC = 61, NV = 33;
export async function carregarDancas(url = './dancas.bin?v=1') {
  if (D) return; const b = await (await fetch(url)).arrayBuffer(), n = new DataView(b).getUint32(0, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); NC = j.campos; NV = j.vet;
  const s = new Int16Array(b.slice(4 + n)), f = new Float32Array(s.length); for (let i = 0; i < s.length; i++) f[i] = s[i] / 32767 * (i % NC < NV ? 4 : 1); for (const c of j.clipes) clipes[c.n] = c; D = f;
}
// onde fica cada coisa num quadro: vetores e depois quatérnios
export const C = { quadril: 0, mD: 3, pD: 6, mE: 9, pE: 12, w: 15, fio: 18, peD: 21, jD: 24, peE: 27, jE: 30, qQuadril: 33, qColuna: 37, qPeito: 41, qPescoco: 45, qCabeca: 49, qPeD: 53, qPeE: 57 };
export const nova = () => new Float32Array(NC);

// mistura dois quadros: a + (b - a) k, com os giros pelo caminho curto
export function misturar(o, a, b, k, sg = null) { // sg: lado escolhido para cada giro, guardado enquanto dura a transição
  for (let i = 0; i < NV; i++) o[i] = a[i] + (b[i] - a[i]) * k;
  for (let q = NV; q < NC; q += 4) giro(o, q, a, q, b, q, k, sg); return o;
}
function giro(o, i, a, ia, b, ib, k, sg = null) { let s = a[ia] * b[ib] + a[ia + 1] * b[ib + 1] + a[ia + 2] * b[ib + 2] + a[ia + 3] * b[ib + 3] < 0 ? -1 : 1; if (sg) { if (!sg[i]) sg[i] = s; else s = sg[i]; } let l = 0; for (let c = 0; c < 4; c++) { const v = a[ia + c] + (b[ib + c] * s - a[ia + c]) * k; o[i + c] = v; l += v * v; } l = 1 / Math.sqrt(l || 1); for (let c = 0; c < 4; c++) o[i + c] *= l; }
export { giro as misturarGiro };
const X1 = new Float32Array(64), X2 = new Float32Array(64);
export function amostrar(nome, t, o) {
  const c = clipes[nome], n = c.q - 1; let f = t / c.d * n; f = c.l ? ((f % n) + n) % n : lim(f, 0, n); const i = Math.min(n - 1, Math.floor(f)), k = f - i, a = (c.i + i) * NC, b = a + NC;
  for (let q = 0; q < NC; q++) { X1[q] = D[a + q]; X2[q] = D[b + q]; } return misturar(o, X1, X2, k);
}

/* ---------- quem dança: camadas, passo e pés ---------- */
export class Danca {
  constructor(guarda) { this.guarda = guarda; this.cam = []; this.o = nova(); this.T = nova(); this.A = nova(); this.B = nova(); this.ph = 0; this.wl = 0; this.yaw = 0; this.dir = 1; this.kr = 0; this.vx = this.vz = 0; this.ox = this.oz = 0; this.novo = true; this.pes = { D: this.#pe(), E: this.#pe() }; this.tocar(guarda, { mist: 0 }); }
  #pe() { return { x: 0, y: 0, z: 0, a: 0, preso: false, px: 0, pz: 0, pa: 0, ex: 0, ez: 0, ea: 0, s: -1, dur: 0.2, x0: 0, z0: 0, a0: 0, lx: 0, ly: 0, lz: 0, lg: 0, alt: 0 }; }
  // toca um clipe por cima do que está tocando. tempo por fora: passe manual e escreva camada.t
  tocar(nome, { de = 0, ate = null, vel = 1, mist = 0.2, manual = false, pernas = 1 } = {}) {
    const c = { nome, t: de, ate: ate ?? clipes[nome].d, vel, mist, w: mist > 0 ? 0 : 1, manual, pernas }; this.cam.push(c); if (this.cam.length > 5) this.cam.splice(0, this.cam.length - 5); return c;
  }
  get topo() { return this.cam[this.cam.length - 1]; }
  // quadro final em this.o. v: velocidade em pernas por segundo no referencial do corpo; solta: 0 a 1, quanto o passo manda nas pernas
  quadro(dt, vx, vz, solta = 1) {
    const L = this.cam; let base = 0; for (let i = 0; i < L.length; i++) { const c = L[i]; if (!c.manual) { c.t += dt * c.vel; if (!clipes[c.nome].l) c.t = Math.min(c.t, c.ate); } if (c.w < 1) c.w = Math.min(1, c.w + dt / Math.max(0.001, c.mist)); if (c.w >= 1) base = i; } if (base > 0) L.splice(0, base);
    const o = this.o; amostrar(L[0].nome, L[0].t, o); let livre = L[0].pernas; for (let i = 1; i < L.length; i++) { const c = L[i], k = suave(0, 1, c.w); amostrar(c.nome, c.t, this.T); misturar(o, o, this.T, k, c.sg || (c.sg = new Int8Array(64))); livre = mix(livre, c.pernas, k); }
    // passo: anda ou corre na direção em que se move, com o peito onde já estava
    const s = Math.hypot(vx, vz), quer = suave(0.16, 0.55, s) * solta * livre; this.wl += (quer - this.wl) * Math.min(1, dt * 10); const wl = this.wl; this.passo = s; if (wl < 0.004) { this.yaw *= Math.max(0, 1 - dt * 6); return o; }
    if (s > 0.12) { const f = Math.atan2(vx, vz), c = Math.cos(f); if (this.dir > 0 ? c < -0.34 : c > 0.1) this.dir = -this.dir; const y = lim(volta(this.dir > 0 ? f : f - Math.PI), -1.25, 1.25); this.yaw += lim(volta(y - this.yaw), -9 * dt, 9 * dt); }
    this.kr += (suave(1.7, 3.2, s) - this.kr) * Math.min(1, dt * 7); const kr = this.kr, W = clipes.anda, J = clipes.corre, cw = 1 / W.d * Math.pow(Math.max(0.25, s / W.v), 0.5), cj = 1 / J.d * mix(0.92, 1.12, suave(2.5, 7, s)), cad = mix(cw, cj, kr); this.ph = (this.ph + cad * dt * this.dir + 1) % 1; this.cad = cad;
    const A = this.A, B = this.B, a = Math.min(1.5, s / (W.v * W.d * cad)), b = Math.min(1.15, s / (J.v * J.d * cad)); amostrar('anda', this.ph * W.d, A); this.#pernada(A, a); if (kr > 0.01) { amostrar('corre', this.ph * J.d, B); this.#pernada(B, Math.max(0.35, b)); misturar(A, A, B, kr); }
    const y = this.yaw, cy = Math.cos(y), sy = Math.sin(y), gira = (i) => { const x = A[i], z = A[i + 2]; A[i] = x * cy + z * sy; A[i + 2] = -x * sy + z * cy; }; gira(C.peD); gira(C.jD); gira(C.peE); gira(C.jE); const hy = Math.sin(y / 2), hc = Math.cos(y / 2), pre = (i) => { const x = A[i], Y = A[i + 1], z = A[i + 2], w = A[i + 3]; A[i] = hc * x + hy * z; A[i + 1] = hc * Y + hy * w; A[i + 2] = hc * z - hy * x; A[i + 3] = hc * w - hy * Y; }; pre(C.qQuadril); pre(C.qPeD); pre(C.qPeE);
    // o balanço do quadril também mexe no peito, na cabeça e nos braços
    const bal = Math.sin(this.ph * TAU), bal2 = Math.cos(this.ph * TAU * 2), amp = wl * mix(0.5, 1, kr); o[C.quadril] = mix(o[C.quadril], A[0], wl) + 0.015 * bal * amp; o[C.quadril + 1] = mix(o[C.quadril + 1], A[1] - mix(0.10, 0.12, kr), wl); o[C.quadril + 2] = mix(o[C.quadril + 2], A[2], wl);
    for (const i of [C.peD, C.jD, C.peE, C.jE]) for (let c = 0; c < 3; c++) o[i + c] = mix(o[i + c], A[i + c], wl); giro(o, C.qQuadril, o, C.qQuadril, A, C.qQuadril, wl * 0.85); giro(o, C.qPeD, o, C.qPeD, A, C.qPeD, wl); giro(o, C.qPeE, o, C.qPeE, A, C.qPeE, wl); giro(o, C.qColuna, o, C.qColuna, o, C.qQuadril, wl * 0.35);
    const ka = wl * kr * 0.5; if (ka > 0.01) for (const i of [C.mD, C.pD, C.mE, C.pE]) for (let c = 0; c < 3; c++) o[i + c] = mix(o[i + c], A[i + c], i < C.mE ? ka * 0.7 : ka); // correndo, os braços também correm
    o[C.mD + 1] += 0.035 * bal2 * amp; o[C.mE + 1] += 0.035 * bal2 * amp; o[C.mD + 2] += 0.07 * bal * amp; o[C.mE + 2] -= 0.10 * bal * amp; this.balanco = bal * amp; return o;
  }
  #pernada(A, k) { A[C.peD + 2] *= k; A[C.peE + 2] *= k; const h = Math.min(1.1, Math.pow(k, 0.5)); A[C.peD + 1] *= h; A[C.peE + 1] *= h; }
  // pés no mundo: apoiado fica preso; se o corpo foge dele, dá um passo; no ar, segue o clipe
  // h: posição de repouso da junta da coxa e do tornozelo por lado; L: comprimento da perna do modelo
  pisar(dt, x, z, g, esc, y, h, L, livre = false) {
    const c = Math.cos(g), s = Math.sin(g), o = this.o; let pisou = null; if (this.novo || Math.hypot(x - this.ox, z - this.oz) > 0.9) { this.novo = false; for (const n of ['D', 'E']) { const f = this.pes[n]; f.preso = false; f.s = -1; f.ex = f.ez = f.ea = 0; } } this.ox = x; this.oz = z;
    for (const n of ['D', 'E']) {
      const f = this.pes[n], u = this.pes[n === 'D' ? 'E' : 'D'], i = C['pe' + n], q = C['qPe' + n], lx = h[n].x + o[i] * L, lz = h[n].z + o[i + 2] * L, alt = Math.max(0, o[i + 1]) * L * esc, hx = x + (lx * c + lz * s) * esc, hz = z + (-lx * s + lz * c) * esc, qa = Math.atan2(2 * (o[q] * o[q + 2] + o[q + 3] * o[q + 1]), 1 - 2 * (o[q] * o[q] + o[q + 1] * o[q + 1])), ha = g + qa; let sobe = alt;
      const chao = !livre && y < 0.04 && alt < 0.05 * esc;
      if (livre || y > 0.04) { f.preso = false; f.s = -1; const k = Math.max(0, 1 - dt * 12); f.ex *= k; f.ez *= k; f.ea *= k; f.x = hx + f.ex; f.z = hz + f.ez; f.a = ha + f.ea; }
      else if (f.s >= 0) { f.s += dt / f.dur; const k = Math.min(1, f.s), e = k * k * (3 - 2 * k); f.x = mix(f.x0, hx, e); f.z = mix(f.z0, hz, e); f.a = f.a0 + volta(ha - f.a0) * e; sobe = Math.max(alt * e, Math.sin(k * Math.PI) * f.arco); if (k >= 1) { f.s = -1; f.preso = chao; f.px = f.x; f.pz = f.z; f.pa = f.a; f.ex = f.ez = f.ea = 0; if (chao) pisou = n; } }
      else if (chao) {
        if (!f.preso) { f.preso = true; f.px = f.x = hx + f.ex; f.pz = f.z = hz + f.ez; f.pa = f.a = ha + f.ea; if (f.alt > 0.02) pisou = n; } const d = Math.hypot(hx - f.px, hz - f.pz), da = Math.abs(volta(ha - f.pa)), mx = this.wl > 0.5 ? 0.34 : 0.15; f.x = f.px; f.z = f.pz; f.a = f.pa;
        if ((d > mx * L * esc || da > 0.55) && (u.s < 0 || u.s > 0.55 || d > 0.42 * L * esc)) { f.preso = false; f.s = 0; f.x0 = f.x; f.z0 = f.z; f.a0 = f.a; f.dur = lim(0.27 - d * 0.10, 0.13, 0.26) * Math.sqrt(esc); f.arco = lim(0.05 + d * 0.13, 0.05, 0.16) * esc; }
      } else { if (f.preso) { f.preso = false; f.ex = f.px - hx; f.ez = f.pz - hz; f.ea = volta(f.pa - ha); } const k = Math.max(0, 1 - dt * 9); f.ex *= k; f.ez *= k; f.ea *= k; f.x = hx + f.ex; f.z = hz + f.ez; f.a = ha + f.ea; }
      f.alt = alt; const dx = f.x - x, dz = f.z - z; f.lx = (dx * c - dz * s) / esc; f.lz = (dx * s + dz * c) / esc; f.ly = h[n].y + sobe / esc + Math.min(0, o[i + 1]) * L * 0.3; f.lg = volta(f.a - g) - qa;
    } return pisou;
  }
}
