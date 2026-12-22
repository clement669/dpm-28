"""
Pilotage DPM — banc d'essai, 0.98.0 (§DRAPEAU) : un courrier fictif « scanné » en niveaux de gris,
avec un drapeau fictif en haut à gauche (une bande foncée découpée d'un profil, du blanc, une bande
plus claire), pour essayer « Remettre le drapeau en couleurs ». Ce n'est pas le vrai bloc-marque :
seulement sa disposition. Données entièrement fictives.

    python3 outils/banc/drapeau-fictif.py
"""
import math, os, random
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ICI = os.path.dirname(os.path.abspath(__file__))
SORTIE = os.path.join(ICI, "..", "..", "banc-essai", "drapeau")
POLICE = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"
GRAS = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

def courrier(dpi=300):
    k = dpi / 300
    L, H = round(2480 * k), round(3508 * k)
    im = Image.new("L", (L, H), 236)
    d = ImageDraw.Draw(im)
    x, y, h = round(210 * k), round(190 * k), round(190 * k)
    lg, ecart, lr = round(h * 0.78), round(h * 0.2), round(h * 0.55)
    # La bande de gauche (bleue sur l'original : très foncée en gris), un profil découpé à droite.
    d.rectangle([x, y, x + lg, y + h], fill=48)
    pts = [(x + lg + 1, y)]
    for j in range(0, h + 1, max(1, round(4 * k))):
        t = j / h
        creux = lg * (0.18 + 0.22 * math.sin(t * math.pi) + 0.06 * math.sin(t * 9))
        pts.append((x + lg - creux, y + j))
    pts.append((x + lg + 1, y + h))
    d.polygon(pts, fill=236)
    # La bande de droite (rouge sur l'original : un gris moyen), un rectangle plein.
    d.rectangle([x + lg + ecart, y, x + lg + ecart + lr, y + h], fill=112)
    f = ImageFont.truetype(GRAS, round(38 * k))
    d.text((x, y + h + round(22 * k)), "BLOC-MARQUE", font=f, fill=20)
    d.text((x, y + h + round(68 * k)), "FICTIF", font=f, fill=20)
    d.text((x, y + h + round(130 * k)), "Liberté · Égalité · Fraternité", font=ImageFont.truetype(POLICE, round(26 * k)), fill=40)
    d.text((round(1450 * k), round(230 * k)), "Direction fictive des essais", font=ImageFont.truetype(GRAS, round(34 * k)), fill=20)
    d.text((round(1450 * k), round(285 * k)), "Bureau des courriers d'exemple", font=ImageFont.truetype(POLICE, round(30 * k)), fill=30)
    corps = ImageFont.truetype(POLICE, round(34 * k))
    d.text((round(1450 * k), round(560 * k)), "Ville-Fictive, le 4 janvier 2027", font=corps, fill=25)
    d.text((round(210 * k), round(820 * k)), "Objet : courrier d'exemple pour le banc d'essai", font=ImageFont.truetype(GRAS, round(34 * k)), fill=20)
    random.seed(4)
    for n in range(26):
        mots = " ".join(random.choice(["madame", "monsieur", "le", "dossier", "fictif", "vous", "trouverez", "ci-joint", "pièces", "délai", "service", "réponse", "exemple"]) for _ in range(11))
        d.text((round(210 * k), round((960 + n * 62) * k)), mots, font=corps, fill=28)
    # Le scan : un léger flou, du grain, un fond un peu inégal.
    im = im.filter(ImageFilter.GaussianBlur(0.8 * k))
    px = im.load()
    rnd = random.Random(9)
    for j in range(0, H, 2):
        for i in range(0, L, 2):
            v = px[i, j] + rnd.randint(-6, 6) - round(6 * j / H)
            px[i, j] = max(0, min(255, v))
    return im

if __name__ == "__main__":
    os.makedirs(SORTIE, exist_ok=True)
    a = courrier(300)
    jpg = os.path.join(SORTIE, "page.jpg")
    a.save(jpg, quality=82)
    Image.open(jpg).save(os.path.join(SORTIE, "courrier-fictif-scanne.pdf"), resolution=300)
    os.remove(jpg)
    courrier(150).save(os.path.join(SORTIE, "courrier-fictif-scanne.png"))
    print("fait")
