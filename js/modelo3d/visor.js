/*
 * Sistema de controle de obra — Av. Senador Teotônio Vilela
 * Copyright © 2026 Leonardo Maciel. Todos os direitos reservados.
 *
 * Software proprietário. O código estar visível não autoriza uso, cópia
 * nem obra derivada — ver LICENSE, na raiz do repositório.
 */
/* ============================================================
   VISOR DO MODELO 3D (modelo3d.html)
   ------------------------------------------------------------
   É o visualizador da página do modelo (pipeline "modelo 3D viário":
   montagem, conferência e publicação), trazido para dentro do app. O que
   mudou em relação à página publicada, e por quê:

   · DADOS DE modelo3d/<obra>/ — o índice deixou de vir embutido no HTML e
     os trechos vêm compactados (.bin, ver desempacotar() e
     ferramentas/modelo3d-importar.py): 2,4 MB no lugar de 15 MB de JSON.
   · SEM CDN — three.js e os complementos vêm de vendor/three/,
     como todo o resto do app (o canteiro abre sem sinal).
   · DESENHA SÓ QUANDO ALGO MUDA — a página original pintava 60 quadros por
     segundo parada; no celular isso é bateria e calor à toa. Agora a cena
     só é redesenhada quando a câmera anda, um trecho chega, uma camada
     muda… (invalidar()). A água só ondula no modo Alta e com o córrego
     à vista.
   · PONTE COM O APP — a camada "Serviços lançados (RDO)": o app manda as
     estacas com serviço e a cor de cada uma, o visor deita uma faixa sobre
     a pista de cada estaca e devolve ao app a estaca que foi tocada. Estaca
     com foto ganha um pino de câmera (camada "Fotos do RDO"), e o app manda
     as miniaturas prontas da estaca aberta. Na linha do tempo do app as
     faixas chegam a cada quadro: a geometria de cada uma fica guardada
     (_geoFx) e só é refeita quando um trecho novo do modelo chega.
   · Saíram as exportações (DXF, SketchUp, OBJ, GLB, LandXML) e os ganchos
     de exportação do pipeline: são para o escritório, e ficam na página do
     modelo.
   ============================================================ */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
// os módulos do visor levam a mesma ?v= dele (e estão na lista do botão Offline, em tela.js)
const VER = new URL(import.meta.url).search;
const peca = n => import(new URL('./' + n + '.js' + VER, import.meta.url).href);
const [{ lerModulos, criarModulos }, CHAO, VERDE, VIDA, MOBI, LUZ, CID, CASAS, CORTE, ABERTURA] = await Promise.all(['modulos', 'chao', 'verde', 'vida', 'mobiliario', 'luz', 'cidade', 'casas', 'corte', 'abertura'].map(peca));
LUZ.preparar(THREE);   // névoa, curva de cor e beira da sombra: antes do primeiro material

const $ = id => document.getElementById(id);
// ---------- de onde vem o modelo: modelo3d/<obra>/ (o id só leva letra, número e traço)
const PARAMS = new URLSearchParams(location.search);
const OBRA_ID = (PARAMS.get('obra') || 'teotonio').replace(/[^a-z0-9-]/gi, '') || 'teotonio';
const BASE = 'modelo3d/' + OBRA_ID + '/';
const VIDA_PACOTE = VIDA.buscarVida(BASE + 'cel/', gunzip);   // malhas dos carros e das pessoas: começam a baixar junto com o índice
const PAI = window.parent !== window ? window.parent : null;   // o app, quando o visor está dentro dele
const EMBED = !!PAI || PARAMS.get('embed') === '1';
function falhou(txt) {
  const l = $('loading'); if (l) l.remove();
  $('erroTxt').textContent = txt; $('erro').hidden = false;
}

/* ---------- PACOTE .bin ("M3DP" 1) — o par de ferramentas/modelo3d-importar.py
   gzip( 'M3DP' | versão u32 | tamanho do cabeçalho u32 | cabeçalho JSON | alinha 8 | dados )
   O cabeçalho é o objeto do trecho com cada vetor trocado por {"@": k}; arrays[k]
   diz onde ele está e como foi gravado (q = milímetro em diferença por componente,
   d = índice em diferença, f = float32, r = bytes), sempre em zigue-zague e com os
   bytes embaralhados por plano. Mudou lá, mude aqui.
   A versão 2 grava a malha pela vizinhança dos triângulos: ferramentas/modelo3d-malhas.py. */
async function gunzip(buf) {
  if (typeof DecompressionStream === 'function') {
    const s = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(s).arrayBuffer();
  }
  // navegador antigo (iPhone antes do iOS 16.4): o fflate do vendor, só neste caso
  const { gunzipSync } = await import('three/addons/libs/fflate.module.js');
  const u = gunzipSync(new Uint8Array(buf)); return u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
}
function desempacotar(ab) {
  const u8 = new Uint8Array(ab), dv = new DataView(ab);
  if (String.fromCharCode(u8[0], u8[1], u8[2], u8[3]) !== 'M3DP') throw new Error('arquivo do modelo inválido');
  if (dv.getUint32(4, true) > 2) throw new Error('versão do pacote desconhecida: ' + dv.getUint32(4, true));
  const hl = dv.getUint32(8, true);
  const H = JSON.parse(new TextDecoder().decode(u8.subarray(12, 12 + hl)));
  const base = (12 + hl + 7) & ~7;
  const vet = H.arrays.map(a => {
    if (!a) return null;   // vértices e triângulos da versão 2: logo abaixo
    const n = a.n, w = a.w, src = u8.subarray(base + a.o, base + a.o + n * w);
    if (a.e === 'r') return src.slice();
    let z;   // desembaralha: o byte k do valor i está em src[k * n + i]
    if (w === 1) z = src;
    else { const b = new Uint8Array(n * w); for (let k = 0; k < w; k++) { const o = k * n; for (let i = 0; i < n; i++) b[i * w + k] = src[o + i]; } z = w === 2 ? new Uint16Array(b.buffer) : new Uint32Array(b.buffer); }
    if (a.e === 'f') return new Float32Array(z.buffer, z.byteOffset, n);
    if (a.e === 'd') { const out = new Uint32Array(n); let acc = 0; for (let i = 0; i < n; i++) { const v = z[i]; acc += (v >>> 1) ^ -(v & 1); out[i] = acc; } return out; }
    const c = a.c || 1, acc = new Float64Array(c), out = new Float32Array(n);
    for (let i = 0; i < n; i++) { const v = z[i], k = i % c; acc[k] += (v >>> 1) ^ -(v & 1); out[i] = acc[k] / 1000; }
    return out;
  });
  if (H.malhas) {   // versão 2 (ferramentas/modelo3d-malhas.py): de triângulo em triângulo vizinho, o vértice novo previsto pelo paralelogramo
    const F = {}; for (const k in H.fluxos) { const [o, n, w] = H.fluxos[k], z = new Uint32Array(n); for (let b = 0; b < w; b++) { const s = base + o + b * n; for (let i = 0; i < n; i++) z[i] |= u8[s + i] << 8 * b; } F[k] = z; }
    const { op, rf } = F, D = [F.x, F.y, F.z], T = [F.u, F.v], ult = [0, 0, 0], ultuv = [0, 0]; let io = 0, ir = 0, ix = 0, iu = 0;
    for (const [ip, ii, iv, nv, nt] of H.malhas) {
      const P = new Int32Array(nv * 3), U = iv < 0 ? null : new Int32Array(nv * 2), I = new Uint32Array(nt * 3), E = new Uint32Array(nt * 9); let n = 0, e = 0;
      const soma = (Q, c, R, j, z0, a, b, o) => { for (let k = 0; k < c; k++) { const r = R[k][j], q = a < 0 ? z0[k] : b < 0 ? Q[a * c + k] : Q[a * c + k] + Q[b * c + k] - Q[o * c + k]; Q[n * c + k] = z0[k] = q + ((r >>> 1) ^ -(r & 1)); } };
      const poe = (a, b, o) => { const r = rf[ir++]; if (r) return n - r; if (U) soma(U, 2, T, iu++, ultuv, a, b, o); soma(P, 3, D, ix++, ult, a, b, o); return n++; };
      const lado = (a, b, o) => { E[e++] = a; E[e++] = b; E[e++] = o; };
      for (let t = 0; t < nt; t++) {
        const k = op[io++]; let A, B, C;
        if (k) { const s = e - 3 * k; B = E[s]; A = E[s + 1]; C = poe(A, B, E[s + 2]); }
        else { A = poe(-1, -1, 0); B = poe(A, -1, 0); C = poe(B, -1, 0); }
        lado(C, A, B); lado(B, C, A); if (!k) lado(A, B, C);
        I[t * 3] = A; I[t * 3 + 1] = B; I[t * 3 + 2] = C;
      }
      const m = q => { const f = new Float32Array(q.length); for (let i = 0; i < f.length; i++) f[i] = q[i] / 1000; return f; };
      vet[ip] = m(P); vet[ii] = I; if (U) vet[iv] = m(U);
    }
  }
  const volta = o => Array.isArray(o) ? o.map(volta) : o && typeof o === 'object' ? ('@' in o && Object.keys(o).length === 1 ? vet[o['@']] : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, volta(v)]))) : o;
  return volta(H.root);
}
async function lerArquivo(rel) {   // .bin compactado ou .json do pipeline, tanto faz
  const r = await fetch(BASE + rel); if (!r.ok) throw new Error('HTTP ' + r.status + ' em ' + rel);
  if (!/\.bin$/.test(rel)) return r.json();
  return desempacotar(await gunzip(await r.arrayBuffer()));
}
let M;
try { const r = await fetch(BASE + 'index.json'); if (!r.ok) throw new Error('HTTP ' + r.status); M = await r.json(); }
catch (e) {
  falhou(navigator.onLine === false ? 'Sem sinal, e este aparelho ainda não guardou o modelo. Abra uma vez com internet (ou use "Guardar para abrir sem sinal" na tela do app).' : 'O índice do modelo não chegou (' + (e && e.message || e) + ').');
  throw e;
}
const TEX = (M.pacote && M.pacote.tex) || {};
const texUrl = f => { const k = f.replace(/\.(jpe?g|png|webp)$/i, ''); return BASE + (TEX[k] || 'tex/' + f); };
const fmt = (v, d = 3) => (+v || 0).toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const AZ = (M.origin.az || 0) * Math.PI / 180;
const Uv = [Math.sin(AZ), Math.cos(AZ)], Rv = [Math.cos(AZ), -Math.sin(AZ)];
const Z0 = M.origin.Z;
const V = (x, y, z) => new THREE.Vector3(x, z, -y);
const bearingRot = az => -az * Math.PI / 180; // rotation.y so that local -Z faces bearing
const ajRow = a => a && a.ajuste > 0 ? [['Posição', `recuada ${fmt(a.ajuste, 2)} m para o passeio (símbolo do projeto caía na pista)`]] : [];
const FEAT = M.feat || {}; const feat = k => Array.isArray(FEAT[k]) ? FEAT[k] : [];
const fin = Number.isFinite;
// ---------- quality: 'alta' (PC: texturas fotográficas, árvores detalhadas, oclusão de ambiente, nuvens) or 'leve' (celular / PC fraco)
const Q_KEY = 'tv3d_qualidade';
const Q_URL = new URLSearchParams(location.search).get('q');
let Q_PREF = null; try { Q_PREF = localStorage.getItem(Q_KEY); } catch { }
const WEAK = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.deviceMemory && navigator.deviceMemory < 4) || Math.min(screen.width, screen.height) < 600;
const Q_ALTA = Q_URL ? Q_URL === 'alta' : Q_PREF ? Q_PREF === 'alta' : !WEAK;

// ---------- base64 arrays ({b64, t: F|U|B})
function dec(o) {
  if (o == null) return null; if (Array.isArray(o) || ArrayBuffer.isView(o)) return o; if (typeof o.b64 !== 'string') return null;
  const bin = atob(o.b64), n = bin.length, u8 = new Uint8Array(n); for (let i = 0; i < n; i++) u8[i] = bin.charCodeAt(i);
  return o.t === 'F' ? new Float32Array(u8.buffer) : o.t === 'U' ? new Uint32Array(u8.buffer) : u8;
}

// ---------- stations
const estStr = m => { m = Math.round(m * 100) / 100; const n = Math.floor(m / 20 + 1e-9), r = m - n * 20; return `${n}+${r.toFixed(2).padStart(5, '0').replace('.', ',')}`; };
const parseEst = str => { const m = String(str).trim().replace(',', '.').match(/^(\d+)(?:\s*\+\s*([\d.]+))?$/); return m ? +m[1] * 20 + (m[2] ? +m[2] : 0) : null; };

// ---------- triangle grid (plan) for fast "top surface" and TIN lookups
function triGrid(P, I, three, cs = 2) {
  const nv = P.length / 3; if (nv < 3) return null;
  const X = new Float32Array(nv), Y = new Float32Array(nv), Z = new Float32Array(nv);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < nv; i++) { const x = P[3 * i], y = three ? -P[3 * i + 2] : P[3 * i + 1]; X[i] = x; Y[i] = y; Z[i] = three ? P[3 * i + 1] : P[3 * i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (!(x1 >= x0 && y1 >= y0)) return null;
  while (((x1 - x0) / cs + 1) * ((y1 - y0) / cs + 1) > 2e6) cs *= 1.5;
  const nx = Math.max(1, Math.ceil((x1 - x0) / cs)), ny = Math.max(1, Math.ceil((y1 - y0) / cs)), nc = nx * ny;
  const nt = (I ? I.length : nv) / 3 | 0; const start = new Uint32Array(nc + 1); const bb = new Int32Array(nt * 4); const ok = new Uint8Array(nt);
  const cx = x => Math.min(nx - 1, Math.max(0, Math.floor((x - x0) / cs))), cy = y => Math.min(ny - 1, Math.max(0, Math.floor((y - y0) / cs)));
  for (let t = 0; t < nt; t++) {
    const a = I ? I[3 * t] : 3 * t, b = I ? I[3 * t + 1] : 3 * t + 1, c = I ? I[3 * t + 2] : 3 * t + 2;
    const area = (X[b] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[b] - Y[a]); if (!(Math.abs(area) > 1e-9)) continue; ok[t] = 1;
    const i0 = cx(Math.min(X[a], X[b], X[c])), i1 = cx(Math.max(X[a], X[b], X[c])), j0 = cy(Math.min(Y[a], Y[b], Y[c])), j1 = cy(Math.max(Y[a], Y[b], Y[c]));
    bb[4 * t] = i0; bb[4 * t + 1] = i1; bb[4 * t + 2] = j0; bb[4 * t + 3] = j1;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) start[j * nx + i + 1]++;
  }
  for (let k = 0; k < nc; k++) start[k + 1] += start[k];
  const list = new Uint32Array(start[nc]); const fill = start.slice(0, nc);
  for (let t = 0; t < nt; t++) { if (!ok[t]) continue; for (let j = bb[4 * t + 2]; j <= bb[4 * t + 3]; j++) for (let i = bb[4 * t]; i <= bb[4 * t + 1]; i++) list[fill[j * nx + i]++] = t; }
  return { X, Y, Z, I, x0, y0, x1, y1, cs, nx, ny, start, list };
}
function gridZ(G, x, y) { // highest z among triangles containing (x, y); NaN if none
  if (!G || x < G.x0 || x > G.x1 || y < G.y0 || y > G.y1) return NaN;
  const i = Math.min(G.nx - 1, Math.floor((x - G.x0) / G.cs)), j = Math.min(G.ny - 1, Math.floor((y - G.y0) / G.cs)), c = j * G.nx + i;
  const { X, Y, Z, I, list } = G; let best = NaN;
  for (let k = G.start[c], e = G.start[c + 1]; k < e; k++) {
    const t = list[k], a = I ? I[3 * t] : 3 * t, b = I ? I[3 * t + 1] : 3 * t + 1, cc = I ? I[3 * t + 2] : 3 * t + 2;
    const xa = X[a], ya = Y[a], xb = X[b], yb = Y[b], xc = X[cc], yc = Y[cc];
    const d = (yb - yc) * (xa - xc) + (xc - xb) * (ya - yc);
    const l1 = ((yb - yc) * (x - xc) + (xc - xb) * (y - yc)) / d; if (l1 < -1e-6) continue;
    const l2 = ((yc - ya) * (x - xc) + (xa - xc) * (y - yc)) / d; if (l2 < -1e-6) continue;
    const l3 = 1 - l1 - l2; if (l3 < -1e-6) continue;
    const z = l1 * Z[a] + l2 * Z[b] + l3 * Z[cc]; if (!(z <= best)) best = z;
  }
  return best;
}

// ---------- alignments (sampled every dm from m0)
function mkAlign(key, a) {
  const xy = dec(a.xy); const n = a.n || xy.length / 2; const g = a.g ? dec(a.g) : null, tn = a.tn ? dec(a.tn) : null;
  const ms = new Float64Array(n); let L = 0; for (let i = 1; i < n; i++) L += Math.hypot(xy[2 * i] - xy[2 * i - 2], xy[2 * i + 1] - xy[2 * i - 1]);
  if (a.ms) { const q = dec(a.ms); for (let i = 0; i < n; i++) ms[i] = q[i]; }
  else if (Math.abs(L - a.dm * (n - 1)) > Math.max(0.5, 0.005 * L)) { // samples not evenly spaced: stations from the accumulated length
    console.info(`Eixo ${key}: amostras não uniformes; estacas pelo comprimento acumulado.`);
    ms[0] = a.m0; for (let i = 1; i < n; i++) ms[i] = ms[i - 1] + Math.hypot(xy[2 * i] - xy[2 * i - 2], xy[2 * i + 1] - xy[2 * i - 1]);
  } else for (let i = 0; i < n; i++) ms[i] = a.m0 + i * a.dm;
  function loc(m) {
    if (!(m > ms[0])) return [0, 0]; if (m >= ms[n - 1]) return [n - 2, 1];
    let lo = 0, hi = n - 1; while (hi - lo > 1) { const md = (lo + hi) >> 1; if (ms[md] <= m) lo = md; else hi = md; }
    const d = ms[lo + 1] - ms[lo]; return [lo, d > 0 ? (m - ms[lo]) / d : 0];
  }
  const tg = new Float64Array(2 * n);
  for (let i = 0; i < n; i++) { const i0 = Math.max(0, i - 1), i1 = Math.min(n - 1, i + 1); const dx = xy[2 * i1] - xy[2 * i0], dy = xy[2 * i1 + 1] - xy[2 * i0 + 1]; const l = Math.hypot(dx, dy) || 1; tg[2 * i] = dx / l; tg[2 * i + 1] = dy / l; }
  const pos = m => { const [i, f] = loc(m); return [xy[2 * i] + f * (xy[2 * i + 2] - xy[2 * i]), xy[2 * i + 1] + f * (xy[2 * i + 3] - xy[2 * i + 1])]; };
  const dir = m => { const [i, f] = loc(m); const dx = tg[2 * i] + f * (tg[2 * i + 2] - tg[2 * i]), dy = tg[2 * i + 1] + f * (tg[2 * i + 3] - tg[2 * i + 1]); const l = Math.hypot(dx, dy) || 1; return [dx / l, dy / l]; };
  const interp = (arr, m) => { const [i, f] = loc(m); return arr[i] + f * (arr[i + 1] - arr[i]); };
  // spatial grid of segments for proj()
  const CS = 20; let gx0 = Infinity, gy0 = Infinity, gx1 = -Infinity, gy1 = -Infinity;
  for (let i = 0; i < n; i++) { gx0 = Math.min(gx0, xy[2 * i]); gx1 = Math.max(gx1, xy[2 * i]); gy0 = Math.min(gy0, xy[2 * i + 1]); gy1 = Math.max(gy1, xy[2 * i + 1]); }
  gx0 -= CS; gy0 -= CS; const GW = Math.ceil((gx1 - gx0) / CS) + 2, GH = Math.ceil((gy1 - gy0) / CS) + 2; const cells = new Map();
  for (let i = 0; i < n - 1; i++) {
    const i0 = Math.floor((Math.min(xy[2 * i], xy[2 * i + 2]) - gx0) / CS), i1 = Math.floor((Math.max(xy[2 * i], xy[2 * i + 2]) - gx0) / CS);
    const j0 = Math.floor((Math.min(xy[2 * i + 1], xy[2 * i + 3]) - gy0) / CS), j1 = Math.floor((Math.max(xy[2 * i + 1], xy[2 * i + 3]) - gy0) / CS);
    for (let ii = i0; ii <= i1; ii++) for (let jj = j0; jj <= j1; jj++) { const k = ii * 65536 + jj; let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(i); }
  }
  function proj(p) { // -> [station, D (+ right of the stationing direction), distance, beyondEnds]
    const x = p[0], y = p[1]; let best = Infinity, bi = 0, bf = 0;
    const test = i => { const ax = xy[2 * i], ay = xy[2 * i + 1], dx = xy[2 * i + 2] - ax, dy = xy[2 * i + 3] - ay; const l2 = dx * dx + dy * dy; let f = l2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0; f = Math.max(0, Math.min(1, f)); const qx = ax + f * dx - x, qy = ay + f * dy - y; const d2 = qx * qx + qy * qy; if (d2 < best) { best = d2; bi = i; bf = f; } };
    const cx = Math.floor((x - gx0) / CS), cy = Math.floor((y - gy0) / CS);
    if (cx < -1 || cy < -1 || cx > GW || cy > GH) { for (let i = 0; i < n - 1; i++) test(i); }
    else for (let r = 0, R = Math.max(GW, GH) + 1; r <= R; r++) {
      for (let ii = cx - r; ii <= cx + r; ii++) for (let jj = cy - r; jj <= cy + r; jj++) { if (Math.max(Math.abs(ii - cx), Math.abs(jj - cy)) !== r || ii < 0 || jj < 0) continue; const c = cells.get(ii * 65536 + jj); if (c) for (const i of c) test(i); }
      if (best < Infinity && Math.sqrt(best) <= r * CS) break;
    }
    const ax = xy[2 * bi], ay = xy[2 * bi + 1]; let dx = xy[2 * bi + 2] - ax, dy = xy[2 * bi + 3] - ay; const qx = ax + bf * dx, qy = ay + bf * dy; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
    return [ms[bi] + bf * (ms[bi + 1] - ms[bi]), (x - qx) * dy - (y - qy) * dx, Math.sqrt(best), (bi === 0 && bf <= 0) || (bi === n - 2 && bf >= 1)];
  }
  return { key, n, xy, ms, g, tn, m0: ms[0], m1: ms[n - 1], pos, dir, proj,
    z: m => g ? interp(g, m) : NaN, tnAt: m => tn ? interp(tn, m) : NaN };
}
const ALN = {}; for (const [k, a] of Object.entries(M.align || {})) { try { ALN[k] = mkAlign(k, a); } catch (e) { console.warn('Eixo ' + k + ' inválido', e); } }
const AXES = Object.keys(ALN);
const axisRange = P => ALN[P] ? `${estStr(ALN[P].m0)} a ${estStr(ALN[P].m1)}` : '—';
function axisBearing(x, y) { const A = ALN.PD || ALN[AXES[0]]; if (!A) return M.origin.az || 0; const d = A.dir(A.proj([x, y])[0]); return Math.atan2(d[0], d[1]) * 180 / Math.PI; }
// natural ground (survey TIN)
const NG = M.ngtin ? triGrid(dec(M.ngtin.v), dec(M.ngtin.f), false, 6) : null;
const ngZ = (x, y) => gridZ(NG, x, y);

// ---------- renderer / scene
const stage = $('stage');
let renderer;
try { renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }); }
catch (e) { falhou('Este aparelho (ou navegador) não abriu o 3D: o WebGL está desligado ou indisponível. As outras telas do app continuam funcionando.'); avisarApp({ tipo: 'falhou', motivo: 'webgl' }); throw e; }
renderer.setPixelRatio(Math.min(window.devicePixelRatio, Q_ALTA || WEAK ? 1.5 : 2));   // celular: tela de 3x desenhada a 1,5x — a diferença não se vê, o calor sim
renderer.setSize(stage.clientWidth, stage.clientHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.CustomToneMapping;   // a curva de filme de luz.js
const EXPO0 = LUZ.OLHAR.expo; renderer.toneMappingExposure = EXPO0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
/* SOMBRA ESTÁTICA. A cena não se mexe: o mapa de sombra só é redesenhado
   quando o enquadramento da sombra anda (updSun), o sol muda ou a cena muda
   (trecho, camada, árvore, corte) — invalidarSombra(). Refeito a cada quadro,
   eram ~760 objetos desenhados de novo só para repetir a mesma sombra: quase
   metade das chamadas de desenho de cada quadro ao girar a câmera. */
renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = true;
let oclSuja = true, oclEm = 0;   // a oclusão de contato (luz.js) é refeita junto da sombra
function invalidarSombra() { renderer.shadowMap.needsUpdate = true; oclSuja = true; }
renderer.localClippingEnabled = true;
stage.appendChild(renderer.domElement);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(45, stage.clientWidth / stage.clientHeight, 0.3, 6000);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.495; controls.screenSpacePanning = true; controls.maxDistance = 2600;
controls.mouseButtons = { LEFT: -1, MIDDLE: -1, RIGHT: -1 };   // mouse handled by the AutoCAD-style navigation below; touch stays here
// quadro sob demanda (ver "DESENHA SÓ QUANDO ALGO MUDA", junto do laço de desenho)
let sujo = 3, ultimoQuadro = 0, carregando = true, quadroAnterior = false;
function invalidar(n = 2) { if (n > sujo) sujo = n; }
window.__invalidar = invalidar;
const AGUAS = [];   // malhas de água (buildTile e entorno), para saber se o córrego está à vista

// céu, nuvens, névoa e a luz que o céu dá: js/modelo3d/luz.js
const sunBearing = 300 * Math.PI / 180, sunElev = 42 * Math.PI / 180;
const sunDir = new THREE.Vector3(Math.sin(sunBearing) * Math.cos(sunElev), Math.sin(sunElev), -Math.cos(sunBearing) * Math.cos(sunElev));
const CEU = LUZ.criarCeu(THREE, renderer, { alta: Q_ALTA, sunDir }); CEU.hora(sunElev);
const sky = CEU.mesh, su = null; scene.add(sky);
const pmrem = new THREE.PMREMGenerator(renderer), envScene = CEU.cena;
let envRT = pmrem.fromScene(envScene); scene.environment = envRT.texture;
const NEVOA0 = LUZ.OLHAR.nevoa; scene.fog = new THREE.FogExp2(0xffffff, NEVOA0);   // a cor vem do horizonte do céu, na direção de quem olha; fog.color só tinge

const SUN_I = LUZ.OLHAR.sol;
const sun = new THREE.DirectionalLight(0xfff1dc, SUN_I);
sun.castShadow = true; sun.shadow.mapSize.set(WEAK && !Q_ALTA ? 2048 : 4096, WEAK && !Q_ALTA ? 2048 : 4096);   // 4096² são 64 MB de GPU: no celular, 2048
let SH = 95, SOL_D = 220; const sc = sun.shadow.camera; sc.left = -SH; sc.right = SH; sc.top = SH; sc.bottom = -SH; sc.near = 1; sc.far = 520;
sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
/* SOMBRA AMPLA (cinema): para as vistas do alto, uma sombra só, parada, cobrindo
   a obra inteira — a padrão (±90 m em volta do alvo) deixava sem sombra tudo o
   que ficava longe, e era refeita a cada 18 m de voo. null volta à padrão. */
const SOMBRA = { centro: null };
function sombraConfig(cfg) {
  const meia = cfg ? cfg.meia || 450 : 95, mapa = cfg ? cfg.mapa || 8192 : (WEAK && !Q_ALTA ? 2048 : 4096);
  SH = meia; SOL_D = cfg ? meia * 1.6 : 220;
  sc.left = -SH; sc.right = SH; sc.top = SH; sc.bottom = -SH; sc.far = cfg ? meia * 3.4 : 520; sc.updateProjectionMatrix();
  sun.shadow.normalBias = cfg ? 0.04 * meia / 90 * .5 : 0.04;
  if (sun.shadow.mapSize.x !== mapa) { sun.shadow.mapSize.set(mapa, mapa); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  SOMBRA.centro = cfg && cfg.centro ? V(cfg.centro[0], cfg.centro[1], cfg.centro[2] || 0) : null;
  sunKey.a = NaN; updSun(true);
}
scene.add(sun); scene.add(sun.target);
const hemi = new THREE.HemisphereLight(0xdfe9f2, 0x6b5a45, Q_ALTA ? 0.10 : 0.16); scene.add(hemi);
// shadow frustum (±90 m) follows the camera target, snapped to shadow texels — mas só
// quando o alvo se afasta mais de 18 m do centro atual: girar e aproximar não refazem a sombra
const _sr = new THREE.Vector3(), _su = new THREE.Vector3(), _st = new THREE.Vector3(), sunKey = { a: NaN, b: NaN, c: NaN };
function updSun(force) {
  if (!SOMBRA.centro) {   // perto, o mapa cobre pouco (sombra nítida); de longe, a obra
    const q = LUZ.alcanceSombra(camera.position.distanceTo(controls.target), SH);
    if (q !== SH) { SH = q; SOL_D = Math.max(220, q * 1.5); sc.left = -SH; sc.right = SH; sc.top = SH; sc.bottom = -SH; sc.far = SOL_D + Math.max(300, q * 1.5); sc.updateProjectionMatrix(); sun.shadow.normalBias = .035 * Math.max(1, SH / 95); force = true; }
  }
  const t = SOMBRA.centro || controls.target; _sr.crossVectors(new THREE.Vector3(0, 1, 0), sunDir).normalize(); _su.crossVectors(sunDir, _sr).normalize();
  const tx = 2 * SH / sun.shadow.mapSize.x; const a = Math.round(t.dot(_sr) / tx) * tx, b = Math.round(t.dot(_su) / tx) * tx, c = t.dot(sunDir);
  if (!force && Math.hypot(a - sunKey.a, b - sunKey.b) < Math.max(18, SH * .2) && Math.abs(c - sunKey.c) < Math.max(18, SH * .2)) return;
  sunKey.a = a; sunKey.b = b; sunKey.c = c; invalidarSombra();
  _st.copy(_sr).multiplyScalar(a).addScaledVector(_su, b).addScaledVector(sunDir, c);
  sun.target.position.copy(_st); sun.target.updateMatrixWorld(); sun.position.copy(_st).addScaledVector(sunDir, SOL_D);
}

// ---------- procedural textures
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const hashStr = s => { let h = 2166136261; for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); return h >>> 0; };
function canvasTex(size, draw, { repeat = true, srgb = true } = {}) {
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); draw(g, size);
  const t = new THREE.CanvasTexture(c); if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; }
  t.anisotropy = renderer.capabilities.getMaxAnisotropy(); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
}
function speckle(g, S, base, n, cols, rmin, rmax, seed) {
  g.fillStyle = base; g.fillRect(0, 0, S, S); const r = rng(seed);
  for (let i = 0; i < n; i++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; g.globalAlpha = 0.25 + r() * 0.6; const rr = rmin + r() * (rmax - rmin); g.beginPath(); g.arc(r() * S, r() * S, rr, 0, 7); g.fill(); }
  g.globalAlpha = 1;
}
function mottled(g, S, cols, seed, blobs = 260, rmin = 20, rmax = 90, alpha = .10) {
  const r = rng(seed); for (let i = 0; i < blobs; i++) { g.fillStyle = cols[Math.floor(r() * cols.length)]; g.globalAlpha = alpha * r(); const rr = rmin + r() * (rmax - rmin); const x = r() * S, y = r() * S; for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { g.beginPath(); g.arc(x + dx, y + dy, rr, 0, 7); g.fill(); } } g.globalAlpha = 1;
}
const TX = {};
TX.macro = canvasTex(512, (g, S) => { g.fillStyle = '#808080'; g.fillRect(0, 0, S, S); mottled(g, S, ['#000000', '#ffffff'], 97, 900, 18, 90, .16); mottled(g, S, ['#000000', '#ffffff'], 98, 260, 70, 170, .14); }, { srgb: false });
// large-scale colour variation in world space (breaks the texture tiling; worn paint)
const drawGrelha = (g, S) => { g.fillStyle = '#2b2b2b'; g.fillRect(0, 0, S, S); g.fillStyle = '#0c0c0c'; for (let i = 0; i < 9; i++) g.fillRect(12 + i * 27, 14, 14, S - 28); g.strokeStyle = '#4a4a4a'; g.lineWidth = 4; g.strokeRect(4, 4, S - 8, S - 8); };
TX.grelhaR = canvasTex(256, drawGrelha);
TX.muro = canvasTex(512, (g, S) => { speckle(g, S, '#b6ada0', 5000, ['#a39a8d', '#c7bfb3'], .5, 1.5, 61); g.strokeStyle = 'rgba(80,72,62,.45)'; g.lineWidth = 3; const h = S / 10; for (let i = 0; i < 10; i++) { g.beginPath(); g.moveTo(0, i * h); g.lineTo(S, i * h); g.stroke(); const off = (i % 2) * S / 8; for (let j = 0; j < 5; j++) { const x = off + j * S / 4; g.beginPath(); g.moveTo(x, i * h); g.lineTo(x, (i + 1) * h); g.stroke(); } } });

function mat(tex, { rough = .9, metal = 0, tile = 3, color = 0xffffff, bump = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ map: tex, roughness: rough, metalness: metal, color });   // tex null: a roupa vem do chao.js
  if (bump && tex) { m.bumpMap = tex; m.bumpScale = bump; }
  m.userData.tile = tile; return m;
}
const MAT = {
  asfalto: mat(null, { rough: .93, tile: 4, bump: 0.6 }),
  sarjeta: mat(null, { rough: .85, tile: 1.0 }),
  rigido: mat(null, { rough: .85, tile: 4.5, bump: .3 }),
  ciclovia: mat(null, { rough: .85, tile: 3 }),
  passeio: mat(null, { rough: .88, tile: 3, bump: .3 }),
  plataforma: mat(null, { rough: .86, tile: 2.5, bump: .3, color: 0xe6e2da }),
  grama: mat(null, { rough: 1, tile: 2 }),
  terreno: mat(null, { rough: 1, tile: 2 }),
  cbuq: mat(null, { tile: .8 }), bgtc: mat(null, { tile: .8 }), bgs: mat(null, { tile: .8 }), ccr: mat(null, { tile: .8 }), brita: mat(null, { tile: .8 }),
  subleito: mat(null, { tile: 1.5 }), solo: mat(null, { tile: 2.5 }), humus: mat(null, { tile: 1.5 }), concreto: mat(null, { tile: 3 }),
  guia: mat(null, { tile: 1.0, rough: .8, color: 0xf2f0ea }),
  barreira: mat(null, { tile: 2.0, rough: .8 }),
  tatil_alerta: mat(null, { tile: .5, rough: .7 }), tatil_direcional: mat(null, { tile: .5, rough: .7 }), rampa: mat(null, { tile: 1.2 }),
  muro: mat(TX.muro, { tile: 2.4, rough: .95 }),
  muroE: mat(null, { tile: 2.65, rough: .85 }),
  dren: new THREE.MeshStandardMaterial({ color: 0x8f9492, roughness: .9 }),
  tampaBL: mat(null, { tile: .7, rough: .85, color: 0xd9d6cf }),
  grelha: mat(TX.grelhaR, { tile: .9, rough: .55, metal: .5 }),
  tatil_alerta_amarela: mat(null, { tile: 1, rough: .7 }), tatil_alerta_azul: mat(null, { tile: 1, rough: .7 }), tatil_direcional_azul: mat(null, { tile: 1, rough: .7 }),
  cmagro: mat(null, { tile: .8 }),
};
MAT.dren.userData.tile = 1;
MAT.terreno.vertexColors = true;
for (const k of ['tatil_alerta_amarela', 'tatil_alerta_azul', 'tatil_direcional_azul', 'rampa']) { MAT[k].polygonOffset = true; MAT[k].polygonOffsetFactor = -1; MAT[k].polygonOffsetUnits = -1; }
for (const k of ['cbuq', 'bgtc', 'bgs', 'ccr', 'brita', 'subleito', 'solo', 'humus', 'concreto', 'cmagro']) { MAT['sk_' + k] = MAT[k].clone(); MAT['sk_' + k].side = THREE.DoubleSide; MAT['sk_' + k].userData.tile = MAT[k].userData.tile; }
for (const k of ['guia', 'barreira', 'muroE', 'dren', 'tampaBL', 'grelha']) MAT[k].side = THREE.DoubleSide;
const paint = c => new THREE.MeshStandardMaterial({ color: c, roughness: .6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
const PAINT = { branca: paint(0xf2f1ea), amarela: paint(0xf2c230), azul: paint(0x2a64c4), vermelha: paint(0xb3261e) };
// ---------- Alta: PBR maps (cor, normal, R = oclusão · G = rugosidade) generated by ftex.py + photographic grass/soil
const HQ = {};
if (Q_ALTA) {
  const TL = new THREE.TextureLoader(); const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const ld = (f, srgb) => { const t = TL.load(texUrl(f), () => { for (const m of HQ.waiting || []) m.needsUpdate = true; }, undefined, () => console.warn('Textura não carregada: ' + f)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  HQ.waiting = Object.values(MAT).concat(Object.values(PAINT)); HQ.ld = ld;
}
VERDE.vestirChao({ THREE, MAT, url: BASE + 'cel/', macro: TX.macro, aniso: Math.min(Q_ALTA ? 8 : 4, renderer.capabilities.getMaxAnisotropy()), alta: Q_ALTA });   // gramado e talude
const SURF_MATS = ['asfalto', 'sarjeta', 'rigido', 'ciclovia', 'passeio', 'plataforma', 'grama', 'terreno', 'guia', 'rampa', 'tatil_alerta_amarela', 'tatil_alerta_azul', 'tatil_direcional_azul', 'tampaBL', 'muroE'];
const SOLID = {
  guia: MAT.guia, barreira: MAT.barreira, muro: MAT.muroE, dren: MAT.dren, tampa: MAT.tampaBL, grelha: MAT.grelha, muroD: MAT.muroE, rampa: MAT.rampa,
  vazio: new THREE.MeshBasicMaterial({ color: 0x0b0c0d, side: THREE.DoubleSide }),
};
{ const m = MOBI.materiaisBoca({ THREE }); SOLID.grelha = MAT.grelha = m.grelha; SOLID.tampa = MAT.tampaBL = m.tampa; MOBI.aFrente(SOLID.vazio, .06); }   // grelha e tampa da boca de lobo
// ---------- córrego: pedra argamassada (bacia / dissipador) and a low water sheet with moving ripples
TX.aguaN = canvasTex(256, (g, S) => { const im = g.createImageData(S, S), H = new Float32Array(S * S); const W = [[1, 2, .9, .3], [3, 1, .5, 1.7], [2, 5, .35, 2.9], [6, 3, .2, .6], [5, 7, .15, 4.1], [9, 4, .1, 2.2]];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { let h = 0; for (const [a, b, amp, ph] of W) h += amp * Math.sin(2 * Math.PI * (a * x + b * y) / S + ph) + amp * .6 * Math.sin(2 * Math.PI * (b * x - a * y) / S + ph * 1.7); H[y * S + x] = h; }
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const dx = H[y * S + (x + 1) % S] - H[y * S + (x + S - 1) % S], dy = H[((y + 1) % S) * S + x] - H[((y + S - 1) % S) * S + x]; const nx = -dx * 1.2, ny = dy * 1.2, l = Math.hypot(nx, ny, 1), o = 4 * (y * S + x);
    im.data[o] = (nx / l * .5 + .5) * 255; im.data[o + 1] = (ny / l * .5 + .5) * 255; im.data[o + 2] = (1 / l * .5 + .5) * 255; im.data[o + 3] = 255; }
  g.putImageData(im, 0, 0); }, { srgb: false });
SOLID.pedra = mat(null, { tile: 2, rough: .95, bump: 1.2 }); SOLID.pedra.name = 'pedra';
SOLID.agua = new THREE.MeshPhysicalMaterial({ color: 0x55664a, roughness: .06, metalness: 0, transparent: true, opacity: .6, depthWrite: false, normalMap: TX.aguaN, normalScale: new THREE.Vector2(.22, .22), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
SOLID.agua.userData.tile = 3; SOLID.agua.name = 'agua';
if (Q_ALTA) SOLID.agua.userData.envFixed = true;

// ---------- a roupa do chão e das obras de concreto (js/modelo3d/chao.js): tudo gerado no aparelho, nos dois modos
const CH = CHAO.criarChao({ THREE, alta: Q_ALTA, aniso: Math.min(Q_ALTA ? 16 : 8, renderer.capabilities.getMaxAnisotropy()), ALN });
for (const [k, r] of Object.entries({ asfalto: 'asfalto', sarjeta: 'sarjeta', rigido: 'rigido', ciclovia: 'ciclovia', passeio: 'passeio', plataforma: 'plataforma', guia: 'guia', rampa: 'rampa', muroE: 'muro', barreira: 'muro', dren: 'dren',
  tatil_alerta_amarela: 'tatil_alerta_amarela', tatil_alerta_azul: 'tatil_alerta_azul', tatil_direcional_azul: 'tatil_direcional_azul',
  sk_cbuq: 'c_cbuq', sk_bgtc: 'c_bgtc', sk_bgs: 'c_bgs', sk_ccr: 'c_conc', sk_concreto: 'c_conc', sk_cmagro: 'c_conc', sk_brita: 'c_brita', sk_subleito: 'c_subl', sk_solo: 'solo', sk_humus: 'humus' })) { MAT[k].color.set(0xffffff); CH.veste(MAT[k], r); }
for (const k in PAINT) CH.veste(PAINT[k], 'pintura');
MAT.drenPV = MAT.dren.clone(); MAT.drenBL = MAT.dren.clone();   // poço e boca de lobo têm cor própria quando a pista fica translúcida
CH.veste(SOLID.pedra, 'pedra'); SOLID.agua.opacity = .86; SOLID.agua.normalScale.set(.16, .16); CH.veste(SOLID.agua, 'agua'); SOLID.agua.opacity = .94; SOLID.agua.specularIntensity = .5; SOLID.agua.envMapIntensity = .5; SOLID.agua.normalScale.set(.05, .05);   // água turva: reflete pouco céu (era azul de piscina)

// ---------- groups per discipline
const LYR = [
  { id: 'geo', code: '5F', name: 'Geometria e guias', sw: '#c9c6bd', on: true },
  { id: 'pav', code: '5P', name: 'Pavimentação', sw: '#3a3c3f', on: true },
  { id: 'urb', code: '5U', name: 'Urbanismo e acessibilidade', sw: '#b9b7b0', on: true },
  { id: 'pai', code: '5L', name: 'Paisagismo', sw: '#4f7a31', on: true },
  { id: 'dre', code: '5H', name: 'Drenagem', sw: '#7b8fa6', on: true },
  { id: 'sih', code: '5S', name: 'Sinalização horizontal', sw: '#f2f1ea', on: true },
  { id: 'siv', code: '5S', name: 'Placas e semáforos', sw: '#b3261e', on: true },
  { id: 'ilu', code: '4E', name: 'Iluminação pública', sw: '#8a9097', on: true },
  { id: 'ter', code: '5T', name: 'Terreno e taludes', sw: '#5f7a38', on: true },
  { id: 'exi', code: 'CAD', name: 'Cadastro existente', sw: '#9c8f7e', on: false },
  { id: 'edi', code: 'OSM', name: 'Edificações existentes (OSM/PMSP)', sw: '#cdb89c', on: true },
  { id: 'est', code: 'EST', name: 'Estacas das pistas', sw: '#c85e14', on: true },
  { id: 'rdo', code: 'RDO', name: 'Serviços lançados (RDO)', sw: '#e0662a', on: true },
  { id: 'fot', code: 'FOT', name: 'Fotos do RDO', sw: '#2f6fd0', on: true },
  { id: 'ilus', code: '—', name: 'Arbustos, carros e pessoas (ilustrativo)', sw: '#8a8f94', on: true },
];
LYR.push({ id: 'ent', code: '—', name: 'Entorno ilustrativo (terreno e vegetação)', sw: '#6f8f4a', on: true });
const MODS_DEF = await lerModulos(BASE, Q_ALTA);   // escola, entorno medido…: ver js/modelo3d/modulos.js
for (const d of MODS_DEF) for (const c of d.camadas || []) if (/^[a-z]\w*$/i.test(c.id) && !LYR.some(l => l.id === c.id)) LYR.push({ id: c.id, code: esc(c.code || '—'), name: esc(c.name || c.id), sw: /^#[0-9a-f]{3,8}$/i.test(c.sw) ? c.sw : '#8a8f94', on: c.on !== false });
const GRP = {}; for (const l of LYR) { GRP[l.id] = new THREE.Group(); GRP[l.id].name = l.id; GRP[l.id].visible = l.on; scene.add(GRP[l.id]); }
const pickables = [], searchIdx = [];
const normTxt = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
function idxAdd(o, I, iid) { const txt = [I.t, I.disc, ...(I.rows || []).map(r => r.join(' '))].join(' '); searchIdx.push({ o, I, iid, key: normTxt(txt) }); }
function addTo(gid, obj, info) { if (info) { obj.userData.info = info; pickables.push(obj); idxAdd(obj, info); } (GRP[gid] || GRP.geo).add(obj); return obj; }
function addInst(gid, im, infos, search = true) { im.userData.infos = infos; pickables.push(im); if (search) infos.forEach((I, k) => I && idxAdd(im, I, k)); (GRP[gid] || GRP.geo).add(im); return im; }
const isVis = o => { let p = o; while (p) { if (!p.visible) return false; p = p.parent; } return true; };
const ehIlustrativo = o => { let p = o; while (p) { if (p === GRP.ilus) return true; p = p.parent; } return false; };

// surface registries filled as tiles arrive
const TOP = [];    // {mesh, G}: top surfaces for sections/drive (grid in plan)
const READ = [];   // surfaces for the cursor readout
const TERRS = [];  // terrain meshes (extrapolated flag)
function regTop(mesh, cs = 2) { const g = mesh.geometry; const G = triGrid(g.attributes.position.array, g.index ? g.index.array : null, true, cs); if (G) TOP.push({ mesh, G }); }
const visTops = () => TOP.filter(e => isVis(e.mesh));
function sampleTop(x, y, tops) { let bz = -Infinity, bo = null; for (const e of tops) { const G = e.G; if (x < G.x0 || x > G.x1 || y < G.y0 || y > G.y1) continue; const z = gridZ(G, x, y); if (z > bz) { bz = z; bo = e.mesh; } } return bo ? { z: bz, o: bo } : null; }
// a superfície de projeto num ponto, com o tipo dela; as candidatas ficam separadas por quadra de 40 m (o passeio das pessoas pergunta milhares de vezes)
const _quadra = new Map();
function pisoEm(x, y) {
  const i = Math.floor(x / 40), j = Math.floor(y / 40), k = i + ',' + j; let L = _quadra.get(k);
  if (!L) { L = visTops().filter(({ G }) => G.x0 < i * 40 + 40 && G.x1 > i * 40 && G.y0 < j * 40 + 40 && G.y1 > j * 40); _quadra.set(k, L); }
  const h = sampleTop(x, y, L); return h && { z: h.z, t: h.o.userData.stype };
}
function groundZs(x, y) { // -> [z, source]
  const h = sampleTop(x, y, visTops()); if (h) return [h.z, 'sup']; const z = ngZ(x, y); if (fin(z)) return [z, 'tin'];
  let best = null; for (const P of ['PD', 'PE']) { const A = ALN[P]; if (!A || !A.g) continue; const q = A.proj([x, y]); if (!best || q[2] < best[1]) best = [A.z(q[0]), q[2]]; }
  return best && fin(best[0]) ? [best[0], 'eixo'] : [controls.target.y, '?'];
}
const groundZ = (x, y) => groundZs(x, y)[0];

// ---------- geometry builders
function geomFrom(S, tile, flipUp = true) {
  const p = dec(S.p); const n = p.length / 3; const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[3 * i] = p[3 * i]; pos[3 * i + 1] = p[3 * i + 2]; pos[3 * i + 2] = -p[3 * i + 1]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  if (S.uv) { const uv = dec(S.uv), u = new Float32Array(uv.length), k = 1 / (tile || 1); for (let i = 0; i < uv.length; i++) u[i] = uv[i] * k; g.setAttribute('uv', new THREE.BufferAttribute(u, 2)); }
  const I = dec(S.i); if (I) g.setIndex(new THREE.BufferAttribute(I instanceof Uint32Array ? I : Uint32Array.from(I), 1));
  g.computeVertexNormals();
  if (flipUp && g.index) { let ny = 0; const nr = g.attributes.normal; for (let i = 0; i < nr.count; i++) ny += nr.getY(i);
    if (ny < 0) { const idx = g.index.array; for (let i = 0; i < idx.length; i += 3) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } g.index.needsUpdate = true; g.computeVertexNormals(); } }
  return g;
}
function triplanarGeo(p, tile) { // p: non-indexed model coords (x, y, z)
  const n = p.length / 3; const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[3 * i] = p[3 * i]; pos[3 * i + 1] = p[3 * i + 2]; pos[3 * i + 2] = -p[3 * i + 1]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.computeVertexNormals();
  const nr = g.attributes.normal; const uv = new Float32Array(n * 2);
  for (let t = 0; t + 2 < n; t += 3) {
    let nx = 0, ny = 0, nz = 0; for (let k = 0; k < 3; k++) { nx += nr.getX(t + k); ny += nr.getY(t + k); nz += nr.getZ(t + k); }
    const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
    for (let k = 0; k < 3; k++) { const i = t + k, x = pos[3 * i], y = pos[3 * i + 1], z = pos[3 * i + 2];
      let u, v; if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
      uv[2 * i] = u / tile; uv[2 * i + 1] = v / tile; }
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
}
function unindex(p, I) { if (!I) return p; const out = new Float32Array(I.length * 3); for (let k = 0; k < I.length; k++) { const v = I[k]; out[3 * k] = p[3 * v]; out[3 * k + 1] = p[3 * v + 1]; out[3 * k + 2] = p[3 * v + 2]; } return out; }

const SURFINFO = {
  asfalto: ['Pavimentação', 'Pavimento semirrígido (pista)', [['Capa', 'SMA faixa III 4 cm'], ['Binder', 'CBUQ faixa III 2 × 4 cm'], ['Base', 'BGTC 20 cm'], ['Sub-base', 'BGS 15 cm'], ['Caimento', '2% para o lado externo']], '5P-105/151 · GEOMETRICO ATUAL (H-PISTA)'],
  sarjeta: ['Geometria', 'Sarjeta de concreto fck ≥ 20 MPa', [['Bordo externo (Det. C)', '0,45 m · 10% para a guia'], ['Canteiro (Det. D)', '0,30 m no caimento da pista'], ['Boca de lobo', 'depressão de 9 cm (DH 07)']], 'DE-VM-TV-01-5P-105/151 · GEOMETRICO (F-HZ-SARJETA)'],
  rigido: ['Pavimentação', 'Pavimento rígido – faixa de ônibus', [['Placa', 'concreto 24 cm'], ['Base', 'CCR 12 cm'], ['Sub-base', 'BGS 20 cm']], '5P-105 · hachura P-PAVIMENTO RÍGIDO'],
  ciclovia: ['Urbanismo', 'Ciclovia bidirecional no canteiro', [['Largura', '2,50 m'], ['Nível', 'guia + 0,15 m']], 'GEOMETRICO ATUAL (H-CICLOVIA)'],
  passeio: ['Urbanismo', 'Passeio de concreto', [['Revestimento', 'concreto fck ≥ 20 MPa, 7 cm'], ['Lastro', 'brita 5 cm'], ['Caimento', '2% para a guia']], '5P-151 · GEOMETRICO ATUAL (H-PASSEIO)'],
  plataforma: ['Urbanismo', 'Plataforma de embarque de ônibus', [['Revestimento', 'concreto']], 'GEOMETRICO ATUAL · 5P-105'],
  grama: ['Paisagismo', 'Forração – grama São Carlos', [], '5L-105'],
  rampa: ['Acessibilidade', 'Rampa / rebaixo de calçada', [['Material', 'concreto e = 7 cm sobre brita 5 cm · pedestres fck 15 MPa · veículos fck 20 MPa com tela Q92'], ['Rebaixo', 'pedestres: nível da sarjeta · veículos: 5 cm (adotado)']], 'DE-VM-TV-01-5U-00-101-H a 106-H'],
};
const SURFGRP = { asfalto: 'pav', sarjeta: 'geo', rigido: 'pav', ciclovia: 'urb', passeio: 'urb', plataforma: 'urb', grama: 'pai', rampa: 'urb' };
const SKINFO = { cmagro: 'Base de concreto magro da sarjeta (10 cm)', cbuq: 'Capa SMA 4 cm + CBUQ 2 × 4 cm', bgtc: 'BGTC – brita graduada tratada com cimento (20 cm)', bgs: 'BGS – brita graduada simples', ccr: 'CCR – concreto compactado com rolo (12 cm)', concreto: 'Concreto', brita: 'Lastro de brita (5 cm)', subleito: 'Subleito compactado (0,60 m)', solo: 'Solo natural', humus: 'Camada vegetal' };
const MKINFO = { branca: 'Sinalização horizontal – branca', amarela: 'Sinalização horizontal – amarela (LFO)', azul: 'Faixa Azul de motocicletas', vermelha: 'Sinalização horizontal – vermelha (ciclovia)' };
const TATINFO = { tatil_alerta_amarela: ['Piso tátil de alerta', 'amarelo · ladrilho hidráulico 40×40 cm'], tatil_alerta_azul: ['Piso tátil de alerta', 'azul · ladrilho hidráulico 25×25 cm'], tatil_direcional_azul: ['Piso tátil direcional', 'azul · ladrilho hidráulico 25×25 cm'] };

let extOn = false;
function applyExt(e) { const { col, x, base } = e; const n = col.length / 3; for (let i = 0; i < n; i++) { const on = extOn && x && x[i]; for (let c = 0; c < 3; c++) col[3 * i + c] = on ? [1.35, .72, .35][c] : (base ? base[3 * i + c] : 1); } e.geo.attributes.color.needsUpdate = true; }
window.__setExt = on => { extOn = on; TERRS.forEach(applyExt); };

const ENV_K = 1;
function envK() { if (!Q_ALTA) return; const seen = new Set(); scene.traverse(o => { const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) { if (seen.has(m)) continue; seen.add(m); if ('envMapIntensity' in m && !m.userData.envFixed) m.envMapIntensity = ENV_K; } }); }
/* o bueiro escurece para dentro e a água sabe onde fica a margem: só atributo para a cor (chao.js: dren, agua) */
const BSCC = { eixo: null };
function escuroDoBueiro(g) {
  const P = g.attributes.position.array, n = P.length / 3; let cx = 0, cz = 0, xx = 0, xz = 0, zz = 0, lo = Infinity; for (let i = 0; i < n; i++) { cx += P[3 * i] / n; cz += P[3 * i + 2] / n; lo = Math.min(lo, P[3 * i + 1]); }
  for (let i = 0; i < n; i++) { const a = P[3 * i] - cx, b = P[3 * i + 2] - cz; xx += a * a; xz += a * b; zz += b * b; } const an = .5 * Math.atan2(2 * xz, xx - zz), ex = Math.cos(an), ez = Math.sin(an); let s0 = Infinity, s1 = -Infinity; for (let i = 0; i < n; i++) { const s = (P[3 * i] - cx) * ex + (P[3 * i + 2] - cz) * ez; s0 = Math.min(s0, s); s1 = Math.max(s1, s); }
  const m = (s0 + s1) / 2, meia = (s1 - s0) / 2 - 5, o = new Float32Array(4 * n); for (let i = 0; i < n; i++) { const s = (P[3 * i] - cx) * ex + (P[3 * i + 2] - cz) * ez - m; o[4 * i] = s / meia; o[4 * i + 1] = meia; o[4 * i + 2] = P[3 * i + 1] - lo - .30; o[4 * i + 3] = 2; }
  g.setAttribute('aC', new THREE.BufferAttribute(o, 4)); BSCC.eixo = { x: cx + ex * m, z: cz + ez * m, ex, ez, meia }; AGUAS.forEach(w => dentroDoBueiro(w.geometry));
}
function dentroDoBueiro(g) { const B = BSCC.eixo, C = g.attributes.aC, P = g.attributes.position; if (!B || !C) return; for (let i = 0; i < P.count; i++) { const a = P.getX(i) - B.x, b = P.getZ(i) - B.z; C.setXY(i, (a * B.ex + b * B.ez) / B.meia, (b * B.ex - a * B.ez) / 2.5); } C.needsUpdate = true; }
function margemDaAgua(g) {   // distância de cada ponto à beira da lâmina (aresta que só um triângulo usa)
  const P = g.attributes.position.array, n = P.length / 3, K = i => Math.round(P[3 * i] * 100) + '|' + Math.round(P[3 * i + 2] * 100), U = new Map(); for (let t = 0; t < n; t += 3) for (let k = 0; k < 3; k++) { const a = t + k, b = t + (k + 1) % 3, x = K(a), y = K(b); if (x === y) continue; const c = x < y ? x + '/' + y : y + '/' + x; U.has(c) ? U.set(c, null) : U.set(c, [a, b]); }
  const B = [...U.values()].filter(Boolean).map(([a, b]) => [P[3 * a], P[3 * a + 2], P[3 * b], P[3 * b + 2]]), M = new Map(), o = new Float32Array(4 * n); for (let i = 0; i < n; i++) { const k = K(i); let d = M.get(k); if (d === undefined) { d = 9; const x = P[3 * i], z = P[3 * i + 2]; for (const s of B) { const u = s[2] - s[0], v = s[3] - s[1], f = Math.max(0, Math.min(1, ((x - s[0]) * u + (z - s[1]) * v) / (u * u + v * v || 1))), q = Math.hypot(s[0] + u * f - x, s[1] + v * f - z); if (q < d) d = q; } M.set(k, d); } o[4 * i] = 9; o[4 * i + 1] = 9; o[4 * i + 2] = d; o[4 * i + 3] = 1; }
  g.setAttribute('aC', new THREE.BufferAttribute(o, 4)); dentroDoBueiro(g);
}
// ---------- one tile -> separate meshes in the discipline groups
const tick = () => new Promise(r => setTimeout(r, 0));
// o piso em que o tátil se assenta; o vizinho pode chegar depois, então no fim da carga ele é conferido de novo (assentarTateis)
function pisoDoTatil() { const P = TOP.filter(e => ['passeio', 'rampa', 'plataforma', 'ciclovia'].includes(e.mesh.userData.stype) && !e.mesh.userData.tatil); return (x, y, z) => { const h = sampleTop(x, y, P); return h && Math.abs(h.z - z) < .45 ? h.z : NaN; }; }
function assentarTateis() { const piso = pisoDoTatil(); for (const e of TOP) if (e.mesh.userData.tatil) { CH.reassenta(e.mesh.geometry, piso); e.G = triGrid(e.mesh.geometry.attributes.position.array, null, true, 1.5); } }
async function buildTile(T, meta) {
  const dGuia = CH.gradeDaGuia((T.mesh || []).filter(S => S && S.p && S.m === 'guia').map(S => dec(S.p)));
  for (const [k, S] of Object.entries(T.surf || {})) {
    if (!S || !S.p) continue; const m = MAT[k] || MAT.passeio; const g = geomFrom(k === 'passeio' || k === 'rampa' || k === 'asfalto' ? CH.refina(dec(S.p), dec(S.i), k === 'asfalto' ? 2.2 : 1.6) : S, m.userData.tile); if (k !== 'grama') CH.atribuiPista(g, k === 'plataforma' || k === 'rampa' ? null : dGuia);
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.userData.stype = MAT[k] ? k : 'passeio'; mesh.userData.tile = meta.id;
    const inf = SURFINFO[k]; addTo(SURFGRP[k] || 'urb', mesh, inf ? { disc: inf[0], t: inf[1], rows: inf[2], src: inf[3] } : { disc: 'Superfície', t: k, rows: [], src: 'modelo' });
    regTop(mesh); READ.push(mesh);
  }
  await tick();
  if (T.terr && T.terr.p) {
    const g = geomFrom(T.terr, MAT.terreno.userData.tile); const n = g.attributes.position.count; const col = new Float32Array(n * 3).fill(1);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const mesh = new THREE.Mesh(g, MAT.terreno); mesh.receiveShadow = true; mesh.castShadow = true; mesh.name = 'terreno'; mesh.userData.stype = 'terreno'; mesh.userData.tile = meta.id;
    let zmin = Infinity, zmax = -Infinity; const pa = g.attributes.position.array; for (let i = 1; i < pa.length; i += 3) { if (pa[i] < zmin) zmin = pa[i]; if (pa[i] > zmax) zmax = pa[i]; }
    addTo('ter', mesh, { disc: 'Topografia', t: 'Terreno com taludes', rows: [['Fonte', 'levantamento 5T (pontos cotados + malha TIN)'], ['Taludes', 'corte 1V:1H · aterro 1V:1,5H (projeto) · reaterro atrás dos muros B, C e D'], ['Faixa de cotas no trecho', `${fmt(zmin + Z0, 2)} a ${fmt(zmax + Z0, 2)} m`]], src: '5T-00-002/003 · GEOMETRICO (T-COTA, MalhaTriTG)' });
    const e = { geo: g, col, x: T.terr.x ? dec(T.terr.x) : null, base: null }; TERRS.push(e); applyExt(e);
    regTop(mesh, 3); READ.push(mesh);
  }
  await tick();
  for (const [k0, S] of Object.entries(T.skirt || {})) {
    const side = k0.startsWith('S|'), k = side ? k0.slice(2) : k0;
    if (!S || !S.p) continue; const m = MAT['sk_' + k] || MAT.sk_solo; const mesh = new THREE.Mesh(geomFrom(S, m.userData.tile, false), m); mesh.receiveShadow = true; if (!side && k === 'solo') { mesh.userData.fundo = true; if (corteLigado) mesh.visible = false; } if (side) { mesh.userData.sideSkirt = true; if (HQ.entOK) mesh.visible = false; }
    addTo(['solo', 'humus', 'subleito'].includes(k) ? 'ter' : 'pav', mesh, { disc: 'Corte do modelo', t: SKINFO[k] || k, rows: [], src: k === 'solo' || k === 'humus' ? 'representação' : '5P-105/151' });
  }
  await tick();
  for (const S of T.mesh || []) {
    if (!S || !S.p) continue; const tt = S.m === 'dren' && S.info && S.info.t || '', m = /^Poço/.test(tt) ? MAT.drenPV : /^(boca|BLETC|Caixa col)/i.test(tt) ? MAT.drenBL : SOLID[S.m] || MAT.guia; const pS = dec(S.p), iS = dec(S.i), g = triplanarGeo(unindex(pS, iS), m.userData.tile || 1);
    if (S.m === 'guia') g.setAttribute('aC', CH.atribuiGuia(pS, iS)); else if (m === MAT.muroE) { const ts = TOP.filter(e => !['muro', 'muroD', 'guia'].includes(e.mesh.userData.stype)); g.setAttribute('aC', CH.atribuiMuro(pS, iS, (x, y) => { const h = sampleTop(x, y, ts); return h ? h.z : NaN; })); } else if (S.m === 'rampa') CH.atribuiPista(g, null); else if (S.m === 'grelha' || S.m === 'tampa') MOBI.uvPorModulo(g, S.m);
    const mesh = new THREE.Mesh(g, m); mesh.castShadow = !['vazio', 'agua'].includes(S.m); mesh.receiveShadow = true; if (S.m === 'agua') margemDaAgua(g); if (/BSCC/.test(S.info && S.info.t || '')) { escuroDoBueiro(g); setTimeout(() => { mesh.updateMatrixWorld(); for (const t of TUBOS) if (/BSCC/.test(t.id + ' ' + t.para)) { const o = CORTE.bocaNaParede(THREE, V, t, mesh); if (o) GRP.dre.add(o); } invalidar(2); }, 0); } if (S.m === 'agua') { mesh.renderOrder = 2; mesh.userData.noAO = true; mesh.geometry.computeBoundingSphere(); AGUAS.push(mesh); }
    if (['muro', 'muroD', 'dren', 'pedra'].includes(S.m)) mesh.userData.corta = true;   // no corte, o perfil desta malha sai cheio (corte.js)
    if (['guia', 'muro', 'muroD', 'tampa', 'grelha', 'rampa'].includes(S.m)) { mesh.userData.stype = S.m; regTop(mesh, 1.5); }
    addTo(GRP[S.g] ? S.g : 'geo', mesh, S.info || null);
  }
  await tick();
  const piso = pisoDoTatil();
  for (const [k, S] of Object.entries(T.tat || {})) {
    const m = MAT[k]; if (!m || !S || !S.p) continue; const mesh = new THREE.Mesh(CH.geoTatil(dec(S.p), dec(S.i), piso, k === 'tatil_alerta_amarela' ? .40 : .25), m); mesh.receiveShadow = true; mesh.userData.stype = 'passeio'; mesh.userData.tatil = true;
    const [t, d] = TATINFO[k] || [k, '']; addTo('urb', mesh, { disc: 'Acessibilidade', t, rows: [['Peça', d]], src: 'DE-VM-TV-01-5U-00-104-H (rev. H) · 5L-105-2 (URB-101)' }); regTop(mesh, 1.5);
  }
  for (const [c, S] of Object.entries(T.paint || {})) {
    if (!S || !S.p || !PAINT[c]) continue; const pg = geomFrom({ p: S.p, i: S.i }, 1);
    CH.atribuiPista(pg, null);
    const mesh = new THREE.Mesh(pg, PAINT[c]); mesh.receiveShadow = true;
    addTo('sih', mesh, { disc: 'Sinalização horizontal', t: MKINFO[c] || c, rows: [['Largura', '0,10 m (linhas) · 0,40 m (retenção e faixa de pedestre)']], src: '5L-105 xref SIN-002 · 5S-102/103' });
  }
  if (clipOn) applyClip(true);
  envK();
}

// ---------- floor (diorama base)
{
  const E = M.extent || { xmin: -100, xmax: 100, ymin: -100, ymax: 100 }; const zb = M.zbase ?? -3;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ color: 0x6d7752, roughness: 1 }));
  floor.name = 'piso'; floor.rotation.x = -Math.PI / 2; floor.position.copy(V((E.xmin + E.xmax) / 2, (E.ymin + E.ymax) / 2, zb - 0.4)); scene.add(floor);
}

// ---------- 3D objects (index)
// vidro SEM `transmission`: com ela o three.js redesenha a cena opaca inteira num passe
// extra, a cada quadro em que um abrigo aparece — e o refratado não se vê nesta escala
const mGlass = new THREE.MeshStandardMaterial({ color: 0xcfe3ea, roughness: .05, metalness: .1, transparent: true, opacity: .35, depthWrite: false });
const mLens = new THREE.MeshStandardMaterial({ color: 0xfff7e0, emissive: 0xfff2cc, emissiveIntensity: .4 });
const cyl = (r1, r2, h, s = 16) => new THREE.CylinderGeometry(r1, r2, h, s);
function at(obj, p) { obj.position.copy(V(p[0], p[1], p[2])); return obj; }
const _o = new THREE.Object3D();
const instMatrix = (p, rotY, sx = 1, sy = 1, sz = 1) => { _o.position.copy(V(p[0], p[1], p[2])); _o.rotation.set(0, rotY, 0); _o.scale.set(sx, sy, sz); _o.updateMatrix(); return _o.matrix; };

// pavement legends (PARE / ÔNIBUS)
const legTex = new Map();
for (const L of feat('legendas')) {
  if (!legTex.has(L.texto)) { const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d'); g.fillStyle = '#f2f1ea';
    g.font = '700 150px "Space Grotesk", Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(256, 256); g.scale(1, 3.0); g.fillText(L.texto, 0, 0); g.restore();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    legTex.set(L.texto, new THREE.MeshStandardMaterial({ map: t, transparent: true, alphaTest: .4, roughness: .6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); }
  const w = String(L.texto).length * 0.75, h = (L.h || 2.5) * 1.05; const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), legTex.get(L.texto)); mesh.rotation.x = -Math.PI / 2; mesh.receiveShadow = true;
  const grp = new THREE.Group(); grp.add(mesh); grp.position.copy(V(L.p[0], L.p[1], L.p[2] + 0.004)); grp.rotation.y = bearingRot((L.az || 0) - 90);
  addTo('sih', grp, { disc: 'Sinalização horizontal', t: `Legenda "${L.texto}"`, rows: [['Altura das letras', `${fmt(L.h || 0, 2)} m`]], src: '5L-105 xref SIN-002' });
}

// ---------- vegetação (js/modelo3d/verde.js): o visor empresta a cena, a busca e o chão
const MATO = VERDE.criarMato({ THREE, V, alta: Q_ALTA, url: BASE + 'cel/', addInst, invalidar, invalidarSombra,
  buscar: (gid, I, caixa) => { idxAdd(GRP[gid], I); searchIdx[searchIdx.length - 1].box = caixa; },
  // o chão em volta de um ponto: { z, tipo } (só as superfícies que passam por ali)
  chao: (x0, y0, R) => { const perto = visTops().filter(e => e.G.x0 < x0 + R && e.G.x1 > x0 - R && e.G.y0 < y0 + R && e.G.y1 > y0 - R); const agua = AGUAS.map(m => { if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); return m.geometry.boundingBox; }).filter(b => b.min.x < x0 + R && b.max.x > x0 - R && -b.max.z < y0 + R && -b.min.z > y0 - R);
    const VERDES = new Set(['grama', 'terreno']);
    return (x, y) => { let g = -Infinity, o = -Infinity, tg = null, to = null;   // piso rente à grama (tátil, rampa) ganha dela: não nasce capim em cima
      for (const e of perto) { const G = e.G; if (x < G.x0 || x > G.x1 || y < G.y0 || y > G.y1) continue; const z = gridZ(G, x, y), k = e.mesh.userData.stype; if (VERDES.has(k)) { if (z > g) { g = z; tg = k; } } else if (z > o) { o = z; to = k; } }
      if (!tg && !to) return null; if (!tg || o > g - .06) return { z: Math.max(o, g), tipo: to };
      return { z: g, tipo: agua.some(b => x > b.min.x && x < b.max.x && -y > b.min.z && -y < b.max.z && g < b.max.y + .05) ? 'agua' : tg }; }; } });
/* Onde o chão MEDIDO (entorno) ou o da ESCOLA manda, o terreno daqui não desenha: duas
   superfícies quase na mesma cota brigam na tela. Cada máscara é uma imagem em planta
   (255 = lá tem chão melhor); vazia enquanto o módulo não chega (modulos.js). */
const vazia = () => { const x = new THREE.DataTexture(new Uint8Array([0]), 1, 1, THREE.RedFormat); x.needsUpdate = true; return x; };
const MASCARA = { mEnt: { value: vazia() }, cEnt: { value: new THREE.Vector4(0, 0, 1, 1) }, mEsc: { value: vazia() }, cEsc: { value: new THREE.Vector4(0, 0, 1, 1) }, mPas: { value: vazia() }, cPas: { value: new THREE.Vector4(0, 0, 1, 1) } };
const MASC_GLSL = 'uniform sampler2D mEnt, mEsc; uniform vec4 cEnt, cEsc; bool temChao(sampler2D m, vec4 c, vec3 p) { vec2 q = vec2(p.x - c.x, c.y - p.z) / c.zw; return q.x > 0. && q.y > 0. && q.x < 1. && q.y < 1. && texture2D(m, q).r > .5; }';
/* a parte PLANA do terreno levantado continua o chão dos arredores (cidade.js); o corte e o aterro ficam como são */
const CIDADE = { uPlM: { value: vazia() }, uPlC: { value: vazia() }, uUso: { value: vazia() }, uCopa: { value: vazia() }, uCiLiga: { value: 0 } };
{ const m = MAT.terreno, obc = m.onBeforeCompile, k = m.customProgramCacheKey();
  m.onBeforeCompile = sh => { obc(sh); Object.assign(sh.uniforms, MASCARA, CIDADE, { cB: CH.U.cB, cBq: CH.U.cBq, cG: CH.U.cG, cN: CH.U.cN }); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uCiLiga;' + MASC_GLSL + CID.GLSL + CH.BEIRA + CID.GLSL_PERTO).replace('#include <roughnessmap_fragment>', `if (uCiLiga > .5) { vec3 nC = normalize(cross(dFdx(vMacroP), dFdy(vMacroP))); float dC = distance(vMacroP, cameraPosition); diffuseColor.rgb = mix(ciTalude(diffuseColor.rgb, vMacroP, nC, dC, tSolo), ciPerto(ciChao(vec2(vMacroP.x, -vMacroP.z), dC).rgb, vMacroP, dC, beira(vMacroP, false), map, tSolo), smoothstep(.90, .975, abs(nC.y))); }\n#include <roughnessmap_fragment>`).replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (temChao(mEnt, cEnt, vMacroP) || temChao(mEsc, cEsc, vMacroP)) discard;'); };
  m.customProgramCacheKey = () => k + 'mk4'; }
/* O PASSEIO que ainda não foi feito: no cronograma da escola, o piso, a grama, o tátil, a guia e a tampa da
   boca de lobo (e o solo do corte, que passava por cima da cava) só aparecem onde a atividade de passeio já terminou
   (mPas: 255 = ainda não). A pista não entra
   nesta lista: é sempre a de projeto. Com a obra pronta a máscara é vazia e nada muda. */
for (const m of [...['passeio', 'grama', 'plataforma', 'rampa', 'guia', 'tatil_alerta_amarela', 'tatil_alerta_azul', 'tatil_direcional_azul', 'tampaBL', 'grelha', 'dren', 'drenPV', 'drenBL', ...Object.keys(MAT).filter(k => k.startsWith('sk_'))].map(k => MAT[k]), SOLID.vazio]) {
  const obc = m.onBeforeCompile, k = m.customProgramCacheKey();
  m.onBeforeCompile = (sh, r) => { obc.call(m, sh, r); sh.uniforms.mPas = MASCARA.mPas; sh.uniforms.cPas = MASCARA.cPas;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPasP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPasP = (modelMatrix * vec4(position, 1.)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPasP; uniform sampler2D mPas; uniform vec4 cPas;').replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n{ vec2 q = vec2(vPasP.x - cPas.x, cPas.y - vPasP.z) / cPas.zw; if (q.x > 0. && q.y > 0. && q.x < 1. && q.y < 1. && texture2D(mPas, q).r > .5) discard; }'); };
  m.customProgramCacheKey = () => k + 'pas'; }
/* O chão GROSSO do entorno (as malhas de fundo e a tampa, com quadrados de 9 m) passava 60 cm abaixo da
   avenida: cobria o córrego e o bueiro e, com a pista translúcida, tapava a rede inteira. Onde o modelo tem
   superfície própria ele não desenha. mMod é a planta do modelo, 1 px = 0,75 m: vermelho = tem chão do
   modelo; verde = tem piso de projeto (vale até onde o entorno medido manda no terreno); azul = o contorno exato, sem
   a folga do vermelho, para a tampa (com a folga sobrava uma beira de céu até o trecho norte chegar). */
const MODELO = { mMod: { value: vazia() }, cMod: { value: new THREE.Vector4(0, 0, 1, 1) } };
function mascaraDoModelo() {
  const b = new THREE.Box3(); for (const e of TOP) { if (!e.mesh.geometry.boundingBox) e.mesh.geometry.computeBoundingBox(); b.union(e.mesh.geometry.boundingBox); } if (b.isEmpty()) return;
  const px = .75, w = Math.ceil((b.max.x - b.min.x) / px) + 2, h = Math.ceil((b.max.z - b.min.z) / px) + 2, c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true });
  const pinta = (cor, so, larg) => { g.fillStyle = g.strokeStyle = cor; g.lineWidth = larg; for (const e of TOP) { if (!so(e.mesh.userData.stype)) continue; const P = e.mesh.geometry.attributes.position.array, I = e.mesh.geometry.index ? e.mesh.geometry.index.array : null, n = I ? I.length : P.length / 3; g.beginPath(); for (let t = 0; t + 2 < n; t += 3) for (let k = 0; k < 3; k++) { const i = 3 * (I ? I[t + k] : t + k), x = (P[i] - b.min.x) / px + 1, y = (P[i + 2] - b.min.z) / px + 1; k ? g.lineTo(x, y) : g.moveTo(x, y); } g.fill(); g.stroke(); } };
  pinta('#f00', k => k === 'terreno', 4); pinta('#f0f', k => k === 'terreno', .2); pinta('#fff', k => k !== 'terreno', 1); const D = g.getImageData(0, 0, w, h).data, o = new Uint8Array(w * h * 4); for (let y = 0; y < h; y++) o.set(D.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
  const t = new THREE.DataTexture(o, w, h, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; MODELO.mMod.value.dispose(); MODELO.mMod.value = t; MODELO.cMod.value.set(b.min.x - px, b.max.z + px, w * px, h * px); furaEntorno(); medirBeira(); invalidar(3); invalidarSombra();
}
/* onde o passeio encontra a terra e o muro (chao.js, medirBeira): sujeira, mato e transição são desenhados por essa distância.
   Refeita quando o entorno medido chega ou sai, porque as paredes são dele. */
let beiraEm = 0;
function medirBeira() { clearTimeout(beiraEm); beiraEm = setTimeout(() => { try { const L = []; for (const id of ['edi', 'med', 'exi']) GRP[id]?.traverse(o => { if (o.isMesh && !o.isInstancedMesh && o.geometry.attributes.position && !(o.material && o.material.transparent)) L.push(o); });
  window.__beira = CH.medirBeira({ topo: TOP, pega: (x, y) => sampleTop(x, y, TOP), paredes: L }); invalidar(3); } catch (e) { console.warn('Beira do passeio não medida:', e && e.message); } }, 60); }
let furouEm = 0; const CHAO_GROSSO = /^(campo|patio|verde_liso|fundo_quintal|capim|chao_|ch_)/;
function furaEntorno() {
  const med = GRP.med; if (!med) return; med.traverse(o => { if (!o.isMesh || Array.isArray(o.material) || o.material.userData.furado) return; const m = o.material; let fundo = o.name === 'tampa' || o.name === 'chao_provisorio'; for (let p = o; p && !fundo; p = p.parent) if (p.name === 'fundo' && CHAO_GROSSO.test(m.name)) fundo = true; if (!fundo) return;
    const tampa = o.name === 'tampa';   /* a tampa é só reserva: onde o modelo tem chão ela nunca aparece */
    m.userData.furado = true; const ob = m.onBeforeCompile, ck = m.customProgramCacheKey(); m.onBeforeCompile = (sh, r) => { ob.call(m, sh, r); Object.assign(sh.uniforms, MODELO, { mE2: MASCARA.mEnt, cE2: MASCARA.cEnt });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vFuro;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFuro = (modelMatrix * vec4(position, 1.)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vFuro; uniform sampler2D mMod, mE2; uniform vec4 cMod, cE2; bool mod2(vec2 q) { return q.x > 0. && q.y > 0. && q.x < 1. && q.y < 1.; }')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n{ vec2 q = vec2(vFuro.x - cMod.x, cMod.y - vFuro.z) / cMod.zw, e = vec2(vFuro.x - cE2.x, cE2.y - vFuro.z) / cE2.zw; if (mod2(q)) { vec4 k = texture2D(mMod, q); if (' + (tampa ? 'k.b > .5' : 'k.g > .5 || (k.r > .5 && !(mod2(e) && texture2D(mE2, e).r > .5))') + ') discard; } }'); };
    m.customProgramCacheKey = () => ck + '|furo' + (tampa ? 't' : ''); m.needsUpdate = true; });
}
// ---------- a continuação do córrego fora do modelo (Alta). O chão e a mata dos arredores são os da peça cidade.js, nos dois modos
async function loadEntorno() {
  try {
    const E = await lerArquivo(M.pacote ? 'entorno.bin' : 'entorno.json');
    HQ.entOK = true;
    if (E.agua) { const wm = new THREE.Mesh(triplanarGeo(unindex(dec(E.agua.p), dec(E.agua.i)), SOLID.agua.userData.tile), SOLID.agua); margemDaAgua(wm.geometry); wm.receiveShadow = true; wm.renderOrder = 2; wm.userData.noAO = true; wm.geometry.computeBoundingSphere(); AGUAS.push(wm);
      addTo('ent', wm, { disc: 'Córrego (fora do modelo)', t: 'Córrego – continuação', rows: [['Traçado', 'levantamento do córrego e, além dele, o curso do OpenStreetMap (waterway=stream)'], ['Água', 'nível do levantamento prolongado pela declividade média; canal de 2 m ilustrativo']], src: 'Lev Canal Teotonio · OpenStreetMap (ODbL)' }); }
    if (clipOn) applyClip(true); envK(); tileVer++; invalidar(3); invalidarSombra();
  } catch (e) { console.warn('Entorno ilustrativo não carregado:', e && e.message); }
}
MATO.plantar(feat('arvores').filter(a => a && a.p).map((a, k) => {
  const sp = VERDE.especieDe(a.especie); const r = rng(100 + k); const H = VERDE.ESPECIES[sp].h * (0.9 + r() * .2); const cr = Math.max(1.8, Math.min(3.2, (a.copa || 4) / 2));
  return { sp, p: a.p, H, cr, rot: r() * 6.283, muda: true, info: { disc: 'Paisagismo', t: a.especie || 'Árvore', rows: [['Nome científico', a.cientifico || '—'], ['Porte', a.porte || '—'], ['Plantio', 'muda com 1,30 m, DAP ≥ 3 cm'], ['Altura no modelo', `${fmt(H, 1)} m (adulta, ilustrativa)`]], src: 'DE-VM-TV-01-5L-105-2' } };
}), 'pai');
MATO.plantar(feat('arvores_exist').filter(a => a && a.p).map((a, k) => {
  const r = rng(900 + k); const d = +a.d || 0; const cr = d > 1.5 ? Math.max(1.5, Math.min(5, d / 2)) : 2.4; const H = VERDE.ESPECIES._exist.h * (0.85 + r() * .3) * Math.max(.8, Math.min(1.4, cr / 2.5));
  const rem = /remo|supr|cort|erradic|transpl/i.test(a.situacao || '');
  return { sp: '_exist', p: a.p, H, cr, rot: r() * 6.283, tinta: rem ? [1.3, .92, .55] : null,
    info: { disc: 'Cadastro existente', t: 'Árvore existente', rows: [['Situação', a.situacao || '—'], ['Diâmetro (cadastro)', d ? `${fmt(d, 2)} m` : '—'], ['Altura no modelo', `${fmt(H, 1)} m (ilustrativa)`]], src: 'Levantamento 5T (ÁRVORE)' } };
}), 'exi');

let GENTE = null;   // carros, ônibus e pessoas (vida.js)
// ---------- illustrative elements (NOT part of the project): shrubs, cars, buses, people — layer "ilus"
{
  const ILUS = (t, extra = []) => ({ disc: 'Ilustrativo', t, rows: [['Observação', 'elemento ilustrativo para dar escala e realismo — não faz parte do projeto'], ...extra], src: 'modelo' });
  const place = (p, azDeg, pitchDeg = 0, sx = 1, sy = 1, sz = 1) => { _o.position.copy(V(p[0], p[1], p[2])); _o.rotation.set((pitchDeg || 0) * Math.PI / 180, bearingRot(azDeg || 0), 0, 'YXZ'); _o.scale.set(sx, sy, sz); _o.updateMatrix(); return _o.matrix; };
  // veículos e pessoas: js/modelo3d/vida.js
  {
    const obst = []; for (const [k, r] of [['postes', .5], ['postes_exist', .5], ['placas', .42], ['colunas', .5], ['totens', .6], ['controladores', .7], ['arvores', .55], ['arvores_exist', .7]]) for (const o of feat(k)) if (o && Array.isArray(o.p) && fin(o.p[0])) obst.push([o.p[0], o.p[1], r]);
    GENTE = VIDA.criarVida(await VIDA_PACOTE, { carros: feat('carros'), onibus: feat('onibus'), pessoas: feat('pessoas'), abrigos: feat('abrigos'), obstaculos: obst, V, alta: Q_ALTA, renderer, altura: ngZ, piso: pisoEm });
    const iV = ILUS('Veículo (ilustrativo)'), iP = ILUS('Pessoa (ilustrativa)');
    if (GENTE) for (const im of GENTE.malhas) addInst('ilus', im, Array(im.instanceMatrix.count).fill(im.material.name === 'roupa' ? iP : iV), false);
  }
  // shrubs (canteiros and surrounding terrain)
  const shr = feat('arbustos');
  MATO.arbustos(shr.map(a => ({ p: a.p, s: a.s || 1, v: a.v || 0, r: (a.r || 0) * Math.PI / 180, info: ILUS('Arbusto / vegetação (ilustrativo)') })), 'ilus');
}

// postes, placas, semáforos, abrigos, gradil, tubos, tampões e rótulos: js/modelo3d/mobiliario.js
const { TUBOS, materiais: MOB_MAT } = MOBI.montar({ THREE, BGU: { mergeGeometries }, M, V, ALN, alta: Q_ALTA, fmt, feat, addTo, addInst, ajRow, bearingRot, instMatrix, axisBearing, mGlass, mLens, grupo: GRP });
// existing cadastre
{
  const geos = [];
  for (const P of feat('muros')) { if (!P || P.length < 2) continue; const pos = [], uv = [], idx = []; let acc = 0; const h = 2.0; for (let i = 0; i < P.length; i++) { if (i) acc += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); const a = V(P[i][0], P[i][1], P[i][2] - .2), b = V(P[i][0], P[i][1], P[i][2] + h); pos.push(a.x, a.y, a.z, b.x, b.y, b.z); uv.push(acc / 2.4, 0, acc / 2.4, (h + .2) / 2.4); if (i) { const k = 2 * (i - 1); idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); geos.push(g.toNonIndexed()); }
  if (geos.length) { const g = mergeGeometries(geos); g.computeVertexNormals(); const m = MAT.muro; m.side = THREE.DoubleSide; const mesh = new THREE.Mesh(g, m); mesh.castShadow = mesh.receiveShadow = true; addTo('exi', mesh, { disc: 'Cadastro existente', t: 'Muros e divisas de lote', rows: [['Altura', '2,0 m (adotada – não consta)']], src: 'Levantamento 5T (ALINHAMENTO)' }); }
  const eg = [];
  for (const b of feat('edif')) { const P = b && b.p; if (!P || P.length < 3) continue; const pts = P.map(q => new THREE.Vector2(q[0], q[1])); if (pts[0].distanceTo(pts[pts.length - 1]) < .01) pts.pop(); if (pts.length < 3) continue;
    const zb = Math.min(...P.map(q => q[2] ?? 0)); const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: 6, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.translate(0, zb - .1, 0); eg.push(g.index ? g.toNonIndexed() : g); }
  if (eg.length) { const g = mergeGeometries(eg); g.computeVertexNormals(); const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0xd8cfc2, roughness: .9 })); mesh.castShadow = mesh.receiveShadow = true;
    addTo('exi', mesh, { disc: 'Cadastro existente', t: 'Edificações (contorno do levantamento)', rows: [['Quantidade', String(eg.length)], ['Altura', '6 m (ilustrativa – não levantada)']], src: 'Levantamento 5T (EDIFICAÇÃO)' }); }
}

// ---------- JUNTAR O QUE É ESTÁTICO (menos chamadas de desenho)
/* Placa, semáforo, tubo, abrigo, tampão: cada peça era um objeto, e cada objeto
   uma chamada de desenho — 834 só nas placas e semáforos, 421 na drenagem (um
   tubo eram 6). No celular, o que pesa no quadro é o NÚMERO de chamadas, não
   os triângulos. Aqui as peças de um grupo que usam o mesmo material viram UMA
   malha, e cada triângulo guarda de qual ficha veio (faceB → infos): o toque, a
   busca (com a caixa da peça guardada) e as camadas continuam iguais. Só o que
   nasce do índice: superfícies dos trechos (TOP/READ), instanciados, sprites e
   linhas ficam como estão. */
const usaUV = m => ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'alphaMap', 'bumpMap', 'emissiveMap'].some(k => m[k]);
function consolidar(gid) {
  const G = GRP[gid]; if (!G) return 0; G.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(G.matrixWorld).invert(), lotes = new Map(), infos = [], tops = [];
  for (const top of [...G.children]) {
    const pecas = [], soltos = []; let fora = false;
    top.traverse(o => { if (o.isInstancedMesh || (o.isMesh && (Array.isArray(o.material) || o.userData.stype || o.userData.noAO))) fora = true;
      else if (o.isSprite || o.isPoints || o.isLine) soltos.push(o); else if (o.isMesh) pecas.push(o); });
    if (fora || !pecas.length || !top.visible || (top.isSprite || top.isPoints || top.isLine)) continue;
    const I = top.userData.info || null, ii = I ? infos.push(I) - 1 : -1;
    // e por trecho de 400 m da avenida: uma malha do tamanho da obra inteira não sairia nunca do quadro (recorte de visão)
    // e faria o raio do toque e do zoom testar todos os triângulos dela
    const box = new THREE.Box3().setFromObject(top), c = box.getCenter(new THREE.Vector3()), cel = Math.floor((c.x * Uv[0] - c.z * Uv[1]) / 400);
    for (const o of pecas) {
      if (!o.visible) continue;
      const m = o.material, uv = usaUV(m), k = m.uuid + '|' + o.castShadow + '|' + o.receiveShadow + '|' + o.renderOrder + '|' + cel;
      let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      for (const a of Object.keys(g.attributes)) if (!(a === 'position' || a === 'normal' || (a === 'uv' && uv) || (a === 'color' && m.vertexColors))) g.deleteAttribute(a);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (uv && !g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      let L = lotes.get(k); if (!L) lotes.set(k, L = { m, cast: o.castShadow, recv: o.receiveShadow, ord: o.renderOrder, geos: [], faces: [] });
      L.geos.push(g); L.faces.push([ii, g.attributes.position.count / 3]);
    }
    tops.push({ top, ii, box, soltos });
  }
  if (!tops.length) return 0;
  const porInfo = new Map();
  for (const L of lotes.values()) {
    const g = mergeGeometries(L.geos); if (!g) continue; L.geos.forEach(x => x.dispose());
    const faceB = new Int32Array(g.attributes.position.count / 3); let f = 0;
    for (const [ii, n] of L.faces) { faceB.fill(ii, f, f + n); f += n; }
    g.computeBoundingSphere(); g.computeBoundingBox();
    const mesh = new THREE.Mesh(g, L.m); mesh.castShadow = L.cast; mesh.receiveShadow = L.recv; mesh.renderOrder = L.ord;
    mesh.userData.faceB = faceB; mesh.userData.infos = infos; mesh.name = gid + ':' + (L.m.name || L.m.type);
    G.add(mesh); pickables.push(mesh);
    for (const [ii] of L.faces) if (ii >= 0 && !porInfo.has(ii)) porInfo.set(ii, mesh);
  }
  for (const { top, ii, box, soltos } of tops) {
    // o rótulo (sprite) da estaca não se junta: sai do grupo da peça e fica no da camada, com a mesma ficha
    for (const o of soltos) { G.attach(o); if (ii >= 0) { o.userData.info = infos[ii]; pickables.push(o); } }
    G.remove(top); const j = pickables.indexOf(top); if (j >= 0) pickables.splice(j, 1);
    for (const e of searchIdx) if (e.o === top) { e.box = box; e.o = porInfo.get(ii) || soltos[0] || G; }
  }
  return tops.length;
}
{ const t0 = performance.now(); const n = ['siv', 'dre', 'urb', 'sih', 'est'].reduce((a, g) => a + consolidar(g), 0);
  window.__consolidados = { pecas: n, ms: Math.round(performance.now() - t0) }; }

// ---------- módulos de fora (js/modelo3d/modulos.js): o visor empresta a cena, a busca e o toque
const MODS = criarModulos(MODS_DEF, { THREE, M, V, ALN, camera, controls, renderer, scene, alta: Q_ALTA, versao: VER, grupo: GRP, addTo, lerArquivo, invalidar, invalidarSombra, fundoReal: on => fundoReal(on),
  piso: (x, y) => { const h = sampleTop(x, y, TOP); return !!h && !/^terreno/.test(h.o.userData.stype || ''); },   // há pista, calçada ou canteiro de projeto ali
  gz: (x, y) => { const h = sampleTop(x, y, TOP); return h ? h.z : groundZ(x, y); },
  noProjeto: window.__noProjeto = (x, z) => { const t = MODELO.mMod.value.image, c = MODELO.cMod.value; if (!t || t.width < 2) return false; const u = Math.floor((x - c.x) / c.z * t.width), v = Math.floor((c.y - z) / c.w * t.height); return u >= 0 && v >= 0 && u < t.width && v < t.height && t.data[(v * t.width + u) * 4 + 1] > 127; },   // piso de projeto (o verde da planta do modelo)
  casas: CASAS, rua: (x, y) => aRua(x, y),     // o desenho das fachadas e a distância até o eixo (entorno medido)
  esconder: (id, sim) => { if (GRP[id]) { GRP[id].visible = !sim; const c = $('L_' + id); if (c) c.checked = !sim; invalidarSombra(); invalidar(); } },
  // para quem SUBSTITUI peças do modelo: a máscara de chão, as peças tocáveis e o leitor de .bin
  modeloPronto: () => new Promise(r => { const v = () => carregando ? setTimeout(v, 200) : r(); v(); }),
  dados: new URL(BASE, location.href).href, pickables, MASC_GLSL, MASCARA, painel: $('views'), voar: (p, q) => { pressView(null); stopDrive(); flyTo(V(...p), V(...q)); }, avisarApp,
  selo: (s, gravar) => selar(s, gravar), gravador: { iniciar: (nome, aviso) => gravacaoIniciar(nome, aviso), fim: s => gravacaoFim(s) },
  lerPacote: async u => { const r = await fetch(u); if (!r.ok) throw new Error('HTTP ' + r.status); return desempacotar(await gunzip(await r.arrayBuffer())); },
  /** some com as peças repetidas (árvore, carro, arbusto) cujo pé cai em testa(x, z); devolve quem as repõe */
  semInstancias: (camadas, testa) => {
    // a mesma peça pode ser tirada por dois módulos (o entorno e o cronograma da escola): só volta quando o último a soltar
    const volta = [MATO.tirar(camadas, testa)], m = new THREE.Matrix4(), zero = new THREE.Matrix4().makeScale(0, 0, 0);
    for (const id of camadas) GRP[id]?.traverse(o => { if (!o.isInstancedMesh || o.userData.mato) return; const F = o.userData.tiradas ??= new Map(), g = [];
      for (let i = 0; i < o.count; i++) { const ja = F.get(i); if (ja) m.copy(ja.m); else o.getMatrixAt(i, m); const e = m.elements; if (!(e[0] || e[1] || e[2]) || !testa(e[12], e[14])) continue;
        g.push(i); if (ja) ja.n++; else { F.set(i, { m: m.clone(), n: 1 }); o.setMatrixAt(i, zero); } }
      if (g.length) { o.instanceMatrix.needsUpdate = true; volta.push(() => { for (const i of g) { const q = F.get(i); if (q && !--q.n) { o.setMatrixAt(i, q.m); F.delete(i); } } o.instanceMatrix.needsUpdate = true; }); } });
    return () => volta.splice(0).forEach(f => f()); },
  mascara: (qual, tex, caixa) => { const m = MASCARA['m' + qual], c = MASCARA['c' + qual].value, antes = m.value, vt = c.clone(); m.value = tex; c.set(...caixa);
    if (qual === 'Ent') { const limpa = () => { if (m.value !== tex) return; window.__semSuposto = CH.semSuposto(tex, caixa, GRP.med, ['FU-R', 'FU-M', 'FU-B']); medirBeira(); invalidar(3); }; setTimeout(limpa, 0); }   // o módulo entra na cena logo depois de pedir a máscara
    return () => { m.value = antes; c.copy(vt); }; },
  tirar: o => { const no = x => { while (x) { if (x === o) return true; x = x.parent; } return false; };
    for (let i = pickables.length - 1; i >= 0; i--) if (no(pickables[i])) pickables.splice(i, 1);
    for (let i = searchIdx.length - 1; i >= 0; i--) if (no(searchIdx[i].o)) searchIdx.splice(i, 1); } });
window.__mods = MODS;
window.addEventListener('pagehide', e => { if (!e.persisted) MODS.descartar(); });

// ---------- title, layers UI
// no celular o título cabe inteiro: o que vem depois do travessão desce para a linha de baixo
const TITULO = (M.title || 'Modelo 3D').split(' — '), SUBT = telaDeCelular() ? [...TITULO.slice(1).map(t => t[0].toUpperCase() + t.slice(1)), ...(M.subtitle || '').split(' · ').filter(t => /^P[DE] /.test(t))].join(' · ') || M.subtitle || '' : M.subtitle || '';
$('ttl').textContent = telaDeCelular() ? TITULO[0] : M.title || 'Modelo 3D'; $('ttl').title = M.title || ''; $('sub').textContent = SUBT;
$('tbPD').textContent = ALN.PD ? `${estStr(ALN.PD.m0)} → ${estStr(ALN.PD.m1)}` : '—';
$('tbPE').textContent = ALN.PE ? `${estStr(ALN.PE.m0)} → ${estStr(ALN.PE.m1)}` : '—';
const lyrlist = $('lyrlist');
/* o painel diz o que cada camada É, em grupos: o código da disciplina (5F, 5H…)
   só quem projeta lê */
const LYR_DIZ = { geo: 'guias, sarjetas, canteiros e muros', pav: 'asfalto, piso de concreto e ciclovia', urb: 'calçadas, rampas, piso tátil e abrigos', pai: 'árvores e grama do projeto', dre: 'tubos, poços, bocas de lobo e bueiro',
  sih: 'faixas, setas e travessias pintadas', siv: 'placas, colunas e focos de semáforo', ilu: 'postes e luminárias', ter: 'terreno levantado, cortes e aterros', exi: 'o que já existia, do levantamento', edi: 'casas e prédios em volta',
  est: 'plaquinhas com a estaca e a cota', rdo: 'estacas com serviço no app', fot: 'pinos nas estacas com foto', ilus: 'só para dar escala', ent: 'bairro e mata até o horizonte' };
const LYR_GRUPO = l => ['rdo', 'fot', 'est'].includes(l.id) ? 1 : ['geo', 'pav', 'urb', 'pai', 'dre', 'sih', 'siv', 'ilu', 'ter'].includes(l.id) ? 0 : 2;
const verCamada = (id, on) => { GRP[id].visible = on; $('L_' + id).checked = on; };
['Projeto da avenida', 'Obra', 'Em volta'].forEach((nome, gi) => {
  const h = document.createElement('h2'); h.textContent = nome; lyrlist.appendChild(h);
  for (const l of LYR.filter(l => LYR_GRUPO(l) === gi)) {
    const row = document.createElement('label'); row.className = 'lyr'; row.htmlFor = 'L_' + l.id;
    row.innerHTML = `<span class="sw" style="background:${l.sw}"></span><span class="nm">${l.name.replace(/ \((ilustrativo|terreno e vegetação|OSM\/PMSP|RDO)\)/, '')}<small>${LYR_DIZ[l.id] || ''}</small></span><span class="code">${l.code === '—' ? '' : l.code}</span><input type="checkbox" id="L_${l.id}" ${l.on ? 'checked' : ''}>`;
    lyrlist.appendChild(row); row.querySelector('input').addEventListener('change', ev => { if (l.id === 'ent') soProjeto(false); GRP[l.id].visible = ev.target.checked; invalidarSombra(); invalidar(); });
    if ((l.id === 'rdo' || l.id === 'fot') && !EMBED) row.hidden = true;   // fora do app não há RDO para mostrar
  }
});
/* "Só o projeto": a rua, a casa e a mata inventadas em volta também saem; fica o terreno, para a avenida não boiar no vazio */
let repoeEnt = null;
function soProjeto(on) {
  if (LONGE && LONGE.volumes) { for (const m of LONGE.volumes) m.visible = !on; CIDADE.uCiLiga.value = on || FUNDO_REAL ? 0 : 1; }
  if (repoeEnt) { repoeEnt(); repoeEnt = null; } if (on) repoeEnt = MATO.tirar(['ent'], () => true); invalidarSombra(); invalidar();
}
$('lyrTudo').onclick = () => { soProjeto(false); for (const l of LYR) verCamada(l.id, l.on); setOpacity(1); invalidarSombra(); };
$('lyrProj').onclick = () => { soProjeto(true); for (const l of LYR) verCamada(l.id, l.on && LYR_GRUPO(l) !== 2 || l.id === 'ent'); invalidarSombra(); };
let ABRE = null;   // a abertura (abertura.js), enquanto a imagem está na frente do 3D
const hud = $('hud'); const tHud = $('toggleHud');
function fecharPainel() { if (telaDeCelular() && !hud.classList.contains('collapsed')) tHud.click(); }   // o painel aberto tapa o 3D inteiro no celular: quem mandou ir a um lugar quer ver o lugar
// a mesma condição do CSS (modelo3d.html): em pé pela largura, deitado pelo dedo e pela altura
function telaDeCelular() { return window.matchMedia('(max-width:760px),(pointer:coarse) and (max-height:500px)').matches; }
tHud.addEventListener('click', () => { const c = hud.classList.toggle('collapsed'); tHud.setAttribute('aria-expanded', String(!c)); $('toggleHudT').textContent = c || !telaDeCelular() ? 'Camadas' : 'Fechar'; });
if (!telaDeCelular() && !EMBED) hud.classList.remove('collapsed');   // dentro do app o painel nasce recolhido: a tela é do modelo
/* COM A PISTA TRANSLÚCIDA o que se via por baixo dela era o chão medido de antes da obra (com as emendas em riscos claros), que tapava os
   tubos, e o vazio cor de céu. No lugar: a terra escura do fundo da vala, a rede, e o córrego de água turva dentro do bueiro de concreto. */
let raioX = false, leito = null; const semChao = new WeakMap(), U_ACESO = { value: 0 };
{ const m = SOLID.agua, ob = m.onBeforeCompile, ck = m.customProgramCacheKey; m.onBeforeCompile = (sh, r) => { ob.call(m, sh, r); sh.uniforms.uAceso = U_ACESO; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uAceso;').replace('mix(1., .03, tu)', 'mix(1., mix(.03, 1.5, uAceso), tu)'); }; m.customProgramCacheKey = () => ck.call(m) + '|aceso'; }
function chaoDaRede(on) {
  for (const e of MODS.lista) for (const g of e.postos || []) { const a = g.userData.api; if (a && a.mostrar && a.regioes && !!semChao.get(a) !== on) { semChao.set(a, on); a.mostrar('corte_projeto', !on); } }
  if (on === raioX) return; raioX = on; const A = SOLID.agua; A.envMapIntensity = on ? .06 : .5; A.specularIntensity = on ? .12 : .5; A.clearcoat = 0; U_ACESO.value = on ? 1 : 0;
  MAT.dren.opacity = on ? .2 : 1; MAT.dren.depthWrite = !on; MAT.dren.needsUpdate = true;
  if (on && !leito && ALN.PD) { const P = [], I = [], L = [-75, -48, -24, 0, 24, 48, 70]; let n = 0; for (let m = ALN.PD.m0; m <= ALN.PD.m1; m += 10) { const p = ALN.PD.pos(m), d = ALN.PD.dir(m), z = ALN.PD.z(m); if (!fin(z)) continue; for (const t of L) { const v = V(p[0] + d[1] * t, p[1] - d[0] * t, z - 7); P.push(v.x, v.y, v.z); } if (n) for (let k = 0; k < L.length - 1; k++) { const a = (n - 1) * L.length + k, b = a + L.length; I.push(a, a + 1, b, b, a + 1, b + 1); } n++; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, side: THREE.DoubleSide }); CH.veste(m, 'solo'); leito = new THREE.Mesh(g, m); leito.name = 'leito'; leito.raycast = () => { }; leito.receiveShadow = false; scene.add(leito); }
  if (leito) leito.visible = on;
}
function setOpacity(v) {
  const list = [...SURF_MATS, 'barreira', 'sk_cbuq', 'sk_bgtc', 'sk_bgs', 'sk_ccr', 'sk_brita', 'sk_subleito', 'sk_solo', 'sk_humus', 'sk_concreto', 'sk_cmagro'];
  for (const k of list) { const m = MAT[k]; if (!m) continue; m.transparent = v < 1; m.opacity = k.startsWith('sk_') ? v * .55 : v; m.depthWrite = v >= 1; m.needsUpdate = true; }
  for (const m of Object.values(PAINT)) { m.transparent = v < 1; m.opacity = Math.min(1, v + .2); m.needsUpdate = true; }
  // com a superfície transparente, a rede acende: poço claro, boca de lobo laranja, tubo azul por cima (corte.js)
  const ac = v < .95;
  for (const [m, e, k] of [[MAT.drenPV, 0xdfeaf2, .62], [MAT.drenBL, 0xff7a10, .72], [MAT.dren, 0x8f8470, .10]]) { m.emissive.setHex(ac ? e : 0); m.emissiveIntensity = ac ? k : 0; if (m.transparent !== ac) { m.transparent = ac; m.needsUpdate = true; } }
  if (GRP.dre.userData.aceso !== ac) { GRP.dre.userData.aceso = ac; for (const o of GRP.dre.children) if (o.isMesh && [MAT.drenPV, MAT.drenBL, MAT.dren].includes(o.material)) o.renderOrder = ac ? 6 : 0; }
  redeAcesa(ac); chaoDaRede(ac);
  $('opacv').textContent = Math.round(v * 100) + '%'; $('opac').value = Math.round(v * 100);
}
$('opac').addEventListener('input', e => setOpacity(e.target.value / 100));
$('ext').addEventListener('change', e => window.__setExt(e.target.checked));
const tA = $('tAdult'), tM = $('tMuda');
function treeMode(adult) { tA.setAttribute('aria-pressed', adult); tM.setAttribute('aria-pressed', !adult); MATO.modo(adult); }
tA.onclick = () => treeMode(true); tM.onclick = () => treeMode(false);
// premissas (index.sources)
{
  const TAGL = { ok: 'projeto', est: 'estimado', ad: 'adotado' }; const rows = [];
  for (const s of M.sources || []) { const [tema, tag, txt] = s; const piece = `<span class="tag ${TAGL[tag] ? tag : 'ad'}">${TAGL[tag] || esc(tag)}</span>${esc(txt)}`; const last = rows[rows.length - 1]; if (last && last.tema === tema) last.html += ' ' + piece; else rows.push({ tema, html: piece }); }
  const o = ALN.PD ? ALN.PD.proj([0, 0]) : null; const oEst = o && o[2] < 1 ? ` em PD ${estStr(o[0])}` : '';
  if (!rows.some(r => /coordenad/i.test(r.tema))) rows.push({ tema: 'Coordenadas', html: `UTM do projeto (origem do modelo${oEst} = E ${fmt(M.origin.E)} · N ${fmt(M.origin.N)} · cota ${fmt(Z0)}). Cotas em metros.` });
  $('premBody').innerHTML = rows.map(r => `<tr><td>${esc(r.tema)}</td><td>${r.html}</td></tr>`).join('');
  if (ALN.PD) $('qHint').textContent = `Quantidades geométricas do modelo (PD ${axisRange('PD')}). Servem para conferência e não substituem a memória de cálculo da medição.`;
}
const prem = $('premissas');
$('openPrem').onclick = () => { prem.hidden = false; $('closePrem').focus(); };
$('closePrem').onclick = () => prem.hidden = true; prem.addEventListener('click', e => { if (e.target === prem) prem.hidden = true; });

/* OLHO LIVRE: a câmera calculada (estaca, seção) caía dentro da copa ou da casa que o entorno pôs ali. Cinco raios saem dela para o alvo;
   se algum bate cedo, gira em volta do alvo e, no fim, sobe. A primeira posição limpa vale; sem nenhuma, a menos tapada. */
const olhoRay = new THREE.Raycaster(), OLHO_EM_VOLTA = [[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1], [0, 1, 0], [0, -1, 0], [.6, -.5, .6], [-.6, -.5, -.6]].map(a => new THREE.Vector3(...a).normalize());
function olhoLivre(cam, alvo) {
  const off = cam.clone().sub(alvo), D = off.length(), alvos = [], Y = new THREE.Vector3(0, 1, 0); let melhor = null;
  for (const id in GRP) { if (!GRP[id].visible || ['ilus', 'rdo', 'fot', 'est', 'dre'].includes(id)) continue; GRP[id].traverseVisible(o => { if (o.isMesh && !o.userData.mato && !(o.userData.info && o.userData.info.chave)) alvos.push(o); }); }
  const copas = MATO.copas();
  for (const [giro, alto] of [[0, 1], [.5, 1], [-.5, 1], [1, 1.1], [-1, 1.1], [0, 1.7], [Math.PI, 1.2], [.6, 1.9], [-.6, 1.9], [0, 2.6]]) {
    const o = off.clone().applyAxisAngle(Y, giro); o.y *= alto; o.setLength(D * (alto > 1.5 ? 1.15 : 1)); const c = alvo.clone().add(o), lado = new THREE.Vector3().crossVectors(o, Y).normalize(); let tapa = 0;
    for (const k of copas) { const dx = c.clone().sub(k.c); if (dx.length() < k.r + 2.5) tapa += 3; else { const u = o.clone().negate().normalize(), t = -dx.dot(u); if (t > 0 && t < D * .7 && dx.addScaledVector(u, t).length() < k.r * .8) tapa += 1; } }
    for (const u of OLHO_EM_VOLTA) { olhoRay.set(c, u); olhoRay.near = 0; olhoRay.far = 3; if (olhoRay.intersectObjects(alvos, false).length) tapa += 2; }
    for (const [x, y] of [[0, 0], [-1, 0], [1, 0], [0, .8], [0, -.5]]) { const q = alvo.clone().addScaledVector(lado, x * D * .22).add(new THREE.Vector3(0, 1 + y * D * .16, 0)), u = q.sub(c).normalize(); olhoRay.set(c, u); olhoRay.near = 0; olhoRay.far = D * .62; if (olhoRay.intersectObjects(alvos, false).length) tapa++; }
    if (!melhor || tapa < melhor.tapa) melhor = { tapa, c }; if (!tapa) break;
  }
  OLHO = { cam: cam.clone(), alvo: alvo.clone(), foi: melhor.c.clone(), n: pecasDoEntorno(), em: performance.now() }; return melhor.c;
}
/* o entorno medido chega DEPOIS do voo (abre com a câmera perto): confere de novo, enquanto ninguém mexeu na câmera */
const pecasDoEntorno = () => GRP.med.children.reduce((n, g) => n + 1 + g.children.reduce((k, o) => k + 1 + o.children.length, 0), 0);
let OLHO = null; controls.addEventListener('start', () => { OLHO = null; });
function olhoRever(now) {
  if (!OLHO || now - OLHO.em < 500) return; if (corteLigado || drive.on || now - OLHO.em > 30000) { OLHO = null; return; }
  if (tween || pecasDoEntorno() === OLHO.n) return; if (camera.position.distanceTo(OLHO.foi) > .5) { OLHO = null; return; }
  const { cam, alvo, foi } = OLHO, tgt = controls.target.clone(), novo = olhoLivre(cam, alvo); if (novo.distanceTo(foi) > .5) flyTo(novo, tgt, true);
}
// ---------- views + trechos
let tween = null, focusHint = null;
const marker = new THREE.Group(); scene.add(marker);   // a estaca aonde se foi (Ir para estaca, Seção)
const hint = (x, y) => { focusHint = { p: [x, y], t: performance.now() }; };
function flyTo(p1, q1, noCorte) { if (corteLigado && !noCorte) pressView(null); tween = { t0: performance.now(), p0: camera.position.clone(), q0: controls.target.clone(), p1, q1 }; hint(q1.x, -q1.z); }
const VIEWNAME = { geral: 'Visão geral', pedestre: 'Esquina', motorista: 'Motorista', drenagem: 'Drenagem', corte: 'Corte das camadas', muro: 'Muro E', planta: 'Planta', corrego: 'Córrego' };
const VIEWS = {};
for (const [k, v] of Object.entries(M.views || {})) { if (!v || !v.pos || !v.tgt) continue; VIEWS[k] = { pos: V(...v.pos), tgt: V(...v.tgt), opac: v.opac ?? 1, layers: v.layers || {}, nome: v.nome || VIEWNAME[k] || (k[0].toUpperCase() + k.slice(1)) }; }
if (!Object.keys(VIEWS).length) { const E = M.extent || { xmin: -50, xmax: 50, ymin: -50, ymax: 50 }; const cx = (E.xmin + E.xmax) / 2, cy = (E.ymin + E.ymax) / 2, R = Math.max(E.xmax - E.xmin, E.ymax - E.ymin); VIEWS.geral = { pos: V(cx - Uv[0] * R * .5 + Rv[0] * R * .45, cy - Uv[1] * R * .5 + Rv[1] * R * .45, R * .45), tgt: V(cx, cy, 3), opac: 1, layers: {}, nome: 'Visão geral' }; }
const vbar = $('views');
ABERTURA.barraDeVistas(vbar, VIEWS, k => goView(k));   // os botões que já estavam na tela são adotados, com a miniatura
let corteLigado = null, corteEscondeu = [], vistaCam = null;   // carro e placa de estaca cortados ao meio não ajudam a ler a camada: somem no corte e voltam depois
/* CORTE DAS CAMADAS: a vista corta a pista de verdade numa estaca com pavimento rígido, asfalto,
   ciclovia e passeio (a tampaDaFatia desenha as camadas da mesma STRUCT da seção). Sai ao trocar
   de vista, de trecho ou de estaca. A estaca e a câmera estão em LUZ.VISTAS (corte). */
const FATIA_VISTA = c => ({ ...c, prof: c.prof || 3.2 });
function corteDaVista(k) {
  const f = k === 'corte' ? camVista(k).fatia : null;
  if (!f && !corteLigado) return;
  const camada = (id, on) => { GRP[id].visible = on; const c = $('L_' + id); if (c) c.checked = on; };
  if (f && !corteLigado) { corteEscondeu = ['ilus', 'est'].filter(id => GRP[id].visible); corteEscondeu.forEach(id => camada(id, false)); }
  if (!f) { corteEscondeu.forEach(id => camada(id, true)); corteEscondeu = []; }
  corteLigado = f || null;
  fatiaConfig(f ? FATIA_VISTA(f) : null);
}
// o bairro de longe é inventado e, do alto, parece levantamento: as duas vistas do alto dizem isso
let vistaAberta = false;   // a primeira vista não corre a barra: ela nasce mostrando o Apresentar
const DO_ALTO = new Set(['geral', 'planta']);
function marcarVista(k) { for (const b of vbar.querySelectorAll('.chip:not(.mov)')) if (b.id !== 'apresBtn' || k == null) b.setAttribute('aria-pressed', b.dataset.view === k && k != null); $('ilusAviso').hidden = !DO_ALTO.has(k) || !GRP.ent && !GRP.edi; }
/* O botão marcado é a vista em que a câmera ESTÁ: quem girou, andou ou parou a apresentação no meio saiu dela.
   O corte e a drenagem são também um estado da cena (pista aberta, superfície transparente): valem enquanto ele valer. */
function conferirVista() {
  if (tween || APRES.on || drive.on || corteLigado || goView.antes) return;
  const a = new THREE.Vector3(), b = new THREE.Vector3(); let achada = null;
  for (const k in VIEWS) { if (k === 'corte' || k === 'drenagem') continue; const c = camVista(k), d = c.pos.distanceTo(c.tgt);
    if (camera.position.distanceTo(c.pos) < d * .05 && a.subVectors(c.tgt, c.pos).angleTo(b.subVectors(controls.target, camera.position)) < .05) { achada = k; break; } }
  marcarVista(achada);
}
let _cv = 0; const conferirLogo = () => { clearTimeout(_cv); _cv = setTimeout(conferirVista, 450); };
for (const ev of ['pointerup', 'wheel']) renderer.domElement.addEventListener(ev, conferirLogo, { passive: true });
function pressView(k) { corteDaVista(k); vistaCam = null; marcarVista(k); if (k) marker.clear(); for (const b of vbar.querySelectorAll('.chip[data-view]')) { const on = b.dataset.view === k; if (on && vistaAberta && vbar.scrollWidth > vbar.clientWidth) vbar.scrollTo({ left: b.offsetLeft - (vbar.clientWidth - b.offsetWidth) / 2, behavior: 'smooth' }); } }
/* A tela em pé vê uma fatia estreita da cena: cada vista tem a sua câmera para
   retrato e para paisagem (LUZ.VISTAS; sem ela, a do índice, recuada). */
const emPe = () => stage.clientWidth < stage.clientHeight * .85;
function camVista(k) {
  const v = VIEWS[k] || VIEWS.geral || Object.values(VIEWS)[0], L = (LUZ.VISTAS[OBRA_ID] || {})[k], c = L && (emPe() ? L.r || L.d : L.d);
  if (c && L.fatia && ALN.PD) {   // corte: a pista é aberta numa estaca e a câmera olha a face
    const m = L.fatia.m, p = ALN.PD.pos(m), d = ALN.PD.dir(m), z = ALN.PD.z(m), q = a => V(p[0] + d[0] * a[0] + d[1] * a[1], p[1] + d[1] * a[0] - d[0] * a[1], z + a[2]);
    return { pos: q(c[0]), tgt: q(c[1]), fatia: L.fatia };
  }
  if (c) return { pos: V(...c[0]), tgt: V(...c[1]) };
  const pos = v.pos.clone(); if (emPe()) pos.sub(v.tgt).multiplyScalar(LUZ.DIST_RETRATO).add(v.tgt);
  return { pos, tgt: v.tgt.clone() };
}
function sairDaVista(opaca = true) { for (const id in goView.antes) if (GRP[id].visible === false) { GRP[id].visible = goView.antes[id]; $('L_' + id).checked = goView.antes[id]; } goView.antes = null; if (opaca) setOpacity(1); }
function goView(k, instant) {
  const v0 = VIEWS[k]; if (!v0) return;
  // o que a vista anterior escondeu (as árvores, na Drenagem) volta ao sair dela — antes do corte, que esconde o que estiver à vista
  if (goView.antes) sairDaVista(false);
  const v = { ...v0, ...camVista(k) }; if (k === 'drenagem') { v.layers = { ilus: false, est: false, ilu: false, siv: false, ...v.layers }; v.opac = .44; } pressView(k); $('trechoSel').value = '';
  if (!instant && !RDO.sel) info.hidden = true;   // a ficha era do que estava à vista antes
  if (Object.keys(v.layers).length) { goView.antes = {}; for (const id in v.layers) if (GRP[id]) goView.antes[id] = GRP[id].visible; }
  setOpacity(v.opac); for (const l of LYR) { const want = v.layers[l.id] ?? (k === 'drenagem' ? l.on : null); if (want !== null && want !== undefined) { GRP[l.id].visible = want; $('L_' + l.id).checked = want; } }
  if (k === 'drenagem') { GRP.dre.visible = true; $('L_dre').checked = true; }
  vistaCam = k; invalidarSombra(); if (ABRE && !instant) ABRE.destino(v0.nome, k); else if (!instant) cortinaDaVista(k, v);
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (instant || reduce) { tween = null; camera.position.copy(v.pos); controls.target.copy(v.tgt); controls.update(); hint(v.tgt.x, -v.tgt.z); return; }
  flyTo(v.pos.clone(), v.tgt.clone(), true);
}
const TRECHOS = (M.trechos || []).filter(t => t && t.pos && t.tgt);
{ const ts = $('trechoSel'); ts.innerHTML = `<option value="">Ir para…</option>` + TRECHOS.map((t, i) => `<option value="${i}">${esc(t.nome)}${t.desc ? ' · ' + esc(t.desc) : ''}</option>`).join('');
  if (!TRECHOS.length) $('trechoRow').hidden = true;
  ts.addEventListener('change', () => { const t = TRECHOS[+ts.value]; if (ts.value === '' || !t) return; pressView(null); flyTo(V(...t.pos), V(...t.tgt)); if (ABRE) ABRE.destino(t.nome); fecharPainel(); }); }

// ---------- picking + readout
const ray = new THREE.Raycaster(); ray.layers.enable(1); const ndc = new THREE.Vector2();
const info = $('info');
function infoOf(o, iid) { if (o.userData.infos) return iid != null ? o.userData.infos[iid] : null; let x = o; while (x && !x.userData.info) x = x.parent; return x ? x.userData.info : null; }
function showInfo(I) {
  // estaca do RDO: marca no 3D e avisa o app (que abre a lista de lançamentos dela)
  const chave = I && I.chave ? I.chave : null;
  if (chave !== RDO.sel) { RDO.sel = chave; marcarSel(); }
  // as miniaturas são da estaca: outra coisa tocada, a faixa delas sai; a mesma estaca, ficam
  const fb = $('infoFotos');
  if (!chave || fb.dataset.chave !== chave) { fb.innerHTML = ''; fb.dataset.chave = chave || ''; fb.hidden = true;
    if (chave && PAI && I.fotos > 0) { const s = document.createElement('span'); s.className = 'aviso'; s.textContent = 'Carregando as fotos…'; fb.appendChild(s); fb.hidden = false; } }
  if (chave) avisarApp({ tipo: 'estaca', chave });
  RDO.aberta = chave;
  if (!I) { info.hidden = true; return; }
  preencherInfo(I);
}
function preencherInfo(I) {
  const chave = I.chave || null;
  // a linha curta da estaca ("Base · 101 lançamentos · último 19/11/25"): no celular é ela que aparece, no lugar da tabela
  $('infoLinha').textContent = I.linha || ''; info.classList.toggle('tem-linha', !!I.linha);
  const disc = $('infoDisc'); disc.textContent = I.disc || '';
  if (I.cor) { const sw = document.createElement('span'); sw.className = 'cor'; sw.style.background = String(I.cor); disc.prepend(sw); }
  $('infoT').textContent = I.t || '';
  const dl = $('infoDl'); dl.innerHTML = ''; for (const [k, v] of I.rows || []) { const dt = document.createElement('dt'); dt.textContent = k; const dd = document.createElement('dd'); dd.textContent = v; dl.append(dt, dd); }
  // botões que o app mandou junto (ver lançamentos, fotos, lançar aqui): o clique volta para o app
  const ac = $('infoAcoes'); ac.innerHTML = '';
  for (const [rot, acao, primario] of (PAI && I.acoes) || []) { const b = document.createElement('button'); b.type = 'button'; b.className = 'btn' + (primario ? ' primary' : ''); b.textContent = rot; b.onclick = () => avisarApp({ tipo: 'acao', acao, chave }); ac.appendChild(b); }
  ac.hidden = !ac.children.length;
  $('infoSrc').textContent = I.src ? 'Fonte: ' + I.src : ''; info.hidden = false;
}
$('infoX').onclick = () => { info.hidden = true; RDO.aberta = null; if (RDO.sel) { RDO.sel = null; marcarSel(); } $('infoFotos').dataset.chave = ''; };
let down = null;
renderer.domElement.addEventListener('pointerdown', e => { down = e.button === 0 ? [e.clientX, e.clientY] : null; APRES.engole = false; });   // info/measure: left click only (o ouvinte da apresentação, depois deste, marca o toque que a parou)
renderer.domElement.addEventListener('pointerup', e => {
  // o toque que parou a apresentação só devolveu a câmera: não abre a ficha do que estava embaixo
  if (APRES.engole) { APRES.engole = false; return; }
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return; const r = renderer.domElement.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  // o toque ATRAVESSA o ilustrativo (carro, pessoa, arbusto): quem toca a faixa da estaca com um carro em cima quer a estaca,
  // não a ficha "elemento ilustrativo"; só tocando o ilustrativo sozinho é que a ficha dele aparece
  ray.setFromCamera(ndc, camera); const hits = ray.intersectObjects(pickables.filter(isVis), true).filter(h => !renderer.clippingPlanes.length || renderer.clippingPlanes[0].distanceToPoint(h.point) >= 0);
  let hit = hits.find(h => !ehIlustrativo(h.object)) || hits[0];
  const hm = MODS.tocar(ray, { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height });   // escola e entorno medido
  if (hm && !(hit && hit.distance <= hm.dist)) hit = { object: { userData: { info: hm.info }, parent: null }, distance: hm.dist, point: hm.ponto };
  if (window.__measureClick && window.__measureClick(hit)) return;
  const pin = pinNoPonto(e.clientX, e.clientY, hit);
  if (pin != null) { showInfo(RDO.infos[pin]); return; }
  const fm = hit && MODS.toque(hit); if (fm) { showInfo(fm); return; }
  showInfo(hit ? infoOf(hit.object, hit.object.userData.faceB ? hit.object.userData.faceB[hit.faceIndex] : hit.instanceId) : null);
});
// ---------- mouse navigation (AutoCAD-style)
// wheel: zoom to the point under the cursor · left drag or Shift + wheel-button drag: orbit around the point under the cursor
// right drag or wheel-button drag: pan (the grabbed point follows the cursor) · touch: OrbitControls (unchanged)
const NAV = { mode: null, zoom: null, lt: 0 };
const NAV_K = Math.log(1 / 0.8) / 100, NAV_MIN = 0.6, NAV_MAX = 3000, NAV_PMIN = 0.002, NAV_PMAX = Math.PI * 0.495;
const _nv = new THREE.Vector3(), _nf = new THREE.Vector3(), _nr = new THREE.Vector3(), _nu = new THREE.Vector3(), _nq = new THREE.Quaternion(), _UP = new THREE.Vector3(0, 1, 0);
const navCv = renderer.domElement;
function navHit(cx, cy) {   // first visible surface under the screen point; else the horizontal plane at the target height
  const r = navCv.getBoundingClientRect(); ndc.set((cx - r.left) / r.width * 2 - 1, -(cy - r.top) / r.height * 2 + 1); ray.setFromCamera(ndc, camera);
  const h = ray.intersectObjects(READ.filter(isVis).concat(pickables.filter(isVis)), true).find(h => { const m = h.object.material; return !(m && m.transparent && m.opacity < .5); });
  if (h && h.distance < 4000) return { p: h.point.clone(), hit: true, d: h.distance };
  const o = ray.ray.origin, d = ray.ray.direction;
  if (d.y < -1e-3) { const t = (controls.target.y - o.y) / d.y; if (t > 0 && t < 4000) return { p: o.clone().addScaledVector(d, t), hit: false, d: t }; }
  const t = Math.max(5, camera.position.distanceTo(controls.target)); return { p: o.clone().addScaledVector(d, t), hit: false, d: t };
}
function navZoom(P, f) {   // scale camera and target about P: P stays under the cursor
  const dc = camera.position.distanceTo(P);
  if (f < 1 && dc * f < NAV_MIN) f = Math.min(1, NAV_MIN / dc);
  if (f > 1 && dc * f > NAV_MAX) f = Math.max(1, NAV_MAX / dc);
  if (Math.abs(f - 1) < 1e-6) return false;
  camera.position.sub(P).multiplyScalar(f).add(P); controls.target.sub(P).multiplyScalar(f).add(P); return true;
}
function navOrbit(P, dx, dy) {   // same angular speed as before; view kept between the top view and just above the horizon
  const h = navCv.clientHeight;
  _nq.setFromAxisAngle(_UP, -2 * Math.PI * dx / h);
  camera.position.sub(P).applyQuaternion(_nq).add(P); controls.target.sub(P).applyQuaternion(_nq).add(P);
  _nf.subVectors(controls.target, camera.position).normalize();
  const phi = Math.acos(THREE.MathUtils.clamp(-_nf.y, -1, 1)), d = THREE.MathUtils.clamp(phi - 2 * Math.PI * dy / h, NAV_PMIN, NAV_PMAX) - phi;
  if (Math.abs(d) < 1e-7) return;
  _nr.crossVectors(_nf, _UP).normalize(); _nq.setFromAxisAngle(_nr, d);
  _nv.copy(camera.position).sub(P).applyQuaternion(_nq).add(P);
  if (d > 0 && _nv.y < groundZ(_nv.x, -_nv.z) + 0.3) return;   // tilting would put the camera under the ground: stop there
  camera.position.copy(_nv); controls.target.sub(P).applyQuaternion(_nq).add(P);
}
function navPan(depth, dx, dy) {   // the grabbed point (at this depth along the view axis) follows the cursor
  const wpp = 2 * depth * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) / navCv.clientHeight / camera.zoom;
  camera.updateMatrixWorld(); _nr.setFromMatrixColumn(camera.matrixWorld, 0); _nu.setFromMatrixColumn(camera.matrixWorld, 1);
  _nv.copy(_nr).multiplyScalar(-dx * wpp).addScaledVector(_nu, dy * wpp); camera.position.add(_nv); controls.target.add(_nv);
}
function navRetarget() {   // keep the target on the surface at the centre of the view (mini-map, station readout, touch orbit)
  const r = navCv.getBoundingClientRect(), H = navHit(r.left + r.width / 2, r.top + r.height / 2);
  if (H.hit && H.d < 2400) controls.target.copy(H.p);
}
const navMark = (() => {   // small ring at the orbit pivot while orbiting
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  g.lineWidth = 7; g.strokeStyle = 'rgba(20,24,27,.75)'; g.beginPath(); g.arc(32, 32, 20, 0, 7); g.stroke(); g.lineWidth = 4; g.strokeStyle = '#ff7a1a'; g.beginPath(); g.arc(32, 32, 20, 0, 7); g.stroke();
  g.fillStyle = '#ff7a1a'; g.beginPath(); g.arc(32, 32, 5, 0, 7); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, sizeAttenuation: false })); sp.scale.set(.045, .045, 1); sp.renderOrder = 12; sp.visible = false; scene.add(sp);
  return p => { sp.visible = !!p; if (p) sp.position.copy(p); };
})();
navCv.addEventListener('contextmenu', e => e.preventDefault());
navCv.addEventListener('mousedown', e => { if (e.button === 1) e.preventDefault(); });   // no auto-scroll on the wheel button
navCv.addEventListener('auxclick', e => { if (e.button === 1) e.preventDefault(); });
navCv.addEventListener('pointerdown', e => {
  if (e.pointerType === 'touch' || !controls.enabled || NAV.mode) return;
  const orbit = e.button === 0 || (e.button === 1 && e.shiftKey), pan = e.button === 2 || (e.button === 1 && !e.shiftKey);
  if (!orbit && !pan) return;
  tween = null; NAV.zoom = null;
  Object.assign(NAV, { mode: orbit ? 'orbit' : 'pan', pid: e.pointerId, x0: e.clientX, y0: e.clientY, lx: e.clientX, ly: e.clientY, moved: false, cur: navCv.style.cursor });
  try { navCv.setPointerCapture(e.pointerId); } catch (_) { }
});
navCv.addEventListener('pointermove', e => {
  if (!NAV.mode || e.pointerId !== NAV.pid) return;
  if (!controls.enabled) { navEnd(e); return; }
  if (!NAV.moved) {
    if (Math.hypot(e.clientX - NAV.x0, e.clientY - NAV.y0) < 3) return;
    const H = navHit(NAV.x0, NAV.y0); camera.getWorldDirection(_nf);
    NAV.moved = true; NAV.pivot = H.p; NAV.depth = Math.max(.5, _nv.subVectors(H.p, camera.position).dot(_nf)); NAV.lx = NAV.x0; NAV.ly = NAV.y0;
    if (NAV.mode === 'orbit') navMark(H.p); navCv.style.cursor = NAV.mode === 'orbit' ? 'move' : 'grabbing';
  }
  const dx = e.clientX - NAV.lx, dy = e.clientY - NAV.ly; NAV.lx = e.clientX; NAV.ly = e.clientY;
  if (NAV.mode === 'orbit') navOrbit(NAV.pivot, dx, dy); else navPan(NAV.depth, dx, dy);
});
function navEnd(e) {
  if (!NAV.mode || (e && e.pointerId !== NAV.pid)) return;
  const moved = NAV.moved; NAV.mode = null; navMark(null); navCv.style.cursor = NAV.cur || '';
  if (moved && controls.enabled) navRetarget();
}
navCv.addEventListener('pointerup', navEnd); navCv.addEventListener('pointercancel', navEnd); navCv.addEventListener('lostpointercapture', navEnd);
stage.addEventListener('wheel', e => {   // capture phase on the stage: runs before OrbitControls (whose wheel zooms to the screen centre)
  if (e.target !== navCv) return; e.preventDefault(); e.stopPropagation();
  // a roda também devolve a câmera (o stopPropagation acima calava o ouvinte da apresentação)
  if (APRES.on) { pararApresentacao(false); return; }
  if (!controls.enabled || NAV.mode) return;
  tween = null;
  const dy = Math.max(-400, Math.min(400, e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1))), now = performance.now(), Z = NAV.zoom;
  const same = Z && Math.hypot(e.clientX - Z.x, e.clientY - Z.y) <= 2 && now - Z.t < 600;
  NAV.zoom = { P: same ? Z.P : navHit(e.clientX, e.clientY).p, x: e.clientX, y: e.clientY, r: (Z ? Z.r : 0) + dy * NAV_K, t: now, done: false };
}, { capture: true, passive: false });
function navStep(now) {   // eases the wheel zoom over ~0.15 s; at the end puts the target back on the surface
  const dt = Math.min(100, now - (NAV.lt || now)); NAV.lt = now;
  const Z = NAV.zoom; if (!Z) return;
  if (!controls.enabled) { NAV.zoom = null; return; }
  if (Math.abs(Z.r) > 1e-4) { const k = Math.abs(Z.r) < 2e-3 ? Z.r : Z.r * (1 - Math.exp(-dt / 55)); Z.r -= k; if (!navZoom(Z.P, Math.exp(k))) Z.r = 0; }
  else if (!Z.done && now - Z.t > 250) { Z.done = true; Z.r = 0; navRetarget(); }
}
window.__nav = { hit: (x, y) => navHit(x, y).p.toArray() };

function nearestAxis(x, y) { // PD/PE with the smallest |D| (inside the axis range when possible)
  let best = null; for (const P of ['PD', 'PE']) { const A = ALN[P]; if (!A) continue; const q = A.proj([x, y]); const s = Math.abs(q[1]) + (q[3] ? 1e4 : 0); if (!best || s < best.s) best = { P, m: q[0], D: q[1], s }; } return best;
}
const roA = $('roA'), roB = $('roB');
let lastMove = 0;
renderer.domElement.addEventListener('pointermove', e => {
  const now = performance.now(); if (now - lastMove < 60) return; lastMove = now; const r = renderer.domElement.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1);
  ray.setFromCamera(ndc, camera); const hit = ray.intersectObjects(READ.filter(isVis), false)[0]; if (!hit) return;
  const x = hit.point.x, y = -hit.point.z, z = hit.point.y + Z0;
  roA.textContent = `E ${fmt(M.origin.E + x, 2)} · N ${fmt(M.origin.N + y, 2)} · Z ${fmt(z, 3)}`;
  const a = nearestAxis(x, y); const rot = a && RDO.rot[a.P] ? ` (${RDO.rot[a.P]})` : '';
  roB.textContent = a ? `${a.P} ${estStr(a.m)}${rot} · afast. ${a.D >= 0 ? '+' : ''}${fmt(a.D, 2)} m` : '';
  // por cima de uma faixa do RDO: o que foi lançado ali
  if (RDO.mesh && isVis(RDO.mesh)) { const hr = ray.intersectObject(RDO.mesh, false)[0]; if (hr) { const I = RDO.infos[RDO.mesh.userData.faceB[hr.faceIndex]]; if (I) roB.textContent = I.t + ' · ' + (I.linha || I.resumo || ''); } }
});

// ================= tools =================
const toast = (msg, ms = 2600) => { const t = $('toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast._h); toast._h = setTimeout(() => t.hidden = true, ms); };
const tabs = ['lyr', 'tools', 'q'];
for (const k of tabs) $('tb-' + k).addEventListener('click', () => { for (const j of tabs) { $('tb-' + j).setAttribute('aria-selected', j === k); $('t-' + j).hidden = j !== k; } });

// ---------- measuring
const mGroup = new THREE.Group(); scene.add(mGroup);
const mMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a, depthTest: false }); const lMat = new THREE.LineBasicMaterial({ color: 0xff7a1a, depthTest: false });
const meas = { mode: null, pts: [] };
function dot(p) { const m = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 8), mMat); m.position.copy(p); m.renderOrder = 10; mGroup.add(m); }
function line(pts, closed) { const g = new THREE.BufferGeometry().setFromPoints(closed ? [...pts, pts[0]] : pts); const l = new THREE.Line(g, lMat); l.renderOrder = 10; mGroup.add(l); return l; }
function tag(p, text) { const c = document.createElement('canvas'); c.width = 512; c.height = 96; const g = c.getContext('2d'); g.fillStyle = 'rgba(20,24,27,.88)'; g.beginPath(); g.roundRect(2, 2, 508, 92, 14); g.fill(); g.fillStyle = '#fff'; g.font = '600 38px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.fillText(text, 256, 60);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false })); sp.scale.set(3.6, .675, 1); sp.position.copy(p).add(new THREE.Vector3(0, .9, 0)); sp.renderOrder = 11; mGroup.add(sp); }
const DEDO = window.matchMedia('(pointer:coarse)').matches;   // celular e tablet: nada de clique, cursor ou tecla nos textos
function dicaMedir() { $('mHint').textContent = meas.mode === 'area' ? (DEDO ? 'Toque nos vértices; toque no primeiro ponto para fechar.' : 'Clique nos vértices; clique no primeiro ponto (ou Enter) para fechar.') : DEDO ? 'Toque em dois pontos do modelo.' : 'Clique em dois pontos do modelo. Esc cancela.'; if (DEDO && meas.mode) toast($('mHint').textContent, 5000); }
function setMode(mode) {
  meas.mode = meas.mode === mode ? null : mode; meas.pts = [];
  $('mDist').setAttribute('aria-pressed', meas.mode === 'dist'); $('mArea').setAttribute('aria-pressed', meas.mode === 'area');
  dicaMedir(); if (meas.mode) fecharPainel();
  renderer.domElement.style.cursor = meas.mode ? 'crosshair' : '';
}
dicaMedir(); $('mDist').onclick = () => setMode('dist'); $('mArea').onclick = () => setMode('area');
$('mClear').onclick = () => { mGroup.clear(); meas.pts = []; $('mOut').innerHTML = ''; };
let tempLine = null;
function closeArea() {
  const P = meas.pts; if (P.length < 3) return; line(P, true);
  let A = 0, per = 0; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; A += a.x * (-b.z) - b.x * (-a.z); per += Math.hypot(b.x - a.x, b.z - a.z); }
  A = Math.abs(A) / 2; const c = P.reduce((s, p) => s.add(p), new THREE.Vector3()).multiplyScalar(1 / P.length); tag(c, `${fmt(A, 2)} m²`);
  $('mOut').innerHTML = `<span>Área (projeção horizontal): ${fmt(A, 2)} m²</span><span>Perímetro: ${fmt(per, 2)} m · ${P.length} vértices</span>`;
  meas.pts = []; if (tempLine) { mGroup.remove(tempLine); tempLine = null; }
}
window.__measureClick = hit => {
  if (!meas.mode) return false; if (!hit) return true; const p = hit.point.clone();
  if (meas.mode === 'dist') {
    meas.pts.push(p); dot(p);
    if (meas.pts.length === 2) {
      const [a, b] = meas.pts; line([a, b]); const dh = Math.hypot(b.x - a.x, b.z - a.z), dz = b.y - a.y, d3 = a.distanceTo(b);
      tag(a.clone().lerp(b, .5), `${fmt(d3, 2)} m`);
      if (DEDO) toast(`${fmt(d3, 2)} m · desnível ${dz >= 0 ? '+' : ''}${fmt(dz, 2)} m${dh > 0.001 ? ` · ${fmt(dz / dh * 100, 1)} %` : ''}`, 7000);
      $('mOut').innerHTML = `<span>Distância 3D: ${fmt(d3, 3)} m</span><span>Horizontal: ${fmt(dh, 3)} m</span><span>Desnível: ${dz >= 0 ? '+' : ''}${fmt(dz, 3)} m</span><span>Declividade: ${dh > 0.001 ? fmt(dz / dh * 100, 2) + ' %' : '—'}</span><span>Cotas: ${fmt(a.y + Z0)} → ${fmt(b.y + Z0)} m</span>`;
      meas.pts = [];
    }
  } else {
    if (meas.pts.length >= 3 && p.distanceTo(meas.pts[0]) < .6) { closeArea(); return true; }
    meas.pts.push(p); dot(p); if (tempLine) mGroup.remove(tempLine); if (meas.pts.length > 1) tempLine = line(meas.pts);
    $('mOut').innerHTML = `<span>${meas.pts.length} vértice(s) — ${DEDO ? 'toque no primeiro ponto' : 'clique no primeiro ponto ou Enter'} para fechar</span>`;
  }
  return true;
};
window.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (meas.mode) setMode(meas.mode); if (drive.on) stopDrive(); }
  if (e.key === 'Enter' && meas.mode === 'area') closeArea();
});

// ---------- go to station (any axis)
const AXNAME = { PD: 'PD', PE: 'PE', R1: 'R1 – retorno 1', R2: 'R2 – retorno 2' };
{ const sel = $('gPista'); sel.innerHTML = AXES.map(k => `<option value="${k}">${esc(AXNAME[k] || k)}</option>`).join('');
  const upd = () => { const P = sel.value; $('gRange').textContent = ALN[P] ? `Faixa do eixo ${P}: ${axisRange(P)}` : ''; }; sel.addEventListener('change', upd); upd(); }
/* AONDE CHEGOU: o anel no chão, a haste e a placa com a estaca, do mesmo tamanho na tela a qualquer distância. */
function marcarEstaca(P, m, z, sub) {
  const A = ALN[P], p = A.pos(m), chao = V(p[0], p[1], z), dedo = telaDeCelular(), alto = dedo ? 5 : 4;
  marker.traverse(o => { if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } if (o.geometry && !o.isSprite) o.geometry.dispose(); }); marker.clear();
  const cor = { color: 0xff7a1a, depthTest: false, fog: false, toneMapped: false };
  const anel = new THREE.Mesh(new THREE.RingGeometry(.75, 1.15, 40), new THREE.MeshBasicMaterial({ ...cor, side: THREE.DoubleSide })); anel.rotation.x = -Math.PI / 2; anel.position.copy(chao); anel.position.y += .06; anel.renderOrder = 10;
  const haste = new THREE.Mesh(new THREE.CylinderGeometry(.07, .07, alto, 8), new THREE.MeshBasicMaterial(cor)); haste.position.copy(chao); haste.position.y += alto / 2; haste.renderOrder = 10;
  const t1 = `${P} ${estStr(m).replace(/,00$/, '')}`, c = document.createElement('canvas'), g = c.getContext('2d'), f1 = '700 60px "Space Grotesk", Arial, sans-serif', f2 = '500 34px "Space Grotesk", Arial, sans-serif';
  g.font = f1; let w = g.measureText(t1).width; g.font = f2; if (sub) w = Math.max(w, g.measureText(sub).width); c.width = Math.ceil(w + 74); c.height = sub ? 148 : 100;
  g.fillStyle = 'rgba(16,20,23,.92)'; g.beginPath(); g.roundRect(0, 0, c.width, c.height, 20); g.fill(); g.fillStyle = '#ff7a1a'; g.beginPath(); g.roundRect(20, 24, 9, c.height - 48, 4); g.fill();
  g.textBaseline = 'alphabetic'; g.fillStyle = '#fff'; g.font = f1; g.fillText(t1, 46, 71); if (sub) { g.fillStyle = '#d5dadc'; g.font = f2; g.fillText(sub, 46, 119); }
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; tx.generateMipmaps = false; tx.minFilter = THREE.LinearFilter;
  const placa = new THREE.Sprite(new THREE.SpriteMaterial({ map: tx, depthTest: false, fog: false, toneMapped: false, sizeAttenuation: false })); placa.center.set(.5, 0); placa.position.copy(chao); placa.position.y += alto; placa.renderOrder = 12;
  const px = (dedo ? .42 : .46) * 2 * Math.tan(camera.fov * Math.PI / 360) / stage.clientHeight; placa.scale.set(c.width * px, c.height * px, 1);
  marker.add(anel, haste, placa); marker.children.forEach(o => { o.userData.noAO = true; }); marker.userData = { P, m }; invalidar();
}
function goStation(P, m, chave = '') {
  const A = ALN[P]; if (!A) return;
  if (!(m >= A.m0 - 1e-6 && m <= A.m1 + 1e-6)) { $('gOut').innerHTML = `<span>Fora da faixa do eixo ${esc(P)} (${axisRange(P)}).</span>`; return; }
  const p = A.pos(m), d = A.dir(m), r = [d[1], -d[0]]; let z = A.z(m); const hasG = fin(z); let zsrc = 'sup';
  if (!hasG) [z, zsrc] = groundZs(p[0], p[1]);
  // nas pistas a câmera olha do canteiro, como na estaca do RDO: do lado de fora ela caía dentro das casas
  const lado = P === 'PE' ? 1 : P === 'PD' ? -1 : 1, pe = emPe() ? 1.35 : 1, tgt = V(p[0], p[1], z);
  if (corteLigado) pressView(null); marcarVista(null); $('trechoSel').value = '';
  showInfo(null);   // a ficha da peça de antes ficava por cima do lugar novo
  flyTo(olhoLivre(V(p[0] + (r[0] * lado * 13 - d[0] * 21) * pe, p[1] + (r[1] * lado * 13 - d[1] * 21) * pe, z + 13 * pe), tgt), telaDeCelular() && !emPe() ? V(p[0], p[1], z + 3.5) : tgt);   // deitado o título tapava a placa: a estaca desce na tela
  marcarEstaca(P, m, z, [chave, hasG ? `greide ${fmt(z + Z0, 2)} m` : `cota ${fmt(z + Z0, 2)} m`].filter(Boolean).join(' · '));
  if (ABRE) ABRE.destino(`${P} ${estStr(m)}`); fecharPainel();
  const tn = A.tnAt(m); const rows = [`<span>${esc(P)} ${estStr(m)}</span>`];
  rows.push(hasG ? `<span>Greide (LB≡LP): ${fmt(z + Z0)} m</span>` : `<span>Cota no eixo (${zsrc === 'sup' ? 'superfície do projeto' : zsrc === 'tin' ? 'terreno natural' : 'aproximada'}): ${fmt(z + Z0)} m</span>`);
  if (hasG && fin(tn)) rows.push(`<span>Terreno natural no eixo: ${fmt(tn + Z0)} m</span><span>${z - tn >= 0 ? 'Aterro' : 'Corte'} no eixo: ${fmt(Math.abs(z - tn), 3)} m</span>`);
  for (const Q of ['PD', 'PE']) if (Q !== P && ALN[Q]) { const q = ALN[Q].proj(p); if (!q[3]) rows.push(`<span>Correspondente: ${Q} ${estStr(q[0])} (afast. ${q[1] >= 0 ? '+' : ''}${fmt(q[1], 2)} m)</span>`); }
  rows.push(`<span>E ${fmt(M.origin.E + p[0], 3)} · N ${fmt(M.origin.N + p[1], 3)}</span>`);
  $('gOut').innerHTML = rows.join('');
  if (!dock.hidden && dockMode === 'sec' && ALN.PD) { const q = P === 'PD' ? [m] : ALN.PD.proj(p); setSec(q[0]); }
}
$('gGo').onclick = () => { const m = parseEst($('gEst').value); if (m == null) { $('gOut').innerHTML = '<span>Use o formato 231+03 ou 231+03,50.</span>'; return; } goStation($('gPista').value, m); };
$('gEst').addEventListener('keydown', e => { if (e.key === 'Enter') $('gGo').click(); });

// ---------- dock: section & long profile
const dock = $('dock'), dc = $('dockC'); let dockMode = null;
const LCOL = { SMA: '#121314', CBUQ: '#1e1f21', BGTC: '#8d8c84', BGS: '#a39680', Concreto: '#b9b6ae', CCR: '#9d9b93', Brita: '#7e7a72' };
const GS = M.greide_str || {}; const lay = (a, top) => (a || []).map(([n, t], i) => [n, +t || 0, i === 0 && top ? top : (LCOL[n] || '#a39680')]);
const STRUCT = {
  asfalto: GS.asf ? lay(GS.asf) : [['CBUQ', .12, '#1e1f21'], ['BGTC', .20, '#8d8c84'], ['BGS', .15, '#a39680']],
  rigido: GS.rig ? lay(GS.rig) : [['Concreto', .24, '#b9b6ae'], ['CCR', .12, '#9d9b93'], ['BGS', .20, '#a39680']],
  sarjeta: [['Concreto', .17, '#c9c6bd'], ['C. magro', .10, '#9d9b93']],
  passeio: GS.walk ? lay(GS.walk, '#c9c6bd') : [['Concreto', .07, '#c9c6bd'], ['Brita', .05, '#7e7a72']],
  plataforma: GS.walk ? lay(GS.walk, '#d2cec6') : [['Concreto', .07, '#d2cec6'], ['Brita', .05, '#7e7a72']],
  ciclovia: GS.walk ? lay(GS.walk, '#b0473c') : [['Concreto', .07, '#b0473c'], ['Brita', .05, '#7e7a72']],
  rampa: GS.walk ? lay(GS.walk, '#c9c6bd') : [['Concreto', .07, '#c9c6bd'], ['Brita', .05, '#7e7a72']],
  grama: [['Solo', .10, '#5d4430']],
};
const thick = L => L.reduce((a, l) => a + l[1], 0);
const TOPCOL = { asfalto: '#2a2c2f', rigido: '#9a978f', sarjeta: '#bdbab2', passeio: '#b9b7b0', plataforma: '#cfcbc3', ciclovia: '#b3261e', rampa: '#c3c0b8', grama: '#4f7a31', guia: '#e6e3dc', muro: '#8f8c85', tampa: '#a3a098', grelha: '#2b2b2b', terreno: '#6b7f3a' };
const T0 = -45, T1 = 30, DT = 0.1, NS = Math.round((T1 - T0) / DT);
const planeMesh = new THREE.Mesh(new THREE.PlaneGeometry(T1 - T0, 22), new THREE.MeshBasicMaterial({ color: 0xff7a1a, transparent: true, opacity: .14, side: THREE.DoubleSide, depthWrite: false })); planeMesh.visible = false; scene.add(planeMesh);
/* ---------- FATIA 3D (cinema): a pista cortada de verdade numa estaca, com as
   camadas na face do corte. O modelo só tem as camadas nas bordas (as "saias"
   sk_*); aqui um plano de corte global tira tudo o que está à frente da estaca
   e uma TAMPA desenha, na face, a estrutura de cada superfície (a mesma
   STRUCT da seção do painel: CBUQ, BGTC, BGS, concreto, brita…), o solo por
   baixo e o anel de cada tubo que atravessa o plano. */
const FATIA = { mesh: null, plano: new THREE.Plane(), chave: '' };
// sob a pista, o subleito compactado (0,60 m) antes do solo natural — como na seção do projeto
const ESTR_FATIA = Object.assign({}, STRUCT, { asfalto: [...STRUCT.asfalto, ['Subleito', .6]], rigido: [...STRUCT.rigido, ['Subleito', .6]],
  guia: [['Concreto', .30]], muro: [['Concreto', 1.2]], terreno: [['Solo', .25]] });
/* A face é desenhada em js/modelo3d/corte.js: camadas em degraus, muro e caixas com o miolo cheio (perfil
   tirado da própria malha), tubos. Aqui só se diz o que há em cada ponto da estaca. */
const _face = CORTE.criarFace({ THREE, V, CH, canvasTex, speckle });
const SEM_PERFIL = ['muro', 'muroD', 'tampa', 'grelha'];
function tampaDaFatia(A, m, t0, t1, prof, lado, degraus) {
  const p = A.pos(m), d = A.dir(m), sup = TOP.filter(e => !SEM_PERFIL.includes(e.mesh.userData.stype)), solidos = [], box = new THREE.Box3();
  for (const id of ['geo', 'dre']) GRP[id].traverse(o => { if (!o.isMesh || !o.userData.corta) return; if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); box.copy(o.geometry.boundingBox); let lo = Infinity, hi = -Infinity; for (const x of [box.min.x, box.max.x]) for (const z of [box.min.z, box.max.z]) { const s = (x - p[0]) * d[0] + (-z - p[1]) * d[1]; lo = Math.min(lo, s); hi = Math.max(hi, s); } if (lo < 0 && hi > 0) solidos.push(o); });
  return _face({ A, m, t0, t1, prof, lado, degraus, estr: ESTR_FATIA, solidos, tubos: TUBOS,
    superficie: (x, y) => { const h = sampleTop(x, y, sup); if (h) return { z: h.z, st: h.o.userData.stype || 'terreno' }; const z = ngZ(x, y); return fin(z) ? { z, st: 'terreno' } : null; } });
}
/* o chão de trás da face, no lote vizinho: debaixo de casa medida não há chão, e com a casa cortada ao meio
   sobrava ali um buraco claro. Fica 8 cm abaixo do terreno: onde há chão desenhado, ele não aparece.
   Além da planta do terreno segue a última cota */
let MAT_ATRAS = null;
function chaoAtras(A, m, t0, t1, fundo = 26, e = 1.6) {
  const p = A.pos(m), d = A.dir(m), r = [d[1], -d[0]], sup = TOP.filter(q => !SEM_PERFIL.includes(q.mesh.userData.stype)), P = [], I = [], nt = Math.ceil((t1 - t0) / e), ns = Math.ceil(fundo / e), ok = [];
  for (let j = -1; j < ns; j++) {   // a primeira fileira é a saia: desce rente à face, que além da planta fica mais baixa
    const L = []; for (let i = 0; i <= nt; i++) { const t = t0 + i * e, s = -.05 - Math.max(0, j) * e, x = p[0] + r[0] * t + d[0] * s, y = p[1] + r[1] * t + d[1] * s, h = sampleTop(x, y, sup); L.push({ x, y, z: h ? h.z : ngZ(x, y) }); }
    for (let i = 1; i <= nt; i++) if (!fin(L[i].z)) L[i].z = L[i - 1].z;
    for (let i = nt - 1; i >= 0; i--) if (!fin(L[i].z)) L[i].z = L[i + 1].z;
    for (const q of L) { const v = V(q.x, q.y, (fin(q.z) ? q.z : 0) - (j < 0 ? 2.4 : .08)); P.push(v.x, v.y, v.z); ok.push(fin(q.z)); }
  }
  for (let j = 0, w = nt + 1; j < ns; j++) for (let i = 0; i < nt; i++) { const a = j * w + i; if (ok[a] && ok[a + 1] && ok[a + w] && ok[a + w + 1]) I.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals(); MAT_ATRAS = MAT_ATRAS || new THREE.MeshStandardMaterial({ color: 0x8f887c, roughness: 1, side: THREE.DoubleSide });
  const o = new THREE.Mesh(g, MAT_ATRAS); o.name = 'fatia/chao'; o.receiveShadow = true; o.raycast = () => {}; return o;
}
/* ---------- rótulos na cena e rede acesa (corte.js) ---------- */
const ROT = CORTE.criarRotulos({ THREE, camera, renderer, alta: Q_ALTA, paineis: () => innerWidth < 900 || innerHeight < 500 ? [] : ['titleblock', 'layers', 'mini', 'info', 'dock'].map(id => $(id)).filter(e => e && e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden' && getComputedStyle(e).opacity > .1).map(e => e.getBoundingClientRect()) }); scene.add(ROT.malha);
const cm = v => fmt(v * 100, 0) + ' cm';
// um dono só dos rótulos: o corte aberto manda; sem ele, a rede acesa; sem nenhum dos dois, some
function rotular() { if (FATIA.mesh && FATIA.cfg && FATIA.cfg.rotulos) rotulosDoCorte(FATIA.cfg); else if (redeAcesa.on) rotulosDaRede(); else ROT.tirar(); }
function rotulosDoCorte(cfg) {
  const a = FATIA.mesh.userData.ancoras, L = [];
  for (const [t, lado, nomes] of cfg.rotulos) for (const [nome, diz, nota, cor] of nomes) { const q = a.camada(t, nome); if (q) L.push({ p: q.p, lado, nome: diz, med: cm(q.esp), nota, cor }); }
  for (const u of a.tubos) if (u.tb.d >= .6) L.push({ p: u.p, lado: cfg.ladoTubo || 'd', nome: 'Tubo de concreto', med: 'Ø ' + fmt(u.tb.d, 2) + ' m', nota: `${u.tb.de} a ${u.tb.para} · ${fmt(u.tb.decl, 1)} %`, cor: '#0b6dff' });
  if (cfg.nota) L.push(...cfg.nota.map(([t, alt, lado, nome, med, nota, cor, rodape]) => ({ rodape, p: a.ponto(t, ALN[cfg.eixo || 'PD'].z(cfg.m) + alt, CORTE.FRENTE + .08), lado, nome, med, nota, cor })));
  ROT.por(L, { modo: 'coluna' });
}
let REDE = null;
function redeAcesa(on) {   // superfície translúcida = drenagem à vista: tubos por cima, poço e boca de lobo com nome
  if (on && !REDE && TUBOS.length) { REDE = CORTE.criarRede({ THREE, V, tubos: TUBOS }); GRP.dre.add(REDE); }
  if (REDE) REDE.visible = on;
  if (on === redeAcesa.on) return; redeAcesa.on = on; rotular();
}
function rotulosDaRede() {
  const L = []; for (const l of (M.dren || {}).lids || []) if (l && l.c && l.id) L.push({ p: V(l.c[0], l.c[1], l.c[2]), nome: l.id.replace(/\s*EXIST.*/i, ''), med: '', nota: /EXIST/i.test(l.id) ? 'poço existente' : null, cor: '#ffffff', peso: 3, ate: 190, menor: true });
  for (const t of TUBOS) { const c = Math.hypot(t.a[0] - t.b[0], t.a[1] - t.b[1]); if (t.d < .6 || c < 9) continue; const k = .45; L.push({ p: V(t.a[0] + (t.b[0] - t.a[0]) * k, t.a[1] + (t.b[1] - t.a[1]) * k, t.a[2] + (t.b[2] - t.a[2]) * k + t.d / 2), nome: 'Ø ' + fmt(t.d, 2) + ' m', med: t.decl != null ? fmt(t.decl, 1) + ' %' : '', cor: '#0b6dff', peso: 2, ate: 150, menor: true }); }
  for (const o of GRP.dre.children) { const I = o.userData.info; if (!I || !/^boca de (lobo|leao)/i.test(I.t) || !o.geometry) continue; if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); const c = o.geometry.boundingSphere.center; L.push({ p: c.clone(), nome: /leao/i.test(I.t) ? 'Boca de leão' : 'Boca de lobo', med: '', nota: null, cor: '#ff9a2e', peso: 1, ate: 60, menor: true }); }
  // com a pista translúcida, a água do bueiro aparece por baixo dela: sem nome, parecia uma faixa solta
  for (const o of GRP.dre.children) if (o.material && o.material.name === 'agua') { const c = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3()); L.push({ p: c, nome: 'Córrego no bueiro', med: '', nota: null, cor: '#6f8f86', peso: 4, ate: 150, menor: true }); }
  ROT.por(L, { modo: 'solto' });
}
function largarTampa(g) { if (g) { scene.remove(g); g.traverse(o => o.geometry && o.geometry.dispose()); } }
let fundoFora = false;
function fatiaConfig(cfg) {
  if (fundoFora !== !!cfg) { fundoFora = !!cfg; scene.traverse(o => { if (o.userData.fundo) o.visible = !cfg; }); }   // a chapa de baixo do modelo riscava a face do corte
  if (gtao) gtao.enabled = !cfg;   // a oclusão é calculada com o plano de corte e não vê a tampa: deixava o fantasma do que está atrás dela
  invalidarSombra();
  if (!cfg) { largarTampa(FATIA.mesh); FATIA.mesh = null; FATIA.cfg = null; rotular(); renderer.clippingPlanes = []; FATIA.chave = ''; invalidarSombra(); invalidar(2); return; }
  const A = ALN[cfg.eixo || 'PD']; if (!A) return;
  const m = Math.max(A.m0 + 1, Math.min(A.m1 - 1, +cfg.m)), t0 = cfg.t0 ?? -40, t1 = cfg.t1 ?? 30, prof = cfg.prof ?? 14;
  const chave = [A.key, m.toFixed(3), t0, t1, prof].join('|'); if (chave === FATIA.chave) return; FATIA.chave = chave;
  const p = A.pos(m), d = A.dir(m);
  FATIA.plano.setFromNormalAndCoplanarPoint(new THREE.Vector3(-d[0], 0, d[1]), V(p[0], p[1], 0));   // fica o que vem ANTES da estaca
  renderer.clippingPlanes = [FATIA.plano];
  largarTampa(FATIA.mesh); FATIA.mesh = tampaDaFatia(A, m, t0, t1, prof, -1, !!cfg.degraus); FATIA.mesh.add(chaoAtras(A, m, t0, t1)); scene.add(FATIA.mesh); FATIA.cfg = cfg; rotular(); invalidarSombra(); invalidar(2);
}
// clipping: section plane, limited to ±90 m across the axis (clipIntersection) so far parts of the avenue are not cut
const CLIP = [new THREE.Plane(), new THREE.Plane(), new THREE.Plane()], LAT = 90; let clipOn = false;
let secTampa = null, secTampaChave = '';
function applyClip(on) { clipOn = on; if (!on && secTampa) { largarTampa(secTampa); secTampa = null; secTampaChave = ''; } const seen = new Set(); for (const id in GRP) GRP[id].traverse(o => { if (!o.material) return; for (const m of Array.isArray(o.material) ? o.material : [o.material]) { if (seen.has(m)) continue; seen.add(m); m.clippingPlanes = on ? CLIP : null; m.clipIntersection = true; m.needsUpdate = true; } }); invalidarSombra(); }
function css(v) { return getComputedStyle(document.documentElement).getPropertyValue(v).trim(); }
function fitCanvas() { const r = dc.getBoundingClientRect(), k = Math.min(devicePixelRatio, 2); dc.width = Math.max(10, r.width * k); dc.height = Math.max(10, r.height * k); const g = dc.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); return [g, r.width, r.height]; }
let secM = null;
if (ALN.PD) { const s = $('secS'); s.min = Math.ceil(ALN.PD.m0 * 2) / 2; s.max = Math.floor(ALN.PD.m1 * 2) / 2; }
const tgtStationPD = () => ALN.PD ? Math.max(ALN.PD.m0, Math.min(ALN.PD.m1, ALN.PD.proj([controls.target.x, -controls.target.z])[0])) : 0;
function setSec(m) { if (!ALN.PD) return; secM = Math.max(ALN.PD.m0, Math.min(ALN.PD.m1, m)); $('secS').value = secM; drawSection(); if (dockMode === 'sec') secMostrar(false); }
function secStationFor(P) { const mpd = secM ?? tgtStationPD(); if (P === 'PD' || !ALN.PD) return mpd; return ALN[P].proj(ALN.PD.pos(mpd))[0]; }
let secData = null;
function headNote(g, W, padL, padR, left, right, ink, muted, leftShort) { // title at left, note at right only when both fit
  g.textAlign = 'left'; g.fillStyle = ink; g.font = '600 12px "JetBrains Mono", monospace'; if (leftShort && padL + g.measureText(left).width > W - padR) left = leftShort;
  const x0 = Math.min(padL, Math.max(4, W - padR - g.measureText(left).width)); g.fillText(left, x0, 14); const wl = g.measureText(left).width + x0 - padL;
  g.font = '11px "JetBrains Mono", monospace'; if (padL + wl + 24 + g.measureText(right).width <= W - padR) { g.textAlign = 'right'; g.fillStyle = muted; g.fillText(right, W - padR, 14); }
}
function drawSection(hoverT) {
  const A = ALN.PD; if (!A) return; if (secM == null) secM = tgtStationPD(); const m = secM; const ex = +$('vex').value;
  const p = A.pos(m), d = A.dir(m), r = [d[1], -d[0]]; const gpd = A.z(m);
  const pe = ALN.PE ? ALN.PE.proj(p) : null; const mpe = pe && !pe[3] ? pe[0] : null;
  $('secLbl').textContent = `PD ${estStr(m)}` + (mpe != null ? ` · PE ${estStr(mpe)}` : '');
  hint(p[0], p[1]);
  // 3D plane + clip
  const d3 = new THREE.Vector3(d[0], 0, -d[1]), r3 = new THREE.Vector3(r[0], 0, -r[1]), P0 = V(p[0], p[1], 0);
  const zc = fin(gpd) ? gpd : groundZ(p[0], p[1]); const tc = (T0 + T1) / 2;
  planeMesh.position.copy(V(p[0] + r[0] * tc, p[1] + r[1] * tc, zc + 2)); planeMesh.lookAt(planeMesh.position.clone().add(d3)); planeMesh.visible = !clipOn;   // cortado, a folha laranja só tingia a face
  const keepBefore = $('secSide').value === 'a'; const n1 = d3.clone().multiplyScalar(keepBefore ? -1 : 1);
  CLIP[0].set(n1, -n1.dot(P0)); CLIP[1].set(r3.clone(), -r3.dot(P0) - LAT); CLIP[2].set(r3.clone().negate(), r3.dot(P0) - LAT);
  // cortado, o modelo mostra na face as camadas da seção (era oco: só a casca da superfície)
  if (clipOn) { const ch = m.toFixed(2) + '|' + keepBefore + '|' + tileVer; if (ch !== secTampaChave) { secTampaChave = ch; largarTampa(secTampa); secTampa = tampaDaFatia(A, m, T0, T1, 7, keepBefore ? -1 : 1); scene.add(secTampa); invalidar(2); } }
  // sample along the normal
  const tops = visTops(); const pts = []; let corte = 0, aterro = 0, hits = 0;
  for (let i = 0; i <= NS; i++) {
    const t = T0 + i * DT, x = p[0] + r[0] * t, y = p[1] + r[1] * t; const h = sampleTop(x, y, tops); const ng = ngZ(x, y);
    const st = h ? h.o.userData.stype : null; const z = h ? h.z : ng; if (h) hits++;
    const L = st && st !== 'terreno' ? STRUCT[st] : null;
    if (L && fin(ng)) { const sub = z - thick(L); if (ng > sub) corte += (ng - sub) * DT; else aterro += (sub - ng) * DT; }
    pts.push({ t, z, st, ng });
  }
  // pipes crossing the plane
  const pipes = [];
  for (const tb of TUBOS) { const da = (tb.a[0] - p[0]) * d[0] + (tb.a[1] - p[1]) * d[1], db = (tb.b[0] - p[0]) * d[0] + (tb.b[1] - p[1]) * d[1]; if (da * db > 0 || Math.abs(da - db) < 1e-6) continue;
    const f = da / (da - db); const x = tb.a[0] + f * (tb.b[0] - tb.a[0]), y = tb.a[1] + f * (tb.b[1] - tb.a[1]); const t = (x - p[0]) * r[0] + (y - p[1]) * r[1]; if (t < T0 - 1 || t > T1 + 1) continue;
    pipes.push({ t, z: tb.a[2] + f * (tb.b[2] - tb.a[2]), r: tb.d / 2, R: tb.d / 2 + (tb.wall || .08), id: tb.id, d: tb.d }); }
  const LB = []; if (fin(gpd)) LB.push([0, 'LB PD', gpd]);
  if (mpe != null) { const q = ALN.PE.pos(mpe); const t = (q[0] - p[0]) * r[0] + (q[1] - p[1]) * r[1]; const z = ALN.PE.z(mpe); if (t >= T0 && t <= T1 && fin(z)) LB.push([t, 'LB PE', z]); }
  secData = { m, mpe, pts, corte, aterro, pipes };
  // draw
  const [g, W, H] = fitCanvas(); const ink = css('--ink'), muted = css('--muted'), line_ = css('--line'); g.clearRect(0, 0, W, H);
  let zmin = Infinity, zmax = -Infinity; for (const q of pts) { if (fin(q.ng)) { zmin = Math.min(zmin, q.ng); zmax = Math.max(zmax, q.ng); } if (fin(q.z)) { zmin = Math.min(zmin, q.z - (STRUCT[q.st] ? .6 : 0)); zmax = Math.max(zmax, q.z); } }
  for (const q of pipes) zmin = Math.min(zmin, q.z - q.R); for (const l of LB) { zmin = Math.min(zmin, l[2]); zmax = Math.max(zmax, l[2]); }
  const padL = 54, padR = 14, padT = 44, padB = 26;
  if (!fin(zmin)) { g.fillStyle = muted; g.font = '13px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.fillText('Sem dados nesta estaca (trecho ainda não carregado ou fora do levantamento).', W / 2, H / 2); dc._map = null; return; }
  zmin -= .4; zmax += .5;
  const sx = (W - padL - padR) / (T1 - T0); let sy = ex ? sx * ex : (H - padT - padB) / (zmax - zmin); if ((zmax - zmin) * sy > H - padT - padB) sy = (H - padT - padB) / (zmax - zmin);
  const X = t => padL + (t - T0) * sx, Y = z => H - padB - (z - zmin) * sy;
  g.strokeStyle = line_; g.lineWidth = 1; g.fillStyle = muted; g.font = '11px "JetBrains Mono", monospace'; g.textAlign = 'right';
  const zstep = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10].find(v => v * sy >= 18) || 10; for (let z = Math.ceil(zmin / zstep) * zstep; z <= zmax + 1e-9; z += zstep) { g.beginPath(); g.moveTo(padL, Y(z)); g.lineTo(W - padR, Y(z)); g.stroke(); g.fillText(fmt(z + Z0, zstep < .5 ? 2 : 1), padL - 5, Y(z) + 4); }
  const tst = [5, 10, 15, 25].find(v => v * sx >= 30) || 25; g.textAlign = 'center'; for (let t = Math.ceil(T0 / tst) * tst; t <= T1; t += tst) { g.fillText((t > 0 ? '+' : '') + t, X(t), H - 8); }
  for (let i = 0; i < pts.length - 1; i++) { const q = pts[i], q2 = pts[i + 1]; const L = STRUCT[q.st]; if (!L || q.st === 'grama' || !fin(q.ng)) continue; const sub = q.z - thick(L);
    g.fillStyle = q.ng > sub ? 'rgba(214,120,40,.30)' : 'rgba(60,150,90,.28)'; const y1 = Y(sub), y2 = Y(q.ng); g.fillRect(X(q.t), Math.min(y1, y2), X(q2.t) - X(q.t) + .5, Math.abs(y2 - y1)); }
  for (let i = 0; i < pts.length - 1; i++) { const q = pts[i], q2 = pts[i + 1]; const L = STRUCT[q.st]; if (!L) continue; let off = 0; for (const [, th, col] of L) { g.fillStyle = col; g.fillRect(X(q.t), Y(q.z - off), X(q2.t) - X(q.t) + .5, Math.max(1, th * sy)); off += th; } }
  g.lineWidth = 2.2; for (let i = 0; i < pts.length - 1; i++) { const q = pts[i], q2 = pts[i + 1]; if (!fin(q.z) || !fin(q2.z)) continue; g.strokeStyle = TOPCOL[q.st] || ink; g.beginPath(); g.moveTo(X(q.t), Y(q.z)); g.lineTo(X(q2.t), Y(q2.z)); g.stroke(); }
  g.setLineDash([6, 4]); g.strokeStyle = '#8a5a2b'; g.lineWidth = 1.6; g.beginPath(); let pen = false; for (const q of pts) { if (!fin(q.ng)) { pen = false; continue; } if (pen) g.lineTo(X(q.t), Y(q.ng)); else g.moveTo(X(q.t), Y(q.ng)); pen = true; } g.stroke(); g.setLineDash([]);
  for (const q of pipes) { g.fillStyle = '#9aa0a0'; g.beginPath(); g.ellipse(X(q.t), Y(q.z), q.R * sx, Math.max(0, q.R * sy), 0, 0, 7); g.fill(); g.fillStyle = '#1b1d1f'; g.beginPath(); g.ellipse(X(q.t), Y(q.z), q.r * sx, Math.max(0, q.r * sy), 0, 0, 7); g.fill(); g.fillStyle = ink; g.font = '11px "JetBrains Mono", monospace'; g.fillText(`Ø${fmt(q.d, 2)}`, X(q.t), Y(q.z) - q.R * sy - 4); }
  g.strokeStyle = css('--accent'); g.lineWidth = 1; g.setLineDash([3, 3]); LB.sort((a, b) => a[0] - b[0]);
  LB.forEach(([t, lab, z], i) => { g.beginPath(); g.moveTo(X(t), 38); g.lineTo(X(t), H - padB); g.stroke(); g.fillStyle = css('--accent'); g.font = '600 11px "JetBrains Mono", monospace';
    g.textAlign = LB.length < 2 ? 'center' : i === 0 ? 'right' : 'left'; g.fillText(`${lab} ${fmt(z + Z0)}`, X(t) + (LB.length < 2 ? 0 : i === 0 ? -4 : 4), 34); }); g.setLineDash([]);
  headNote(g, W, padL, padR, hits ? `Corte ${fmt(corte, 2)} m²  ·  Aterro ${fmt(aterro, 2)} m²  (até o subleito)` : 'Projeto: trecho ainda não carregado — só terreno natural', `afastamento do LB da PD (m, + à direita) · exagero vertical ${fmt(sy / sx, 1)}×`, ink, muted,
    hits ? `Corte ${fmt(corte, 2)} · Aterro ${fmt(aterro, 2)} m²` : 'Trecho não carregado');
  if (hoverT != null) { const q = pts[Math.round((hoverT - T0) / DT)]; if (q) { g.strokeStyle = ink; g.lineWidth = 1; g.beginPath(); g.moveTo(X(q.t), padT); g.lineTo(X(q.t), H - padB); g.stroke(); const txt = `t ${q.t >= 0 ? '+' : ''}${fmt(q.t, 2)} · projeto ${fin(q.z) ? fmt(q.z + Z0) : '—'} · terreno ${fin(q.ng) ? fmt(q.ng + Z0) : '—'}`; g.font = '600 12px "JetBrains Mono", monospace'; const w = g.measureText(txt).width + 12; const xx = Math.min(W - padR - w, Math.max(padL, X(q.t) + 8)); g.fillStyle = css('--panel-solid'); g.fillRect(xx, padT + 2, w, 20); g.fillStyle = ink; g.textAlign = 'left'; g.fillText(txt, xx + 6, padT + 16); } }
  dc._map = { T0, sx, padL };
}
let perfP = 'PD', perfWin = 'all';
function drawProfile(hoverM) {
  const P = perfP; const A = ALN[P]; const ex = +$('vex').value; const [g, W, H] = fitCanvas(); const ink = css('--ink'), muted = css('--muted'), line_ = css('--line'); g.clearRect(0, 0, W, H);
  if (!A || !A.g) { g.fillStyle = muted; g.font = '13px "JetBrains Mono", monospace'; g.textAlign = 'center'; g.fillText(`Sem greide para ${P}.`, W / 2, H / 2); dc._map = null; return; }
  let lo = A.m0, hi = A.m1; const cur = secStationFor(P);
  if (perfWin === 'win') { lo = Math.max(A.m0, cur - 100); hi = Math.min(A.m1, lo + 200); lo = Math.max(A.m0, hi - 200); }
  const pts = [{ m: lo, z: A.z(lo), ng: A.tnAt(lo) }]; for (let i = 0; i < A.n; i++) { const m = A.ms[i]; if (m > lo + 1e-6 && m < hi - 1e-6) pts.push({ m, z: A.g[i], ng: A.tn ? A.tn[i] : NaN }); } pts.push({ m: hi, z: A.z(hi), ng: A.tnAt(hi) });
  let zmin = Infinity, zmax = -Infinity; for (const q of pts) for (const v of [q.z, q.ng]) if (fin(v)) { zmin = Math.min(zmin, v); zmax = Math.max(zmax, v); } zmin -= .5; zmax += 1.2;
  const padL = 54, padR = 14, padT = 50, padB = 26; const sx = (W - padL - padR) / (hi - lo); let sy = ex ? sx * ex : (H - padT - padB) / (zmax - zmin); if ((zmax - zmin) * sy > H - padT - padB) sy = (H - padT - padB) / (zmax - zmin);
  const X = m => padL + (m - lo) * sx, Y = z => H - padB - (z - zmin) * sy;
  g.strokeStyle = line_; g.fillStyle = muted; g.font = '11px "JetBrains Mono", monospace'; g.textAlign = 'right'; g.lineWidth = 1;
  const zs = [0.1, 0.2, 0.25, 0.5, 1, 2, 5, 10].find(v => v * sy >= 18) || 10; for (let z = Math.ceil(zmin / zs) * zs; z <= zmax + 1e-9; z += zs) { g.beginPath(); g.moveTo(padL, Y(z)); g.lineTo(W - padR, Y(z)); g.stroke(); g.fillText(fmt(z + Z0, zs < .5 ? 2 : 1), padL - 5, Y(z) + 4); }
  const step = [20, 40, 100, 200, 400, 1000].find(s => s * sx >= 34) || 1000;
  g.textAlign = 'center'; for (let m = Math.ceil(lo / step) * step; m <= hi; m += step) { g.beginPath(); g.moveTo(X(m), padT); g.lineTo(X(m), H - padB); g.stroke(); g.fillText(String(Math.round(m / 20)), X(m), H - 8); }
  for (let i = 0; i < pts.length - 1; i++) { const q = pts[i]; if (!fin(q.ng) || !fin(q.z)) continue; g.fillStyle = q.ng > q.z ? 'rgba(214,120,40,.25)' : 'rgba(60,150,90,.22)'; g.fillRect(X(q.m), Math.min(Y(q.z), Y(q.ng)), X(pts[i + 1].m) - X(q.m) + .5, Math.abs(Y(q.z) - Y(q.ng))); }
  g.setLineDash([6, 4]); g.strokeStyle = '#8a5a2b'; g.lineWidth = 1.6; g.beginPath(); let pen = false; for (const q of pts) { if (!fin(q.ng)) { pen = false; continue; } if (pen) g.lineTo(X(q.m), Y(q.ng)); else g.moveTo(X(q.m), Y(q.ng)); pen = true; } g.stroke(); g.setLineDash([]);
  g.strokeStyle = css('--accent'); g.lineWidth = 2.4; g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(X(q.m), Y(q.z)) : g.moveTo(X(q.m), Y(q.z))); g.stroke();
  g.font = '600 11px "JetBrains Mono", monospace'; let k = 0;
  for (const v of ((M.piv || {})[P] || [])) { if (v.m < lo - 1 || v.m > hi + 1) continue; const x = X(v.m), y = Y(v.z - Z0); const ly = k++ % 2 ? 29 : 41;
    const lab = perfWin === 'all' ? estStr(v.m).replace(/,00$/, '') : `PIV ${estStr(v.m).replace(/,00$/, '')} · ${fmt(v.z)}${v.L ? ` · L=${v.L}` : ''}`;
    g.fillStyle = ink; g.beginPath(); g.arc(x, y, 3.5, 0, 7); g.fill(); g.textAlign = x < padL + 40 ? 'left' : x > W - padR - 40 ? 'right' : 'center'; g.fillText(lab, x, ly);
    g.strokeStyle = ink; g.setLineDash([2, 3]); g.beginPath(); g.moveTo(x, ly + 4); g.lineTo(x, y); g.stroke(); g.setLineDash([]); }
  if (secM != null && cur >= lo && cur <= hi) { g.strokeStyle = '#ff7a1a'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(X(cur), padT); g.lineTo(X(cur), H - padB); g.stroke(); }
  headNote(g, W, padL, padR, `${P} ${estStr(lo)} → ${estStr(hi)}`, `greide (laranja) · terreno natural no eixo (tracejado) · exagero vertical ${fmt(sy / sx, 1)}×`, ink, muted);
  if (hoverM != null) { let q = pts[0]; for (const c of pts) if (Math.abs(c.m - hoverM) < Math.abs(q.m - hoverM)) q = c;
    g.strokeStyle = ink; g.lineWidth = 1; g.beginPath(); g.moveTo(X(q.m), padT); g.lineTo(X(q.m), H - padB); g.stroke(); const dd = q.z - q.ng;
    const txt = `${P} ${estStr(q.m)} · greide ${fmt(q.z + Z0)} · terreno ${fin(q.ng) ? fmt(q.ng + Z0) : '—'}${fin(dd) ? ` · ${dd >= 0 ? 'aterro' : 'corte'} ${fmt(Math.abs(dd), 2)} m` : ''}`;
    g.font = '600 12px "JetBrains Mono", monospace'; const w = g.measureText(txt).width + 12; const xx = Math.max(0, Math.min(W - padR - w, Math.max(padL, X(q.m) + 8))); g.fillStyle = css('--panel-solid'); g.fillRect(xx, padT + 2, w, 20); g.fillStyle = ink; g.textAlign = 'left'; g.fillText(txt, xx + 6, padT + 16); }
  dc._map = { lo, sx, padL };
}
function openDock(mode) {
  if (telaDeCelular()) showInfo(null);   // no celular a ficha aberta tapava o desenho da seção
  dockMode = mode; dock.dataset.modo = mode; dock.hidden = false; document.body.classList.add('dock-open');
  $('dockT').textContent = mode === 'sec' ? 'Seção transversal' : 'Perfil longitudinal'; $('secCtl').hidden = mode !== 'sec'; $('perfCtl').hidden = mode !== 'perf';
  if (mode === 'sec') { if (secM == null) secM = tgtStationPD(); $('secS').value = secM; applyClip($('secClip').checked); drawSection(); } else { planeMesh.visible = false; applyClip(false); drawProfile(); }
}
/* A seção no celular: o painel recolhe, o desenho fica no pé e a câmera vai à estaca, acima dele; a placa anda com ela. */
/* A SEÇÃO CORTADA: do lado que saiu, de frente para a face, com as DUAS pistas (de borda a borda, medidas na própria superfície) dentro da
   parte livre da tela: acima do painel na tela em pé e no computador, à esquerda dele na deitada. */
function secEnquadra(p, d, r, z) {
  const W = stage.clientWidth, H = stage.clientHeight, s = $('secSide').value === 'a' ? 1 : -1, k = dock.getBoundingClientRect(), h = hud.getBoundingClientRect(), T = visTops(); let t0 = 0, t1 = 0;
  for (let t = -34; t <= 22; t += .5) { const q = sampleTop(p[0] + r[0] * t, p[1] + r[1] * t, T), st = q && q.o.userData.stype || ''; if (/^(asfalto|rigido|ciclovia|sarjeta)/.test(st)) { t0 = Math.min(t0, t); t1 = Math.max(t1, t); } }
  const lado = k.height > H * .7, cel = telaDeCelular(), x0 = !cel && h.width && h.right < W * .5 && h.height > H * .4 ? h.right : 0, x1 = lado ? k.left : W, y0 = lado ? 8 : cel ? Math.min(h.bottom, H * .2) + 6 : 8, y1 = lado || !k.height ? H - 8 : k.top;
  const giro = .30, meio = (t0 + t1) / 2, larg = (t1 - t0 + 1) * Math.cos(giro), tg = Math.tan(camera.fov * Math.PI / 360), D = Math.max(16, larg * H / (2 * tg * .96 * (x1 - x0)), 11 * H / (2 * tg * Math.max(80, y1 - y0)));
  // a câmera: um pouco para a esquerda da normal e uns 13 graus acima, para as pistas aparecerem por cima da face
  const alt = D * .23, a = Math.cos(giro) * D * .973, b = meio - Math.sin(giro) * D * .973, em = (x, y, h) => V(p[0] + s * d[0] * x + r[0] * y, p[1] + s * d[1] * x + r[1] * y, z + h), pos = em(a, b, alt), C = em(0, meio, -.6);
  // o alvo é deslocado até a face cair no meio da parte livre
  const dir = C.clone().sub(pos), L = dir.length(); dir.normalize(); const dx = Math.atan(((x0 + x1) / W - 1) * tg * W / H), dy = Math.atan((1 - (y0 + y1) / H) * tg);
  dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), dx); dir.applyAxisAngle(new THREE.Vector3().crossVectors(dir, new THREE.Vector3(0, 1, 0)).normalize(), -dy);
  return { pos, alvo: pos.clone().addScaledVector(dir, L) };
}
let secSegue = false;
function secMostrar(voar, forcar) {
  const A = ALN.PD; if (!A || secM == null) return; const p = A.pos(secM), d = A.dir(secM), r = [d[1], -d[0]]; let z = A.z(secM); if (!fin(z)) z = groundZs(p[0], p[1])[0];
  marcarEstaca('PD', secM, z, 'seção transversal'); if (!secSegue && !forcar) return;
  const baixo = telaDeCelular() ? 7 : 6, pos = V(p[0] - d[0] * 34 - r[0] * 9, p[1] - d[1] * 34 - r[1] * 9, z + 20), deit = telaDeCelular() && !emPe(), alvo = deit ? V(p[0] + r[0] * 17, p[1] + r[1] * 17, z - 1) : V(p[0], p[1], z - baixo);
  if (clipOn) { const q = secEnquadra(p, d, r, z); pos.copy(q.pos); alvo.copy(q.alvo); }
  if (voar) { marcarVista(null); flyTo(clipOn ? pos : olhoLivre(pos, alvo), alvo); if (ABRE) ABRE.destino('a seção'); } else { tween = null; camera.position.copy(pos); controls.target.copy(alvo); controls.update(); }
}
$('oSec').onclick = () => { if (corteLigado) pressView(null); fecharPainel(); openDock('sec'); const P = ALN.PD && ALN.PD.pos(secM); secSegue = !!P; secMostrar(true); secSegue = telaDeCelular(); };
$('oPerf').onclick = () => { fecharPainel(); openDock('perf'); };
$('dockX').onclick = () => { marker.clear(); secSegue = false; dock.hidden = true; dockMode = null; planeMesh.visible = false; applyClip(false); document.body.classList.remove('dock-open'); };
$('secS').addEventListener('input', () => { secM = +$('secS').value; drawSection(); secMostrar(false); }); $('secSide').addEventListener('change', () => { drawSection(); if (clipOn) secMostrar(true, true); }); $('vex').addEventListener('change', () => dockMode === 'sec' ? drawSection() : drawProfile());
$('secPrev').onclick = () => setSec((secM ?? tgtStationPD()) - 1); $('secNext').onclick = () => setSec((secM ?? tgtStationPD()) + 1);
$('secClip').addEventListener('change', e => { applyClip(e.target.checked); $('secSide').hidden = !e.target.checked; drawSection(); secMostrar(true, true); });
const seg2 = (a, b, on) => { $(a).setAttribute('aria-pressed', on); $(b).setAttribute('aria-pressed', !on); };
$('pfPD').onclick = () => { perfP = 'PD'; seg2('pfPD', 'pfPE', true); drawProfile(); };
$('pfPE').onclick = () => { perfP = 'PE'; seg2('pfPD', 'pfPE', false); drawProfile(); };
$('pfAll').onclick = () => { perfWin = 'all'; seg2('pfAll', 'pfWin', true); drawProfile(); };
$('pfWin').onclick = () => { perfWin = 'win'; seg2('pfAll', 'pfWin', false); drawProfile(); };
dc.addEventListener('pointermove', e => { const r = dc.getBoundingClientRect(); const mp = dc._map; if (!mp) return; const x = e.clientX - r.left;
  if (dockMode === 'sec') drawSection(Math.max(T0, Math.min(T1, (x - mp.padL) / mp.sx + mp.T0))); else drawProfile((x - mp.padL) / mp.sx + mp.lo); });
dc.addEventListener('pointerleave', () => dockMode === 'sec' ? drawSection() : dockMode === 'perf' && drawProfile());
window.addEventListener('resize', () => { if (dockMode === 'sec') drawSection(); else if (dockMode === 'perf') drawProfile(); });

// ---------- drive-through (whole axis)
const drive = { on: false, P: 'PD', m: 0, last: 0, z: null };
function stopDrive() { drive.on = false; controls.enabled = true; $('dGo').disabled = false; $('dStop').disabled = true; }
$('dVel').addEventListener('input', e => $('dVelV').textContent = e.target.value + ' km/h');
$('dGo').onclick = () => { drive.P = $('dPista').value; const A = ALN[drive.P]; if (!A) return; drive.m = drive.P === 'PD' ? A.m0 + 2 : A.m1 - 2; drive.z = null; drive.last = performance.now(); drive.on = true; tween = null; if (corteLigado) pressView(null); marcarVista(null); marker.clear(); fecharPainel(); if (ABRE) ABRE.abrir(false); controls.enabled = false; $('dGo').disabled = true; $('dStop').disabled = false; info.hidden = true; };
$('dStop').onclick = stopDrive;
function driveStep(now) {
  const dt = Math.min(.1, (now - drive.last) / 1000); drive.last = now; const v = +$('dVel').value / 3.6; const sgn = drive.P === 'PD' ? 1 : -1; drive.m += sgn * v * dt;
  const A = ALN[drive.P]; const end = sgn > 0 ? drive.m > A.m1 - 1 : drive.m < A.m0 + 1; if (end) { stopDrive(); return; }
  const D = drive.P === 'PD' ? 1.8 : -2.0; const p = A.pos(drive.m), d = A.dir(drive.m); const r = [d[1], -d[0]]; const cx = p[0] + r[0] * D, cy = p[1] + r[1] * D;
  const h = sampleTop(cx, cy, visTops()); const g0 = A.z(drive.m); const zs = h ? h.z : fin(g0) ? g0 - 0.02 * Math.abs(D) : groundZ(cx, cy);
  drive.z = drive.z == null ? zs : drive.z + (zs - drive.z) * Math.min(1, dt * 6);
  const m2 = Math.max(A.m0, Math.min(A.m1, drive.m + sgn * 25)); const p2 = A.pos(m2), d2 = A.dir(m2), r2 = [d2[1], -d2[0]]; const g2 = A.z(m2); const z2 = (fin(g2) ? g2 : drive.z) + 1.0;
  camera.position.copy(V(cx, cy, drive.z + 1.25)); controls.target.copy(V(p2[0] + r2[0] * D, p2[1] + r2[1] * D, z2)); camera.lookAt(controls.target); hint(cx, cy);
}

// ---------- search
function focusEntry(h) {
  const o = h.o; const b = new THREE.Box3();
  if (h.box) b.copy(h.box);   // peça que foi juntada às outras do mesmo material (consolidar)
  else if (o.isInstancedMesh && h.iid != null) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); const mt = new THREE.Matrix4(); o.getMatrixAt(h.iid, mt); b.copy(o.geometry.boundingBox).applyMatrix4(mt).applyMatrix4(o.matrixWorld); }
  else b.setFromObject(o);
  if (b.isEmpty()) return; const c = b.getCenter(new THREE.Vector3()); const sz = b.getSize(new THREE.Vector3()).length();
  const dir = camera.position.clone().sub(controls.target).normalize(); if (dir.y < .25) dir.y = .35; dir.normalize();
  flyTo(c.clone().addScaledVector(dir, Math.max(7, Math.min(120, sz * 1.8))), c);
  if (!isVis(o)) { let p = o; while (p && p !== scene) { p.visible = true; p = p.parent; } for (const l of LYR) $('L_' + l.id).checked = GRP[l.id].visible; invalidarSombra(); }
  showInfo(h.I);
  const bh = new THREE.Box3Helper(b, 0xff7a1a); bh.material.depthTest = false; bh.renderOrder = 12; scene.add(bh); setTimeout(() => { scene.remove(bh); invalidar(); }, 3500);
}
$('sQ').addEventListener('input', e => {
  const q = normTxt(e.target.value).trim(); const box = $('results'); box.innerHTML = ''; if (q.length < 2) return;
  const hits = searchIdx.filter(x => q.split(/\s+/).every(w => x.key.includes(w))).slice(0, 30);
  if (!hits.length) { box.innerHTML = '<span class="hint">Nada encontrado nos trechos carregados.</span>'; return; }
  for (const h of hits) { const b = document.createElement('button'); b.setAttribute('role', 'listitem'); b.textContent = h.I.t; const sm = document.createElement('small'); sm.textContent = h.I.disc; b.appendChild(sm); b.onclick = () => { focusEntry(h); fecharPainel(); }; box.appendChild(b); }
});

// ---------- sun
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const sunM = $('sunM'); MONTHS.forEach((m, i) => { const o = document.createElement('option'); o.value = i; o.textContent = m; sunM.appendChild(o); }); sunM.value = LUZ.OLHAR.mes;   // abre no fim de tarde de março, o ano todo com a mesma luz: a do mês corrente punha a avenida a contraluz em junho
const HEMI_I = hemi.intensity; let nevoaBase = NEVOA0, nevoaHora = 1; const nevoaPor = () => { if (scene.fog && scene.fog.isFogExp2) scene.fog.density = nevoaBase * nevoaHora; };
const POSTES = LUZ.criarPostesAcesos(THREE, { postes: feat('postes').filter(p => p && p.p), V, lente: mLens, alta: Q_ALTA, chao: (x, y) => groundZ(x, y) }); GRP.ilu.add(POSTES.grupo);
function setSun(regenEnv, hora, mes) {   // hora/mes: o cinema anda o sol sem o passo de 15 min do controle
  const mo = mes != null ? +mes : +sunM.value, h = hora != null ? +hora : +$('sunH').value;
  CEU.h = hora; CEU.mes = mes;
  const hm = Math.round(h * 60); $('sunHV').textContent = `${String(Math.floor(hm / 60)).padStart(2, '0')}:${String(hm % 60).padStart(2, '0')}`;
  const N = [15, 46, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349][mo]; const decl = -23.44 * Math.cos(2 * Math.PI / 365 * (N + 10)) * Math.PI / 180; const lat = -23.55 * Math.PI / 180;
  const solar = h - 0.11; const HA = (solar - 12) * 15 * Math.PI / 180;           // lon -46,63 vs fuso -45°
  const el = Math.asin(Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(HA));
  const az = Math.atan2(-Math.sin(HA), Math.tan(decl) * Math.cos(lat) - Math.sin(lat) * Math.cos(HA));
  const e = Math.max(el, 0.02); sunDir.set(Math.sin(az) * Math.cos(e), Math.sin(e), -Math.cos(az) * Math.cos(e)).normalize();
  /* A LUZ MUDA COM A HORA (luz.js, HORAS): manhã fresca e azulada, tarde âmbar com
     o sol à vista, noite azul com os postes acesos. O cinema manda a exposição dele. */
  const g = el * 180 / Math.PI, manha = h < 12, L = LUZ.luzDaHora(g, manha);
  if (hora == null) renderer.toneMappingExposure = EXPO0 * L.expo * (1 - .26 * Math.max(0, Math.min(1, (Math.sin(el) - .62) / .36)));   // sol a pino estourava a pista em branco
  CEU.hora(el, CEU.tinta, manha); updSun(true); sun.intensity = SUN_I * L.forca; sun.color.setRGB(...L.sol); hemi.color.setRGB(...L.ceu); hemi.intensity = HEMI_I * L.forcaCeu;
  nevoaHora = L.nevoa; nevoaPor(); POSTES.forca(L.postes);
  invalidar(2);
  if (regenEnv) { const velho = envRT; envRT = pmrem.fromScene(envScene); scene.environment = envRT.texture; velho.dispose(); }   // o reflexo velho saía da GPU só com a página
}
$('sunH').addEventListener('input', () => setSun(false)); $('sunH').addEventListener('change', () => setSun(true)); sunM.addEventListener('change', () => setSun(true));

// ---------- capture & fullscreen
/* Baixar é baixar: um <a download> com o arquivo montado aqui. (A página do
   modelo pedia a permissão "downloads" do Artifact; dentro do app não há isso.) */
async function saveBlob(name, blob) {
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    toast('Arquivo enviado para download.'); return true;
  } catch (e) { return false; }
}
$('shotBtn').onclick = () => { renderNow(); imagemSelada().toBlob(async blob => { const ok = await saveBlob(SELO.v ? SELO.v.arquivo + '.png' : 'teotonio-vilela-vista.png', blob); if (!ok) { $('shotImg').src = URL.createObjectURL(blob); $('shot').hidden = false; } }, 'image/png'); };
$('shotX').onclick = () => $('shot').hidden = true;
// ---------- galeria: imagens tiradas do próprio modelo (ferramentas/modelo3d-galeria.mjs)
{
  const R = (Array.isArray(M.renders) ? M.renders : []).map(r => ({ ...r, f: BASE + r.f, th: r.th ? BASE + r.th : '' })); let gi = 0;
  if (R.length) { $('galBtn').hidden = false; $('galBtn').textContent = `Imagens do modelo (${R.length})`; }
  const show = i => { gi = (i + R.length) % R.length; const r = R[gi]; $('galI').src = r.f; $('galI').alt = r.t; $('galT').textContent = r.t; $('galD').textContent = r.d || ''; [...$('galTh').children].forEach((b, k) => b.setAttribute('aria-current', k === gi)); };
  R.forEach((r, k) => { const b = document.createElement('button'); b.title = r.t; const im = document.createElement('img'); im.loading = 'lazy'; im.src = r.th || r.f; im.alt = r.t; b.appendChild(im); b.onclick = () => show(k); $('galTh').appendChild(b); });
  $('galBtn').onclick = () => { $('gal').hidden = false; show(gi); };
  $('galX').onclick = () => $('gal').hidden = true; $('galP').onclick = () => show(gi - 1); $('galN').onclick = () => show(gi + 1);
  $('galS').onclick = async () => { const r = R[gi]; try { const b = await (await fetch(r.f)).blob(); const ok = await saveBlob(r.f.split('/').pop(), b); if (!ok) window.open(r.f, '_blank'); } catch { window.open(r.f, '_blank'); } };
  window.addEventListener('keydown', e => { if ($('gal').hidden) return; if (e.key === 'Escape') $('gal').hidden = true; else if (e.key === 'ArrowLeft') show(gi - 1); else if (e.key === 'ArrowRight') show(gi + 1); });
}
$('fsBtn').onclick = () => { const el = document.documentElement; if (document.fullscreenElement) document.exitFullscreen?.(); else el.requestFullscreen?.().catch(() => toast('Tela cheia indisponível aqui.')); };

// ---------- quantities
(function () {
  const t = $('qTable'); let g = null; const Q = M.quant || [];
  let html = '<thead><tr><th>Item</th><th style="text-align:right">Qtd.</th></tr></thead><tbody>';
  for (const r of Q) { if (r.g !== g) { g = r.g; html += `<tr><th colspan="2">${esc(g)}</th></tr>`; } html += `<tr><td>${esc(r.i)}${r.o ? `<small>${esc(r.o)}</small>` : ''}</td><td class="n">${fmt(r.q, r.u === 'un' ? 0 : 2)} ${esc(r.u)}</td></tr>`; }
  t.innerHTML = html + '</tbody>';
  const rows = () => [['Grupo', 'Item', 'Unidade', 'Quantidade', 'Observação'], ...Q.map(r => [r.g, r.i, r.u, fmt(r.q, r.u === 'un' ? 0 : 2), r.o || ''])];
  $('qCopy').onclick = async () => { const txt = rows().map(r => r.join('\t')).join('\n'); try { await navigator.clipboard.writeText(txt); toast('Tabela copiada — cole no Excel.'); } catch { toast('Copie manualmente: o navegador bloqueou a área de transferência.'); } };
  $('qCsv').onclick = async () => { const csv = '﻿' + rows().map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(';')).join('\r\n'); const ok = await saveBlob('quantidades-teotonio-vilela.csv', new Blob([csv], { type: 'text/csv' })); if (!ok) toast('Downloads indisponíveis nesta visualização; use "Copiar tabela".'); };
})();

// ---------- mini-map (plan, rotated so the avenue runs left → right)
const mm = { c: $('miniC'), t: 0, sig: '', map: null };
let mmOn = true; try { mmOn = localStorage.getItem('v5.minimap') !== '0'; } catch { }
function setMM(on) { mmOn = on; document.body.classList.toggle('mm-off', !on); $('mmBtn').setAttribute('aria-pressed', on); mm.sig = ''; try { localStorage.setItem('v5.minimap', on ? '1' : '0'); } catch { } }
setMM(mmOn); $('mmX').onclick = () => setMM(false); $('mmBtn').onclick = () => setMM(!mmOn);
const ST = (x, y) => [x * Uv[0] + y * Uv[1], x * Rv[0] + y * Rv[1]];
let MMB = null; { let s0 = Infinity, s1 = -Infinity, t0 = Infinity, t1 = -Infinity; for (const A of Object.values(ALN)) for (let i = 0; i < A.n; i++) { const [s, t] = ST(A.xy[2 * i], A.xy[2 * i + 1]); s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); } if (fin(s0)) MMB = [s0 - 15, s1 + 15, t0 - 15, t1 + 15]; }
function mmDraw() {
  const c = mm.c, r = c.getBoundingClientRect(); if (!r.width || !MMB) return false; const k = Math.min(devicePixelRatio, 2);
  if (c.width !== Math.round(r.width * k) || c.height !== Math.round(r.height * k)) { c.width = Math.round(r.width * k); c.height = Math.round(r.height * k); }
  const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); const W = r.width, H = r.height; g.clearRect(0, 0, W, H);
  const [s0, s1, t0, t1] = MMB, pad = 8, top = 16; const sc = Math.min((W - 2 * pad) / (s1 - s0), (H - pad - top) / (t1 - t0)); const ox = W / 2 - sc * (s0 + s1) / 2, oy = top + (H - pad - top) / 2 - sc * (t0 + t1) / 2; mm.map = { sc, ox, oy };
  const P = (x, y) => { const [s, t] = ST(x, y); return [ox + sc * s, oy + sc * t]; };
  const accent = css('--accent'), ink = css('--ink'), muted = css('--muted'), line_ = css('--line'), warn = css('--warn');
  for (const t of TILES) { const b = t.bbox; if (!b) continue; const q = [P(b[0], b[1]), P(b[2], b[1]), P(b[2], b[3]), P(b[0], b[3])]; g.beginPath(); q.forEach((v, i) => i ? g.lineTo(...v) : g.moveTo(...v)); g.closePath();
    if (t.st === 'ok') { g.fillStyle = accent; g.globalAlpha = .13; g.fill(); g.globalAlpha = 1; }
    g.setLineDash(t.st === 'ok' ? [] : [3, 3]); g.strokeStyle = t.st === 'fail' ? warn : t.st === 'load' ? accent : line_; g.lineWidth = t.st === 'load' ? 1.5 : 1; g.stroke(); g.setLineDash([]); }
  for (const [key, A] of Object.entries(ALN)) { g.beginPath(); for (let i = 0; i < A.n; i += 2) { const v = P(A.xy[2 * i], A.xy[2 * i + 1]); i ? g.lineTo(...v) : g.moveTo(...v); } g.strokeStyle = key === 'PD' ? accent : key === 'PE' ? ink : muted; g.lineWidth = key === 'PD' || key === 'PE' ? 1.6 : 1; g.stroke(); }
  g.font = '600 9.5px "JetBrains Mono", monospace'; g.fillStyle = muted; g.textAlign = 'left';
  for (const key of ['PD', 'PE']) { const A = ALN[key]; if (!A) continue; const v = P(A.xy[0], A.xy[1]); g.fillText(key, v[0] + 3, v[1] + (key === 'PD' ? 10 : -4)); }
  // north arrow
  { const [ns, nt] = ST(0, 1); const cx = 62, cy = 9; g.save(); g.translate(cx, cy + 2); g.strokeStyle = muted; g.fillStyle = muted; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-ns * 6, -nt * 6); g.lineTo(ns * 6, nt * 6); g.stroke(); g.beginPath(); g.arc(ns * 6, nt * 6, 1.8, 0, 7); g.fill(); g.textAlign = 'center'; g.fillText('N', ns * 6 + ns * 7 + (ns < 0 ? -2 : 2), nt * 6 + nt * 7 + 3); g.restore(); }
  // camera
  const cam = P(camera.position.x, -camera.position.z), tg = P(controls.target.x, -controls.target.z); const cl = v => [Math.max(3, Math.min(W - 3, v[0])), Math.max(3, Math.min(H - 3, v[1]))]; const cp = cl(cam), tp = cl(tg);
  const dx = tg[0] - cam[0], dy = tg[1] - cam[1], L = Math.hypot(dx, dy);
  if (L > 2) { const a = Math.atan2(dy, dx), h = Math.atan(Math.tan(camera.fov * Math.PI / 360) * camera.aspect); g.beginPath(); g.moveTo(...cp); g.arc(cp[0], cp[1], 22, a - h, a + h); g.closePath(); g.fillStyle = accent; g.globalAlpha = .28; g.fill(); g.globalAlpha = 1; }
  g.strokeStyle = ink; g.lineWidth = 1; g.setLineDash([2, 2]); g.beginPath(); g.moveTo(...cp); g.lineTo(...tp); g.stroke(); g.setLineDash([]);
  g.fillStyle = ink; g.beginPath(); g.arc(cp[0], cp[1], 3.2, 0, 7); g.fill(); g.strokeStyle = accent; g.lineWidth = 1.5; g.beginPath(); g.arc(tp[0], tp[1], 3, 0, 7); g.stroke();
}
function mmMaybe(now) {
  if (!mmOn || now - mm.t < 100) return; mm.t = now; const q = v => Math.round(v * 2);
  const sig = [q(camera.position.x), q(camera.position.y), q(camera.position.z), q(controls.target.x), q(controls.target.z), tileVer, innerWidth, document.documentElement.dataset.theme || ''].join('|');
  if (sig !== mm.sig && mmDraw() !== false) mm.sig = sig;   // escondido (na abertura, na apresentação) não conta como desenhado
}
if (window.ResizeObserver) new ResizeObserver(() => { mm.sig = ''; mm.t = 0; invalidar(2); }).observe(mm.c);   // apareceu ou mudou de tamanho: desenha já, sem esperar a câmera andar
mm.c.addEventListener('click', e => {
  const mp = mm.map; if (!mp) return; const r = mm.c.getBoundingClientRect(); const s = (e.clientX - r.left - mp.ox) / mp.sc, t = (e.clientY - r.top - mp.oy) / mp.sc;
  const x = s * Uv[0] + t * Rv[0], y = s * Uv[1] + t * Rv[1]; const q1 = V(x, y, groundZ(x, y)); const off = camera.position.clone().sub(controls.target); if (off.length() > 140) off.setLength(110); if (off.y < 8) off.y = 8;
  if (drive.on) stopDrive(); pressView(null); flyTo(q1.clone().add(off), q1);
});

// nomes de material (usados pelos renders do pipeline e úteis no console)
for (const [k, m] of Object.entries(MAT)) if (!m.name) m.name = k; for (const [k, m] of Object.entries(PAINT)) m.name = 'pintura_' + k;

// ================= PONTE COM O APP: serviços lançados (RDO) por estaca =================
/* Quem sabe o que foi lançado é o app (index.html, tela "Modelo 3D"): ele lê o
   RDO_Avanco, aplica os filtros da tela e manda para cá, por postMessage, os
   trechos de eixo já no vocabulário do modelo —
     { tipo:'execucao', faixas:[{ chave:'BC:212', eixo:'PD', m0, m1, cor,
       titulo, resumo, rows:[[k,v]…], acoes:[[rótulo, ação, primário]…] }],
       rotulos:{ PD:'…', PE:'…' }, resumo }
   — e o visor só desenha: deita uma faixa colorida sobre a pista entre m0 e m1
   e, quando alguém a toca, devolve a chave ({tipo:'estaca', chave}). Regra de
   RDO não mora aqui: a estaca do 3D é a mesma conta da Avanço Físico, feita uma
   vez só, no app (lerLocalEstaca). Mensagem de outra origem é ignorada. */
const RDO = { dados: null, mesh: null, selMesh: null, sel: null, aberta: null, infos: [], porChave: new Map(), timer: 0, rot: {}, pinos: null };
function avisarApp(msg) { if (!PAI) return; try { PAI.postMessage(Object.assign({ m3d: 1 }, msg), location.origin); } catch (e) { } }
/* A faixa cobre a PISTA daquele eixo, e a pista se acha no próprio modelo: o LB
   da PD e o da PE correm no MEIO de cada pista (asfalto de -4,5 a +4,5 m, com a
   faixa de ônibus de um lado ou do outro), com o canteiro e a ciclovia entre as
   duas. Então, a partir do eixo, anda para cada lado enquanto houver asfalto,
   pavimento rígido ou sarjeta, até 6 m — no cruzamento o asfalto não acaba, e
   pintar a Hermógenes inteira como "serviço na E231" seria mentir. */
const PAV = new Set(['asfalto', 'rigido']), BORDA = new Set(['sarjeta', 'tampa', 'grelha']);
const _larg = new Map();
function faixaDaPista(A, s) {   // -> [t0, t1], afastamentos (m) da pista nesta estaca
  const k = A.key + '|' + Math.round(s / 4); if (_larg.has(k)) return _larg.get(k);
  const p = A.pos(s), d = A.dir(s), r = [d[1], -d[0]];
  const tipo = t => { const h = sampleTop(p[0] + r[0] * t, p[1] + r[1] * t, TOP); return h ? h.o.userData.stype : null; };
  let c = null; for (const t of [0, .5, -.5, 1, -1, 1.5, -1.5, 2, -2, 2.5, -2.5, 3, -3]) if (PAV.has(tipo(t))) { c = t; break; }
  if (c == null) return [-4.5, 4.5];   // trecho ainda não carregado: a pista típica, sem guardar
  const ate = sg => { let ult = c, falha = 0; for (let t = c + sg * .5; Math.abs(t) <= 6; t += sg * .5) { const q = tipo(t); if (PAV.has(q) || BORDA.has(q)) { ult = t; falha = 0; } else if (++falha > 1) break; } return ult + sg * .25; };
  const v = [ate(-1), ate(1)]; _larg.set(k, v); return v;
}
const MRDO = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 1, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8, toneMapped: false, fog: false });
const MSEL = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: .38, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -10, toneMapped: false, fog: false });
const LSEL = new THREE.LineBasicMaterial({ color: 0xff7a1a, depthTest: false, toneMapped: false });
function agendarRDO(ms = 300) { if (!RDO.dados) return; clearTimeout(RDO.timer); RDO.timer = setTimeout(montarRDO, ms); }
/* A GEOMETRIA DE CADA FAIXA FICA GUARDADA. A linha do tempo do app manda as
   faixas a cada quadro (450 ms), e cada faixa custa ~70 consultas à
   superfície do modelo (sampleTop) — refazer todas a cada quadro era o que
   travava o celular. A faixa de uma estaca não muda com a data, só com o
   modelo: o cache é esvaziado quando um trecho novo chega (loadTiles). */
/* A SEÇÃO DA FAIXA: miolo translúcido e uma borda cheia de 35 cm de cada lado
   da pista. Chapada a 62%, a faixa escondia o asfalto e a sinalização — o
   projeto sumia debaixo da cor. Assim a cor da estaca se lê pela borda e o
   pavimento aparece por baixo, como numa camada de mapa. As colunas 1–2 e 5–6
   ficam no mesmo lugar: é a costura entre o alfa da borda e o do miolo. */
const _geoFx = new Map(), FX_NC = 8, FX_QUADS = [0, 2, 3, 4, 6], FX_BORDA = .35, FX_A_BORDA = .95, FX_A_MIOLO = .4;
const fxAlfa = j => (j <= 1 || j >= 6) ? FX_A_BORDA : FX_A_MIOLO;
function geoFaixa(A, a, b) {
  const k = A.key + '|' + a.toFixed(2) + '|' + b.toFixed(2); let G = _geoFx.get(k); if (G) return G;
  const ns = Math.max(2, Math.ceil((b - a) / 2) + 1), pos = new Float32Array(ns * FX_NC * 3), borda = [[], []];
  let q = 0;
  for (let i = 0; i < ns; i++) {
    const s = a + (b - a) * i / (ns - 1), [t0, t1] = faixaDaPista(A, s), p = A.pos(s), d = A.dir(s), r = [d[1], -d[0]];
    const e = Math.min(FX_BORDA, (t1 - t0) / 4), L = t1 - t0;
    const cols = [t0, t0 + e, t0 + e, t0 + L / 3, t0 + 2 * L / 3, t1 - e, t1 - e, t1];
    let ult = null;
    for (let j = 0; j < FX_NC; j++) {
      const t = cols[j];
      let w = ult;
      if (!(j === 2 || j === 6)) {   // a costura repete o ponto da coluna anterior
        const x = p[0] + r[0] * t, y = p[1] + r[1] * t;
        const h = sampleTop(x, y, TOP); let z = h ? h.z : A.z(s); if (!fin(z)) z = groundZ(x, y);
        w = V(x, y, z + .06);
      }
      ult = w; pos[q++] = w.x; pos[q++] = w.y; pos[q++] = w.z;
      if (j === 0) borda[0].push(w.clone().setY(w.y + .06)); if (j === FX_NC - 1) borda[1].push(w.clone().setY(w.y + .06));
    }
  }
  // o pino da foto: no meio da faixa, 3,4 m acima da pista — o rótulo da estaca do projeto ("PD 212+00")
  // fica no eixo a 1,95 m, e com o pino a 2 m os dois se sobrepunham (no Alta, uma barra escura no ícone)
  const im = (ns >> 1) * FX_NC + 3, im2 = im + 1;
  const pino = new THREE.Vector3((pos[3 * im] + pos[3 * im2]) / 2, (pos[3 * im + 1] + pos[3 * im2 + 1]) / 2 + 3.4, (pos[3 * im + 2] + pos[3 * im2 + 2]) / 2);
  G = { pos, ns, borda: [...borda[0], ...borda[1].reverse()], pino };
  _geoFx.set(k, G); return G;
}
/* O pino de câmera: um ponto com sprite (um só desenho para todos) com TAMANHO
   DE VERDADE — 1,8 m de ícone: de perto ele cresce (até 46 px), de longe
   encolhe e, abaixo de 8 px, some. Em tamanho fixo, na vista geral os pinos
   de 60 estacas viravam uma corrente de círculos por cima das faixas. O toque
   nele é achado na TELA (pinNoPonto), com o mesmo tamanho: ponto não tem área
   para o raio acertar. */
const PIN_M = 1.8, PIN_MIN = 8, PIN_MAX = 46, _tanFov = () => Math.tan(camera.fov * Math.PI / 360);
const pinPx = dist => Math.min(PIN_MAX, PIN_M * renderer.domElement.clientHeight / (2 * dist * _tanFov()));   // px de CSS
const MPIN = new THREE.PointsMaterial({ size: 1, sizeAttenuation: true, transparent: true, alphaTest: .35, depthWrite: false, toneMapped: false, fog: false,
  map: canvasTex(64, g => {
    g.clearRect(0, 0, 64, 64);
    g.fillStyle = '#1d4f91'; g.strokeStyle = '#ffffff'; g.lineWidth = 4; g.beginPath(); g.arc(32, 32, 27, 0, 2 * Math.PI); g.fill(); g.stroke();
    g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(15, 23, 34, 22, 4); g.fill(); g.fillRect(25, 19, 14, 6);
    g.fillStyle = '#1d4f91'; g.beginPath(); g.arc(32, 34, 7, 0, 2 * Math.PI); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(32, 34, 3.5, 0, 2 * Math.PI); g.fill();
  }, { repeat: false }) });
// three: gl_PointSize = size·pr · (altura CSS / 2) / distância → em px de CSS, size·altura/(2·dist); o tamanho de verdade é PIN_M/tan(fov/2)
{ const pr = renderer.getPixelRatio(); MPIN.size = PIN_M / _tanFov();
  MPIN.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace('#include <logdepthbuf_vertex>',
    `gl_PointSize = gl_PointSize < ${(PIN_MIN * pr).toFixed(1)} ? 0.0 : min(gl_PointSize, ${(PIN_MAX * pr).toFixed(1)});\n#include <logdepthbuf_vertex>`); };
  MPIN.customProgramCacheKey = () => 'pinoRDO'; }
function pinNoPonto(cx, cy, hit) {   // -> índice em RDO.infos do pino sob o toque, ou null
  const P = RDO.pinos; if (!P || !P.pts.length || !isVis(P.obj)) return null;
  const R = renderer.domElement.getBoundingClientRect(); camera.updateMatrixWorld();
  let best = null, bd = Infinity, bz = 0; const q = new THREE.Vector3();
  P.pts.forEach((p, k) => { q.copy(p).project(camera); if (q.z < -1 || q.z > 1) return;
    const dist = p.distanceTo(camera.position), px = pinPx(dist); if (px < PIN_MIN) return;   // longe demais: o pino nem aparece
    const d = Math.hypot(R.left + (q.x + 1) / 2 * R.width - cx, R.top + (1 - q.y) / 2 * R.height - cy); if (d < Math.max(14, px / 2 + 4) && d < bd) { bd = d; best = k; bz = dist; } });
  if (best == null) return null;
  // atrás de um prédio o pino não aparece (depthTest): também não pega o toque
  if (hit && hit.object !== RDO.mesh && hit.distance < bz - 1.5) return null;
  return P.ii[best];
}
function montarRDO() {
  RDO.timer = 0;
  if (RDO.mesh) { GRP.rdo.remove(RDO.mesh); RDO.mesh.geometry.dispose(); const i = pickables.indexOf(RDO.mesh); if (i >= 0) pickables.splice(i, 1); RDO.mesh = null; }
  if (RDO.pinos) { GRP.fot.remove(RDO.pinos.obj); RDO.pinos.obj.geometry.dispose(); RDO.pinos = null; }
  RDO.infos = []; RDO.porChave.clear();
  const fx = [], c = new THREE.Color(), pinos = { pts: [], ii: [] };
  let nv = 0, ni = 0;
  for (const f of (RDO.dados && RDO.dados.faixas) || []) {
    const A = ALN[f.eixo]; if (!A || !fin(+f.m0) || !fin(+f.m1)) continue;
    // um respiro de 0,3 m entre estacas vizinhas: duas da mesma cor ainda se leem como duas
    const a = Math.max(A.m0, +f.m0 + .3), b = Math.min(A.m1, +f.m1 - .3); if (!(b - a > .5)) continue;
    const ii = RDO.infos.length, G = geoFaixa(A, a, b);
    RDO.infos.push({ disc: f.disc || 'Serviços lançados (RDO)', t: f.titulo || f.chave, resumo: f.resumo || '', linha: f.linha ? String(f.linha) : '', rows: Array.isArray(f.rows) ? f.rows : [], src: f.src || '', acoes: Array.isArray(f.acoes) ? f.acoes : [], cor: f.cor, chave: String(f.chave), fotos: +f.fotos || 0 });
    fx.push({ f, G, ii, A, a, b });
    nv += G.ns * FX_NC; ni += (G.ns - 1) * FX_QUADS.length * 6;
    if (+f.fotos > 0) { pinos.pts.push(G.pino); pinos.ii.push(ii); }
  }
  if (ni) {
    const pos = new Float32Array(nv * 3), col = new Float32Array(nv * 4), idx = new Uint32Array(ni), faceB = new Int32Array(ni / 3);
    let v0 = 0, k = 0;
    for (const { f, G, ii, A, a, b } of fx) {
      c.set(f.cor || '#e0662a');
      pos.set(G.pos, v0 * 3);
      for (let v = 0; v < G.ns * FX_NC; v++) { const o = 4 * (v0 + v); col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b; col[o + 3] = fxAlfa(v % FX_NC); }
      const i0 = k;
      for (let i = 0; i < G.ns - 1; i++) for (const j of FX_QUADS) { const q = v0 + i * FX_NC + j; faceB[k / 3] = ii; faceB[k / 3 + 1] = ii; idx[k++] = q; idx[k++] = q + FX_NC; idx[k++] = q + 1; idx[k++] = q + 1; idx[k++] = q + FX_NC; idx[k++] = q + FX_NC + 1; }
      RDO.porChave.set(String(f.chave), { A, a, b, ii, i0, i1: k, borda: G.borda });
      v0 += G.ns * FX_NC;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, MRDO); m.renderOrder = 5; m.userData.noAO = true; m.userData.faceB = faceB; m.userData.stype = 'rdo';
    RDO.mesh = m; addInst('rdo', m, RDO.infos, false);
  }
  if (pinos.pts.length) {
    const g = new THREE.BufferGeometry().setFromPoints(pinos.pts); g.computeBoundingSphere();
    const o = new THREE.Points(g, MPIN); o.renderOrder = 8; o.userData.noAO = true; o.raycast = () => { };
    GRP.fot.add(o); RDO.pinos = { obj: o, pts: pinos.pts, ii: pinos.ii };
  }
  if (clipOn) applyClip(true);
  marcarSel();
  /* A estaca aberta acompanha os dados novos: na linha do tempo, o painel
     dizia "Último 12/03" com a linha em 25/02. Sem a estaca nesta data, o
     painel some — e volta quando ela ganha serviço de novo. */
  if (RDO.aberta) { const e = RDO.porChave.get(RDO.aberta); if (e) preencherInfo(RDO.infos[e.ii]); else info.hidden = true; }
  invalidar(3);
}
function marcarSel() {
  if (RDO.selMesh) { GRP.rdo.remove(RDO.selMesh); RDO.selMesh.traverse(o => { if (o.geometry && o.geometry !== (RDO.mesh && RDO.mesh.geometry)) o.geometry.dispose(); }); RDO.selMesh = null; }
  const e = RDO.sel && RDO.porChave.get(RDO.sel);
  if (e && RDO.mesh) {
    const grp = new THREE.Group(), g = new THREE.BufferGeometry();
    g.setAttribute('position', RDO.mesh.geometry.attributes.position); g.setIndex(Array.from(RDO.mesh.geometry.index.array.subarray(e.i0, e.i1)));
    const m = new THREE.Mesh(g, MSEL); m.renderOrder = 6; m.userData.noAO = true; m.raycast = () => { };
    const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(e.borda), LSEL); l.renderOrder = 7;
    grp.add(m, l); RDO.selMesh = grp; GRP.rdo.add(grp);
  }
  invalidar();
}
/* A câmera de uma estaca do RDO olha do CANTEIRO para a pista: a PE corre à
   esquerda da PD e a PD à direita da PE. O "Ir para estaca" das ferramentas
   olha do lado de fora, e ali a câmera caía dentro das casas do entorno. */
function voarParaFaixa(e) {
  const A = e.A, s = (e.a + e.b) / 2, p = A.pos(s), d = A.dir(s), r = [d[1], -d[0]], [t0, t1] = faixaDaPista(A, s), tc = (t0 + t1) / 2;
  const lado = A.key === 'PE' ? 1 : -1;
  let z = A.z(s); if (!fin(z)) z = groundZ(p[0], p[1]);
  const alvo = V(p[0] + r[0] * tc, p[1] + r[1] * tc, z);
  const cam = V(p[0] + r[0] * (tc + lado * 16) - d[0] * 22, p[1] + r[1] * (tc + lado * 16) - d[1] * 22, z + 18);
  pressView(null); marker.clear(); flyTo(olhoLivre(cam, alvo), alvo); if (ABRE) ABRE.destino('a estaca');
}
function irPara(d) {   // {chave} de uma estaca com serviço, ou {eixo, m} de qualquer ponto do eixo
  const e = d.chave != null && RDO.porChave.get(String(d.chave));
  if (e) {
    if (!GRP.rdo.visible) { GRP.rdo.visible = true; $('L_rdo').checked = true; }
    voarParaFaixa(e); RDO.sel = String(d.chave); marcarSel(); showInfo(RDO.infos[e.ii]);
  } else if (d.eixo && ALN[d.eixo] && fin(+d.m)) {
    const A = ALN[d.eixo]; goStation(d.eixo, Math.max(A.m0, Math.min(A.m1, +d.m)), d.chave != null ? 'E' + String(d.chave).split(':').reverse().join(' ') : '');
    // estaca sem faixa: o painel não pode ficar mostrando a estaca de ANTES
    if (d.chave != null) showInfo(null);
  }
  invalidar();
}
/* As miniaturas da estaca aberta, que o app baixou (a Galeria dele, com o
   login dele). Chegam como imagem pronta (data:image/…); qualquer outra coisa
   vira quadro vazio. O toque devolve só o ÍNDICE: quem sabe qual foto é, e
   abre a foto inteira, é o app. */
const FOTO_OK = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/;
function mostrarMiniaturas(d) {
  const chave = String(d.chave || ''); if (!chave || chave !== RDO.sel) return;
  const fb = $('infoFotos'); fb.innerHTML = ''; fb.dataset.chave = chave;
  if (d.aviso) { const s = document.createElement('span'); s.className = 'aviso'; s.textContent = String(d.aviso); fb.appendChild(s); }
  (Array.isArray(d.itens) ? d.itens.slice(0, 8) : []).forEach((it, i) => {
    const b = document.createElement('button'); b.type = 'button'; const leg = String((it && it.legenda) || '');
    b.title = leg; b.setAttribute('aria-label', 'Ampliar a foto' + (leg ? ': ' + leg : ''));
    const src = String((it && it.src) || '');
    if (FOTO_OK.test(src)) { const img = document.createElement('img'); img.alt = ''; img.src = src; b.appendChild(img); } else b.classList.add('vazio');
    b.onclick = () => avisarApp({ tipo: 'foto', chave, i });
    fb.appendChild(b);
  });
  fb.hidden = !fb.children.length; invalidar();
}
// filtro de frente no app → o que o 3D precisa para mostrar aquela disciplina
let opacAntes = null;
function realce(camada) {
  if (camada === 'dre') { if (opacAntes == null) opacAntes = +$('opac').value / 100; setOpacity(.3); GRP.dre.visible = true; $('L_dre').checked = true; invalidarSombra(); }
  else if (opacAntes != null) { setOpacity(opacAntes); opacAntes = null; }
  invalidar();
}
window.addEventListener('message', e => {
  if (e.origin !== location.origin || !e.data || e.data.m3d !== 1) return;
  if (e.source !== (PAI || window)) return;   // só o app que abriu o visor (ou o próprio visor, aberto sozinho)
  const d = e.data;
  if (d.tipo === 'execucao') {
    RDO.dados = d; RDO.rot = d.rotulos && typeof d.rotulos === 'object' ? d.rotulos : {};
    $('sub').textContent = d.resumo ? String(d.resumo) : SUBT;
    for (const o of $('gPista').options) if (RDO.rot[o.value]) o.textContent = `${o.value} – ${RDO.rot[o.value]}`;
    // a data da linha do tempo (ou do dia de RDO), no alto do 3D
    const cb = d.carimbo && typeof d.carimbo === 'object' ? d.carimbo : null;
    $('carimbo').hidden = !cb; $('carimboT').textContent = cb ? String(cb.t || '') : ''; $('carimboS').textContent = cb ? String(cb.s || '') : '';
    // já, e não num setTimeout: o 'ir' que o app manda logo depois tem de achar as faixas NOVAS
    clearTimeout(RDO.timer); montarRDO();
    { const iso = /^\d{4}-\d{2}-\d{2}$/.test(d.data || '') ? d.data : null; if (iso !== RDO.data) { RDO.data = iso; if (!APRES.on) MODS.data(iso); } }
  } else if (d.tipo === 'miniaturas') mostrarMiniaturas(d);
  else if (d.tipo === 'ir') irPara(d);
  else if (d.tipo === 'soltar') { RDO.sel = null; RDO.aberta = null; marcarSel(); info.hidden = true; }   // o app fechou a estaca
  else if (d.tipo === 'realce') realce(d.camada || null);
  else if (d.tipo === 'apresentar') apresentar({ gravar: !!d.gravar });
  else if (d.tipo === 'parar-apresentacao') pararApresentacao(false);
  else if (d.tipo === 'tema') { if (d.tema === 'dark' || d.tema === 'light') document.documentElement.setAttribute('data-theme', d.tema); else document.documentElement.removeAttribute('data-theme'); mm.sig = ''; invalidar(); }
});
// o app troca o tema no MESMO aparelho: o localStorage avisa este documento também
window.addEventListener('storage', e => { if (e.key !== 'teotonio_tema_v1') return; const t = e.newValue; if (t === 'dark' || t === 'light') document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme'); mm.sig = ''; invalidar(); });
window.__rdo = { montar: montarRDO, ir: irPara, get n() { return RDO.infos.length; }, get sel() { return RDO.sel; }, get voando() { return !!tween; }, larg: (P, s) => faixaDaPista(ALN[P], s),
  get pinos() { return RDO.pinos ? RDO.pinos.ii.map(i => RDO.infos[i].chave) : []; }, get cacheFaixas() { return _geoFx.size; }, get aberta() { return RDO.aberta; },
  // diagnóstico: o tamanho (px) do pino de uma estaca na câmera atual, e as chamadas de desenho de um quadro sem refazer a sombra
  pinoPx: chave => { const P = RDO.pinos; if (!P) return null; const k = P.ii.findIndex(i => RDO.infos[i].chave === String(chave)); return k < 0 ? null : +pinPx(P.pts[k].distanceTo(camera.position)).toFixed(1); },
  quadro: () => { MATO.quadro(camera, tileVer); renderer.shadowMap.needsUpdate = false; renderNow(); const r = renderer.info.render; return { chamadas: r.calls, triangulos: r.triangles }; },
  // teste/diagnóstico: onde, na tela, cai o pino de foto de uma estaca (px do canvas)
  pino: chave => { const P = RDO.pinos; if (!P) return null; const k = P.ii.findIndex(i => RDO.infos[i].chave === String(chave)); if (k < 0) return null;
    camera.updateMatrixWorld(); const q = P.pts[k].clone().project(camera); const R = renderer.domElement.getBoundingClientRect();
    return [R.left + (q.x + 1) / 2 * R.width, R.top + (1 - q.y) / 2 * R.height]; },
  // teste/diagnóstico: onde, na tela, cai o meio da faixa de uma estaca (px do canvas)
  ponto: chave => { const e = RDO.porChave.get(String(chave)); if (!e) return null; const s = (e.a + e.b) / 2 + (e.b - e.a) * .2, [t0, t1] = faixaDaPista(e.A, s);
    const p = e.A.pos(s), d = e.A.dir(s), r = [d[1], -d[0]], t = (t0 + t1) / 2, x = p[0] + r[0] * t, y = p[1] + r[1] * t, h = sampleTop(x, y, TOP);
    camera.updateMatrixWorld(); const q = V(x, y, (h ? h.z : e.A.z(s)) + .06).project(camera); const R = renderer.domElement.getBoundingClientRect();
    return [R.left + (q.x + 1) / 2 * R.width, R.top + (1 - q.y) / 2 * R.height]; },
  // diagnóstico: as superfícies de cima ao longo da normal do eixo, em trechos ("asfalto -1,5..6,0")
  perfil: (P, s, t0 = -25, t1 = 25) => { const A = ALN[P], p = A.pos(s), d = A.dir(s), r = [d[1], -d[0]], out = []; let cur = null;
    for (let t = t0; t <= t1; t += .5) { const h = sampleTop(p[0] + r[0] * t, p[1] + r[1] * t, TOP); const k = h ? h.o.userData.stype || '?' : '-'; if (!cur || cur[0] !== k) out.push(cur = [k, t, t]); else cur[2] = t; }
    return out.map(([k, a, b]) => `${k} ${a}..${b}`).join(' | '); } };

// ---------- progressive tile loading (nearest to the camera target first)
const TILES = (M.tiles || []).map(t => ({ ...t, st: 'pend' })); let tileVer = 0;
/* A ABERTURA (js/modelo3d/abertura.js): a imagem do modelo fica na frente até a cena que a câmera mostra estar inteira. */
let quadrosFeitos = 0, texAndando = false;
THREE.DefaultLoadingManager.onStart = () => { texAndando = true; };
const medidoPronto = () => MODS.lista.every(e => { if (!e.def.abertura || e.falhas || e.def.caixa && Math.hypot(Math.max(e.def.caixa[0] - controls.target.x, 0, controls.target.x - e.def.caixa[2]), Math.max(e.def.caixa[1] + controls.target.z, 0, -controls.target.z - e.def.caixa[3])) > (e.def.raio || 250)) return true;
  const g = (e.postos || []).find(o => o.userData.api && o.userData.api.tudoPronto); if (e.st !== 'dentro') return false; if (!g) return true;
  if (!e.inteiro) { e.inteiro = 1; g.userData.api.tudoPronto.then(() => { e.inteiro = 2; }, () => { e.inteiro = 2; }); } return e.inteiro === 2; });
/* AS REGIÕES do levantamento (norte1, norte2) são pacotes à parte: a tudoPronto do módulo não fala delas, e a imagem da abertura
   dissolvia para uma avenida sem o norte. Quem a câmera enxerga é pedida já aqui, com a imagem na frente, e a imagem espera por ela.
   Região que não veio (sem sinal) conta como resolvida: fica o chão neutro, nunca uma casa inventada. */
const VISTA_INTEIRA = new Set(['geral', 'planta', 'aerea', 'pedestre', 'motorista', 'drenagem']), REG = new Map(), LONGE_REG = 900;
const camReg = new THREE.PerspectiveCamera();
function regioesVistas(pos, tgt, todas) {   // [quantas a câmera enxerga, quantas dessas já estão inteiras]
  let n = 0, ok = 0; camReg.fov = camera.fov; camReg.aspect = camera.aspect; camReg.near = 1; camReg.far = 6000; camReg.updateProjectionMatrix(); camReg.position.copy(pos); camReg.lookAt(tgt); camReg.updateMatrixWorld(true);
  const f = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camReg.projectionMatrix, camReg.matrixWorldInverse)), b = new THREE.Box3();
  for (const e of MODS.lista) for (const g of e.postos || []) { const api = g.userData.api; if (!api || !api.regioes || !api.trazer) continue;
    for (const r of api.regioes) { const c = r.caixa; b.min.set(c[0], -4, c[1]).add(g.position); b.max.set(c[2], 26, c[3]).add(g.position); if (!todas && (Math.hypot(Math.max(b.min.x - pos.x, 0, pos.x - b.max.x), Math.max(b.min.z - pos.z, 0, pos.z - b.max.z)) > LONGE_REG || !f.intersectsBox(b))) continue; n++;
      const k = g.uuid + r.nome; if (!REG.has(k)) { REG.set(k, 1); const fim = () => { REG.set(k, 2); invalidar(3); }; api.trazer(r.nome).then(fim, fim); }
      if (r.inteira || REG.get(k) === 2) ok++; } }
  return [n, ok];
}
const faltaRegiao = (pos = camera.position, tgt = controls.target, todas = false) => { const [n, ok] = regioesVistas(pos, tgt, todas); return n ? 1 - ok / n : 0; };
// a apresentação passa pela avenida toda: espera todas; a vista, só as que ela enxerga
const faltaAqui = () => tween ? faltaRegiao(tween.p1, tween.q1) : faltaRegiao(camera.position, controls.target, !!apresEspera);
ABRE = ABERTURA.criarAbertura({ $, N: TILES.length, invalidar, quadros: () => quadrosFeitos,
  trechos: () => TILES.filter(t => t.st === 'ok' || t.st === 'fail').length,
  resto: () => (window.__edifDone || window.__hqDone ? 0 : .1) + (medidoPronto() ? .5 * faltaAqui() : (faltaAqui(), .85)) + (texAndando ? .05 : 0),
  perto: () => { const f = [controls.target.x, -controls.target.z], alto = camera.position.distanceTo(controls.target) > 260; return !tween && medidoPronto() && !faltaAqui() && !faltaFundo() && (window.__allTiles && window.__edifDone !== false && window.__hqDone !== false || performance.now() > 16000) && TILES.every(t => t.st === 'ok' || t.st === 'fail' || !alto && tileDist(t, f) > 150) && (alto || !texAndando); },
  aoAbrir: () => { CORTINA = ABRE || CORTINA; ABRE = null; soltosEsperam(); if (apresEspera) { const a = apresEspera; apresEspera = null; apresentar({ ...a, ja: true }); } } });
let CORTINA = null;   // a mesma tela da abertura, guardada: quem toca numa vista antes de o levantamento dela chegar vê a imagem da vista, não o vazio
function cortinaDaVista(k, v) { if (ABRE || !CORTINA || !VISTA_INTEIRA.has(k) || document.hidden || !faltaRegiao(v.pos, v.tgt)) return; ABRE = CORTINA; ABRE.voltar(v.nome, k); }
/* AS CASAS DO CADASTRO (edif.json) são reserva. Onde a obra tem o levantamento da avenida inteira ("fundo" no modulos.json) elas nunca
   entram: chegavam antes dele e piscavam na abertura, para sair todas em seguida. Só se o levantamento não vier é que são baixadas. */
const LEVANTADA = MODS_DEF.some(d => d.fundo && d.abertura); let casasPedidas = !LEVANTADA;
const casasDaVez = () => { vestirMedido(); return LEVANTADA ? Promise.resolve() : loadEdif(); };
function casasSeFaltar() { if (casasPedidas || !window.__allTiles) return; const e = MODS.lista.find(e => e.def.fundo); if (e && e.falhas >= 2 && e.st === 'fora') { casasPedidas = true; loadEdif(); } }
/* Passou do limite e ainda falta trecho: árvore, carro, poste e placa de onde não há chão esperam por ele. */
function soltosEsperam() {
  if (window.__allTiles || !TILES.length) return; const L = ['ilus', 'pai', 'exi', 'ilu', 'siv', 'est'].filter(id => GRP[id] && GRP[id].visible); L.forEach(id => { GRP[id].visible = false; }); invalidarSombra();
  tilesDone.then(() => { L.forEach(id => { const c = $('L_' + id); GRP[id].visible = !c || c.checked; }); invalidarSombra(); invalidar(3); });
}
let apresEspera = null;
let abriuNoToque = false;   // o toque que tira a imagem da frente não abre a ficha do que nem se via atrás dela
renderer.domElement.addEventListener('pointerdown', () => { if (abriuNoToque) { abriuNoToque = false; APRES.engole = true; } });
renderer.domElement.addEventListener('pointerdown', () => { if (ABRE) { abriuNoToque = true; ABRE.abrir(false); } }, true);   // só chega aqui com a avenida inteira na cena (antes, a imagem segura o toque)
const prog = $('prog'), progT = $('progT'), progB = $('progB');
function updProg() {
  tileVer++; const N = TILES.length; if (!N) { prog.hidden = true; return; }
  const ok = TILES.filter(t => t.st === 'ok').length, fail = TILES.filter(t => t.st === 'fail').length, done = ok + fail; progB.style.width = (100 * done / N) + '%';
  if (done < N) { prog.hidden = false; prog.classList.remove('warn'); progT.textContent = `Carregando trechos ${Math.min(N, done + 1)}/${N}`; return; }
  if (fail) { prog.hidden = false; prog.classList.add('warn'); progT.textContent = `${ok} de ${N} trechos carregados · ${fail} com falha`; prog.title = 'Falharam: ' + TILES.filter(t => t.st === 'fail').map(t => t.id).join(', '); }
  else { progT.textContent = `${N}/${N} trechos carregados`; setTimeout(() => prog.hidden = true, 2500); }
}
function tileDist(t, f) { const b = t.bbox; if (!b) return 1e9; const dx = Math.max(b[0] - f[0], 0, f[0] - b[2]), dy = Math.max(b[1] - f[1], 0, f[1] - b[3]); return Math.hypot(dx, dy) + 1e-3 * Math.hypot((b[0] + b[2]) / 2 - f[0], (b[1] + b[3]) / 2 - f[1]); }
let firstDone = false;
/* o terreno de longe (luz.js, com as ruas, as casas e a mata de cidade.js) entra quando a borda do modelo está
   completa. Depois dele o piso liso não aparece mais. */
const ARREDOR = CID.lerArredor(BASE + 'arredor.bin', M);
let LONGE = null, FUNDO_REAL = false;
/* O levantamento cobre a avenida toda e o fundo dela (modulos.json, "fundo"): quando ele chega, o terreno suposto sai. */
function fundoReal(on) { FUNDO_REAL = on; const v = !on; if (LONGE && LONGE.chao) { LONGE.chao.visible = v; CIDADE.uCiLiga.value = on ? 0 : 1; } povoaFundo(on); invalidar(3); invalidarSombra(); }
/* E sobre ele entram o bairro e a mata que a foto aérea mostra (cidade.js, povoarFundo). Ficam dentro da camada do entorno
   medido: somem com ela em "Só o projeto". */
let FUNDO = null, fundoVez = 0, fundoResolvido = false;
// a imagem da abertura espera o bairro do fundo subir. Sem levantamento, ou se ele falhou, não há o que esperar
const faltaFundo = () => { const e = MODS.lista.find(e => e.def.fundo && e.def.abertura); return !!e && !e.falhas && !!LONGE && !fundoResolvido; };
async function povoaFundo(on) {
  const vez = ++fundoVez; if (FUNDO) { MODS_TIRA(FUNDO.grupo); FUNDO.dispor(); FUNDO = null; window.__acabamento?.bairro(false); $('ilusAviso').textContent = 'Arredores: ilustrativos'; } if (!on || !LONGE || !LONGE.unis) return;   // sem o terreno de longe ainda: porLonge chama de novo
  try {
    const eixo = AXES.flatMap(k => { const L = []; for (let m = ALN[k].m0; m <= ALN[k].m1; m += 20) { const q = ALN[k].pos(m); L.push([q[0], q[1]]); } return L; }), ar = CID.arredorDe(await ARREDOR, () => 0, () => false);
    // a foto que diz onde há casa e mata: só com as fotos do levantamento ligadas (?fotos=0 e o pacote sem a marca ficam na estimativa)
    const fu = CID.FOTO_USO[OBRA_ID]; let temFoto = false, uso = null; GRP.med.traverse(o => { if (o.isMesh && o.userData.material === 'orto' && o.material.map) temFoto = true; });
    if (fu && temFoto) uso = await new THREE.TextureLoader().loadAsync(BASE + fu.f).then(t => { t.colorSpace = THREE.SRGBColorSpace; t.userData.doVisor = true; return t; }, () => null);
    if (vez !== fundoVez) return void (uso && uso.dispose());
    const F = await CID.povoarFundo(THREE, { uso, grupo: GRP.med, eixo, obra: OBRA_ID, plano: LONGE.plano, unis: LONGE.unis, ar, modelo: MODELO, mata: LONGE.mata, alta: Q_ALTA, vive: () => vez === fundoVez });
    if (!F) return void (uso && uso.dispose()); if (vez !== fundoVez) return F.dispor(); FUNDO = F; window.__acabamento?.bairro(true); GRP.med.add(F.grupo); for (const m of [...F.grupo.children]) { addInst('med', m, new Array(m.count).fill(F.info), false); F.grupo.add(m); }
    podaTerreno(); for (const g of GRP.med.children) if (g.userData.api) g.userData.api.esconder(['FU-B']);   // as poucas caixas soltas que seguravam o lugar do bairro
    window.__fundo = { poda: window.__podaTerreno, casas: F.casas, copas: F.copas, malhas: F.grupo.children.length, foto: F.foto, mapa: F.mapa }; $('ilusAviso').textContent = F.foto ? 'Fundo: estimado pela foto aérea' : 'Fundo: estimado'; invalidar(3); invalidarSombra();
  } catch (e) { console.warn('Bairro do fundo não montado:', e && e.message); } finally { if (vez === fundoVez) { fundoResolvido = true; invalidar(2); } }
}
/* O terreno do modelo que o levantamento cobre era mandado à placa inteiro para ser descartado ponto a ponto (60 mil triângulos por
   quadro). Só no instante de desenhar ele usa a lista dos que ainda aparecem: toque, seção e cota continuam lendo a malha inteira. */
let podaDe = null, podaEm = 0;
function podaTerreno() {
  const t = MASCARA.mEnt.value, I = t.image, c = MASCARA.cEnt.value; if (t === podaDe) return; podaDe = t;
  const tem = (x, z) => { const u = Math.floor((x - c.x) / c.z * I.width), v = Math.floor((c.y - z) / c.w * I.height); return u > 0 && v > 0 && u < I.width - 1 && v < I.height - 1 && I.data[v * I.width + u] > 127; };
  let tirados = 0; for (const m of GRP.ter.children) { if (m.name !== 'terreno' || !m.isMesh || !m.geometry.index) continue; const g = m.geometry, X = g.index.array, P = g.attributes.position.array, S = []; m.updateMatrixWorld(); const e = m.matrixWorld.elements;
    for (let i = 0; i + 2 < X.length; i += 3) { const [a, b, d] = [X[i], X[i + 1], X[i + 2]].map(k => [P[k * 3] + e[12], P[k * 3 + 2] + e[14]]), n = Math.max(2, Math.min(40, Math.ceil(Math.max(Math.hypot(a[0] - b[0], a[1] - b[1]), Math.hypot(d[0] - b[0], d[1] - b[1]), Math.hypot(a[0] - d[0], a[1] - d[1])) / .8))); let cob = true;
      for (let j = 0; j <= n && cob; j++) for (let k = 0; k <= n - j; k++) { const s = j / n, q = k / n; if (!tem(a[0] + (b[0] - a[0]) * s + (d[0] - a[0]) * q, a[1] + (b[1] - a[1]) * s + (d[1] - a[1]) * q)) { cob = false; break; } } if (!cob) S.push(X[i], X[i + 1], X[i + 2]); }
    const inteiro = g.index, curto = S.length < X.length ? new THREE.BufferAttribute(new X.constructor(S), 1) : null; tirados += (X.length - S.length) / 3;
    const antes = () => { if (MASCARA.mEnt.value !== podaDe) { clearTimeout(podaEm); podaEm = setTimeout(() => { podaTerreno(); invalidar(2); }, 0); return; } if (curto) g.index = curto; }, volta = () => { g.index = inteiro; };
    m.onBeforeRender = antes; m.onAfterRender = volta; m.onBeforeShadow = antes; m.onAfterShadow = volta; }
  window.__podaTerreno = tirados;
}
const MODS_TIRA = g => { for (let i = pickables.length - 1; i >= 0; i--) if (pickables[i].parent === g) pickables.splice(i, 1); };
async function porLonge(saias, extra) {
  if (LONGE || !saias.length) return; LONGE = 'montando';
  try {
    const zl = (x, y) => { const h = sampleTop(x, y, TOP); if (h) return h.z; return extra ? gridZ(extra, x, y) : NaN; };
    const eixo = AXES.flatMap(k => { const L = []; for (let m = ALN[k].m0; m <= ALN[k].m1; m += 40) { const q = ALN[k].pos(m); L.push([q[0], q[1]]); } return L; }), dm = MODS_DEF.find(d => d.id === 'entorno'), mata = MATO.mata(renderer);
    LONGE = LUZ.criarLonge(THREE, { saias, z: zl, az: AZ, alta: Q_ALTA, CID, ar: await ARREDOR, medido: dm && dm.caixa, soChao: !!(dm && dm.fundo), eixo, mata });
    if (!LONGE) return; LONGE.mata = mata; 
    addTo('ent', LONGE.chao, null); LONGE.chao.userData.info = LONGE.info; pickables.push(LONGE.chao); LONGE.chao.userData.noAO = true; for (const m of LONGE.volumes) { m.userData.noAO = true; addInst('ent', m, new Array(m.count).fill(LONGE.info), false); } for (const k in LONGE.unis) CIDADE[k].value = LONGE.unis[k].value; CIDADE.uCiLiga.value = 1;   // a oclusão a quilômetros dava pontos pretos no horizonte da Alta
    MATO.plantar(LONGE.arvores.map(a => ({ ...a, info: LONGE.info })), 'ent', false);
    if (FUNDO_REAL) fundoReal(true);
    const piso = scene.getObjectByName('piso'); if (piso) piso.visible = false;
    scene.traverse(o => { if (o.userData.sideSkirt) o.visible = false; });
    invalidar(3); invalidarSombra();
  } catch (e) { fundoResolvido = true; console.warn('Terreno de longe não montado:', e && e.message); }
}
function firstTileDone() {
  if (firstDone) return; firstDone = true; window.__ready = true;
}
async function loadTiles() {
  updProg();
  for (;;) {
    const pend = TILES.filter(t => t.st === 'pend'); if (!pend.length) break;
    const f = focusHint && performance.now() - focusHint.t < 30000 ? focusHint.p : [controls.target.x, -controls.target.z];
    pend.sort((a, b) => tileDist(a, f) - tileDist(b, f)); const t = pend[0]; t.st = 'load'; updProg();
    try {
      const T = await lerArquivo(t.file); await buildTile(T, t); t.st = 'ok'; if (corteLigado) { FATIA.chave = ''; fundoFora = false; fatiaConfig(FATIA_VISTA(corteLigado)); } invalidar(3); invalidarSombra(); _geoFx.clear(); agendarRDO();
    } catch (e) {
      t.st = 'fail'; console.warn(`Trecho ${t.id} não carregado:`, e && e.message ? e.message : e);
      toast(`Não foi possível carregar o trecho ${t.id}${t.s ? ` (s ${fmt(t.s[0], 0)} a ${fmt(t.s[1], 0)} m)` : ''}. Os demais continuam carregando.`, 5000);
    }
    updProg(); firstTileDone(); if (dockMode === 'sec') drawSection(); await tick();
  }
  try { assentarTateis(); } catch (e) { console.warn('Piso tátil não reassentado:', e && e.message); }
  firstTileDone();
  mascaraDoModelo();
  { const sd = []; scene.traverse(o => { if (o.userData.sideSkirt) sd.push(o.geometry); }); await porLonge(sd); }
  window.__allTiles = true;
}

// compass
const needle = $('needle');
// ---------- post-processing (Alta)
let composer = null, gtao = null, acab = null;
if (Q_ALTA) {   // os passes só descem no modo Alta
  const [{ EffectComposer }, { RenderPass }, { GTAOPass }, { ShaderPass }] = await Promise.all([import('three/addons/postprocessing/EffectComposer.js'), import('three/addons/postprocessing/RenderPass.js'), import('three/addons/postprocessing/GTAOPass.js'), import('three/addons/postprocessing/ShaderPass.js')]);
  const pr = renderer.getPixelRatio(), w = stage.clientWidth, h = stage.clientHeight;
  const rt = new THREE.WebGLRenderTarget(w * pr, h * pr, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt); composer.setPixelRatio(pr); composer.setSize(w, h);
  composer.addPass(new RenderPass(scene, camera));
  try {
    gtao = new GTAOPass(scene, camera, w * pr, h * pr);
    gtao.overrideVisibility = function () { const cache = this._visibilityCache; this.scene.traverse(o => { cache.set(o, o.visible); if (o.isPoints || o.isLine || o.userData.noAO) o.visible = false; }); };
    gtao.updateGtaoMaterial({ radius: 1.6, distanceExponent: 1.4, thickness: 1.6, scale: 1.1, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
    gtao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, rings: 2, samples: 12 });
    gtao.blendIntensity = .9; composer.addPass(gtao);
  } catch (e) { console.warn('Oclusão de ambiente indisponível:', e && e.message); gtao = null; }
  acab = new ShaderPass(LUZ.ACABAMENTO); acab.material.toneMapped = false; composer.addPass(acab);   // curva de filme, nitidez e vinheta num passe só
}
const OCLU = LUZ.criarOclusao(THREE, renderer, scene);
function oclusao() {   // a varredura do cinema suja a sombra a cada quadro: aqui basta de vez em quando
  OCLU.forca(+$('opac').value < 100 || renderer.clippingPlanes.length ? 0 : Q_ALTA ? .55 : 1);   // raio X e corte olham por baixo do chão
  if (!oclSuja) return; const now = performance.now(); if (now - oclEm < 500) { invalidar(1); return; }
  oclSuja = false; const c = SOMBRA.centro || controls.target; OCLU.assar(c.x, c.z, Math.max(60, Math.min(SH * 1.15, 480))); oclEm = performance.now(); }
const renderNow = () => { oclusao(); if (composer) { const u = acab.uniforms; u.uEx.value = renderer.toneMappingExposure; u.uT.value.x = 1 / renderer.domElement.width; u.uT.value.y = 1 / renderer.domElement.height; composer.render(); } else renderer.render(scene, camera); };
// resize / loop
for (const ev of ['pointerdown', 'wheel']) renderer.domElement.addEventListener(ev, () => { vistaCam = null; }, { passive: true });   // mexeu na câmera: girar o aparelho não a tira do lugar
let _emPe = emPe();
window.addEventListener('resize', () => { if (emPe() !== _emPe) { _emPe = emPe(); if (vistaCam && !APRES.on) goView(vistaCam, true); } camera.aspect = stage.clientWidth / stage.clientHeight; camera.updateProjectionMatrix(); renderer.setSize(stage.clientWidth, stage.clientHeight); if (composer) composer.setSize(stage.clientWidth, stage.clientHeight); invalidar(); });
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
const _d = new THREE.Vector3();
/* ---------- DESENHA SÓ QUANDO ALGO MUDA
   A página do modelo pintava a cena 60 vezes por segundo mesmo parada. No
   celular do canteiro isso é bateria, calor e o 4G do app disputando a CPU.
   Agora o quadro só sai quando há motivo: a câmera andou (o OrbitControls
   avisa 'change' em toda mudança, inclusive as feitas por fora dele — o
   update() roda todo quadro e compara), um trecho ou textura chegou, um
   toque ou tecla mexeu em camada/medição/seção, ou durante a carga (um
   quadro a cada 250 ms, que cobre o que chega sem avisar). A água só ondula
   no modo Alta e com o córrego dentro do quadro. */
controls.addEventListener('change', () => invalidar());
THREE.DefaultLoadingManager.onProgress = () => invalidar();
THREE.DefaultLoadingManager.onLoad = () => { texAndando = false; invalidar(3); invalidarSombra(); };   // textura de folha (alphaTest) muda a sombra
for (const ev of ['pointerdown', 'pointerup', 'keydown', 'wheel', 'input', 'change', 'click'])
  document.addEventListener(ev, () => invalidar(), { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (!document.hidden) invalidar(3); });
const _fr = new THREE.Frustum(), _pv = new THREE.Matrix4(); let aguaVista = false, aguaChecada = 0;
function aguaNoQuadro(now) {
  if (!Q_ALTA || !AGUAS.length) return false;
  if (now - aguaChecada > 300) { aguaChecada = now; _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); _fr.setFromProjectionMatrix(_pv);
    aguaVista = AGUAS.some(m => isVis(m) && _fr.intersectsObject(m) && m.geometry.boundingSphere && m.geometry.boundingSphere.center.distanceTo(camera.position) < 700); }
  return aguaVista;
}
/* ---------- CINEMA: "Apresentar a obra" e o gravador do vídeo do modelo
   O módulo (cine.js) só é baixado quando alguém pede. Ao vivo, o relógio é o
   do laço de desenho; no gravador (?cine=1) o laço fica parado (__pause) e
   cada quadro é pedido por tempo: o mesmo roteiro dá o mesmo vídeo. */
const CTX_CINE = { THREE, camera, controls, GRP, ALN, V, scene, renderer, invalidar, invalidarSombra,
  superficie: (x, y) => { const h = sampleTop(x, y, visTops()); if (h) return h.z; const z = ngZ(x, y); return fin(z) ? z : NaN; },
  opacidade: v => setOpacity(v),
  nevoa: d => { nevoaBase = d == null ? NEVOA0 : d; nevoaPor(); },
  exposicao: v => { renderer.toneMappingExposure = v == null ? EXPO0 : v; },
  sol: (h, regen, mes) => setSun(regen, h, mes),
  sombra: cfg => sombraConfig(cfg),
  material: nome => MAT[nome] || null,
  fatia: cfg => fatiaConfig(cfg),
  nevoaCor: c => { const k = c == null ? null : new THREE.Color(c); CEU.tinta = k && [k.r, k.g, k.b]; setSun(false, CEU.h, CEU.mes); },
  agua: t => { if (Q_ALTA && SOLID.agua.normalMap) SOLID.agua.normalMap.offset.set((t * 1.2e-2) % 1, (t * .8e-2) % 1); } };   // a ondulação pelo tempo do roteiro
let cineMod = null;
async function cineCarregar() {
  if (!cineMod) { const { criarCine } = await import(new URL('./cine.js' + new URL(import.meta.url).search, import.meta.url).href); cineMod = criarCine(CTX_CINE); }
  return cineMod;
}
const APRES = { on: false, abrindo: false, t0: 0, dur: 0, planos: [], leg: -1, grav: null, antes: null, pausaEm: 0, engole: false };
/* A TELA FICA ACESA durante a apresentação e a gravação (Wake Lock): o
   celular apagava no meio do voo, e o relógio do roteiro seguia correndo —
   na volta a apresentação tinha pulado (ou acabado), e o vídeo saía com um
   trecho parado. Com a aba escondida o relógio PAUSA, e a gravação também. */
let _telaAcesa = null;
async function telaAcesa(on) {
  try {
    if (on) {
      if (_telaAcesa || !navigator.wakeLock || document.visibilityState !== 'visible') return;
      _telaAcesa = await navigator.wakeLock.request('screen');
      _telaAcesa.addEventListener('release', () => { _telaAcesa = null; });
    } else if (_telaAcesa) { const w = _telaAcesa; _telaAcesa = null; await w.release(); }
  } catch (e) { _telaAcesa = null; }
}
document.addEventListener('visibilitychange', () => {
  if (!APRES.on && !APRES.grav) return;
  const rec = APRES.grav && APRES.grav.rec;
  if (document.hidden) {
    if (APRES.on) APRES.pausaEm = performance.now();
    try { if (rec && rec.state === 'recording') rec.pause(); } catch (e) { }
  } else {
    if (APRES.pausaEm) { APRES.t0 += performance.now() - APRES.pausaEm; APRES.ult = 0; APRES.pausaEm = 0; }
    try { if (rec && rec.state === 'paused') rec.resume(); } catch (e) { }
    telaAcesa(true);   // o navegador solta a trava quando a aba some
  }
});
const cineUI = $('cineUI');
/* O SELO: enquanto o cronograma PREVISTO da escola está aberto, a palavra e a
   data saem escritas na imagem capturada e no vídeo. Sem isso, a foto da obra
   "pronta" circulava como se fosse da obra de verdade. O painel não vai na
   imagem (é HTML), então quem escreve é o visor. */
const SELO = { v: null, gravar: null };
function selar(s, gravar) { SELO.v = s || null; SELO.gravar = s ? gravar || null : null; const b = $('gravBtn'), n = 'Gravar vídeo ' + (SELO.gravar ? 'do previsto' : 'da apresentação'); if (b.textContent !== n) b.textContent = n; }
function desenharSelo(g, W, H) {
  const S = SELO.v; if (!S) return; const u = Math.min(W / 400, H / 480), x = 14 * u, h = (62 + 17 * S.linhas.length) * u, y = H - h;
  g.save(); g.textBaseline = 'alphabetic'; g.fillStyle = 'rgba(10,18,32,.84)'; g.fillRect(0, y, W, h); g.fillStyle = '#3f86e8'; g.fillRect(0, y, W, 4 * u);
  g.font = `700 ${22 * u}px "Space Grotesk", Arial, sans-serif`; const l = g.measureText(S.tag).width + 16 * u;
  g.fillStyle = '#2563b8'; g.fillRect(x, y + 15 * u, l, 31 * u); g.fillStyle = '#fff'; g.fillText(S.tag, x + 8 * u, y + 38 * u);
  g.font = `600 ${27 * u}px "JetBrains Mono", monospace`; g.fillText(S.data, x + l + 12 * u, y + 40 * u);
  g.font = `500 ${13 * u}px "Space Grotesk", Arial, sans-serif`; g.fillStyle = 'rgba(255,255,255,.9)'; S.linhas.forEach((t, i) => g.fillText(t, x, y + (64 + 17 * i) * u, W - 2 * x));
  g.restore();
}
function imagemSelada() {   // logo depois de renderNow(): o canvas do WebGL só vale nesse instante
  const src = renderer.domElement; if (!SELO.v) return src;
  const cv = document.createElement('canvas'); cv.width = src.width; cv.height = src.height; const g = cv.getContext('2d'); g.drawImage(src, 0, 0); desenharSelo(g, cv.width, cv.height); return cv;
}
/* O roteiro da apresentação sai do PRÓPRIO modelo (vistas e trechos do
   index.json): abertura do alto, cada trecho com o nome e as estacas, o
   motorista chegando ao cruzamento e, no fim, o que o RDO já lançou. Obra
   nova com modelo ganha a apresentação dela sem ninguém escrever roteiro. */
function roteiroApresentacao() {
  const P = [], pe = stage.clientHeight > stage.clientWidth;
  /* Trecho que olha para um módulo (a escola): a vista é a que o módulo declara. A do índice é de antes do
     entorno medido, e caía debaixo das árvores do pátio, de costas para os muros. */
  const vista = t => { const d = MODS_DEF.find(d => d.botao && d.caixa && (d.camadas || []).every(c => GRP[c.id] && GRP[c.id].visible) && t.tgt[0] > d.caixa[0] && t.tgt[0] < d.caixa[2] && t.tgt[1] > d.caixa[1] && t.tgt[1] < d.caixa[3]), B = d && d.botao;
    return B ? { pos: pe && B.posEmPe || B.pos, tgt: pe && B.alvoEmPe || B.alvo } : { pos: t.pos, tgt: t.tgt }; };
  const tr = TRECHOS.map(t => ({ nome: t.nome, desc: t.desc || '', ...vista(t) }));
  const vv = k => { if (!VIEWS[k]) return null; const c = camVista(k); return { pos: [c.pos.x, -c.pos.z, c.pos.y], tgt: [c.tgt.x, -c.tgt.z, c.tgt.y] }; };
  const geral = vv('geral') || vv(Object.keys(VIEWS)[0]);
  const lerp3 = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const recua = (t, k, sobe) => { const d = t.pos.map((v, i) => v - t.tgt[i]); return [t.pos[0] + d[0] * k, t.pos[1] + d[1] * k, t.pos[2] + d[2] * k + (sobe || 0)]; };
  const lateral = (t, k) => { const dx = t.tgt[0] - t.pos[0], dy = t.tgt[1] - t.pos[1], L = Math.hypot(dx, dy) || 1; return [dy / L * k, -dx / L * k, 0]; };
  const titulo = M.title || 'Modelo 3D', sub = M.subtitle || '';
  const temRdo = RDO.infos.length > 0, filme = LUZ.FILME_OBRA[OBRA_ID];
  if (filme && ALN.PD) {   // obra com filme próprio (luz.js); as outras seguem com o roteiro que sai do índice
    const Lt = TUBOS.reduce((q, u) => q + Math.hypot(u.a[0] - u.b[0], u.a[1] - u.b[1]), 0), vf = (LUZ.VISTAS[OBRA_ID] || {}).corte, vc = vf && vf.fatia && vv('corte');
    const planos = filme({ pe: emPe(), titulo, sub, expo: EXPO0, tubos: TUBOS.length ? `${TUBOS.length} tubos no modelo · ${fmt(Lt, 0)} m` : '',
      corte: vc && { ...vc, fatia: { eixo: 'PD', ...vf.fatia }, est: estStr(vf.fatia.m) }, camadasFim: temRdo ? { rdo: true } : {},
      fecho: temRdo ? { t: 'O que o RDO já lançou', s: String((RDO.dados && RDO.dados.resumo) || ''), k: titulo } : { t: titulo, s: sub, k: 'A avenida inteira' } });
    for (const p of planos) { p.fov = p.fov ?? (emPe() ? 56 : 45); p.hora = p.hora ?? 16.5; p.mes = p.mes ?? LUZ.OLHAR.mes; }
    return { planos };
  }
  if (!tr.length) {   // modelo sem trechos: as vistas, uma depois da outra
    const ks = Object.keys(VIEWS).filter(k => k !== 'planta');
    ks.forEach((k, i) => { const v = vv(k); P.push({ id: k, dur: 6, cam: { pos: [recua({ pos: v.pos, tgt: v.tgt }, .15, 4), v.pos], alvo: [v.tgt, v.tgt] }, ease: [.45, .45], legenda: { t: i ? VIEWS[k].nome : titulo, s: i ? '' : sub }, corte: i > 0 }); });
    return { planos: P };
  }
  const FOV = emPe() ? 56 : 45, longe = emPe() ? .02 : .08, HORA = 16, k9 = i => `Trecho ${i + 1} de ${tr.length}`;
  const passa = (t, i) => {   // cada trecho: um arco lento em volta do assunto, sempre para o mesmo lado
    const a = recua(t, longe + .10, 3), l = lateral(t, dist(t.pos, t.tgt) * .20); return [a.map((v, j) => v - l[j]), recua(t, longe, 1), recua(t, longe - .08, 0).map((v, j) => v + l[j])];
  };
  // abertura: do alto, descendo até o primeiro trecho
  const t0 = tr[0], ini = passa(t0, 0)[0];
  if (geral) P.push({ id: 'abertura', dur: 8.5, cam: { pos: [recua(geral, .12, 14), geral.pos, lerp3(geral.pos, ini, .6).map((v, i) => i === 2 ? v + 26 : v), ini], alvo: [geral.tgt, lerp3(geral.tgt, t0.tgt, .25), lerp3(geral.tgt, t0.tgt, .8), t0.tgt] }, ease: [.12, .45], legenda: { t: titulo, s: sub, k: 'Modelo 3D da obra' } });
  // o motorista entra antes do cruzamento principal (o trecho com "cruzamento" no nome, ou o do meio)
  let kMot = tr.findIndex(t => /cruzamento/i.test(t.nome)); if (kMot < 0) kMot = Math.floor(tr.length * .6);
  tr.forEach((t, i) => {
    const pts = passa(t, i), leg = { t: t.nome, s: t.desc, k: k9(i) };
    if (i === kMot && ALN.PD) {
      const A = ALN.PD, m = A.proj([t.tgt[0], t.tgt[1]])[0];
      P.push({ id: 'motorista', dur: 9, corte: true, camadas: { est: false }, cam: { eixo: 'PD', m: [Math.max(A.m0 + 5, m - 150), Math.max(A.m0 + 20, m - 15)], lado: 1.8, alt: 1.5, olhar: 30, altAlvo: 1.5 }, ease: [.12, .3], legenda: { t: 'Na pista', s: 'PD chegando ao ' + t.nome.replace(/^Cruzamento\s*/i, 'cruzamento '), k: 'Como quem dirige' } });
      P.push({ id: 'trecho-' + i, dur: 5.5, corte: true, cam: { pos: pts, alvo: [t.tgt, t.tgt] }, ease: [.15, .3], legenda: leg });
      // por baixo: a rede de drenagem e as camadas do pavimento, no mesmo lugar
      const vd = VIEWS.drenagem && camVista('drenagem'), cm = v => [v.x, -v.z, v.y];
      if (TUBOS.length && vd) { const p = { pos: cm(vd.pos), tgt: cm(vd.tgt) }, Lt = TUBOS.reduce((q, u) => q + Math.hypot(u.a[0] - u.b[0], u.a[1] - u.b[1]), 0);
        P.push({ id: 'drenagem', dur: 6, corte: true, opac: .44, camadas: { est: false, ilus: false, pai: false, ilu: false, siv: false }, cam: { pos: [recua(p, .25, 4), recua(p, -.12, 0)], alvo: [p.tgt, p.tgt] }, ease: [.1, .3], legenda: { t: 'A rede de drenagem', s: `${TUBOS.length} tubos no modelo · ${fmt(Lt, 0)} m`, k: 'Por baixo da pista' } }); }
      const vf = (LUZ.VISTAS[OBRA_ID] || {}).corte, vc = vf && vf.fatia && camVista('corte');
      if (vc) { const p = { pos: cm(vc.pos), tgt: cm(vc.tgt) };
        P.push({ id: 'camadas', dur: 5.5, corte: true, camadas: { est: false, ilus: false }, fatia: { eixo: 'PD', ...vf.fatia }, cam: { pos: [recua(p, .9, 1.5), recua(p, .05, 0)], alvo: [p.tgt, p.tgt] }, ease: [.1, .5], legenda: { t: 'As camadas do pavimento', s: 'corte na PD ' + estStr(vf.fatia.m), k: 'Por baixo da pista' } }); }
    } else {
      if (i > 0) {   // voo até o trecho: sobe um pouco no meio, para não atravessar telhado
        const prev = P[P.length - 1], cortou = !!prev.fatia, de = prev.cam.pos[prev.cam.pos.length - 1], alvoDe = prev.cam.alvo[prev.cam.alvo.length - 1];
        if (!cortou) { const meio = lerp3(de, pts[0], .5); meio[2] += Math.min(45, dist(de, pts[0]) * .16);
          P.push({ id: 'voo-' + i, dur: Math.max(2.2, Math.min(3.8, dist(de, pts[0]) / 60)), cam: { pos: [de, meio, pts[0]], alvo: [alvoDe, t.tgt] }, ease: [.4, .4] }); }
        P.push({ id: 'trecho-' + i, dur: 5, corte: cortou, cam: { pos: pts, alvo: [t.tgt, t.tgt] }, ease: [cortou ? .15 : .35, .35], legenda: leg });
      } else P.push({ id: 'trecho-' + i, dur: 5, cam: { pos: pts, alvo: [t.tgt, t.tgt] }, ease: [.35, .35], legenda: leg });
    }
  });
  // fecho: a luz do fim da tarde, a avenida inteira e, se o app mandou, o que o RDO já lançou
  if (geral) {
    const temRDO = RDO.infos.length > 0, cf = camVista((LUZ.VISTAS[OBRA_ID] || {}).fecho ? 'fecho' : 'geral'), fe = { pos: [cf.pos.x, -cf.pos.z, cf.pos.y], tgt: [cf.tgt.x, -cf.tgt.z, cf.tgt.y] }, g1 = recua(fe, -.45, -14);
    P.push({ id: 'fecho', dur: 9, corte: true, hora: 17.25, mes: 2, exposicao: EXPO0 * 1.25, cam: { pos: [g1, lerp3(g1, fe.pos, .5), recua(fe, .10, 12)], alvo: [lerp3(fe.tgt, fe.pos, .2).map((v, i) => i === 2 ? fe.tgt[2] : v), fe.tgt] }, ease: [.08, .55],
      camadas: temRDO ? { rdo: true } : {}, legenda: temRDO ? { t: 'O que o RDO já lançou', s: String((RDO.dados && RDO.dados.resumo) || ''), k: titulo, fim: true } : { t: titulo, s: sub, k: 'A avenida inteira', fim: true } });
  }
  for (const p of P) { p.fov = p.fov ?? FOV; p.hora = p.hora ?? HORA; }
  return { planos: P };
}
function legendaAparece(L) {   // entra subindo; sai esmaecendo (no voo entre trechos a tela fica limpa)
  const t = $('cineT'), s = $('cineS'), box = $('cineLeg');
  clearTimeout(legendaAparece._h);
  if (!L) { if (!box.hidden) { box.classList.remove('on'); box.classList.add('sai'); legendaAparece._h = setTimeout(() => { box.hidden = true; box.classList.remove('sai'); }, 450); } return; }
  box.classList.remove('on', 'sai'); void box.offsetWidth;   // reinicia a entrada
  t.textContent = String(L.t || ''); s.textContent = String(L.s || ''); s.hidden = !L.s;
  $('cineK').textContent = String(L.k || ''); $('cineK').hidden = !L.k; box.classList.toggle('fim', !!L.fim);
  box.hidden = false; box.classList.add('on');
}
window.__roteiro = roteiroApresentacao;   // para conferir os planos quadro a quadro
async function apresentar({ gravar = false, ja = false } = {}) {
  // tocada antes de a avenida chegar, ela espera: o voo passaria por cima do vazio
  if (ABRE) { if (!window.__allTiles || !medidoPronto() || faltaRegiao(camera.position, controls.target, true)) { apresEspera = { gravar }; $('loadingSub').textContent = 'Preparando a apresentação'; return; } ABRE.abrir(false); }
  // dois toques seguidos em "Gravar" abriam duas apresentações (o módulo vem por import, e o "on" só valia depois)
  if (APRES.on || APRES.abrindo) return;
  APRES.abrindo = true;
  let c; try { c = await cineCarregar(); } catch (e) { APRES.abrindo = false; toast('Não foi possível abrir a apresentação: ' + (e && e.message || e)); return; }
  // a escola e o entorno do caminho entram já (o voo passa por cima deles), e o previsto não entra no filme
  let roteiro; try { roteiro = roteiroApresentacao(); } catch (e) { APRES.abrindo = false; toast('Não foi possível montar a apresentação: ' + (e && e.message || e)); return; }
  MODS.fecharBotoes();
  { const pts = roteiro.planos.flatMap(p => [...(p.cam.pos || []), ...(p.cam.alvo || [])]), h = setTimeout(() => toast('Preparando a apresentação…', 6000), 400); await MODS.preparar(pts, 6000);
    // aberta antes da hora (toque, sinal ruim), a avenida ainda pode estar sem o norte: o voo espera por ele, com prazo
    for (const ate = performance.now() + (ja ? 4000 : 15000); performance.now() < ate && (!medidoPronto() || faltaRegiao(camera.position, controls.target, true));) await new Promise(q => setTimeout(q, 150)); clearTimeout(h); }
  /* A gravação começa ANTES do modo cinema: no cinema o #toast some, e o
     "este navegador não grava vídeo" não aparecia — a apresentação seguia
     muda, e quem pediu o vídeo ficava sem ele e sem saber. */
  if (gravar && !gravacaoIniciar()) { APRES.abrindo = false; MODS.soltar(); return; }
  let R;
  try { R = c.carregar(roteiro); }
  catch (e) { if (APRES.grav) gravacaoFim(false); APRES.abrindo = false; MODS.soltar(); toast('Não foi possível montar a apresentação: ' + (e && e.message || e)); return; }
  stopDrive(); tween = null; info.hidden = true; if (goView.antes) sairDaVista(); if (corteLigado) pressView(null);   // a transparência da Drenagem é da vista, não uma escolha: não volta no fim
  /* O que é ferramenta de quem usa — a seção cortada e o plano laranja, o
     anel do "Ir para estaca", as medidas, a transparência escolhida — não
     entra no filme, e volta como estava no fim (soltar() devolvia a
     superfície a 100%). */
  APRES.antes = { pos: camera.position.clone(), alvo: controls.target.clone(), hora: +$('sunH').value,
                  opac: +$('opac').value / 100, plano: planeMesh.visible, clip: clipOn, anel: marker.visible, med: mGroup.visible };
  planeMesh.visible = false; marker.visible = false; mGroup.visible = false; if (clipOn) applyClip(false);
  MODS.fecharBotoes(); if (RDO.data) MODS.data(null);   // o filme mostra a obra pronta, e não a escola na data da linha do RDO
  pressView(null);
  APRES.on = true; APRES.abrindo = false; APRES.t0 = performance.now(); APRES.ult = 0; APRES.pausaEm = 0; APRES.dur = R.dur; APRES.planos = c.planos; APRES.leg = -1;
  controls.enabled = false; document.documentElement.classList.add('cine-on'); cineUI.hidden = false;
  $('cineGrav').hidden = !APRES.grav;
  telaAcesa(true);
  avisarApp({ tipo: 'apresentacao', on: true });
  invalidar(3);
}
function pararApresentacao(fim) {
  if (!APRES.on) return;
  APRES.on = false; MODS.soltar(); if (RDO.data) MODS.data(RDO.data); cineMod.soltar(); controls.enabled = true; controls.update();
  const a = APRES.antes;
  if (a) {
    setOpacity(a.opac); planeMesh.visible = a.plano; marker.visible = a.anel; mGroup.visible = a.med;
    if (a.clip) { applyClip(true); if (dockMode === 'sec') drawSection(); }
  }
  setSun(true);   // o fecho é no pôr do sol: a hora de quem usa volta
  document.documentElement.classList.remove('cine-on'); cineUI.hidden = true; legendaAparece(null);
  if (APRES.grav) gravacaoFim(!!fim);
  telaAcesa(false); conferirVista();   // parou no meio do voo: nenhum botão marcado, a não ser que a câmera esteja mesmo numa vista
  avisarApp({ tipo: 'apresentacao', on: false });
  invalidar(3); invalidarSombra();
}
function apresPasso(now) {
  // engasgo (a face do corte é montada na hora) não come o plano: o relógio espera por ele
  if (APRES.ult > APRES.t0 && now - APRES.ult > 1500) APRES.t0 += now - APRES.ult - 100; APRES.ult = now;
  const t = (now - APRES.t0) / 1000 * (window.__apresVel || 1);   // __apresVel: os testes andam devagar, o relógio do WebGL por software não acompanha
  if (t >= APRES.dur) { cineMod.quadro(APRES.dur - 1e-3); pararApresentacao(true); return; }
  const e = cineMod.quadro(t);
  if (e && e.i !== APRES.leg) { APRES.leg = e.i; legendaAparece(APRES.planos[e.i].legenda); }
  $('cineBarra').style.width = (100 * t / APRES.dur).toFixed(2) + '%';
  // corte entre planos: um mergulho rápido no preto, em vez do salto seco de câmera
  let veu = 0; for (const p of APRES.planos) if (p.corte) { const d = Math.abs(t - p.t0); if (d < .35) veu = Math.max(veu, 1 - d / .35); }
  $('cineVeu').style.opacity = veu.toFixed(3);
}
/* GRAVAR: o vídeo sai do próprio aparelho (MediaRecorder), com a legenda
   desenhada no quadro — o WebGL e o texto num canvas só. MP4 onde o navegador
   grava MP4 (Safari, Chrome recente); senão WebM. */
function gravacaoIniciar(assunto = 'apresentacao', aviso = 'Gravação interrompida: o vídeo só sai da apresentação inteira.') {
  if (APRES.grav) return false;
  const tipos = ['video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const tipo = window.MediaRecorder ? tipos.find(t => MediaRecorder.isTypeSupported(t)) : null;
  if (!tipo) { toast('Este navegador não grava vídeo. Use “Apresentar a obra” para ver o voo, ou grave num computador com Chrome ou Edge.', 7000); return false; }
  const src = renderer.domElement, k = Math.min(1, 1920 / src.width, 1080 / src.height);
  const cv = document.createElement('canvas'); cv.width = Math.round(src.width * k / 2) * 2; cv.height = Math.round(src.height * k / 2) * 2;
  const g = cv.getContext('2d'), partes = [];
  let rec; try { rec = new MediaRecorder(cv.captureStream(30), { mimeType: tipo, videoBitsPerSecond: 10e6 }); } catch (e) { toast('Não foi possível gravar aqui: ' + (e && e.message || e), 6000); return false; }
  rec.ondataavailable = ev => { if (ev.data && ev.data.size) partes.push(ev.data); };
  const G = APRES.grav = { rec, cv, g, partes, tipo, aviso, salvar: false };
  /* O vídeo pronto vira um LINK para tocar: o download tem de nascer de um toque
     (o fim da apresentação não é um, e o navegador pode barrar o arquivo).
     O `onstop` chega depois (é assíncrono): ele lê a gravação DELE (G), não a
     que estiver em APRES.grav — uma nova pode já ter começado. */
  rec.onstop = () => { if (APRES.grav === G) APRES.grav = null; if (!G.salvar) return;
    // sem um quadro gravado (aba escondida, aparelho que não desenhou), avisa em vez de sumir calado
    if (!partes.length || !partes.some(b => b.size > 0)) { toast('Nada foi gravado: o 3D não chegou a desenhar durante a gravação. Tente de novo com a tela à vista.', 6000); return; }
    const ext = /mp4/.test(tipo) ? 'mp4' : 'webm';
    const nome = assunto + '-' + (M.title || 'modelo').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40) + '.' + ext;
    const a = $('gravLink'), velho = a.href; a.href = URL.createObjectURL(new Blob(partes, { type: tipo.split(';')[0] })); a.download = nome; if (velho && velho.startsWith('blob:')) URL.revokeObjectURL(velho);
    $('gravMB').textContent = (partes.reduce((s, b) => s + b.size, 0) / 1048576).toFixed(1).replace('.', ',') + ' MB · ' + ext.toUpperCase(); $('gravPronto').hidden = false; };
  rec.start(1000); telaAcesa(true); invalidar(2);
  return true;
}
function gravacaoQuadro() {
  const G = APRES.grav; if (!G) return; const { cv, g } = G, W = cv.width, H = cv.height;
  g.drawImage(renderer.domElement, 0, 0, W, H);
  const v = +$('cineVeu').style.opacity || 0; if (v > 0) { g.fillStyle = `rgba(0,0,0,${v})`; g.fillRect(0, 0, W, H); }
  desenharSelo(g, W, H);
  const L = APRES.on && APRES.leg >= 0 && APRES.planos[APRES.leg] && APRES.planos[APRES.leg].legenda;
  if (L) {
    // em pé o quadro é estreito: a legenda quebra em linhas em vez de sair pela direita
    const u = Math.min(H / 1080, W / 620), x = 48 * u, larg = W - 2 * x; g.save();
    { const gr = g.createLinearGradient(0, H * .55, 0, H); gr.addColorStop(0, 'rgba(8,10,12,0)'); gr.addColorStop(1, 'rgba(8,10,12,.62)'); g.fillStyle = gr; g.fillRect(0, H * .55, W, H * .45); }
    const linhas = (txt, fonte) => { g.font = fonte; const out = []; let l = ''; for (const w of String(txt).split(/\s+/)) { const n = l ? l + ' ' + w : w; if (l && g.measureText(n).width > larg) { out.push(l); l = w; } else l = n; } if (l) out.push(l); return out; };
    const F1 = `700 ${Math.round(44 * u)}px "Space Grotesk", sans-serif`, F2 = `500 ${Math.round(23 * u)}px "JetBrains Mono", monospace`, F0 = `600 ${Math.round(21 * u)}px "Space Grotesk", sans-serif`;
    const l1 = linhas(L.t || '', F1), l2 = L.s ? linhas(L.s, F2) : []; let y = H - 74 * u - l2.length * 31 * u - (l1.length - 1) * 50 * u;
    g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = 14 * u;
    if (L.k) { g.font = F0; g.fillStyle = '#ffb27a'; g.fillText(String(L.k), x, y - 52 * u); } else { g.fillStyle = '#f0893c'; g.fillRect(x, y - 62 * u, 46 * u, 4 * u); }
    g.fillStyle = '#fff'; g.font = F1; for (const l of l1) { g.fillText(l, x, y); y += 50 * u; } y -= 14 * u;
    g.fillStyle = 'rgba(255,255,255,.9)'; g.font = F2; for (const l of l2) { g.fillText(l, x, y); y += 31 * u; }
    g.restore();
  }
}
function gravacaoFim(salvar) { const G = APRES.grav; if (!G) return; G.salvar = salvar; APRES.grav = null; try { G.rec.stop(); } catch (e) { } $('cineGrav').hidden = true; if (!APRES.on) telaAcesa(false); if (!salvar) toast(G.aviso, 4000); }
// fechou o aviso do vídeo pronto: o arquivo (dezenas de MB na memória) é solto
$('gravX').onclick = () => { $('gravPronto').hidden = true; const a = $('gravLink'); if (a.href && a.href.startsWith('blob:')) { URL.revokeObjectURL(a.href); a.removeAttribute('href'); } };
$('apresBtn').onclick = () => apresentar();
$('gravBtn').onclick = () => SELO.gravar ? SELO.gravar() : apresentar({ gravar: true });   // com o previsto aberto, o vídeo é o dele
$('cineSair').onclick = () => pararApresentacao(false);
// qualquer toque no 3D devolve a câmera a quem tocou
for (const ev of ['pointerdown', 'wheel']) renderer.domElement.addEventListener(ev, () => { if (APRES.on) { if (ev === 'pointerdown') APRES.engole = true; pararApresentacao(false); } }, { passive: true });
document.addEventListener('keydown', e => { if (APRES.on && e.key === 'Escape') pararApresentacao(false); });
// o gravador do vídeo do modelo (ferramentas/video-modelo3d): sem painel nenhum, um quadro por pedido
if (PARAMS.get('cine') === '1') {
  document.documentElement.classList.add('cine-rec');
  window.__cineAbrir = async () => {
    const c = await cineCarregar();
    window.__cine = { carregar: r => c.carregar(r), quadro: (t, o) => c.quadro(t, o), projetar: p => c.projetar(p), soltar: () => c.soltar(), get dur() { return c.dur; },
      foto: (tipo = 'image/jpeg', q = .95) => { prepararQuadro(performance.now()); renderNow(); return renderer.domElement.toDataURL(tipo, q); } };
    return true;
  };
}
/* Miudeza: de longe, com a pista opaca, o tubo enterrado e a pessoa de 4 px não aparecem, mas custavam 90 mil
   triângulos por quadro. Vão para a faixa 1 das `layers`, que a câmera só enxerga de perto (o toque e a busca, sempre). */
/* As barras do guarda-corpo (2 cm a cada 11) são mais finas que o ponto do mapa de sombra (5 cm): viravam riscos paralelos na ciclovia e na
   pista. No sol de verdade a sombra delas também se desfaz em poucos metros. Poste e corrimão continuam fazendo sombra. */
let miudo = [], miudoVer = -1, miudoOn = null, barrasVer = -1;
function miudeza() {
  if (miudoVer !== tileVer) { miudoVer = tileVer; miudo = []; for (const id of ['dre', 'ilus']) GRP[id]?.traverse(o => { if (o.isMesh && (/^dre:mob_tubo/.test(o.name) || o.material.name === 'roupa')) { o.layers.set(1); miudo.push(o); } }); }
  if (miudoVer !== barrasVer) { barrasVer = miudoVer; for (const id of ['urb', 'siv']) GRP[id]?.traverse(o => { if (o.isMesh && o.material.name === 'mob_barras') o.castShadow = false; }); }
  const on = camera.position.y < 130 || camera.position.distanceTo(controls.target) < 380 || +$('opac').value < 100 || !!corteLigado || !!renderer.clippingPlanes.length;
  if (on !== miudoOn) { miudoOn = on; camera.layers[on ? 'enable' : 'disable'](1); if (on) invalidarSombra(); }
}
/* A CÂMERA NÃO ENTRA NO CHÃO: a menos de 60 cm dele, ela sobe. Se quem desceu foi o arrasto (o alvo também está enterrado), os dois sobem
   juntos e a direção do olhar fica. No corte e na seção, olhar de baixo é o que se quer. */
const PISO_CAM = .6, pisoCamEm = { x: NaN, z: NaN, y: -Infinity, t: 0 }, pisoCamRay = new THREE.Raycaster();
function chaoSob(x, z, now) {
  const h = sampleTop(x, -z, visTops()); if (h && h.o.userData.stype !== 'terreno') return h.z;
  const g = groundZ(x, -z); if (camera.position.y - g > 14) return g;
  // fora da obra o chão é o medido: um raio por vez, só com a câmera baixa e depois que ela andou
  if (Math.hypot(x - pisoCamEm.x, z - pisoCamEm.z) > .4 && now - pisoCamEm.t > 200) { pisoCamEm.x = x; pisoCamEm.z = z; pisoCamEm.t = now; const L = []; if (GRP.med && GRP.med.visible) GRP.med.traverseVisible(o => { if (o.isMesh && o.userData.chao) L.push(o); });
    pisoCamRay.set(new THREE.Vector3(x, camera.position.y + 12, z), new THREE.Vector3(0, -1, 0)); pisoCamRay.far = 40; pisoCamEm.y = -Infinity; for (const o of L) { const q = []; THREE.Mesh.prototype.raycast.call(o, pisoCamRay, q); for (const k of q) if (k.point.y > pisoCamEm.y && k.point.y < g + 9) pisoCamEm.y = k.point.y; } }
  return Math.max(Number.isFinite(g) ? g : -Infinity, pisoCamEm.y);
}
function pisoDaCamera(now) {
  if (corteLigado || clipOn || renderer.clippingPlanes.length) return; const p = camera.position, alto = chaoSob(p.x, p.z, now) + PISO_CAM; if (!(p.y < alto)) return;
  const sobe = alto - p.y, t = controls.target, ta = groundZ(t.x, -t.z); p.y = alto; if (t.y < ta) t.y = Math.min(ta, t.y + sobe); camera.lookAt(t); invalidar();
}
// tudo o que o laço faz antes de desenhar um quadro (o gravador chama o mesmo)
function prepararQuadro(now) {
  miudeza(); if (raioX) chaoDaRede(true);
  sky.position.copy(camera.position); updSun(); POSTES.altura(renderer.domElement.height); POSTES.assentar(tileVer);
  if (GENTE && GRP.ilus.visible) GENTE.dividir(camera);
  camera.getWorldDirection(_d); const bearing = Math.atan2(_d.x, -_d.z); needle.setAttribute('transform', `rotate(${-bearing * 180 / Math.PI})`);
  mmMaybe(now); olhoRever(now); MATO.quadro(camera, tileVer);
}
const MOVIM = VIDA.criarMovimento({ gente: GENTE, botao: $('movBtn'), camera, sol: sunDir, ligada: () => GRP.ilus.visible && !carregando, invalidar, sombra: invalidarSombra });
renderer.setAnimationLoop(() => {
  if (window.__pause || document.hidden) return;   // test harness: no frames while loading · aba escondida: nada
  const now = performance.now();
  if (APRES.on) apresPasso(now);   // a apresentação manda na câmera: nada de órbita, roda ou voo por cima dela
  else {
    if (drive.on) driveStep(now);
    navStep(now);
    if (tween) { const k = Math.min(1, (now - tween.t0) / 1100), e = ease(k); camera.position.lerpVectors(tween.p0, tween.p1, e); controls.target.lerpVectors(tween.q0, tween.q1, e); if (k >= 1) tween = null; invalidar(); }
    controls.update(); if (!tween) pisoDaCamera(now);
  }
  if (aguaNoQuadro(now) && now - ultimoQuadro > 33) { SOLID.agua.normalMap.offset.set((now * 1.2e-5) % 1, (now * 0.8e-5) % 1); invalidar(1); }
  if (carregando && now - ultimoQuadro > 250) invalidar(1);
  if (!tween) MODS.vigia(now);   /* no voo não: só de passar por cima da escola ela descia inteira */
  if (now - furouEm > 600) { furouEm = now; furaEntorno(); casasSeFaltar(); }
  if (ABRE && !ABRE.quase) return;   // com a imagem da abertura na frente, desenhar só atrasava a chegada dos trechos
  MOVIM.vigia(now, APRES.on);
  if (sujo <= 0) { quadroAnterior = false; return; }
  sujo--; ultimoQuadro = now;
  prepararQuadro(now);
  if (!tween && MODS.passo(now)) invalidar(1);   // no meio do voo não: a câmera que só passa por um telhado baixava a imagem grande dele
  renderNow(); quadrosFeitos++;
  if (APRES.grav) gravacaoQuadro();
  // o aviso de "pesada" mede quadros SEGUIDOS (câmera andando), não o intervalo entre dois toques
  if (Q_ALTA && window.__hqDone && FT.n < 90) { if (quadroAnterior && FT.last) { FT.t.push(now - FT.last); FT.n++; } FT.last = now;
    if (FT.n === 90) { const a = FT.t.slice(10).sort((x, y) => x - y); const med = a[a.length >> 1]; if (med > 70) toast('A imagem está pesada neste computador. Se ficar lenta, use “Qualidade: Leve” em Ferramentas › Tela.', 8000); } }
  quadroAnterior = true;
});
const FT = { t: [], n: 0, last: 0 };
setSun(true);
// a Alta abria na aérea, sobre os blocos do bairro inventado; com o entorno medido, a geral é a melhor primeira vista dos dois modos (e a imagem da abertura é uma só)
const firstView = VIEWS.geral ? 'geral' : Object.keys(VIEWS)[0];
{ // o toque dado enquanto o visor ainda baixava: é por aquela vista que ele abre
  const quer = ABRE && ABRE.pedida, mod = /^mod:(.+)/.exec(quer || '');
  vistaAberta = !!VIEWS[quer] && quer !== firstView; goView(VIEWS[quer] ? quer : firstView, true); updSun(true); vistaAberta = true;
  if (VIEWS[quer] && quer !== firstView) ABRE.destino(VIEWS[quer].nome, quer);
  else if (quer === '*') apresentar(); else if (mod && $('modBtn_' + mod[1])) $('modBtn_' + mod[1]).click();
}
window.__fundoPronto = () => !faltaFundo();
window.__goto = (pos, tgt) => { tween = null; camera.position.copy(V(...pos)); controls.target.copy(V(...tgt)); controls.update(); hint(tgt[0], tgt[1]); };
window.__tiles = () => TILES.map(t => ({ id: t.id, st: t.st }));
window.__cam = () => { const x = camera.position.x, y = -camera.position.z; const n = nearestAxis(x, y); return { pos: [x, y, camera.position.y].map(v => +v.toFixed(2)), axis: n && `${n.P} ${estStr(n.m)} D=${n.D.toFixed(2)}` }; };
const tilesDone = loadTiles().then(r => { if (GENTE) { GENTE.povoar(); _quadra.clear(); invalidar(3); invalidarSombra(); } return r; });
$('qBtn').textContent = 'Qualidade: ' + (Q_ALTA ? 'Alta' : 'Leve') + ' → mudar para ' + (Q_ALTA ? 'Leve' : 'Alta');
$('qBtn').onclick = () => { try { localStorage.setItem(Q_KEY, Q_ALTA ? 'leve' : 'alta'); } catch { } const u = new URL(location.href); u.searchParams.delete('q'); try { location.replace(u.toString()); } catch { location.reload(); } };
if (Q_ALTA) { window.__hqDone = false; tilesDone.then(() => loadEntorno()).then(casasDaVez).then(() => { window.__hqDone = true; carregando = false; invalidar(3); invalidarSombra(); }); }
else { window.__edifDone = false; tilesDone.then(casasDaVez).then(() => { window.__edifDone = true; carregando = false; invalidar(3); invalidarSombra(); }); }
window.__vida = GENTE; window.__movimento = MOVIM;
window.__gz = (x, y) => groundZ(x, y);
// pronto para receber o RDO: o app só manda depois disto (antes, ninguém escutava)
avisarApp({ tipo: 'pronto', eixos: Object.fromEntries(AXES.map(k => [k, [ALN[k].m0, ALN[k].m1]])) });
// ---------- edificações existentes (OpenStreetMap / mapa digital da PMSP): planta e altura do cadastro, aparência de js/modelo3d/casas.js
function aRua(x, y) { let d = 1e9; for (const P of ['PD', 'PE']) { const q = ALN[P] && ALN[P].proj([x, y]); if (q) d = Math.min(d, Math.abs(q[1]) + (q[3] ? 60 : 0)); } return d; }
async function loadEdif() {
  let E; try { E = await lerArquivo('edif.json'); } catch (e) { console.warn('Edificações não carregadas:', e && e.message); return; }
  CASAS.criarEdificacoes({ THREE, E, alta: Q_ALTA, rua: aRua, addInst });
  if (clipOn) applyClip(true); envK(); tileVer++; invalidar(3); invalidarSombra();
}
/* de perto, a parede medida ganha acabamento desenhado (js/modelo3d/casas.js). Espera sozinho o entorno entrar, e acompanha o que ele troca */
function vestirMedido() { if (!window.__acabamento && GRP.med) window.__acabamento = CASAS.vestirMedido({ THREE, GRP, camera, alta: Q_ALTA, rua: aRua, luz: 1 / renderer.toneMappingExposure, invalidar, MODS, quadro: () => renderer.info.render.frame }); if (FUNDO && window.__acabamento) window.__acabamento.bairro(true); }
window.__dbg = { THREE, scene, renderer, sun, sky, su, MAT, PAINT, get composer() { return composer; }, get gtao() { return gtao; }, pmrem, envScene, setSun, updSun, camera, controls, GRP, HQ, MATO,
  get tampa() { return secTampa || FATIA.mesh; } };
