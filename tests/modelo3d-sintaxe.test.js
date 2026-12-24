// Todo módulo do visor tem de ser lido pelo navegador: um erro de sintaxe num deles não derruba a
// avenida (o encaixe segura), então passaria calado — a escola ou o entorno só deixariam de aparecer.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const dir = path.join(__dirname, '..', 'js', 'modelo3d'), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'm3d-'));
let ruim = 0;
for (const f of fs.readdirSync(dir).filter(f => f.endsWith('.js') && f !== 'tela.js')) {
  const c = path.join(tmp, f.replace(/\.js$/, '.mjs')); fs.copyFileSync(path.join(dir, f), c);
  const r = spawnSync(process.execPath, ['--check', c], { encoding: 'utf8' });
  console.log((r.status ? '  ✗ ' : '  ✓ ') + f); if (r.status) { ruim++; console.log(r.stderr); }
}
fs.rmSync(tmp, { recursive: true, force: true });
console.log(ruim ? 'FALHOU' : 'TUDO CERTO'); process.exit(ruim ? 1 : 0);
