// Cinco Rios: peças da luta que vieram da segunda leva: lâmina que se arremessa e volta, raios, rachaduras,
// poças de fogo, névoa, anel de interromper e a coluna de luz da finalização.
// As regras (quem apanha, quanto, quando) ficam em duelo.js. Aqui só há movimento e desenho. Metros e segundos.
import * as THREE from 'three';

const V3 = THREE.Vector3, TAU = Math.PI * 2;
const lim = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), mix = (a, b, k) => a + (b - a) * k, suave = (a, b, x) => { const k = lim((x - a) / (b - a)); return k * k * (3 - 2 * k); }, sorteia = (a, b) => a + Math.random() * (b - a);
const SAIDA = '\n  #include <colorspace_fragment>';
const mistura = { transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };

/* ---------- lâmina arremessada: voa girando, crava, e volta para a mão quando é chamada ---------- */
export class Arremesso {
  // i: 0 Lua, 1 Sol. pos é o meio da lâmina: é em volta dele que ela gira
  constructor(i, { cena, malha, fita, cor }) {
    this.i = i; this.cor = cor; this.fita = fita; const M = malha.material, m = new THREE.ShaderMaterial({ toneMapped: false, side: THREE.DoubleSide, uniforms: { ...M.uniforms, uCarga: { value: 1 }, uCheio: { value: 0 } }, vertexShader: M.vertexShader, fragmentShader: M.fragmentShader }); this.o = new THREE.Mesh(malha.geometry, m); this.o.visible = false; this.o.frustumCulled = false; this.o.name = 'lamina-solta'; cena.add(this.o);
    this.estado = 'mao'; this.pos = new V3(); this.vel = new V3(); this.eixo = new V3(1, 0, 0); this.giro = 0; this.t = 0; this.carga = 0; this.apertou = false; this.de = new V3(); this.v = new V3(); this.pico = new V3(); this.tPico = -9; this.vPico = 0; this.q0 = new THREE.Quaternion(); this.a = new V3(); this.b = new V3(); this.no = null; this.rel = new V3(); this.relQ = new THREE.Quaternion(); this.guiada = null; this.bateu = false; this.lado = 0; this.D = 1; this.esc = 1; this.up = new V3();
  }
  get naMao() { return this.estado === 'mao'; }
  // guarda a maior velocidade dos últimos instantes: quase todo mundo solta o gatilho um pouco depois do auge
  medir(m, agora, giroDoMundo) { const s = m.hist.velocidade(0.05, this.v); if (s > this.vPico || agora - this.tPico > 0.16) { this.vPico = s; this.tPico = agora; this.pico.copy(this.v).applyAxisAngle(CIMA, giroDoMundo); } return this.vPico; }
  #meio(mao, quat, out) { return out.set(0, MEIO * this.esc, 0).applyQuaternion(quat).add(mao); }
  lancar(mao, quat, dir, vel, esc) { this.esc = esc; this.estado = 'voa'; this.t = 0; this.q0.copy(quat); this.o.quaternion.copy(quat); this.#meio(mao, quat, this.pos); this.vel.copy(dir).multiplyScalar(vel); this.eixo.crossVectors(dir, CIMA); if (this.eixo.lengthSq() < 0.01) this.eixo.set(1, 0, 0); this.eixo.normalize(); this.giro = 0; this.o.visible = true; this.no = null; this.guiada = null; this.bateu = false; if (this.fita) this.fita.comecar(this.cor, 1.25); }
  // crava com a ponta para a frente. no: { matriz(M4) } de um osso, ou null para ficar parada no mundo
  cravar(dir, no, fundo = 0.30) { this.estado = 'cravada'; this.t = 0; if (this.fita && !this.fita.livre) this.fita.soltar(); this.v.copy(dir); if (no) { this.a.set(-dir.z, 0, dir.x); this.v.addScaledVector(this.a, this.i ? 0.55 : -0.55); this.v.y -= 0.50; } else this.v.y -= 0.18; this.v.normalize(); this.o.quaternion.setFromUnitVectors(CIMA, this.v); this.o.position.copy(this.pos).addScaledVector(this.v, -(0.98 * this.esc - fundo)); this.no = no; if (no) { no.matriz(M1).invert(); M2.compose(this.o.position, this.o.quaternion, UM3); M1.multiply(M2); M1.decompose(this.rel, this.relQ, this.a); } }
  chamar() { if (this.estado === 'mao' || this.estado === 'volta') return false; if (this.estado === 'cravada') this.pos.set(0, MEIO * this.esc, 0).applyQuaternion(this.o.quaternion).add(this.o.position); this.estado = 'volta'; this.t = 0; this.de.copy(this.pos); this.no = null; this.lado = (this.i ? 1 : -1) * sorteia(0.35, 0.8); this.D = 0; this.q0.copy(this.o.quaternion); this.giro = 0; this.bateu = false; if (this.fita) this.fita.comecar(this.cor, 1.25); return true; }
  guardar() { this.estado = 'mao'; this.o.visible = false; this.carga = 0; this.apertou = false; this.vPico = 0; this.no = null; if (this.fita && !this.fita.livre && !this.fita.solto) this.fita.soltar(); }
  // devolve 'pegou' no quadro em que chega à mão
  mover(dt, mao, esc) {
    if (this.fita) this.fita.atualizar(dt); if (this.estado === 'mao') return null; this.t += dt; let r = null; const o = this.o; o.scale.setScalar(esc);
    if (this.estado === 'cravada') { if (this.no) { this.no.matriz(M1); M2.compose(this.rel, this.relQ, UM3); M1.multiply(M2).decompose(o.position, o.quaternion, this.a); } return null; }
    if (this.estado === 'voa') { if (this.guiada) { const d = this.v.subVectors(this.guiada, this.pos), l = d.length() || 1, s = this.vel.length(); this.vel.lerp(d.multiplyScalar(s / l), Math.min(1, dt * 10)).setLength(s); } else this.vel.y -= 5.5 * dt; this.pos.addScaledVector(this.vel, dt); this.giro += 24 * dt; }
    else { const D = this.D || (this.D = Math.max(0.6, this.de.distanceTo(mao))), T = 0.20 + D * 0.055, k = Math.min(1, this.t / T), q = k * k * (1.6 - 0.6 * k), h = Math.sin(Math.PI * q); this.v.subVectors(mao, this.de); this.a.set(-this.v.z, 0, this.v.x).normalize(); this.pos.lerpVectors(this.de, mao, q).addScaledVector(this.a, h * this.lado * Math.min(1.4, D * 0.35)); this.pos.y += h * 0.25; this.giro -= 27 * dt; if (k >= 1) r = 'pegou'; }
    o.quaternion.setFromAxisAngle(this.eixo, -this.giro).multiply(this.q0); this.up.set(0, 1, 0).applyQuaternion(o.quaternion); o.position.copy(this.pos).addScaledVector(this.up, -MEIO * esc);
    if (this.fita && !this.fita.livre && !this.fita.solto) { this.a.copy(this.pos).addScaledVector(this.up, 0.05 * esc); this.b.copy(this.pos).addScaledVector(this.up, 0.55 * esc); this.fita.v = 1; this.fita.por(this.a, this.b); } return r;
  }
}
const MEIO = 0.43, M1 = new THREE.Matrix4(), M2 = new THREE.Matrix4(), UM3 = new V3(1, 1, 1);
const CIMA = new V3(0, 1, 0);

/* ---------- raios: fitas quebradas que se refazem a cada instante, todas numa malha só ---------- */
export class Raios {
  constructor(cena, n = 9, seg = 12) {
    this.n = n; this.s = seg; const V = n * (seg + 1) * 2, g = new THREE.BufferGeometry(), ix = []; this.p = new Float32Array(V * 3); this.c = new Float32Array(V * 4); const uv = new Float32Array(V); for (let i = 0; i < V; i++) uv[i] = i % 2 ? 1 : -1; for (let k = 0; k < n; k++) for (let i = 0; i < seg; i++) { const a = (k * (seg + 1) + i) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('cor', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('l', new THREE.BufferAttribute(uv, 1)); g.setIndex(ix);
    this.o = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...mistura, vertexShader: 'attribute vec4 cor; attribute float l; varying vec4 c; varying float v; void main() { c = cor; v = l; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec4 c; varying float v; void main() { float y = abs(v), n = smoothstep(0.24, 0.05, y), h = pow(1.0 - y, 2.2); vec3 k = c.rgb * h * 0.85 + mix(c.rgb, vec3(1.0), 0.8) * n; gl_FragColor = vec4(k, clamp(n * 0.8 + h * 0.3, 0.0, 1.0)) * c.a;${SAIDA} }` })); this.o.frustumCulled = false; this.o.visible = false; this.o.renderOrder = 7; cena.add(this.o);
    this.l = Array.from({ length: n }, () => ({ a: new V3(), b: new V3(), t: 9, dur: 0, larg: 0.05, treme: 0.2, ref: 0, cor: new THREE.Color(), segue: null })); this.i = 0; this.u = new V3(); this.w = new V3(); this.x = new V3(); this.y = new V3(); this.olho = new V3(); this.d = new V3(); this.ant = new V3();
  }
  soltar(a, b, { cor = 0x9fd8ff, dur = 0.22, larg = 0.05, treme = 0.16, segue = null } = {}) { const r = this.l[this.i]; this.i = (this.i + 1) % this.n; r.a.copy(a); r.b.copy(b); r.t = 0; r.dur = dur; r.larg = larg; r.treme = treme; r.ref = 0; r.cor.set(cor); r.segue = segue; }
  // faíscas elétricas que correm rente à água, a partir de um ponto
  noChao(x, z, n, raio, cor, dur = 0.35) { for (let i = 0; i < n; i++) { const a = sorteia(0, TAU), r = raio * sorteia(0.55, 1); this.x.set(x, 0.05, z); this.y.set(x + Math.sin(a) * r, 0.04, z + Math.cos(a) * r); this.soltar(this.x, this.y, { cor, dur: dur * sorteia(0.6, 1.1), larg: 0.035, treme: 0.22 }); } }
  atualizar(dt, olho) {
    let vivo = false; const p = this.p, c = this.c, S = this.s;
    for (let k = 0; k < this.n; k++) {
      const r = this.l[k], o0 = k * (S + 1) * 2; if (r.t >= r.dur) { if (r.dur > 0) { for (let i = 0; i <= S; i++) { c[(o0 + i * 2) * 4 + 3] = 0; c[(o0 + i * 2 + 1) * 4 + 3] = 0; } r.dur = 0; vivo = true; } continue; } vivo = true; r.t += dt; r.ref -= dt; const f = 1 - r.t / r.dur; if (r.segue) r.segue(r); const al = Math.max(0, Math.min(1, f * 2.2)) * (0.65 + 0.35 * Math.random());
      if (r.ref <= 0) {
        r.ref = 0.035; this.u.subVectors(r.b, r.a); const L = this.u.length() || 1; let jx = 0, jy = 0, jz = 0;
        for (let i = 0; i <= S; i++) {
          const q = i / S, e = Math.sin(Math.PI * q), m = r.treme * L * 0.5; jx = jx * 0.45 + sorteia(-m, m); jy = jy * 0.45 + sorteia(-m, m); jz = jz * 0.45 + sorteia(-m, m); this.w.set(r.a.x + this.u.x * q + jx * e, r.a.y + this.u.y * q + jy * e, r.a.z + this.u.z * q + jz * e); if (this.w.y < 0.03) this.w.y = 0.03;
          this.x.subVectors(olho, this.w); if (i) this.d.subVectors(this.w, this.ant); else this.d.copy(this.u); this.ant.copy(this.w); this.y.crossVectors(this.d, this.x).normalize().multiplyScalar(r.larg * (0.45 + 0.55 * e) * Math.max(0.5, Math.min(2.2, this.x.length() / 2.2))); const o = (o0 + i * 2) * 3; p[o] = this.w.x - this.y.x; p[o + 1] = this.w.y - this.y.y; p[o + 2] = this.w.z - this.y.z; p[o + 3] = this.w.x + this.y.x; p[o + 4] = this.w.y + this.y.y; p[o + 5] = this.w.z + this.y.z;
        }
        this.o.geometry.attributes.position.needsUpdate = true;
      }
      for (let i = 0; i <= S; i++) for (let j = 0; j < 2; j++) { const o = (o0 + i * 2 + j) * 4; c[o] = r.cor.r; c[o + 1] = r.cor.g; c[o + 2] = r.cor.b; c[o + 3] = al; }
    }
    this.o.visible = vivo; if (vivo) this.o.geometry.attributes.cor.needsUpdate = true;
  }
}

/* ---------- chão: rachadura acesa e poça que avisa antes de explodir ---------- */
const VCHAO = 'varying vec2 p; void main() { p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
export class Chao {
  constructor(cena, tex) {
    const disco = new THREE.CircleGeometry(1, 40); disco.rotateX(-Math.PI / 2); this.tex = tex;
    this.r = [0, 1].map(() => { const m = new THREE.ShaderMaterial({ ...mistura, uniforms: { uTex: { value: tex }, uCor: { value: new THREE.Color() }, uK: { value: 1 }, uS: { value: 0 } }, vertexShader: VCHAO, fragmentShader: `varying vec2 p; uniform vec3 uCor; uniform float uK, uS; void main() { float r = length(p); if (r > 1.0) discard; float a = atan(p.y, p.x), c = 0.0, h = 0.0;
      for (int i = 0; i < 9; i++) { float f = float(i), k = fract(sin(f * 12.9898 + uS * 78.0) * 437.5), ai = (f + k * 0.7) / 9.0 * 6.2832, fim = 0.45 + 0.55 * fract(k * 7.3), w = sin(r * (9.0 + k * 9.0) + f * 3.0) * 0.10 + sin(r * (27.0 + k * 14.0) + f) * 0.045; float d = a - ai - w; d = abs(mod(d + 3.14159, 6.2832) - 3.14159) * r; float b = a - ai - w - (k > 0.5 ? 1.0 : -1.0) * max(0.0, r - 0.30 - 0.2 * k) * 0.75; b = abs(mod(b + 3.14159, 6.2832) - 3.14159) * r; float g = 0.017 * (1.0 - r / fim) + 0.002, v = step(r, fim); c = max(c, smoothstep(g, g * 0.35, d) * v); c = max(c, smoothstep(g * 0.7, g * 0.2, b) * v * step(0.30 + 0.2 * k, r) * 0.85); h += exp(-min(d, b) * 26.0) * v * 0.14; }
      float cresce = smoothstep(r - 0.12, r + 0.02, min(1.2, uK * 9.0)), q = pow(1.0 - uK, 1.3); c = max(c, smoothstep(0.10, 0.03, r)); vec3 k = (mix(uCor, vec3(1.0, 0.93, 0.82), q * q * 0.75) * c * 1.3 + uCor * (h * (1.0 - r) + exp(-r * 5.0) * 0.35)) * q * cresce; gl_FragColor = vec4(k, clamp(c * 0.8 + h * 0.2, 0.0, 1.0) * q * cresce);${SAIDA} }` }), o = new THREE.Mesh(disco, m); o.visible = false; o.frustumCulled = false; o.renderOrder = 3; o.position.y = 0.035; cena.add(o); return { o, u: m.uniforms, t: 0, dur: 1 }; }); this.ir = 0;
    const cil = new THREE.CylinderGeometry(0.72, 1, 1, 20, 6, true); cil.translate(0, 0.5, 0);
    this.p = Array.from({ length: 5 }, () => {
      const m = new THREE.ShaderMaterial({ ...mistura, uniforms: { uTex: { value: tex }, uCor: { value: new THREE.Color() }, uK: { value: 0 }, uB: { value: 0 }, uT: { value: 0 } }, vertexShader: VCHAO, fragmentShader: `varying vec2 p; uniform sampler2D uTex; uniform vec3 uCor; uniform float uK, uB, uT; void main() { float r = length(p); if (r > 1.0) discard; float a = atan(p.y, p.x), n = texture2D(uTex, vec2(a * 0.32 + r * 0.6 - uT * 0.25, r * 0.5 - uT * 0.45)).r; float borda = smoothstep(0.045, 0.012, abs(r - 0.95)), enche = smoothstep(uK + 0.02, uK - 0.03, r), frente = smoothstep(0.05, 0.0, abs(r - uK * 0.95)); float esp = smoothstep(0.45, 0.8, n + 0.12 * sin(a * 3.0 - r * 9.0 + uT * 7.0)); float v = borda * 0.95 + frente * 0.9 + enche * (0.16 + 0.55 * esp) + exp(-abs(r - 0.95) * 14.0) * 0.35; vec3 c = mix(uCor, vec3(1.0), borda * 0.35 + frente * 0.4 + uB * 0.6) * v * (1.0 + uB); float al = smoothstep(0.0, 0.10, uK); gl_FragColor = vec4(c * al, clamp(v * 0.55, 0.0, 0.9) * al) * (1.0 - smoothstep(0.35, 1.0, uB));${SAIDA} }` });
      const f = new THREE.ShaderMaterial({ ...mistura, uniforms: { uTex: { value: tex }, uCor: m.uniforms.uCor, uK: { value: 1 }, uT: m.uniforms.uT, uM: { value: 0 }, uD: { value: 1 } }, vertexShader: 'varying vec2 v; void main() { v = uv; vec3 q = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0); }', fragmentShader: `varying vec2 v; uniform sampler2D uTex; uniform vec3 uCor; uniform float uK, uT, uM, uD; void main() { if (uM > 0.0) { float y = v.y * 2.7, al = 0.30 + 0.75 * uM, g = smoothstep(al, 0.0, y), e = texture2D(uTex, vec2(v.x * 3.0, y * 0.35 - uT * 0.8)).r, ln = smoothstep(0.02, 0.0, abs(y - al * (0.75 + 0.25 * sin(uT * 6.0)))) ; float f = g * g * (0.20 + 0.55 * smoothstep(0.40, 0.75, e)) * smoothstep(0.0, 0.12, uM) + ln * 0.35; gl_FragColor = vec4(mix(uCor, vec3(1.0), 0.25 * g) * f, f * 0.35); return; } float n = texture2D(uTex, vec2(v.x * 2.0, v.y * 0.55 - uT * 1.7)).r, m = texture2D(uTex, vec2(v.x * 4.0 + 0.3, v.y * 1.1 - uT * 2.6)).g, q = 1.0 - uK; float alt = v.y / max(0.05, smoothstep(0.0, 0.22, uK)); float f = smoothstep(0.12, 0.62, (n * 0.7 + m * 0.5) * 1.15 - alt * 0.75 + q * 0.35) * smoothstep(1.02, 0.75, alt) * smoothstep(0.0, 0.35, q); vec3 c = mix(uCor * 0.9, mix(uCor, vec3(1.0, 0.86, 0.55), 0.75), smoothstep(0.70, 1.05, f - alt * 0.30)) * f; gl_FragColor = vec4(c, f * 0.55) * uD;${SAIDA} }` });
      const o = new THREE.Mesh(disco, m), c = new THREE.Mesh(cil, f); o.visible = c.visible = false; o.frustumCulled = c.frustumCulled = false; o.renderOrder = 3; c.renderOrder = 6; o.position.y = 0.045; cena.add(o, c); return { o, c, u: m.uniforms, f: f.uniforms, x: 0, z: 0, t: 0, dur: 1, raio: 0.6, viva: false, feita: false };
    });
  }
  rachar(x, z, raio, cor, dur = 2.2) { const r = this.r[this.ir]; this.ir = (this.ir + 1) % 2; r.t = 0; r.dur = dur; r.o.position.x = x; r.o.position.z = z; r.o.scale.set(raio, 1, raio); r.u.uCor.value.set(cor); r.u.uS.value = Math.random(); r.u.uK.value = 0; r.o.visible = true; }
  poca(x, z, raio, dur, cor) { const p = this.p.find((q) => !q.viva); if (!p) return null; p.viva = true; p.feita = false; p.x = x; p.z = z; p.raio = raio; p.t = 0; p.dur = dur; p.o.position.x = p.c.position.x = x; p.o.position.z = p.c.position.z = z; p.o.scale.set(raio, 1, raio); p.c.scale.set(raio * 0.92, 2.7, raio * 0.92); p.u.uCor.value.set(cor); p.u.uK.value = p.u.uB.value = 0; p.o.visible = true; p.c.visible = true; p.f.uM.value = 0.01; return p; }
  limpar() { for (const p of this.p) { p.viva = false; p.o.visible = p.c.visible = false; } for (const r of this.r) r.o.visible = false; }
  // aoExplodir(p): chamado uma vez, no instante em que a poça estoura
  atualizar(dt, aoExplodir, olho) {
    for (const p of this.p) if (p.viva && olho) p.f.uD.value = Math.hypot(olho.x - p.x, olho.z - p.z) < p.raio + 0.15 ? 0.2 : 1;
    for (const r of this.r) if (r.o.visible) { r.t += dt; const k = r.t / r.dur; if (k >= 1) r.o.visible = false; else r.u.uK.value = k; }
    for (const p of this.p) { if (!p.viva) continue; p.t += dt; p.u.uT.value += dt; const k = p.t / p.dur; if (k < 1) { p.u.uK.value = Math.max(0.02, k); p.f.uM.value = Math.max(0.01, k); } else { if (!p.feita) { p.feita = true; p.f.uM.value = 0; p.u.uK.value = 1; aoExplodir(p); } const q = (p.t - p.dur) / 0.62; p.u.uB.value = Math.min(1, q * 1.6); p.f.uK.value = Math.min(1, q); if (q >= 1) { p.viva = false; p.o.visible = p.c.visible = false; } } }
  }
}

/* ---------- anel no peito do chefe: azul duplo = interrompa ---------- */
export class Anel {
  constructor(cena) { this.m = new THREE.ShaderMaterial({ ...mistura, depthTest: false, uniforms: { uCor: { value: new THREE.Color(0x4aa8ff) }, uK: { value: 0 }, uA: { value: 0 }, uT: { value: 0 }, uP: { value: 0 }, uForma: { value: 0 } }, vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec2 p; uniform vec3 uCor; uniform float uK, uA, uT, uP, uForma; void main() { float r = length(p); if (r > 1.0) discard; float a = atan(p.y, p.x), n = 0.0, h = 0.0;
      if (uForma < 0.5) { float R = mix(0.94, 0.40, uK), p2 = 0.5 + 0.5 * sin(uT * (9.0 + 14.0 * uK)); n = smoothstep(0.020, 0.006, abs(r - R)) + smoothstep(0.014, 0.004, abs(r - R + 0.075)) * 0.8; h = exp(-abs(r - R + 0.03) * 16.0) * 0.5; n += smoothstep(0.012, 0.004, abs(r - 0.36)) * (0.35 + 0.5 * p2); h += smoothstep(0.36, 0.0, r) * (0.10 + 0.35 * uK * p2); float d = abs(fract(a / 6.28318 * 4.0 + uT * 0.12) - 0.5); n += smoothstep(0.045, 0.02, d * r) * smoothstep(0.05, 0.02, abs(r - R - 0.05)) * 0.8; }
      else { float q = fract(a / 6.28318 + 0.75); float g = smoothstep(0.030, 0.014, abs(r - 0.72)); n = g * (q < uP ? 1.0 : 0.16); h = exp(-abs(r - 0.72) * 13.0) * (q < uP ? 0.55 : 0.10); float s = abs(abs(p.x) - 0.10 - 0.06 * fract(uT * 1.6)); float y = abs(p.y + abs(p.x) * 0.0); n += 0.0 * s * y; }
      vec3 c = mix(uCor, vec3(1.0), uForma < 0.5 ? 0.16 : 0.45) * n * 1.15 + uCor * h * 0.9; gl_FragColor = vec4(c, clamp(n * 0.95 + h * 0.75, 0.0, 1.0)) * uA;${SAIDA} }` }); this.o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m); this.o.visible = false; this.o.frustumCulled = false; this.o.renderOrder = 10; cena.add(this.o); this.alvo = 0; this.a = 0; }
  mostrar(cor, forma = 0) { this.m.uniforms.uCor.value.set(cor); this.m.uniforms.uForma.value = forma; this.m.uniforms.uK.value = 0; this.m.uniforms.uP.value = 0; this.alvo = 1; }
  esconder() { this.alvo = 0; }
  por(p, olho, tam, k) { this.o.position.copy(p); this.o.lookAt(olho); this.o.scale.setScalar(tam); this.m.uniforms.uK.value = k; this.m.uniforms.uP.value = k; }
  atualizar(dt) { this.a += lim(this.alvo - this.a, -dt * 7, dt * 9); this.o.visible = this.a > 0.01; this.m.uniforms.uA.value = this.a; this.m.uniforms.uT.value += dt; }
}

/* ---------- névoa: duas cascas em volta de quem joga. Fechada, esconde tudo a mais de três passos ---------- */
export class Nevoa {
  constructor(cena, tex) {
    const g = new THREE.SphereGeometry(1, 28, 14, 0, TAU, 0, Math.PI * 0.62), mk = (forca, esc, ordem) => { const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false, side: THREE.BackSide, uniforms: { uTex: { value: tex }, uCor: { value: new THREE.Color(0x0c2b2a) }, uK: { value: 0 }, uT: { value: 0 }, uF: { value: forca }, uClarao: { value: 0 }, uDir: { value: new V3(0, 0, 1) }, uE: { value: esc } }, vertexShader: 'varying vec3 d; void main() { d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec3 d; uniform sampler2D uTex; uniform vec3 uCor, uDir; uniform float uK, uT, uF, uClarao, uE; void main() { vec3 q = normalize(d); vec2 w = vec2(atan(q.x, q.z) * 0.15915 * 2.0, q.y * 0.55) * uE; float n = textureLod(uTex, w * 0.5 + vec2(uT * 0.016, -uT * 0.010), 2.5).r, m = textureLod(uTex, vec2(w.x * 0.5, w.y * 0.35) + vec2(-uT * 0.009, uT * 0.006), 4.0).g, f = smoothstep(0.25, 0.85, n * 0.5 + m * 0.6); float l = pow(max(0.0, dot(normalize(vec3(q.x, 0.0, q.z)), uDir)), 7.0) * uClarao; float hz = exp(-abs(q.y - 0.02) * 3.2); vec3 c = uCor * (0.22 + 0.95 * f * (0.35 + hz)) + vec3(0.55, 1.0, 0.90) * l * (0.20 + 0.85 * f); float a = uF * smoothstep(0.0, 1.0, uK * 1.6 - (1.0 - f) * 0.6); a *= 1.0 - 0.50 * min(1.0, l); gl_FragColor = vec4(c, clamp(a, 0.0, 1.0));${SAIDA} }` }), o = new THREE.Mesh(g, m); o.visible = false; o.frustumCulled = false; o.renderOrder = ordem; cena.add(o); return { o, u: m.uniforms }; };
    this.l = [mk(1.0, 1.0, 4), mk(0.42, 1.7, 4.1)]; this.k = 0; this.alvo = 0; this.clarao = 0; this.vel = 1;
  }
  fechar(v, vel = 1) { this.alvo = v; this.vel = vel; }
  iluminar(dx, dz, f = 1) { this.clarao = f; for (const c of this.l) c.u.uDir.value.set(dx, 0, dz).normalize(); }
  atualizar(dt, pos) { this.k += lim(this.alvo - this.k, -dt * this.vel, dt * this.vel); this.clarao = Math.max(0, this.clarao - dt * 3.2); const v = this.k > 0.003; this.l.forEach((c, i) => { c.o.visible = v; if (!v) return; const r = i ? 1.75 : 2.75; c.o.position.set(pos.x, 0.15, pos.z); c.o.scale.set(r, r * 1.15, r); c.u.uK.value = this.k; c.u.uT.value += dt; c.u.uClarao.value = this.clarao; }); }
}

/* ---------- raios de luz que saem do peito na finalização ---------- */
export class Luzeiro {
  constructor(cena) { this.m = new THREE.ShaderMaterial({ ...mistura, depthTest: false, uniforms: { uK: { value: 0 }, uT: { value: 0 }, uC1: { value: new THREE.Color(0x59e6ff) }, uC2: { value: new THREE.Color(0xffd23f) }, uM: { value: new THREE.Vector2(0, 0) } }, vertexShader: 'varying vec2 p; void main() { p = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 p; uniform float uK, uT; uniform vec3 uC1, uC2; uniform vec2 uM; void main() { float r = length(p); if (r > 1.0) discard; float a = atan(p.y, p.x), f = pow(abs(sin(a * 3.0 + uT * 0.5)), 14.0) + 0.8 * pow(abs(sin(a * 5.0 - uT * 0.8 + 1.0)), 22.0) + 0.5 * pow(abs(sin(a * 8.0 + uT * 1.1)), 30.0); float b = smoothstep(1.0, 0.2, r); vec3 cor = mix(uC1, uC2, smoothstep(-0.35, 0.35, -p.x)); float c = f * b * exp(-r * 2.2) * 1.1 * uK + exp(-r * 9.0) * (0.5 + uK); vec3 k = cor * c + vec3(1.0) * exp(-r * 20.0) * (0.3 + uK);
      for (int i = 0; i < 2; i++) { float s = i == 0 ? 1.0 : -1.0, ja = i == 0 ? uM.x : uM.y; vec2 q = p - vec2(s * 0.16, 0.0); float d = length(q), an = smoothstep(0.016, 0.004, abs(d - 0.115 - 0.02 * sin(uT * 6.0))) + smoothstep(0.02, 0.0, d); k += (i == 0 ? uC1 : uC2) * an * (1.0 - ja) * 1.4; } gl_FragColor = vec4(k, clamp(max(k.r, max(k.g, k.b)) * 0.45, 0.0, 1.0));${SAIDA} }` }); this.o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.m); this.o.visible = false; this.o.frustumCulled = false; this.o.renderOrder = 10; cena.add(this.o); }
  por(p, olho, tam, k, dt, a, b) { this.o.visible = true; this.o.position.copy(p); this.o.lookAt(olho); this.o.scale.setScalar(tam); const u = this.m.uniforms; u.uK.value = k; u.uT.value += dt; u.uM.value.set(a ? 1 : 0, b ? 1 : 0); }
  esconder() { this.o.visible = false; }
}

/* ---------- bainha de fogo ou de gelo em volta da lâmina: duas folhas cruzadas que ficam para trás no balanço ---------- */
export class Chama {
  constructor(pai, tex, gelo) {
    if (!Chama.g) { const p = [], u = [], ix = [], N = 7; for (const e of [0, 1]) for (let i = 0; i <= N; i++) for (const s of [-1, 1]) { const y = 0.09 + (i / N) * 0.98, w = 0.105; p.push(e ? 0 : s * w, y, e ? s * w : 0); u.push(s, i / N); if (i < N && s < 0) { const a = (e * (N + 1) + i) * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } } const g = (Chama.g = new THREE.BufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); }
    this.m = new THREE.ShaderMaterial({ ...mistura, uniforms: { uTex: { value: tex }, uT: { value: Math.random() * 9 }, uA: { value: 0 }, uG: { value: gelo ? 1 : 0 }, uV: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 v; uniform vec2 uV; void main() { v = uv; vec3 q = position; float k = uv.y * uv.y; q.x -= uV.x * k * (0.4 + 0.6 * abs(uv.x)); q.z -= uV.y * k * (0.4 + 0.6 * abs(uv.x)); gl_Position = projectionMatrix * modelViewMatrix * vec4(q, 1.0); }',
      fragmentShader: `varying vec2 v; uniform sampler2D uTex; uniform float uT, uA, uG; void main() { float x = abs(v.x), a = texture2D(uTex, vec2(v.x * 0.16 + 0.3, v.y * 0.55 - uT * 0.75)).r, b = texture2D(uTex, vec2(v.x * 0.34, v.y * 1.25 - uT * 1.45)).g, larg = mix(0.62, 0.24, v.y) * (0.65 + 0.35 * uA), n = a * 0.65 + b * 0.5; float f = smoothstep(0.34, 0.95, n + (larg - x) * 1.35 - 0.18) * smoothstep(0.0, 0.10, v.y) * smoothstep(1.0, 0.72, v.y + (b - 0.5) * 0.3) * smoothstep(1.0, 0.75, x); vec3 q = uG > 0.5 ? mix(vec3(0.05, 0.42, 0.95), mix(vec3(0.25, 0.80, 1.0), vec3(0.92, 1.0, 1.0), smoothstep(0.6, 1.0, f)), smoothstep(0.2, 0.7, f)) : mix(vec3(0.80, 0.09, 0.01), mix(vec3(1.0, 0.46, 0.07), vec3(1.0, 0.90, 0.55), smoothstep(0.65, 1.0, f)), smoothstep(0.2, 0.7, f)); gl_FragColor = vec4(q * f, f * 0.40) * uA;${SAIDA} }` });
    this.o = new THREE.Mesh(Chama.g, this.m); this.o.frustumCulled = false; this.o.renderOrder = 6; this.o.visible = false; pai.add(this.o); this.q = new THREE.Quaternion(); this.v = new V3();
  }
  // vel: velocidade da ponta no mundo
  atualizar(dt, a, vel, quat) { const u = this.m.uniforms; u.uA.value += (a - u.uA.value) * Math.min(1, dt * 9); this.o.visible = u.uA.value > 0.02; if (!this.o.visible) return; u.uT.value += dt; if (vel) { this.v.copy(vel).applyQuaternion(this.q.copy(quat).invert()); const k = Math.min(1, dt * 14); u.uV.value.x += (lim(this.v.x * 0.030, -0.26, 0.26) - u.uV.value.x) * k; u.uV.value.y += (lim(this.v.z * 0.030, -0.26, 0.26) - u.uV.value.y) * k; } }
}
