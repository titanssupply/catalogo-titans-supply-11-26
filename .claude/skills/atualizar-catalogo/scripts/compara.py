# Compara o PDF do mês com o catálogo do site e lista o que mudou.
# Uso: python compara.py <catalogo.pdf> <index.html> [relatorio.json]
# Alinha as duas listas na ordem, casando por semelhança de nome (o PDF às vezes corta ou escreve diferente).
# Saída: preços alterados, flags alteradas (promo / à vista / a partir de), nomes diferentes, novos e removidos.
import sys, os, re, json, unicodedata
from difflib import SequenceMatcher
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pdf_itens import ler

LIMIAR = 0.62  # semelhança mínima para considerar o mesmo produto


def norm(s):
    s = unicodedata.normalize("NFD", s.upper())
    s = "".join(c for c in s if unicodedata.category(c) != "Mn")
    s = re.sub(r"\bUNIDADES?\b|\bUN\b\.?", "UN", s)
    s = re.sub(r"\bLITROS?\b", "L", s)
    s = re.sub(r"\bSACHES?\b", "SACHE", s)
    s = re.sub(r"[^A-Z0-9]+", " ", s)
    return s.strip()


def sim(a, b):
    a, b = norm(a), norm(b)
    if a == b:
        return 1.0
    r = SequenceMatcher(None, a, b).ratio()
    # nome cortado no PDF ("RA DESCARTAVEL ..." vs "MASCARA DESCARTAVEL ...")
    if len(a) > 8 and (b.endswith(a) or b.startswith(a)) or len(b) > 8 and (a.endswith(b) or a.startswith(b)):
        r = max(r, 0.9)
    return r


def site_itens(html):
    s = open(html, encoding="utf8").read()
    d = json.loads(re.search(r'<script id="catalog" type="application/json">(.*?)</script>', s, re.S).group(1))
    return d["products"]


def alinhar(A, B):
    """Alinhamento global (tipo Needleman-Wunsch) maximizando a semelhança dos pares casados."""
    n, m = len(A), len(B)
    S = [[0.0] * (m + 1) for _ in range(n + 1)]
    T = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        T[i][0] = 1
    for j in range(1, m + 1):
        T[0][j] = 2
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            best, t = S[i - 1][j], 1
            if S[i][j - 1] > best:
                best, t = S[i][j - 1], 2
            r = sim(A[i - 1]["name"], B[j - 1]["name"])
            if r >= LIMIAR:
                # bônus se o preço também bate: desempata tamanhos parecidos (15ML x 30ML)
                v = r + (0.3 if abs(A[i - 1]["value"] - B[j - 1]["value"]) < 0.005 else 0)
                if S[i - 1][j - 1] + v > best:
                    best, t = S[i - 1][j - 1] + v, 0
            S[i][j], T[i][j] = best, t
    pares, i, j = [], n, m
    while i > 0 or j > 0:
        t = T[i][j]
        if t == 0:
            pares.append((i - 1, j - 1)); i -= 1; j -= 1
        elif t == 1:
            pares.append((i - 1, None)); i -= 1
        else:
            pares.append((None, j - 1)); j -= 1
    return pares[::-1]


def brl(v):
    return ("R$ %.2f" % v).replace(".", ",")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    pdf, html = sys.argv[1], sys.argv[2]
    A, B = ler(pdf), site_itens(html)
    rel = {"precos": [], "flags": [], "nomes": [], "novos": [], "removidos": []}
    # 1º: nomes idênticos casam direto, mesmo fora de ordem (ex.: opções reordenadas)
    na, nb = {}, {}
    for i, a in enumerate(A): na.setdefault(norm(a["name"]), []).append(i)
    for j, b in enumerate(B): nb.setdefault(norm(b["name"]), []).append(j)
    fixo = {na[k][0]: nb[k][0] for k in na if k in nb and len(na[k]) == 1 and len(nb[k]) == 1}
    # 2º: o restante é alinhado pela ordem + semelhança
    ra = [i for i in range(len(A)) if i not in fixo]
    rb = [j for j in range(len(B)) if j not in set(fixo.values())]
    resto = [(None if x is None else ra[x], None if y is None else rb[y]) for x, y in alinhar([A[i] for i in ra], [B[j] for j in rb])]
    pares = [(i, j) for i, j in fixo.items()] + [p for p in resto if p[0] is not None and p[1] is not None]
    pares += [p for p in resto if p[1] is None] + [p for p in resto if p[0] is None]
    # ordem de saída: pela posição no PDF; removidos no fim
    pares.sort(key=lambda p: (p[0] is None, p[0] if p[0] is not None else p[1]))
    anterior_site = None
    for i, j in pares:
        if i is not None and j is not None:
            a, b = A[i], B[j]
            anterior_site = b["name"]
            if abs(a["value"] - b["value"]) >= 0.005:
                rel["precos"].append({"site": b["name"], "de": b["value"], "para": a["value"]})
            for f in ("promo", "vista", "from"):
                if bool(a.get(f)) != bool(b.get(f)):
                    rel["flags"].append({"site": b["name"], "flag": f, "de": bool(b.get(f)), "para": bool(a.get(f))})
            if norm(a["name"]) != norm(b["name"]):
                rel["nomes"].append({"site": b["name"], "pdf": a["name"], "semelhanca": round(sim(a["name"], b["name"]), 2)})
        elif i is not None:
            a = A[i]
            rel["novos"].append({"pdf": a["name"], "value": a["value"], "cat_pdf": a["cat"], "depois_de": anterior_site,
                                 "page": a["page"], "y": a["y"], "promo": a["promo"], "vista": a["vista"], "from": a["from"]})
        else:
            rel["removidos"].append({"site": B[j]["name"], "value": B[j]["value"]})
            anterior_site = B[j]["name"]

    print(f"PDF: {len(A)} produtos | Site: {len(B)} produtos\n")
    print(f"PREÇOS ALTERADOS ({len(rel['precos'])})")
    for x in rel["precos"]:
        print(f"  {x['site']}: {brl(x['de'])} -> {brl(x['para'])}")
    print(f"\nPROMO / À VISTA / A PARTIR DE ({len(rel['flags'])})")
    for x in rel["flags"]:
        print(f"  {x['site']}: {x['flag']} {x['de']} -> {x['para']}")
    print(f"\nNOVOS NO PDF ({len(rel['novos'])})")
    for x in rel["novos"]:
        print(f"  {x['pdf']} — {brl(x['value'])} [{x['cat_pdf']}] (pág. {x['page']}, inserir depois de: {x['depois_de']})")
    print(f"\nNO SITE MAS NÃO NO PDF ({len(rel['removidos'])})")
    for x in rel["removidos"]:
        print(f"  {x['site']} — {brl(x['value'])}")
    print(f"\nNOMES DIFERENTES — revisar, muitos são só grafia ({len(rel['nomes'])})")
    for x in sorted(rel["nomes"], key=lambda x: x["semelhanca"]):
        print(f"  [{x['semelhanca']:.2f}] site: {x['site']}  |  pdf: {x['pdf']}")
    if len(sys.argv) > 3:
        with open(sys.argv[3], "w", encoding="utf8") as f:
            json.dump(rel, f, ensure_ascii=False, indent=1)


if __name__ == "__main__":
    main()
