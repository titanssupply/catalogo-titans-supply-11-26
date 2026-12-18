# Extrai a foto de um produto do PDF, já com fundo branco e no tamanho usado no site (~300 px).
# Uso:
#   python pdf_foto.py <catalogo.pdf> <pagina> <y> <saida.jpg>
#       <y> = posição da linha do produto (o compara.py informa "page" e "y" de cada produto novo)
#   python pdf_foto.py <catalogo.pdf> <pagina>            -> lista textos e imagens da página com a posição
# Pega a imagem cuja faixa vertical mais se aproxima da linha do produto.
import sys, os
# PyMuPDF: <skill>/lib ou ~/.cache/titans-catalogo/lib (fora do OneDrive/repositório)
for _lib in (os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "lib"), os.path.join(os.path.expanduser("~"), ".cache", "titans-catalogo", "lib")):
    if os.path.isdir(_lib):
        sys.path.insert(0, _lib)
import pymupdf

sys.stdout.reconfigure(encoding="utf-8")
pdf, pno = sys.argv[1], int(sys.argv[2])
page = pymupdf.open(pdf)[pno - 1]
imgs = [i for i in page.get_image_info(xrefs=True) if i["bbox"][2] - i["bbox"][0] > 20]

if len(sys.argv) == 3:
    for b in page.get_text("blocks"):
        t = b[4].strip().replace("\n", " ")
        if t:
            print(f"texto  y={b[1]:4.0f}  {t[:70]}")
    for i in imgs:
        x0, y0, x1, y1 = i["bbox"]
        print(f"imagem y={y0:4.0f}..{y1:4.0f}  x={x0:4.0f}  {i['width']}x{i['height']}")
    sys.exit()

y, out = float(sys.argv[3]), sys.argv[4]
# a linha de texto fica no meio da foto: escolhe a imagem cujo centro está mais perto
alvo = min(imgs, key=lambda i: abs((i["bbox"][1] + i["bbox"][3]) / 2 - (y + 8)))
bbox = pymupdf.Rect(alvo["bbox"])
zoom = 300 / max(bbox.width, bbox.height)
pix = page.get_pixmap(matrix=pymupdf.Matrix(zoom, zoom), clip=bbox, alpha=False)  # fundo branco
pix.save(out, jpg_quality=82)
print(f"salvo {out}: {pix.width}x{pix.height}, {os.path.getsize(out) // 1024} KB (imagem y={bbox.y0:.0f}..{bbox.y1:.0f})")
