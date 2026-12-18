// Gera a versão Artefato do Claude a partir do index.html do site.
// Uso: node artefato.js <index.html> <saida.html>
// O Artefato recebe o esqueleto <!doctype><html><head><body> na publicação, então tiramos esses
// envoltórios (e as metas de charset/viewport, que o esqueleto já tem). O resto é o mesmo arquivo.
const fs = require('fs');
const [, , src, out] = process.argv;
let s = fs.readFileSync(src, 'utf8').replace(/\r\n/g, '\n');
const tira = [/^\s*<!doctype html>\s*\n/i, /<html[^>]*>\s*\n/i, /<head>\s*\n/i, /<meta charset="utf-8">\s*\n/i,
  /<meta name="viewport"[^>]*>\s*\n/i, /<\/head>\s*\n/i, /<body>\s*\n/i, /<\/body>\s*\n?/i, /<\/html>\s*\n?/i];
for (const re of tira) { if (!re.test(s)) throw new Error('não achei ' + re); s = s.replace(re, ''); }
if (!/^<title>/.test(s.trimStart())) throw new Error('o <title> precisa ficar no começo');
fs.writeFileSync(out, s);
console.log(`Artefato gerado: ${out} (${Math.round(s.length / 1024)} KB)`);
