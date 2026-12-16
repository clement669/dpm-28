"""
§BANC-CAMPAGNES — Essai de la version 0.91.0 (§CAMPAGNES) : la campagne fictive du dossier « Enquête
effectifs 1D », la relance (fenêtre, brouillons), le dépôt d'une réponse, la carte du dossier, la création
d'une campagne. Captures dans /tmp. Lancer : python3 outils/banc/essai_campagnes.py [sombre]
"""
import asyncio, sys
from playwright.async_api import async_playwright
from sources import BANC as B, CHROME, sources

OUT = "/tmp/campagne-"
SOMBRE = "sombre" in sys.argv
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--lang=fr-FR"])
        for (l, h) in [(1366, 768), (1920, 1080)]:
            ctx = await b.new_context(viewport={"width": l, "height": h}, locale="fr-FR", color_scheme="dark" if SOMBRE else "light", accept_downloads=True)
            await sources(ctx, [])
            pg = await ctx.new_page(); logs = []
            pg.on("pageerror", lambda e: logs.append(str(e)))
            pg.on("console", lambda m: logs.append(m.text[:200]) if m.type == "error" and "TUNNEL" not in m.text and "404" not in m.text else None)
            await pg.goto(B + "?etat=complet&admin=oui&secteurs=oui"); await pg.wait_for_timeout(3000)
            f = pg.frame_locator("#widget")
            fr = [x for x in pg.frames if x != pg.main_frame][0]
            suf = f"{l}{'-sombre' if SOMBRE else ''}"
            if SOMBRE: await fr.evaluate("() => document.documentElement.setAttribute('data-fr-theme', 'dark')")
            await fr.evaluate("() => location.hash = '#/mes-dossiers'"); await pg.wait_for_timeout(2000)
            print("badge carte:", await f.locator(".badge-campagne").all_inner_texts())
            await pg.screenshot(path=OUT + f"cartes-{suf}.png")
            await fr.evaluate("() => location.hash = '#/dossiers/3'"); await pg.wait_for_timeout(2500)
            bloc = f.locator(".campagnes")
            await bloc.scroll_into_view_if_needed(); await pg.wait_for_timeout(500)
            print("bloc:", (await bloc.inner_text())[:600].replace("\n", " | "))
            await bloc.screenshot(path=OUT + f"bloc-{suf}.png")
            if l == 1366:
                await bloc.get_by_role("button", name="Relancer les 3 qui n'ont pas répondu").click(); await pg.wait_for_timeout(800)
                fen = f.locator(".fenetre")
                print("aperçu:", (await fen.locator(".relance__apercu").inner_text())[:500].replace("\n", " | "))
                await pg.screenshot(path=OUT + f"relance-{suf}.png")
                async with pg.expect_download() as dl:
                    await fen.get_by_role("button", name="Préparer les 3 brouillons").click()
                d = await dl.value
                print("téléchargé:", d.suggested_filename)
                await pg.wait_for_timeout(1500)
                print("après relance:", (await bloc.inner_text())[:300].replace("\n", " | "))
                # Dépôt d'une réponse par le sélecteur de fichier : le nom porte la commune (Lucé).
                await bloc.locator("input[type=file]").set_input_files(files=[{"name": "Prévisions Lucé 2027.xlsx", "mimeType": "application/octet-stream", "buffer": b"fictif"}])
                await pg.wait_for_timeout(2500)
                print("après dépôt:", (await bloc.inner_text())[:400].replace("\n", " | "))
                await bloc.locator("input[type=file]").set_input_files(files=[{"name": "scan001.pdf", "mimeType": "application/pdf", "buffer": b"%PDF-1.4 fictif"}])
                await pg.wait_for_timeout(1500)
                await bloc.screenshot(path=OUT + f"depot-{suf}.png")
                await bloc.get_by_role("button", name="Nouvelle campagne").click(); await pg.wait_for_timeout(1200)
                fen = f.locator(".fenetre")
                await fen.locator("#campagne-titre").fill("Structures 2027")
                await pg.screenshot(path=OUT + f"nouvelle-{suf}.png")
                print("nouvelle:", (await fen.locator(".fenetre__actions").inner_text()).replace("\n", " | "))
                await fen.get_by_role("button", name="Tout cocher").click(); await pg.wait_for_timeout(300)
                await fen.locator(".fenetre__actions .fr-btn").last.click(); await pg.wait_for_timeout(1500)
                print("campagnes:", await bloc.locator(".campagne__titre").all_inner_texts(), await bloc.locator(".campagne__compte").all_inner_texts())
            print("logs", logs[:6])
            await ctx.close()
        await b.close()
asyncio.run(main())
