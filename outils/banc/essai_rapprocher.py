"""
§BANC-RAPPROCHER — « Rapprocher deux tableaux » (version 0.109.0) dans un navigateur piloté : les deux
classeurs fictifs de banc-essai/tableaux, les propositions validées, le classeur préparé et relu.
python3 outils/banc/essai_rapprocher.py [largeur] [sombre] ; captures dans /tmp/rapprocher-*.png
"""
import asyncio
import sys
from pathlib import Path
from playwright.async_api import async_playwright
from sources import BANC as B, CHROME, RACINE, sources

L = int(sys.argv[1]) if len(sys.argv) > 1 else 1366
SOMBRE = "sombre" in sys.argv
T = RACINE / "banc-essai" / "tableaux"
OUT = f"/tmp/rapprocher-{L}{'-sombre' if SOMBRE else ''}-"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--lang=fr-FR"])
        ctx = await b.new_context(viewport={"width": L, "height": 768 if L < 1900 else 1080}, locale="fr-FR", color_scheme="dark" if SOMBRE else "light", accept_downloads=True)
        await sources(ctx, [])
        pg = await ctx.new_page()
        logs = []
        pg.on("pageerror", lambda e: logs.append("ERREUR " + str(e)))
        pg.on("console", lambda m: logs.append(m.text[:300]) if m.type == "error" and "TUNNEL" not in m.text and "404" not in m.text else None)
        await pg.goto(B + "?etat=complet&admin=oui&secteurs=oui")
        await pg.wait_for_timeout(3000)
        f = pg.frame_locator("#widget")
        fr = [x for x in pg.frames if x != pg.main_frame][0]
        if SOMBRE:
            await fr.evaluate("() => document.documentElement.setAttribute('data-fr-theme', 'dark')")
        await fr.evaluate("() => location.hash = '#/outils/rapprocher'")
        await pg.wait_for_timeout(2000)
        o = f.locator(".rapprocher")

        async def cap(nom, cible=None):
            if cible:
                await cible.evaluate("e => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -120); }")
            await pg.mouse.move(0, 0)
            await pg.wait_for_timeout(500)
            await pg.screenshot(path=OUT + nom + ".png")

        await cap("1-vide")
        await o.locator("input[type=file]").first.set_input_files(str(T / "Enquete fictive.xlsx"))
        await o.locator(".rapprocher-emplacement__nom").wait_for()
        await cap("2-un")
        await o.locator("input[type=file]").first.set_input_files(str(T / "Effectifs fictifs.xlsx"))
        await o.locator(".rapprocher-bilan").wait_for()
        await cap("3-relies", o)
        print("paires :", await o.locator(".rapprocher-paire select").evaluate_all("l => l.map(s => s.selectedOptions[0].textContent)"))
        print("bilan :", [x.replace("\n", " ") for x in await o.locator(".rapprocher-chiffre").all_inner_texts()])
        v = o.locator(".rapprocher-voisine")
        print("voisines :", [x.replace("\n", " | ") for x in await v.all_inner_texts()])
        await cap("4-voisines", o.locator(".rapprocher-etape").nth(1))
        sures = o.get_by_role("button", name="plus sûres")
        if await sures.count():
            await sures.click()
        await v.last.get_by_role("button", name="Chercher").click()
        await pg.keyboard.type("moulin")
        await cap("5-chercher", o.locator(".rapprocher-etape").nth(1))
        await pg.keyboard.press("Escape")
        for t, mode in [("Élèves", "somme"), ("Niveau", "liste")]:
            c = o.locator(".rapprocher-colonnes li", has_text=t).first
            if not await c.locator("input").is_checked():
                await c.locator("label").click()
            await c.locator("select").select_option(mode)
        await cap("6-colonnes", o.locator(".rapprocher-etape").nth(2))
        await o.locator(".rapprocher-formules summary").click()
        print("formules :", await o.locator(".rapprocher-formules code").all_inner_texts())
        await o.get_by_role("button", name="Préparer le classeur").click()
        await o.locator(".resultat-outil").wait_for(timeout=60000)
        print("résultat :", (await o.locator(".resultat-outil").inner_text()).replace("\n", " | ")[:400])
        await cap("7-resultat", o.locator(".rapprocher-etape").nth(3))
        async with pg.expect_download() as dl:
            await o.get_by_role("button", name="Télécharger").click()
        await (await dl.value).save_as(OUT + "classeur.xlsx")
        print("débordement :", await fr.evaluate("() => document.documentElement.scrollWidth - innerWidth"))
        print("erreurs :", logs)
        await b.close()

asyncio.run(main())
