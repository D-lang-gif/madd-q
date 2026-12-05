// Reconstruye los archivos binarios (PNG) del sitio a partir de binarios.json (el repositorio sólo guarda texto).
const fs = require('fs'), path = require('path');
const b = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'binarios.json'), 'utf8'));
for (const [rel, data] of Object.entries(b)) {
  const out = path.join(__dirname, '..', 'site', rel);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, Buffer.from(data, 'base64'));
}
fs.writeFileSync(path.join(__dirname, '..', 'site', '.nojekyll'), '');
console.log('binarios:', Object.keys(b).length);
