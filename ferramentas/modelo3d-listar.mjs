#!/usr/bin/env node
/* Refaz, no índice do modelo, a lista dos arquivos da escola e do entorno medido (é o que o botão
   "Offline" guarda e o que tests/modelo3d-manifesto.test.js confere). Rode depois de importar qualquer um.
     node ferramentas/modelo3d-listar.mjs modelo3d/teotonio */
import fs from 'node:fs'; import path from 'node:path';
const dir = process.argv[2], ix = path.join(dir, 'index.json'), M = JSON.parse(fs.readFileSync(ix, 'utf8')), L = M.pacote.arquivos.filter(a => !/^(escola|entorno-real)\//.test(a.f));
const anda = r => { for (const n of fs.readdirSync(path.join(dir, r)).sort()) { const f = r + '/' + n, s = fs.statSync(path.join(dir, f)); if (s.isDirectory()) anda(f); else if (!/\.webp$/.test(f) || f === 'entorno-real/contato.webp') L.push({ f, b: s.size }); } };
for (const p of ['escola', 'entorno-real']) if (fs.existsSync(path.join(dir, p))) anda(p);
M.pacote.arquivos = L; M.pacote.bytes = L.reduce((s, a) => s + a.b, 0); fs.writeFileSync(ix, JSON.stringify(M)); console.log(L.length + ' arquivos, ' + (M.pacote.bytes / 1e6).toFixed(1) + ' MB');
