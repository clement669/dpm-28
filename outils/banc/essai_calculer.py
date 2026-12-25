"""
§BANC-CALCULER — Le tableur (version 0.111.0), de bout en bout : saisir, pointer une plage, recopier, trier,
filtrer, régler une colonne, insérer une ligne, coller depuis Excel, exporter, importer, rouvrir.
python3 outils/banc/essai_calculer.py [largeur] [sombre] ; captures dans /tmp/calculer-*.png
"""
import asyncio
import sys
from playwright.async_api import async_playwright
from sources import BANC as B, CHROME, sources

L = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1366)
SOMBRE = "sombre" in sys.argv
OUT = f"/tmp/calculer-{L}{'-sombre' if SOMBRE else ''}"
FAUTES = []


def voir(quoi, lu, attendu):
    bon = attendu in lu if isinstance(attendu, str) and isinstance(lu, str) and attendu else lu == attendu
    print("ok   " if bon else "FAUX ", quoi, ":", repr(lu)[:120], "" if bon else f"(attendu {attendu!r})")
    if not bon:
        FAUTES.append(quoi)


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--lang=fr-FR"])
        ctx = await b.new_context(viewport={"width": L, "height": 768 if L < 1900 else 1080}, locale="fr-FR", color_scheme="dark" if SOMBRE else "light", accept_downloads=True, permissions=["clipboard-read", "clipboard-write"])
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

        async def lit(a):
            await va(a)
            return await barre.input_value()

        async def vu(t):
            return await f.locator(".case__texte", has_text=t).count()

        async def ruban(nom, entree):
            await f.get_by_role("button", name=nom, exact=True).click()
            await f.locator(".menu-texte__entree", has_text=entree).first.click()
            await pg.wait_for_timeout(120)

        voir("phrase d'une formule", (await va("G3"), await aide.inner_text())[1], "E3 (« Élèves ») divisé par F3 (« Classes »)")
        await va("K2")
        await K.type("=som")
        await K.press("Tab")
        await K.type("E2:E11")
        voir("résultat annoncé", await aide.inner_text(), "= 1031")
        await K.press("Enter")
        voir("parenthèse fermée toute seule", await lit("K2"), "=SOMME(E2:E11)")
        await va("K4")
        await K.type("=E2*")
        await K.press("ArrowUp")
        await K.press("Enter")
        voir("adresse prise au clavier", await lit("K4"), "=E2*K3")

        # Une colonne tirée par son bord, à la souris.
        g = await f.locator(".grille").bounding_box()
        tete = await f.locator(".grille-tetes--c .grille-tete", has_text="B").first.bounding_box()
        x = tete["x"] + tete["width"]
        await pg.mouse.move(x - 1, g["y"] + 10)
        await pg.mouse.down()
        await pg.mouse.move(x + 40, g["y"] + 10, steps=4)
        await pg.mouse.up()
        await pg.wait_for_timeout(150)
        voir("colonne élargie", round((await f.locator(".grille-tetes--c .grille-tete", has_text="B").first.bounding_box())["width"] - tete["width"]) in range(38, 43), True)
        await pg.mouse.click(g["x"] + 20, g["y"] + 22 + 40 + 30)
        voir("ligne entière", await lieu.input_value(), "3:3")
        await K.press("Control++")
        await pg.wait_for_timeout(150)
        voir("formule suivie après insertion", await lit("K2"), "=SOMME(E2:E12)")
        await K.press("Control+z")
        voir("insertion annulée", await lit("K2"), "=SOMME(E2:E11)")

        # Depuis Excel : du HTML et du texte.
        await va("M2")
        await fr.evaluate("""() => { const d = new DataTransfer(); d.setData('text/plain', 'Commune\\tÉlèves\\r\\nChamprond\\t1 234,5'); d.setData('text/html', '<table><tr><td style="font-weight:700">Commune</td><td>Élèves</td></tr><tr><td>Champrond</td><td>1 234,5</td></tr></table>');
          document.activeElement.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true })); }""")
        await pg.wait_for_timeout(150)
        voir("collé depuis Excel", await lit("N3"), "1234,5")

        await va("D2")
        await ruban("Annuaire des écoles, trier, filtrer, cases à cocher, règles", "Filtrer")
        await f.locator("[data-filtre='0:3']").click()
        await f.locator(".filtre-colonne__liste label", has_text="Primaire").click()
        await pg.wait_for_timeout(300)
        await pg.screenshot(path=OUT + "-filtre.png")
        await f.locator(".filtre-colonne [type=submit]").click()
        await pg.wait_for_timeout(150)
        voir("filtre : le total reste, les écoles primaires partent", (await vu("École Jean-Zay"), await vu("Total")), (0, 1))
        await ruban("Annuaire des écoles, trier, filtrer, cases à cocher, règles", "Retirer le filtre")
        await va("D3")
        await K.type("Lycée")
        await K.press("Enter")
        voir("saisie refusée", await aide.inner_text(), "n'accepte que les choix")
        await K.press("Escape")

        await pg.wait_for_timeout(500)
        voir("enregistré", await f.locator(".etat-edition").inner_text(), "Enregistré")
        await pg.screenshot(path=OUT + ".png")
        await f.get_by_role("button", name="Fichier", exact=True).click()
        async with pg.expect_download() as d:
            await f.locator(".menu-texte__entree", has_text="Classeur Excel").click()
        await (await d.value).save_as(OUT + ".xlsx")

        await fr.evaluate("() => location.hash = '#/classeurs'")
        await f.get_by_role("button", name="Nouveau classeur").first.click()
        await f.locator("input[type=file]").first.set_input_files(OUT + ".xlsx")
        await f.get_by_role("button", name="Importer", exact=True).click()
        await f.locator(".grille").wait_for()
        await pg.wait_for_timeout(500)
        voir("relu depuis l'Excel exporté", await lit("K2"), "=SOMME(E2:E11)")
        await fr.evaluate("() => location.hash = '#/classeurs/1'")
        await pg.wait_for_timeout(1200)
        voir("rouvert tel qu'on l'a laissé", await lit("N3"), "1234,5")
        await b.close()
    print("FAUTES :", FAUTES)
    sys.exit(1 if FAUTES else 0)

asyncio.run(main())
