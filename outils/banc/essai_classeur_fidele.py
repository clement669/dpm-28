"""
§BANC-CLASSEUR-FIDELE — « Convertir un document » sur un classeur Excel (version 0.110.0) : vers
OpenDocument, puis le fichier rendu est relu par LibreOffice s'il est installé.
python3 outils/banc/essai_classeur_fidele.py [largeur] [sombre] [classeur] ; captures dans /tmp/fidele-*.png
"""
import asyncio
import shutil
import subprocess
import sys
from playwright.async_api import async_playwright
from sources import BANC as B, CHROME, RACINE, sources

L = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1366)
SOMBRE = "sombre" in sys.argv
F = next((a for a in sys.argv[1:] if ".xls" in a), str(RACINE / "banc-essai" / "tableaux" / "Effectifs fictifs.xlsx"))
OUT = f"/tmp/fidele-{L}{'-sombre' if SOMBRE else ''}"


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--lang=fr-FR"])
        ctx = await b.new_context(viewport={"width": L, "height": 768 if L < 1900 else 1080}, locale="fr-FR", color_scheme="dark" if SOMBRE else "light", accept_downloads=True)
        await sources(ctx, [])
        pg = await ctx.new_page()
        logs = []
        pg.on("pageerror", lambda e: logs.append("ERREUR " + str(e)))
        await pg.goto(B + "?etat=complet&admin=oui&secteurs=oui")
        await pg.wait_for_timeout(3000)
        f = pg.frame_locator("#widget")
        fr = [x for x in pg.frames if x != pg.main_frame][0]
        if SOMBRE:
            await fr.evaluate("() => document.documentElement.setAttribute('data-fr-theme', 'dark')")
        await fr.evaluate("() => location.hash = '#/outils/convertir'")
        await pg.wait_for_timeout(1500)
        await f.locator(".boite-outil input[type=file]").first.set_input_files(F)
        await f.locator(".convertir-carte").first.wait_for()
        print("cartes :", [x.replace("\n", " | ") for x in await f.locator(".convertir-carte").all_inner_texts()])
        await f.locator(".convertir-carte", has_text="OpenDocument").click()
        await f.locator(".outil-actions .fr-btn").click()
        await f.locator(".resultat-outil").wait_for(timeout=60000)
        print("résultat :", (await f.locator(".resultat-outil").inner_text()).replace("\n", " | ")[:600])
        await f.locator(".resultat-outil").scroll_into_view_if_needed()
        await pg.mouse.move(0, 0)
        await pg.wait_for_timeout(500)
        await pg.screenshot(path=OUT + ".png")
        async with pg.expect_download() as dl:
            await f.get_by_role("button", name="Télécharger").click()
        await (await dl.value).save_as(OUT + ".ods")
        print("erreurs :", logs)
        await b.close()
    if shutil.which("soffice"):
        r = subprocess.run(["soffice", "--headless", "--convert-to", "csv", "--outdir", "/tmp", OUT + ".ods"], capture_output=True, text=True, timeout=90)
        print("LibreOffice :", r.stdout.strip()[-120:], open(OUT + ".csv", encoding="utf-8", errors="replace").read()[:200].replace("\n", " / "))

asyncio.run(main())
