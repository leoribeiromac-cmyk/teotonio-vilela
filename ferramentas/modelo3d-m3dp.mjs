/* O pacote "M3DP" (o mesmo dos trechos: js/modelo3d/visor.js, desempacotar): escrever e ler, para as
   ferramentas da escola. */
import fs from 'node:fs'; import zlib from 'node:zlib';
export function m3dp(root) {
  const arrays = [], dados = []; let o = 0;
  const poe = (a, b) => { a.o = o; arrays.push(a); dados.push(b); o += b.length; const s = -o & 7; if (s) { dados.push(Buffer.alloc(s)); o += s; } return { '@': arrays.length - 1 }; };
  const zz = (it, n) => { const z = new Uint32Array(n); let mx = 0; for (let i = 0; i < n; i++) { const d = it(i); z[i] = (d << 1) ^ (d >> 31); if (z[i] > mx) mx = z[i]; } const w = mx < 256 ? 1 : mx < 65536 ? 2 : 4, b = Buffer.alloc(n * w); for (let k = 0; k < w; k++) for (let i = 0; i < n; i++) b[k * n + i] = z[i] >>> 8 * k; return [w, b]; };
  const vai = x => { if (x && x.tipo === 'mm') { const { a, c } = x, [w, b] = zz(i => a[i] - (i < c ? 0 : a[i - c]), a.length); return poe({ e: 'q', n: a.length, w, c }, b); }
    if (x && x.tipo === 'ix') { const { a } = x, [w, b] = zz(i => a[i] - (i ? a[i - 1] : 0), a.length); return poe({ e: 'd', n: a.length, w }, b); }
    if (x && x.tipo === 'u8') return poe({ e: 'r', n: x.a.length, w: 1 }, Buffer.from(x.a.buffer, x.a.byteOffset, x.a.length));
    if (x && x.tipo === 'cru') return poe({ ...x.a }, x.b);
    if (Array.isArray(x)) return x.map(vai); if (x && typeof x === 'object') return Object.fromEntries(Object.entries(x).map(([k, y]) => [k, vai(y)])); return x; };
  const H = Buffer.from(JSON.stringify({ root: vai(root), arrays })), base = (12 + H.length + 7) & ~7, cab = Buffer.alloc(base); cab.write('M3DP', 0, 'latin1'); cab.writeUInt32LE(1, 4); cab.writeUInt32LE(H.length, 8); H.copy(cab, 12);
  return zlib.gzipSync(Buffer.concat([cab, ...dados]), { level: 9 });
}
/** abre um .bin com o desempacotar() do próprio visor; `cru` são as mesmas partes prontas para gravar de volta sem tocar nelas */
export function lerM3dp(arq) {
  const visor = fs.readFileSync(new URL('../js/modelo3d/visor.js', import.meta.url), 'utf8'), a = visor.indexOf('function desempacotar(ab) {'), abre = new Function(visor.slice(a, visor.indexOf('\n}\n', a) + 2) + '\nreturn desempacotar;')();
  const u = zlib.gunzipSync(fs.readFileSync(arq)), hl = u.readUInt32LE(8), H = JSON.parse(u.subarray(12, 12 + hl)), base = (12 + hl + 7) & ~7;
  const cru = o => Array.isArray(o) ? o.map(cru) : o && typeof o === 'object' ? ('@' in o ? H.arrays[o['@']] && (({ e, n, w, c, o: i }) => ({ tipo: 'cru', a: { e, n, w, ...(c ? { c } : {}) }, b: u.subarray(base + i, base + i + n * w) }))(H.arrays[o['@']]) : Object.fromEntries(Object.entries(o).map(([k, v]) => [k, cru(v)]))) : o;
  return { root: abre(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength)), cru: cru(H.root) };
}
