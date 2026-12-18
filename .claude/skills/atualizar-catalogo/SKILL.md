---
name: atualizar-catalogo
description: Atualiza o catálogo online da Titans Tattoo Supply (site de um arquivo só, index.html, publicado no GitHub Pages) a partir do PDF mensal de preços. Compara o PDF com o site, aplica preços, produtos novos (com foto tirada do PDF), removidos, promoções e o mês, testa no navegador e publica. Funciona no Windows, no Mac e no Claude na web. Use quando o usuário disser "atualize o catálogo", "chegou o PDF do mês", "novos preços", "revise os produtos com este PDF", "atualizar o site com a planilha", ou anexar/mencionar um "CATÁLOGO RS <MÊS>.pdf".
---

# Atualizar o catálogo Titans pelo PDF do mês

Sempre responda ao usuário em **português do Brasil**, em linguagem simples (o usuário não é programador).

## Onde fica cada coisa
- `<repo>` = raiz deste repositório (a pasta que tem o `index.html`). `<skill>` = `<repo>/.claude/skills/atualizar-catalogo`.
- Site (fonte da verdade): `<repo>/index.html` — arquivo único com CSS, JS e o catálogo em `<script id="catalog" type="application/json">{"products":[...],"images":{...}}</script>`.
- Publicado em: https://titanssupply.github.io/catalogo-titans-supply-11-26/ (repositório `titanssupply/catalogo-titans-supply-11-26`, branch `main`; o GitHub Pages publica a `main` sozinho em ~1 min).
- `<tmp>` = pasta de trabalho temporária: o scratchpad da sessão, se houver; senão `/tmp/catalogo` (Mac/Linux) ou `%TEMP%\catalogo` (Windows). Nada dela vai para o repositório.
- Python: `python3` no Mac/Linux, `python` no Windows. Sempre com `-I` (os scripts acham o PyMuPDF em `~/.cache/titans-catalogo/lib` ou `<skill>/lib` sozinhos).

### Onde procurar o PDF do mês (nesta ordem)
1. Caminho que o usuário informar ou arquivo anexado na conversa.
2. `<repo>/pdfs/` — o mais recente (é como funciona no Claude na web: o usuário sobe o PDF nessa pasta pelo site do GitHub).
3. Pasta Downloads do computador: `~/Downloads` (Mac) ou `%USERPROFILE%\Downloads` (Windows), arquivos `CAT*LOGO*.pdf`, o mais recente.
Se houver dúvida sobre qual é o PDF certo, pergunte. No Claude na web, rode `git pull` antes de procurar em `pdfs/`.

## Como o site organiza os produtos (importante para nomear)
- Cada produto: `{"name","cat","value","img","promo"}` e opcionais `"from": true` (mostra "a partir de") e `"vista": true` (mostra "à vista").
- **Agrupamento em um card**: produtos com o mesmo começo de nome antes de `" - "` viram opções do mesmo card, na ordem da lista. Ex.: `TINTA X - 30ML` e `TINTA X - 240ML` → um card "TINTA X" com botões 30ML/240ML. Nome sem `" - "` mas terminando em tamanho (`VASELINA SLIP 250G`) também agrupa. Sem opção → mostra "UNIDADE". Ao criar produto novo, use esse padrão (`BASE - OPÇÃO`) para cair no card certo. Ex.: "SOLUÇÃO REILLY PUMP 200ML" e "REFIL 1L" viraram `SOLUÇÃO DE LIMPEZA REILLY - PUMP 200ML` / `- REFIL 1L` (um card, duas opções).
- **Categorias**: aparecem na ordem da primeira ocorrência. Use os nomes de categoria **do site**, não do PDF. Diferença conhecida: PDF `PARA PELE` = site `PARA PELE & HIGIENE`. Categoria sem produtos some sozinha. Categoria nova no PDF → crie com o nome do PDF em maiúsculas.
- O id interno de cada produto vem do nome (`p-<slug do nome>`); renomear tira aquele item de carrinhos salvos — normal.
- No topo do `<script>` do site ficam: `WHATSAPP` (número da loja), `NUMERACOES` (cartuchos com seletor de numerações; chave = nome base do card) e `DIGITAR` (produtos com campo livre de numeração). A op `renomear` já leva junto a chave de `NUMERACOES`/`DIGITAR` quando o nome base muda. Cartucho novo com numerações → op `numeracoes`.
- Fotos: JPEG ~300 px fundo branco, embutidas em base64 em `images`. Opções do mesmo card normalmente compartilham a foto.

## Passo a passo

### 0. Preparar (só na primeira vez em cada computador/sessão)
- **PyMuPDF** em `~/.cache/titans-catalogo/lib` (fora do repositório e do OneDrive; cada máquina instala a sua; os scripts também aceitam `<skill>/lib`). Se `~/.cache/titans-catalogo/lib/pymupdf` não existir:
  `python3 -m pip install --quiet --target ~/.cache/titans-catalogo/lib pymupdf`   (no Windows: `python -m pip install --quiet --target "%USERPROFILE%\.cache\titans-catalogo\lib" pymupdf`)
- **Node.js 22 ou mais novo** (`node --version`). Se faltar: Mac `brew install node`; Windows site nodejs.org.
- **Navegador** para o teste: Chrome, Edge ou Chromium instalado. Se o `testa.js` disser "SEM NAVEGADOR" (comum no Claude na web), rode `npx -y playwright install chromium` e tente de novo.
- Atualize o repositório: `git pull`.
- Faça backup: copie `index.html` para `<tmp>/index.antes-<mes>.html` e informe o caminho no fim.

### 1. Comparar
```
python3 -I "<skill>/scripts/compara.py" "<pdf>" "<repo>/index.html" "<tmp>/relatorio.json"
```
Mostra: PREÇOS ALTERADOS, PROMO / À VISTA / A PARTIR DE, NOVOS NO PDF (com página, posição `y` e "inserir depois de"), NO SITE MAS NÃO NO PDF, NOMES DIFERENTES.
- Os nomes de produto casam por semelhança; nomes idênticos casam mesmo fora de ordem.
- **NOMES DIFERENTES** quase sempre é grafia ou defeito do PDF — NÃO copie esses defeitos para o site. Já vistos: nome cortado pela planilha (`RA DESCARTÁVEL...` = `MÁSCARA DESCARTÁVEL...`), letra O no lugar de zero (`3OML`), `5UN` vs `5 UNIDADES`, `SACHE` vs `SACHÊ`, `UMIDECIDO` (certo: `UMEDECIDO`), `ARTIPG` (certo: `ARTPIG`). Mude o nome no site só quando for diferença real: tamanho/quantidade (`30ML` → `15ML`), marca escrita diferente (`HAMMER WORKS` → `HAMMERWORKS`), informação nova útil (`CARTUCHO PÁ` → `CARTUCHO PÁ (35RM E 49RM)`) ou marca retirada do nome (`PUMP (ESPUMADOR) ELECTRIC` → `PUMP (ESPUMADOR)`).
- O mês fica no topo da 1ª página do PDF ("DEZEMBRO 2026"). Se for diferente do site, inclua a op `mes`.
- Mostre ao usuário um resumo em tabela (antes → depois). Se algo for ambíguo (produto pode ter só mudado de nome em vez de ser novo + removido), pergunte.

### 2. Fotos dos produtos novos
- Se o novo é outra opção de um card existente (mesma base de nome), reutilize a foto: `"imgDe": "<nome de um produto do mesmo card>"`.
- Senão, extraia do PDF pela linha do produto (página e `y` vêm do relatório):
  `python3 -I "<skill>/scripts/pdf_foto.py" "<pdf>" <pagina> <y> "<tmp>/fotos/<nome>.jpg"`
  Para ver o que há na página: `python3 -I "<skill>/scripts/pdf_foto.py" "<pdf>" <pagina>`.
- **Abra cada foto (Read) para conferir** que é o produto certo e que o fundo está branco.

### 3. Aplicar
Escreva `<tmp>/mudancas.json` com as operações (nomes exatos do site; a ordem importa):
```json
{"ops":[
  {"op":"mes","texto":"Dezembro 2026"},
  {"op":"preco","nome":"DILUENTE ELECTRIC - 15ML","valor":45.5},
  {"op":"renomear","nome":"TINTA DARK VADER - 30ML","novo":"TINTA DARK VADER - 15ML"},
  {"op":"flags","nome":"CATETER - 10 UNIDADES","promo":true},
  {"op":"adicionar","depois_de":"DILUENTE INKERZ - 30ML","nome":"DILUENTE INKERZ - 120ML","valor":99.9,"imgDe":"DILUENTE INKERZ - 30ML"},
  {"op":"adicionar","depois_de":"BARBEADOR HAMMERWORKS - CAIXA C/30","nome":"BARBEADOR NEEDLEWALK - UNIDADE","valor":3,"imgArquivo":"<tmp>/fotos/needlewalk.jpg"},
  {"op":"mover","nome":"PROTETOR DE BANCADA - 50 UNIDADES","depois_de":"PROTETOR DE BANCADA - 10 UNIDADES"},
  {"op":"remover","nome":"INKDRAW PAPER - 3 PACOTES C/ 50 FOLHAS CADA"},
  {"op":"foto","nome":"X","imgArquivo":"..."},
  {"op":"numeracoes","nome":"CARTUCHO NOVO","lista":"1003RL 1005RL 1207RS"}
]}
```
- `adicionar` aceita `"cat"` (padrão = categoria do produto de `depois_de`), `"promo"`, `"vista"`, `"from"`. Primeiro produto de uma categoria nova: use `"cat"` e `depois_de` = último item da categoria anterior.
- Simule e depois grave:
```
node "<skill>/scripts/aplicar.js" "<repo>/index.html" "<tmp>/mudancas.json" --simular
node "<skill>/scripts/aplicar.js" "<repo>/index.html" "<tmp>/mudancas.json"
```

### 4. Conferir
1. Rode o `compara.py` de novo: PREÇOS, FLAGS, NOVOS e REMOVIDOS devem estar **todos em 0**. Só podem sobrar "NOMES DIFERENTES" cosméticos.
2. Teste no navegador:
   `node "<skill>/scripts/testa.js" "<repo>/index.html" "<tmp>/testes"`
   Precisa terminar em **TUDO OK** (erros de JS, fotos, sobreposição no celular 360px, rolagem das categorias, carrinho, envio pelo WhatsApp, limpar pedido). Abra `celular.png` e `computador.png` para olhar.
3. Se falhar, corrija antes de publicar.

### 5. Publicar
Commit só do que mudou no site (normalmente só `index.html`; e o PDF em `pdfs/`, se o usuário o subiu por lá). Use a identidade git já configurada na máquina/sessão; mensagem curta em português, ex.:
```
git add index.html
git commit -m "Atualiza catálogo — <mês/ano>" -m "<lista curta das mudanças>"
git push origin HEAD:main
```
(Inclua a linha de coautoria que o sistema da sessão indicar, se houver.)
- **Claude na web (claude.ai/code)**: se o push direto para `main` for recusado, publique no branch da sessão, abra um Pull Request para `main` e faça o merge (`gh pr create --base main --fill` e `gh pr merge --merge`, se o `gh` estiver disponível). Se não conseguir fazer o merge, explique ao usuário: abrir o link do Pull Request no GitHub e clicar **Merge pull request** → **Confirm merge**. O site só muda depois que a alteração chega na `main`.
- Confirme que está no ar (leva ~1 min), repetindo a cada 10 s até aparecer:
```
curl -s "https://titanssupply.github.io/catalogo-titans-supply-11-26/?v=$RANDOM" | grep -c "<um nome de produto novo ou o mês>"
```

### 5b. Atualizar o Artefato no Claude (opcional — só se a ferramenta Artifact existir na sessão)
Cópia privada do catálogo como Artefato: **https://claude.ai/artifact/UVeapd14Fb9eXLbGqnPYM2**.
```
node "<skill>/scripts/artefato.js" "<repo>/index.html" "<tmp>/artefato/catalogo-titans.html"
```
Publique com a ferramenta **Artifact** passando `url: "https://claude.ai/artifact/UVeapd14Fb9eXLbGqnPYM2"` e esse `file_path` (sem `icon`). Em sessão nova, leia antes (`action: "read"`). Se recusar por existir versão mais nova, compare os produtos dela com o seu `index.html`, junte o que fizer sentido no `index.html` (e publique no GitHub também) e gere de novo — o artefato é sempre gerado do `index.html`. Nunca publique sem `url` (criaria outro artefato). Sem a ferramenta Artifact, pule este passo e avise.
- O `index.html` é compatível com Artefato: envio pelo WhatsApp é link `<a>` (não `window.open`) e "Limpar pedido" confirma na própria página (não `confirm()`). Mantenha assim.

### 6. Relatório final ao usuário (em português)
- Link do site (e do Artefato, se atualizado).
- Tabela do que mudou: mês, preços (de → para), novos, removidos, nomes corrigidos.
- Resultado da conferência (comparação zerada + teste TUDO OK).
- Onde ficou o backup.
- Lembrete: se o celular mostrar a versão antiga, fechar e abrir a página de novo.

## Não fazer
- Não renomear o repositório nem criar outro: o link já foi divulgado aos clientes.
- Não commitar arquivos de trabalho (backups, relatórios, fotos extraídas, `lib/`).
- Não copiar defeitos de digitação do PDF para o site.
