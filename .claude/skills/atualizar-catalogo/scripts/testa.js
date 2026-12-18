// Testa o catálogo num Chrome invisível e tira capturas de tela.
// Uso: node testa.js <index.html ou URL> <pasta-capturas>
// Verifica: erros de JavaScript, total de produtos, fotos quebradas, sobreposição nos cards e no
// seletor de numerações (celular 360px), rolagem das categorias e adição ao carrinho.
const { spawn } = require('child_process');
const os = require('os'), path = require('path'), fs = require('fs');
let [, , alvo, outDir] = process.argv;
const url = /^https?:|^file:/.test(alvo) ? alvo : 'file:///' + path.resolve(alvo).replace(/\\/g, '/');
fs.mkdirSync(outDir, { recursive: true });
// Acha um Chrome/Chromium/Edge no Windows, Mac ou Linux (ou use a variável CHROME_PATH).
function acharChrome() {
  const home = os.homedir();
  const fixos = [process.env.CHROME_PATH,
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/snap/bin/chromium'];
  const achado = fixos.find(p => p && fs.existsSync(p));
  if (achado) return achado;
  // Chromium baixado pelo Playwright (npx playwright install chromium)
  for (const base of [path.join(home, '.cache/ms-playwright'), path.join(home, 'Library/Caches/ms-playwright'), process.env.PLAYWRIGHT_BROWSERS_PATH].filter(Boolean)) {
    try {
      for (const d of fs.readdirSync(base).filter(d => /^chromium/.test(d)).sort().reverse())
        for (const sub of ['chrome-linux/chrome', 'chrome-linux64/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-mac-arm64/Chromium.app/Contents/MacOS/Chromium', 'chrome-win/chrome.exe'])
          if (fs.existsSync(path.join(base, d, sub))) return path.join(base, d, sub);
    } catch {}
  }
  return null;
}
const CHROME = acharChrome();
if (!CHROME) {
  console.log('SEM NAVEGADOR: não achei Chrome/Chromium. Instale com "npx -y playwright install chromium" (ou informe CHROME_PATH) e rode de novo.');
  process.exit(3);
}
const LINUX_ROOT = process.platform === 'linux' && process.getuid && process.getuid() === 0;
const port = 9300 + Math.floor(Math.random() * 500);
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'cdp-'));
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${prof}`, '--no-first-run',
  ...(LINUX_ROOT ? ['--no-sandbox', '--disable-dev-shm-usage'] : []), 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let falhas = 0;
const ok = (cond, msg) => { console.log((cond ? '  OK    ' : '  FALHA ') + msg); if (!cond) falhas++; };

(async () => {
  let tabs;
  for (let i = 0; i < 60; i++) { try { tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json(); break; } catch { await sleep(200); } }
  const ws = new WebSocket(tabs.find(t => t.type === 'page').webSocketDebuggerUrl);
  await new Promise(r => ws.onopen = r);
  let id = 0; const pend = {}; const erros = [];
  ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } if (d.method === 'Runtime.exceptionThrown') erros.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
  const send = (method, params = {}) => new Promise(r => { const i = ++id; pend[i] = r; ws.send(JSON.stringify({ id: i, method, params })); });
  const ev = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })).result?.result?.value;
  const shot = async nome => { const s = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(outDir, nome), Buffer.from(s.result.data, 'base64')); };
  const abrir = async (w, h) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: w < 700 ? 2 : 1, mobile: w < 700 });
    await send('Emulation.setTouchEmulationEnabled', { enabled: w < 700 });
    await send('Page.navigate', { url }); await sleep(2500);
    await ev(`try{localStorage.clear()}catch(e){}; document.documentElement.style.scrollBehavior='auto'; 1`);
  };
  await send('Page.enable'); await send('Runtime.enable');

  console.log('COMPUTADOR (1280px)');
  await abrir(1280, 900);
  const info = await ev(`(()=>{const d=JSON.parse(document.getElementById('catalog').textContent);
    const imgs=[...document.querySelectorAll('.card .thumb img')];
    return {produtos:d.products.length, hero:+document.getElementById('stProd').textContent, cards:document.querySelectorAll('.card').length,
      semFoto:imgs.filter(i=>!i.getAttribute('src')).length, cats:document.querySelectorAll('.chip').length}})()`);
  ok(info.produtos > 0 && info.produtos === info.hero, `${info.produtos} produtos no catálogo, ${info.cards} cards, ${info.cats} categorias`);
  ok(info.semFoto === 0, `todas as fotos presentes (${info.semFoto} sem foto)`);
  const quebradas = await ev(`Promise.all([...document.querySelectorAll('.card .thumb img')].map(i=>{i.loading='eager';return i.decode().then(()=>0,()=>1)})).then(a=>a.reduce((x,y)=>x+y,0))`);
  ok(quebradas === 0, `nenhuma foto quebrada (${quebradas} quebradas)`);
  await shot('computador.png');
  const rolagem = await ev(`new Promise(done=>{const chips=[...document.querySelectorAll('.chip')];const res=[];let k=0;
    const alvo=[chips.length-1, 1, Math.floor(chips.length/2)];
    const run=()=>{if(k>=alvo.length)return done(res);const ch=chips[alvo[k++]];document.documentElement.style.scrollBehavior='';ch.click();
      setTimeout(()=>{const s=document.getElementById(ch.dataset.c);const hd=document.querySelector('header.top').offsetHeight;
        res.push({c:ch.dataset.c,dist:Math.round(s.getBoundingClientRect().top-hd),ativo:document.querySelector('.chip.active')?.dataset.c===ch.dataset.c});run();},2200)};run();})`);
  ok(rolagem.every(r => Math.abs(r.dist) < 30 && r.ativo), 'clique nas categorias leva à seção certa: ' + rolagem.map(r => `${r.c}(${r.dist}px${r.ativo ? '' : ', chip errado'})`).join(', '));

  console.log('CELULAR (360px)');
  await abrir(360, 780);
  const sobre = await ev(`(()=>{let ruins=[];document.querySelectorAll('.card').forEach(c=>{const r=c.getBoundingClientRect();
    c.querySelectorAll('.body *').forEach(e=>{const b=e.getBoundingClientRect(); if(b.width&&(b.right>r.right+1||b.left<r.left-1)) ruins.push(c.querySelector('.name').textContent)})});
    return [...new Set(ruins)]})()`);
  ok(sobre.length === 0, 'nada vazando dos cards' + (sobre.length ? ': ' + sobre.slice(0, 5).join(', ') : ''));
  const larg = await ev(`document.documentElement.scrollWidth - innerWidth`);
  ok(larg <= 0, `sem rolagem lateral na página (${larg}px a mais)`);
  await shot('celular.png');
  const pk = await ev(`new Promise(r=>{const b=document.querySelector('.pick'); if(!b) return r({sem:true}); b.click(); setTimeout(()=>{
    let bad=0; const rows=[...document.querySelectorAll('.pk-row')];
    rows.forEach(row=>{const rr=row.getBoundingClientRect(); row.querySelectorAll('.cd,.qty,.qty button').forEach(el=>{const e=el.getBoundingClientRect(); if(e.right>rr.right+.5||e.left<rr.left-.5) bad++;});
      const cd=row.querySelector('.cd').getBoundingClientRect(), q=row.querySelector('.qty').getBoundingClientRect(); if(cd.right>q.left) bad++;});
    r({linhas:rows.length,bad})},700)})`);
  if (!pk.sem) ok(pk.bad === 0, `seletor de numerações sem sobreposição (${pk.linhas} linhas, ${pk.bad} problemas)`);
  await shot('celular-numeracoes.png');
  const carr = await ev(`new Promise(r=>{document.querySelector('.pk-row .inc')?.click(); document.querySelector('#pkAdd')?.click();
    setTimeout(()=>{const n=+document.getElementById('badge').textContent; document.querySelector('#toast').style.display='none'; document.querySelector('#openCart').click();
      setTimeout(()=>r({n, itens:document.querySelectorAll('#items .item').length}),600)},400)})`);
  ok(carr.n >= 1 && carr.itens >= 1, `adicionar ao carrinho funciona (${carr.n} item no pedido)`);
  await shot('celular-carrinho.png');
  const envio = await ev(`(()=>{const a=document.getElementById('send'); if(a.tagName!=='A') return {tag:a.tagName};
    let barrado=false; const h=e=>{barrado=e.defaultPrevented; e.preventDefault()};
    document.getElementById('fNome').value=''; a.addEventListener('click',h); a.click(); const semNome=barrado;
    document.getElementById('fNome').value='Teste'; a.click(); a.removeEventListener('click',h);
    const href=decodeURIComponent(a.getAttribute('href')||'');
    return {tag:'A', semNome, wa:/^https:\\/\\/wa\\.me\\/\\d+\\?text=/.test(a.getAttribute('href')||''), temItem:href.includes('NOVO PEDIDO')&&href.includes('Teste')}})()`);
  ok(envio.tag === 'A' && envio.semNome && envio.wa && envio.temItem, 'envio pelo WhatsApp: barra sem nome e gera link wa.me com o pedido' + (envio.tag !== 'A' ? ' (botão não é link)' : ''));
  const limpa = await ev(`new Promise(r=>{const b=document.getElementById('clear'); b.click(); const n1=document.querySelectorAll('#items .item').length;
    b.click(); setTimeout(()=>r({n1, n2:document.querySelectorAll('#items .item').length}),200)})`);
  ok(limpa.n1 >= 1 && limpa.n2 === 0, `limpar pedido pede confirmação e depois limpa (${limpa.n1} -> ${limpa.n2} itens)`);

  ok(erros.length === 0, 'sem erros de JavaScript' + (erros.length ? ': ' + erros.join(' | ') : ''));
  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTUDO OK');
  console.log('Capturas em: ' + path.resolve(outDir));
  ws.close(); chrome.kill(); process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); chrome.kill(); process.exit(2); });
