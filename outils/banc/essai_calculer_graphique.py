"""
§BANC-CALCULER-GRAPHIQUE — Les graphiques du tableur (version 0.119.0).
python3 outils/banc/essai_calculer_graphique.py [largeur] [sombre] ; captures dans /tmp/graphique-*.png
"""
import asyncio
import sys
from playwright.async_api import async_playwright
from sources import BANC as B, CHROME, sources

L = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1366)
SOMBRE = "sombre" in sys.argv
OUT = f"/tmp/graphique-{L}{'-sombre' if SOMBRE else ''}"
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
            await pg.wait_for_timeout(250)
            await pg.screenshot(path=f"{OUT}-{nom}.png")

        graph, volet = f.locator(".graphique"), f.locator(".volet-tableur")
        genre = lambda n: volet.get_by_role("button", name=n, exact=True)
        await va("E3")
        await bouton("Ajouter un graphique")
        await graph.wait_for()
        voir("titre trouvé seul", await graph.locator("svg").first.get_attribute("aria-label"), "Élèves par école")
        voir("volet ouvert", await volet.count(), 1)
        await photo("propose")
        await genre("Colonnes").click()
        await volet.get_by_label("Une barre par").select_option(label="Genre (3 différents)")
        await volet.get_by_label("Lignes qui portent le même nom").select_option("somme")
        await pg.wait_for_timeout(150)
        voir("regroupé", await graph.locator("svg").first.get_attribute("aria-label"), "3 valeurs")
        await photo("regroupe")
        await volet.get_by_text("Classes", exact=True).click()
        voir("échelles trop différentes", await volet.inner_text(), "ordre de grandeur")
        await genre("Secteurs").click()
        await photo("secteurs")
        await volet.get_by_label("Une part par").select_option(label="École")
        await volet.get_by_label("Lignes qui portent le même nom").select_option("")
        await genre("Colonnes").click()
        await volet.get_by_role("button", name="Fermer").click()
        await pg.wait_for_timeout(300)
        await photo("penche")
        await graph.hover(position={"x": 150, "y": 180})
        await pg.wait_for_timeout(150)
        voir("bulle", await f.locator(".graphique__bulle").inner_text(), "Élèves")
        await photo("bulle")
        # Déplacer, puis changer la taille.
        r = await graph.bounding_box()
        await pg.mouse.move(r["x"] + 100, r["y"] + 60)
        await pg.mouse.down()
        await pg.mouse.move(r["x"] - 100, r["y"] + 80, steps=4)
        await pg.mouse.up()
        await pg.wait_for_timeout(200)
        r2 = await graph.bounding_box()
        voir("déplacé", [round(r2["x"] - r["x"]), round(r2["y"] - r["y"])], [-200, 20])
        c = await graph.locator(".graphique__coin").bounding_box()
        await pg.mouse.move(c["x"] + 6, c["y"] + 6)
        await pg.mouse.down()
        await pg.mouse.move(c["x"] - 94, c["y"] - 44, steps=4)
        await pg.mouse.up()
        await pg.wait_for_timeout(200)
        r3 = await graph.bounding_box()
        voir("taille", [round(r3["width"] - r2["width"]), round(r3["height"] - r2["height"])], [-100, -50])
        # Une valeur change, le graphique suit.
        avant = await graph.locator("svg").first.inner_html()
        await va("E2")
        voir("cliquer ailleurs le quitte", await f.locator(".graphique.est-choisi").count(), 0)
        await K.type("500")
        await K.press("Enter")
        await pg.wait_for_timeout(300)
        voir("suit les chiffres", await graph.locator("svg").first.inner_html() != avant, True)
        await photo("deplace")
        await va("E2")
        await K.press("Control+p")
        await f.locator(".imprimer-tableur__page").first.wait_for()
        voir("à l'impression", await f.locator(".imprimer-tableur__page svg[role=img]").count() > 0, True)
        await photo("imprimer")
        await K.press("Escape")
        await graph.click(position={"x": 100, "y": 40})
        async with pg.expect_download() as d:
            await graph.get_by_role("button", name="Télécharger l'image").click()
        await (await d.value).save_as(f"{OUT}-image.png")
        async with pg.expect_download() as d:
            await bouton("Fichier")
            await f.locator(".menu-texte__entree", has_text="Excel").first.click()
        await (await d.value).save_as(f"{OUT}.xlsx")
        await graph.click(position={"x": 100, "y": 40})
        await K.press("Delete")
        voir("supprimé", await graph.count(), 0)
        await b.close()
    print("FAUTES", FAUTES)
    sys.exit(1 if FAUTES else 0)


asyncio.run(main())
