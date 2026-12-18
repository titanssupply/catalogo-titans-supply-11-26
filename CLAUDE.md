# Catálogo Titans Tattoo Supply

**Responda sempre em português do Brasil**, em linguagem simples: o dono do projeto não é programador.

## O que é
Catálogo online da loja Titans Tattoo Supply (Canoas/RS): o cliente monta o pedido e envia pelo WhatsApp.
- Tudo fica em um arquivo só: `index.html` (CSS, JavaScript, produtos e fotos embutidas em base64).
- Link divulgado aos clientes: https://titanssupply.github.io/catalogo-titans-supply-11-26/
- Hospedagem: GitHub Pages da branch `main` deste repositório (`titanssupply/catalogo-titans-supply-11-26`). Um push na `main` publica em ~1 minuto.
- Cópia privada como Artefato do Claude: https://claude.ai/artifact/UVeapd14Fb9eXLbGqnPYM2 (gerada a partir do `index.html`).

## Atualização mensal pelo PDF
Use a skill **atualizar-catalogo** (`.claude/skills/atualizar-catalogo/SKILL.md`). Ela compara o PDF de preços do mês com o site, aplica as mudanças, testa no navegador e publica.
- O PDF pode vir anexado, estar na pasta `pdfs/` deste repositório (forma usada no Claude na web) ou na pasta Downloads do computador.

## Regras
- Nunca renomear o repositório nem criar outro: o link já foi divulgado aos clientes.
- Não commitar arquivos de trabalho (backups, relatórios, fotos extraídas, `.claude/skills/*/lib/`).
- Mantenha o site compatível com Artefato do Claude: envio pelo WhatsApp é link `<a>` (não `window.open`) e "Limpar pedido" confirma na própria página (não `confirm()`).
- Depois de qualquer mudança no site, rode o teste: `node .claude/skills/atualizar-catalogo/scripts/testa.js index.html <pasta-temporária>` — precisa dar **TUDO OK**.
- Configurações no topo do `<script>` do `index.html`: `WHATSAPP` (número da loja), `NUMERACOES` (cartuchos com seletor de numerações) e `DIGITAR` (produtos com campo livre de numeração).
