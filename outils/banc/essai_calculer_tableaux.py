"""
§BANC-CALCULER-TABLEAUX — Les tableaux et les rabats du tableur (version 0.114.0) : proposition en un clic, réglages,
titres à la place des lettres, colonne déplacée à la souris, rabats nommés.
python3 outils/banc/essai_calculer_tableaux.py [largeur] [sombre] ; captures dans /tmp/tableaux-*.png
"""
import asyncio
import sys
from playwright.async_api import async_playwright
from sources import BANC as B, CHROME, sources

L = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1366)
SOMBRE = "sombre" in sys.argv
OUT = f"/tmp/tableaux-{L}{'-sombre' if SOMBRE else ''}"
FAUTES = []


def voir(quoi, lu, attendu):
    bon = attendu in lu if isinstance(attendu, str) and isinstance(lu, str) and attendu else lu == attendu
    print("ok   " if bon else "FAUX ", quoi, ":", repr(lu)[:120], "" if bon else f"(attendu {attendu!r})")
    if not bon:
        FAUTES.append(quoi)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--lang=fr-FR"])
        ctx = await b.new_context(viewport={"width": L, "height": 768 if L < 1900 else 1080}, locale="fr-FR", color_scheme="dark" if SOMBRE else "light")
        await sources(ctx, [])
        pg = await ctx.new_page()
        pg.set_default_timeout(6000)
        pg.on("pageerror", lambda e: FAUTES.append("ERREUR " + str(e)[:300]))
        await pg.goto(B + "?etat=complet&admin=oui&secteurs=oui")
        await pg.wait_for_timeout(3000)
        f = pg.frame_locator("#widget")
        fr = [x for x in pg.frames if x != pg.main_frame][0]
        if SOMBRE:
            await fr.evaluate("() => document.documentElement.setAttribute('data-fr-theme', 'dark')")
        await fr.evaluate("() => location.hash = '#/classeurs/1'")
        await f.locator(".grille").wait_for()
        await pg.wait_for_timeout(600)
        K = pg.keyboard
        lieu, barre, aide = f.locator(".barre-formule__lieu"), f.locator(".barre-formule .champ-formule__texte"), f.locator(".barre-formule__aide")

        async def va(a):
            await lieu.click()
            await lieu.fill(a)
            await K.press("Enter")
            await pg.wait_for_timeout(60)

        async def bouton(nom):
            await f.get_by_role("button", name=nom, exact=True).click()
            await pg.wait_for_timeout(150)

        async def entree(t):
            await f.locator(".menu-texte__entree", has_text=t).first.click()
            await pg.wait_for_timeout(150)

        async def photo(nom):
            await pg.wait_for_timeout(200)
            await pg.screenshot(path=f"{OUT}-{nom}.png")

        async def tete(lettre, bouton_="left", dx=0):
            """Le milieu de l'en-tête d'une colonne, à l'écran."""
            b_ = await f.locator(".grille-tetes--c .grille-tete").filter(has_text=lettre).first.bounding_box()
            return b_["x"] + b_["width"] / 2 + dx, b_["y"] + b_["height"] / 2

        # La proposition, puis le tableau en un clic.
        await va("C5")
        await pg.wait_for_timeout(700)
        voir("proposé", await f.locator(".grille-propose").inner_text(), "Mettre en tableau")
        await photo("propose")
        await f.locator(".grille-propose button").first.click()
        await pg.wait_for_timeout(200)
        voir("boutons de filtre", await f.locator(".bouton-filtre").count() >= 8, True)
        voir("plus de proposition", await f.locator(".grille-propose").count(), 0)

        # Les réglages.
        await bouton("Tableau")
        await f.get_by_role("radio", name="Vert émeraude, soutenu").click()
        await photo("reglages")
        await f.locator("#nom-tableau").fill("Écoles suivies")
        await K.press("Enter")
        voir("nom permis par Excel", await f.locator("#nom-tableau").input_value(), "Écoles_suivies")
        await K.press("Escape")

        # Une formule qui nomme la colonne en la montrant à la souris.
        await va("K2")
        await K.type("=SOMME(Écoles_suivies[Élèves])")
        await K.press("Enter")
        await va("K2")
        voir("somme par nom", await f.locator(".barre-formule").inner_text() != "", True)
        voir("explication", await aide.inner_text(), "Élèves")

        # Le filtre d'une colonne : total et déplacement.
        await va("D1")
        await f.locator(".grille-volet .bouton-filtre").nth(4).click()
        await photo("filtre")
        await f.get_by_label("Total de la colonne", exact=True).select_option("average")
        await pg.wait_for_timeout(200)
        await f.locator(".grille-volet .bouton-filtre").nth(4).click()
        await f.get_by_label("Total de la colonne", exact=True).select_option("sum")
        await pg.wait_for_timeout(200)
        await photo("total")

        # Une colonne choisie se dépose ailleurs.
        x, y = await tete("D")
        await pg.mouse.click(x, y)
        x2, _ = await tete("B")
        await pg.mouse.move(x, y)
        await pg.mouse.down()
        await pg.mouse.move(x - 30, y, steps=3)
        await pg.mouse.move(x2, y, steps=5)
        await photo("glisse")
        await pg.mouse.up()
        await pg.wait_for_timeout(200)
        await va("B1")
        voir("la colonne a changé de place", await barre.input_value(), "Genre")
        await K.press("Control+z")
        await pg.wait_for_timeout(100)
        await va("B1")
        voir("annulée", await barre.input_value(), "Commune")

        # Les rabats : créer, nommer, plier.
        for a_, nom in (("C1:D1", "Écoles"), ("E1:G1", "Données élèves"), ("I1", "")):
            await va(a_)
            await bouton("Lignes et colonnes, figer, notes")
            await entree("sous un rabat")
            await f.get_by_label("Nom du rabat").fill(nom)
            await K.press("Enter")
            await pg.wait_for_timeout(100)
        voir("trois rabats", await f.locator(".rabat").count(), 3)
        await photo("rabats")
        await f.get_by_role("button", name="Replier Écoles").click()
        await pg.wait_for_timeout(350)
        await f.get_by_role("button", name="Replier Données élèves").click()
        await pg.wait_for_timeout(200)
        await photo("plies")
        voir("colonnes repliées", await f.locator(".grille-tetes--c .grille-tete").filter(has_text="F").count(), 0)
        await f.get_by_role("button", name="Montrer Données élèves").click(button="right")
        await photo("menu-rabat")
        await entree("Tout déplier")

        # Plus bas : les titres remplacent les lettres.
        await va("A1")
        await bouton("Lignes et colonnes, figer, notes")
        await entree("Ne plus rien figer")
        await f.locator(".grille").evaluate("(e) => { e.scrollTop = 90 }")
        await pg.wait_for_timeout(200)
        await photo("titres")
        voir("titres à la place des lettres", await f.locator(".grille-tete.est-titre").count()>= 8, True)
        await pg.mouse.click(*(await tete("I")), button="right")
        await photo("menu-colonne")
        await b.close()
    print("FAUTES :", FAUTES)


asyncio.run(main())
