"""
§BANC-EXEMPLE — Un script d'essai type (version 0.43.0) : ouvrir le banc, aller sur la carte scolaire,
ouvrir les courbes, cliquer, lire l'état de la page et faire des captures dans /tmp. À copier pour
chaque nouvelle fonction, puis à lancer : python3 outils/banc/exemple_courbes.py
"""
import asyncio
from playwright.async_api import async_playwright
from sources import BANC as B, CHROME, sources

OUT = "/tmp/essai-"
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--lang=fr-FR"])
        ctx = await b.new_context(viewport={"width": 1400, "height": 950}, locale="fr-FR")
        await sources(ctx, [])
        pg = await ctx.new_page(); logs = []
        pg.on("pageerror", lambda e: logs.append(str(e)))
        pg.on("console", lambda m: logs.append(m.text[:200]) if m.type == "error" and "TUNNEL" not in m.text and "404" not in m.text else None)
        await pg.goto(B + "?etat=complet&admin=oui&secteurs=oui"); await pg.wait_for_timeout(3000)
        f = pg.frame_locator("#widget")
        fr = [x for x in pg.frames if x != pg.main_frame][0]
        await fr.evaluate("() => location.hash = '#/carte-scolaire'"); await pg.wait_for_timeout(2500)
        await f.get_by_role("button", name="Courbes", exact=True).click(); await pg.wait_for_timeout(1000)
        v = f.locator(".courbes")
        await v.get_by_role("group", name="Depuis").get_by_role("button").first.click()
        await v.get_by_role("group", name="Comparer").get_by_role("button", name="Communes").click(); await pg.wait_for_timeout(400)
        for nom in ["Naissances", "Logements commencés"]:
            await v.get_by_role("group", name="Superposer").get_by_role("button", name=nom).click(); await pg.wait_for_timeout(900)
            print(nom, "| contextes:", await v.locator("path.courbes__contexte").count(), "| note:", await v.locator(".courbes__note").all_inner_texts(), "| base100:", await v.locator("#courbes-base100").is_checked(), await v.locator("#courbes-base100").is_disabled())
            print("  légende:", (await v.locator(".courbes__legende").inner_text()).replace("\n", " | "))
            svg = v.locator("svg[role=img]")
            bx = await svg.bounding_box()
            await pg.mouse.move(bx["x"] + bx["width"] * 0.55, bx["y"] + bx["height"] / 2); await pg.wait_for_timeout(300)
            print("  bulle:", (await v.locator(".courbes__bulle").inner_text()).replace("\n", " | ")[:400])
            await pg.screenshot(path=OUT + nom.replace(" ", "_") + ".png")
        await v.get_by_role("group", name="Comparer").get_by_role("button", name="L'ensemble").click(); await pg.wait_for_timeout(600)
        print("ensemble contextes:", await v.locator("path.courbes__contexte").count())
        await v.get_by_role("button", name="Voir le tableau").click(); await pg.wait_for_timeout(300)
        print("tableau:", (await v.locator(".courbes__tableau thead").inner_text()).replace("\n", " | "), (await v.locator(".courbes__tableau tbody tr").first.inner_text()).replace("\n", " | "))
        await v.get_by_role("group", name="Établissements").get_by_role("button", name="Collèges").click(); await pg.wait_for_timeout(600)
        await v.get_by_role("group", name="Superposer").get_by_role("button", name="Naissances").click(); await pg.wait_for_timeout(600)
        print("collèges naissances:", await v.locator("path.courbes__contexte").count(), await v.locator(".courbes__note").all_inner_texts())
        await pg.screenshot(path=OUT + "colleges.png")
        await v.get_by_role("group", name="Superposer").get_by_role("button", name="Rien").click(); await pg.wait_for_timeout(300)
        print("rien:", await v.locator("path.courbes__contexte").count(), await v.locator("#courbes-base100").is_checked())
        print("logs", logs[:6])
        await b.close()
asyncio.run(main())
