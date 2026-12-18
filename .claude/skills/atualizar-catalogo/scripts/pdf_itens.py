# Lê o PDF do catálogo (planilha exportada) e devolve, na ordem, categorias e produtos.
# Uso: python pdf_itens.py <catalogo.pdf> [saida.json]
# Cada item: {"cat", "name", "value", "from" (a partir de), "vista" (à vista), "promo" (preço em vermelho), "page", "y"}
import sys, os, re, json
# PyMuPDF: <skill>/lib ou ~/.cache/titans-catalogo/lib (fora do OneDrive/repositório)
for _lib in (os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lib"), os.path.join(os.path.expanduser("~"), ".cache", "titans-catalogo", "lib")):
    if os.path.isdir(_lib):
        sys.path.insert(0, _lib)
import pymupdf

PRECO = re.compile(r"R\$\s*([\d.]+(?:,\d{1,2})?)")
CAT = re.compile(r"^([A-ZÀ-Ú0-9 /&().-]+?)\s*R\$\s*$")
IGNORAR = ("NOVEMBRO", "DEZEMBRO", "JANEIRO", "FEVEREIRO", "MARÇO", "ABRIL", "MAIO", "JUNHO", "JULHO",
           "AGOSTO", "SETEMBRO", "OUTUBRO", "RUA ", "CANOAS", "AO LADO", "TRABALHAMOS", "VALORES")


def valor(txt):
    v = txt.replace(".", "").replace(",", ".")
    return round(float(v), 2)


def linhas_da_tabela(page):
    """Junta os blocos de texto que estão na mesma linha da tabela (nome e preço podem vir separados)."""
    blocos = []
    for b in page.get_text("dict")["blocks"]:
        if b.get("type") != 0:
            continue
        spans = [s for l in b["lines"] for s in l["spans"] if s["text"].strip()]
        if spans:
            blocos.append({"bbox": b["bbox"], "spans": spans})
    blocos.sort(key=lambda b: b["bbox"][1])
    linhas = []
    for b in blocos:
        y0, y1 = b["bbox"][1], b["bbox"][3]
        alvo = next((l for l in linhas if y0 < l["y1"] - 2 and y1 > l["y0"] + 2), None)
        if alvo:
            alvo["blocos"].append(b); alvo["y0"] = min(alvo["y0"], y0); alvo["y1"] = max(alvo["y1"], y1)
        else:
            linhas.append({"y0": y0, "y1": y1, "blocos": [b]})
    for l in linhas:
        l["blocos"].sort(key=lambda b: b["bbox"][0])
        l["spans"] = [s for b in l["blocos"] for s in b["spans"]]
    return linhas


def ler(pdf):
    doc = pymupdf.open(pdf)
    itens, cat = [], None
    for pno, page in enumerate(doc, 1):
        for b in linhas_da_tabela(page):
            b["bbox"] = (0, b["y0"], 0, b["y1"])
            spans = b["spans"]
            texto = " ".join(s["text"].strip() for s in spans)
            texto = re.sub(r"\s+", " ", texto).strip()
            if not texto or texto.upper().startswith(IGNORAR):
                continue
            m = CAT.match(texto)
            if m:
                cat = m.group(1).strip()
                continue
            p = PRECO.search(texto)
            if not p:
                continue
            nome = texto[:p.start()]
            depois = texto[p.end():]
            de = bool(re.search(r"(?i)a partir de", nome))
            nome = re.sub(r"(?i)a partir de:?", "", nome).strip(" -")
            # preço em vermelho = promoção
            promo = any(s["color"] not in (0,) and ((s["color"] >> 16) & 255) > 180 and ((s["color"] >> 8) & 255) < 90
                        for s in spans if "R$" in s["text"] or re.search(r"\d,\d", s["text"]))
            itens.append({
                "cat": cat, "name": re.sub(r"\s+", " ", nome), "value": valor(p.group(1)),
                "from": de, "vista": bool(re.search(r"(?i)vista", depois)), "promo": promo,
                "page": pno, "y": round(b["bbox"][1]),
            })
    return itens


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    itens = ler(sys.argv[1])
    if len(sys.argv) > 2:
        with open(sys.argv[2], "w", encoding="utf8") as f:
            json.dump(itens, f, ensure_ascii=False, indent=1)
    cats = {}
    for it in itens:
        cats[it["cat"]] = cats.get(it["cat"], 0) + 1
    print(f"{len(itens)} produtos em {len(cats)} categorias")
    for c, n in cats.items():
        print(f"  {c}: {n}")
