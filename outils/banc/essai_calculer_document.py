"""
§BANC-CALCULER-DOCUMENT — Un tableau du tableur dans Rédiger (version 0.117.0) : nouveau document lié, avis et mise à
jour, automatique, détaché ; document existant ; tableau écrit à la main ; collage depuis Excel ; Word et PDF.
python3 outils/banc/essai_calculer_document.py [largeur] [sombre] ; captures dans /tmp/document-*.png
"""
import asyncio
import sys
from playwright.async_api import async_playwright
from sources import BANC as B, CHROME, sources

L = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1366)
SOMBRE = "sombre" in sys.argv
OUT = f"/tmp/document-{L}{'-sombre' if SOMBRE else ''}"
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

        async def aller(h, attendre):
            await fr.evaluate("(h) => { location.hash = h; }", h)
            await f.locator(attendre).first.wait_for()
            await pg.wait_for_timeout(700)

        cellules = f.locator(".procedure__texte td, .procedure__texte th")
        barre_t = f.locator(".barre-tableau")

        async def ecrire(a, t):
            await aller("#/classeurs/1", ".grille")
            await va(a)
            await K.type(t)
            await K.press("Enter")
            await pg.wait_for_timeout(400)

        # Un nouveau document, lié avec un avis.
        await va("A3")
        await f.get_by_role("button", name="Fichier", exact=True).click()
        await entree("Insérer dans un document")
        await photo("fenetre")
        voir("plage trouvée seule", await f.locator(".vers-document").inner_text(), "A1:I1")
        await f.get_by_role("button", name="Créer le document").click()
        await f.locator(".procedure__texte table").wait_for()
        await pg.wait_for_timeout(1200)
        doc = await fr.evaluate("() => location.hash")
        voir("titres et valeurs", (await cellules.all_inner_texts())[1], "Commune")
        larg = await f.locator(".procedure__texte").evaluate("(e) => [e.querySelector('table').getBoundingClientRect().width, e.getBoundingClientRect().width]")
        voir("tient dans la page", larg[0] <= larg[1] + 1, True)
        await photo("nouveau")
        await cellules.nth(12).click()
        await pg.wait_for_timeout(200)
        voir("barre du lien", await barre_t.inner_text(), "à jour")
        avant = await cellules.nth(12).inner_text()
        await K.type("zzz")
        await K.press("Backspace")
        voir("ne s'écrit pas ici", await cellules.nth(12).inner_text(), avant)
        voir("et le dit", await barre_t.inner_text(), "s'écrit dans son classeur")
        await photo("lie")

        # Le classeur change : un avis, une mise à jour.
        await ecrire("E2", "150")
        await aller(doc, ".procedure__texte table")
        avis = f.locator(".avis-tableaux")
        await avis.wait_for()
        voir("avis", await avis.inner_text(), "a changé")
        await photo("avis")
        await avis.get_by_role("button", name="Mettre à jour").click()
        await pg.wait_for_timeout(500)
        voir("mis à jour", (await cellules.all_inner_texts())[13], "150")
        voir("plus d'avis", await avis.count(), 0)

        # Automatique, même après une ligne insérée au-dessus.
        await cellules.nth(12).click()
        await barre_t.get_by_label("Automatique").check()
        await pg.wait_for_timeout(500)
        await ecrire("E2", "160")
        await aller(doc, ".procedure__texte table")
        await pg.wait_for_timeout(1200)
        voir("automatique", (await cellules.all_inner_texts())[13], "160")
        await cellules.nth(12).click()
        await barre_t.get_by_role("button", name="Détacher").click()
        await cellules.nth(13).click()
        await K.press("End")
        await K.type("9")
        voir("détaché, il s'écrit", (await cellules.all_inner_texts())[13], "1609")

        # Word et PDF.
        for nom, ext in (("Word", "docx"), ("PDF", "pdf")):
            async with pg.expect_download() as d:
                await f.locator(".procedure__actions").get_by_role("button", name=nom, exact=True).click()
            await (await d.value).save_as(f"{OUT}.{ext}")

        # Un tableau écrit à la main, à la fin.
        await f.locator(".procedure__texte > p").last.click()
        await f.get_by_role("button", name="Insérer un tableau").click()
        await photo("choix")
        await f.locator('[data-case="3:4"]').click()
        await K.type("Classe")
        await K.press("Tab")
        await K.type("Effectif")
        await pg.wait_for_timeout(200)
        t2 = f.locator(".procedure__texte table").nth(1)
        voir("écrit à la main", [x.strip() for x in await t2.locator("th").all_inner_texts()], ["Classe", "Effectif", "", ""])
        await barre_t.get_by_role("button", name="Lignes").click()
        await entree("au-dessous")
        voir("ligne ajoutée", await t2.locator("tr").count(), 4)
        await photo("main")

        # Un tableau d'Excel, collé.
        await f.locator(".procedure__texte > p").last.click()
        await fr.evaluate("""() => {
          const d = new DataTransfer();
          d.setData('text/html', '<html><head><style>.xl65 {background:#FFFF00; border:.5pt solid windowtext; font-weight:700}</style></head><body><table><tr><td class=xl65>Lucé</td><td align=right>12,5</td></tr></table></body></html>');
          document.querySelector('.procedure__texte').dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
        }""")
        await pg.wait_for_timeout(700)
        t3 = f.locator(".procedure__texte table").nth(2)
        voir("collé d'Excel", await t3.locator("td, th").all_inner_texts(), ["Lucé", "12,5"])
        voir("avec sa couleur", await t3.locator("td, th").first.evaluate("(e) => getComputedStyle(e).backgroundColor"), "rgb(255, 255, 0)")
        await photo("colle")

        # Vers un document existant.
        await aller("#/classeurs/1", ".grille")
        await va("A1:C4")
        await f.get_by_role("button", name="Fichier", exact=True).click()
        await entree("Insérer dans un document")
        await f.locator(".vers-document__liste label").first.click()
        await f.locator(".vers-document__choix", has_text="Figé").click()
        await f.get_by_role("button", name="Ouvrir et insérer").click()
        await f.locator(".avis-tableaux--attente").wait_for()
        await pg.wait_for_timeout(1200)
        n = await f.locator(".procedure__texte table").count()
        await photo("existant")
        await f.get_by_role("button", name="À la fin").click()
        await pg.wait_for_timeout(500)
        voir("inséré dans l'existant", await f.locator(".procedure__texte table").count(), n + 1)
        print("FAUTES", FAUTES)
        await b.close()

asyncio.run(main())
