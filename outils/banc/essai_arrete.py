"""
§BANC-ARRETE — Essai de l'arrêté et des courriers aux maires (version 0.92.0) : onglet Mesures, fenêtre
« Arrêté et courriers », phases, décharges proposées, textes, téléchargement du classeur, document de
Rédiger. Lancer : python3 outils/banc/essai_arrete.py (captures dans /tmp).
"""
import asyncio
from playwright.async_api import async_playwright
from sources import BANC as B, CHROME, sources

OUT = "/tmp/essai-arrete-"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--lang=fr-FR"])
        ctx = await b.new_context(viewport={"width": 1400, "height": 950}, locale="fr-FR", accept_downloads=True)
        await sources(ctx, [])
        pg = await ctx.new_page(); logs = []
        pg.on("pageerror", lambda e: logs.append(str(e)))
        pg.on("console", lambda m: logs.append(m.text[:200]) if m.type == "error" and "TUNNEL" not in m.text and "404" not in m.text else None)
        await pg.goto(B + "?etat=complet&admin=oui&secteurs=oui"); await pg.wait_for_timeout(3000)
        f = pg.frame_locator("#widget")
        fr = [x for x in pg.frames if x != pg.main_frame][0]
        await fr.evaluate("() => location.hash = '#/carte-scolaire'"); await pg.wait_for_timeout(2500)
        await f.get_by_role("tab", name="Mesures").click(); await pg.wait_for_timeout(1200)
        await f.get_by_role("button", name="Arrêté et courriers").click(); await pg.wait_for_timeout(1500)
        d = f.locator(".fenetre")
        for ph in ["Carte scolaire (phase 1)", "Ajustements de juin (phase 2)", "Constat de rentrée"]:
            await d.get_by_role("radio", name=ph).click(); await pg.wait_for_timeout(500)
            print("==", ph, "|", (await d.locator(".arrete__resume").all_inner_texts()), "| alertes:", [t[:120] for t in await d.locator(".fr-alert, .arrete__propositions, .arrete__note").all_inner_texts()])
            print("  lignes:", [t.replace("\t", " | ") for t in await d.locator(".arrete-page__table tbody tr").all_inner_texts()])
            await pg.screenshot(path=OUT + ph.split(" ")[0] + ".png")
        await d.get_by_role("radio", name="Carte scolaire (phase 1)").click(); await pg.wait_for_timeout(400)
        if await d.get_by_role("button", name="Ajouter la décharge").count():
            await d.get_by_role("button", name="Ajouter la décharge").click(); await pg.wait_for_timeout(1200)
            print("après ajout:", [t.replace("\t", " | ") for t in await d.locator(".arrete-page__table tbody tr").all_inner_texts()])
        async with pg.expect_download() as dl:
            await d.get_by_role("button", name="Télécharger l'arrêté").click()
        t = await dl.value; await t.save_as("/tmp/banc/arrete.xlsx"); print("fichier:", t.suggested_filename)
        await d.get_by_role("tab", name="Textes de l'arrêté").click(); await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT + "textes.png")
        await d.get_by_role("tab", name="Courriers aux maires").click(); await pg.wait_for_timeout(400)
        print("courriers:", (await d.locator(".arrete__courriers").inner_text())[:600])
        await pg.screenshot(path=OUT + "courriers.png")
        await d.get_by_role("button", name="Préparer les courriers dans Rédiger").click(); await pg.wait_for_timeout(3500)
        print("hash:", await fr.evaluate("() => location.hash"))
        await pg.screenshot(path=OUT + "rediger.png")
        await f.get_by_role("button", name="Publiposter").first.click(); await pg.wait_for_timeout(1500)
        await f.get_by_role("tab", name="Aperçu et envoi").click(); await pg.wait_for_timeout(1500)
        await pg.screenshot(path=OUT + "publipostage.png")
        print("logs", logs[:6])
        await b.close()
asyncio.run(main())
