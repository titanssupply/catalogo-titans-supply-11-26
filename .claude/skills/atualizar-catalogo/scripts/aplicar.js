// Aplica uma lista de mudanças ao catálogo embutido no index.html.
// Uso: node aplicar.js <index.html> <mudancas.json> [--simular]
//
// mudancas.json = { "ops": [ ... ] }, executadas em ordem. Nomes são exatos (como estão no site).
//   {"op":"preco",     "nome":"X", "valor":45.5}
//   {"op":"renomear",  "nome":"X", "novo":"Y"}
//   {"op":"flags",     "nome":"X", "promo":true, "vista":false, "from":false}   (só as informadas mudam)
//   {"op":"adicionar", "depois_de":"X", "nome":"Y", "valor":10, "cat":"(opcional; padrão = cat de X)",
//                      "img":"chave de imagem existente" | "imgArquivo":"caminho.jpg" | "imgDe":"nome de outro produto",
//                      "promo":false, "vista":false, "from":false}
//   {"op":"remover",   "nome":"X"}
//   {"op":"mover",     "nome":"X", "depois_de":"Y"}
//   {"op":"foto",      "nome":"X", "imgArquivo":"caminho.jpg"}   (troca a foto; vale p/ todas as opções que usam a mesma)
//   {"op":"mes",       "texto":"Dezembro 2026"}                   (destaque "Catálogo · ..." e rodapé "Preços válidos para ...")
//   {"op":"numeracoes","nome":"CARTUCHO X", "lista":"1003RL 1005RL ..."}  (cria/troca numerações do seletor)
//
// Regras garantidas: nomes únicos, imagens sem uso apagadas, quebras de linha CRLF preservadas.
const fs = require('fs'), path = require('path');
const [, , file, opsFile, flag] = process.argv;
const simular = flag === '--simular';
const raw = fs.readFileSync(file, 'utf8');
const crlf = raw.includes('\r\n');
let html = raw.replace(/\r\n/g, '\n');
const RE = /(<script id="catalog" type="application\/json">)([\s\S]*?)(<\/script>)/;
const d = JSON.parse(html.match(RE)[2]);
const P = d.products;
const ops = JSON.parse(fs.readFileSync(opsFile, 'utf8')).ops;
const log = [];
const erro = m => { throw new Error(m); };
const idx = n => { const i = P.findIndex(p => p.name === n); if (i < 0) erro('produto não encontrado: "' + n + '"'); return i; };
const brl = v => 'R$ ' + v.toFixed(2).replace('.', ',');
let seq = 0;
const novaImg = f => {
  const ext = path.extname(f).toLowerCase();
  const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
  let k; do { k = 'n' + Date.now().toString(36) + (seq++); } while (d.images[k]);
  d.images[k] = `data:${mime};base64,` + fs.readFileSync(f).toString('base64');
  return k;
};
const setFlags = (p, o) => { for (const f of ['promo', 'vista', 'from']) if (f in o) { if (o[f]) p[f] = true; else if (f === 'promo') p.promo = false; else delete p[f]; } };

for (const o of ops) {
  switch (o.op) {
    case 'preco': { const p = P[idx(o.nome)]; log.push(`preço  ${o.nome}: ${brl(p.value)} -> ${brl(o.valor)}`); p.value = o.valor; break; }
    case 'renomear': {
      P[idx(o.nome)].name = o.novo; log.push(`nome   ${o.nome} -> ${o.novo}`);
      // se o nome base do card mudou, leva junto as numerações (NUMERACOES / DIGITAR usam o nome base)
      const base = n => { const k = n.lastIndexOf(' - '); return k > 0 ? n.slice(0, k) : n; };
      const b0 = base(o.nome), b1 = base(o.novo);
      if (b0 !== b1 && !P.some(p => base(p.name) === b0)) {
        const esc = b0.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const antes = html;
        html = html.replace(new RegExp('(\\n\\s*)"' + esc + '"(: "[^"]*",)'), (m, a, c) => `${a}"${b1}"${c}`);
        html = html.replace(new RegExp('(const DIGITAR = \\[[^\\]]*)"' + esc + '"'), (m, a) => `${a}"${b1}"`);
        if (html !== antes) log.push(`       (numerações/campo de numeração passam para "${b1}")`);
      }
      break;
    }
    case 'flags': { setFlags(P[idx(o.nome)], o); log.push(`flags  ${o.nome}: ${JSON.stringify(o)}`); break; }
    case 'adicionar': {
      const ref = P[idx(o.depois_de)];
      const img = o.img || (o.imgArquivo ? novaImg(o.imgArquivo) : o.imgDe ? P[idx(o.imgDe)].img : erro('produto novo sem foto: ' + o.nome));
      if (!d.images[img]) erro('imagem inexistente: ' + img);
      const p = { name: o.nome, cat: o.cat || ref.cat, value: o.valor, img, promo: false };
      setFlags(p, o);
      P.splice(idx(o.depois_de) + 1, 0, p);
      log.push(`+ novo ${o.nome} — ${brl(o.valor)} [${p.cat}]`);
      break;
    }
    case 'remover': { const [p] = P.splice(idx(o.nome), 1); log.push(`- remov ${p.name} — ${brl(p.value)}`); break; }
    case 'mover': { const [p] = P.splice(idx(o.nome), 1); P.splice(idx(o.depois_de) + 1, 0, p); log.push(`mover  ${o.nome} -> depois de ${o.depois_de}`); break; }
    case 'foto': { const p = P[idx(o.nome)]; const old = p.img; const k = novaImg(o.imgArquivo); P.forEach(x => { if (x.img === old) x.img = k; }); log.push(`foto   ${o.nome} (e opções com a mesma foto)`); break; }
    case 'mes': {
      let n = 0;
      html = html.replace(/(Catálogo · )[^<]+(<\/div>)/, (m, a, b) => { n++; return a + o.texto + b; });
      html = html.replace(/(Preços válidos para )[^,]+(,)/, (m, a, b) => { n++; return a + o.texto.toLowerCase().replace(/ (\d{4})$/, ' de $1') + b; });
      if (n !== 2) erro('não achei os textos do mês (achei ' + n + ' de 2)');
      log.push(`mês    -> ${o.texto}`);
      break;
    }
    case 'numeracoes': {
      const re = new RegExp('(\\n\\s*)"' + o.nome.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '": "[^"]*",');
      if (re.test(html)) html = html.replace(re, (m, a) => `${a}"${o.nome}": "${o.lista}",`);
      else html = html.replace(/(const NUMERACOES = \{\n)/, (m) => `${m}  "${o.nome}": "${o.lista}",\n`);
      log.push(`numer. ${o.nome}: ${o.lista.split(/\s+/).length} numerações`);
      break;
    }
    default: erro('op desconhecida: ' + o.op);
  }
}

const nomes = P.map(p => p.name), dup = nomes.filter((n, i) => nomes.indexOf(n) !== i);
if (dup.length) erro('nomes duplicados: ' + dup.join(', '));
const usadas = new Set(P.map(p => p.img));
for (const k of Object.keys(d.images)) if (!usadas.has(k)) { delete d.images[k]; log.push(`(foto sem uso apagada: ${k})`); }

html = html.replace(RE, (m, a, b, c) => a + JSON.stringify(d) + c);
console.log(log.join('\n'));
console.log(`\nTotal: ${P.length} produtos, ${Object.keys(d.images).length} fotos, ${Math.round(html.length / 1024)} KB`);
if (simular) console.log('(simulação — nada foi gravado)');
else fs.writeFileSync(file, crlf ? html.replace(/\n/g, '\r\n') : html);
