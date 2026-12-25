"""
§BANC-CALCULER-ALBERT — Demander une formule à Albert (version 0.118.0), réponses simulées. Le volet complet n'existe
que dans le logiciel : lancer d'abord « npm run dev -- --mode poste --port 5174 ».
python3 outils/banc/essai_calculer_albert.py [largeur] [sombre] ; captures dans /tmp/albert-*.png
"""
import asyncio
import sys
from playwright.async_api import async_playwright
from sources import BANC as B, CHROME, sources

L = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1366)
SOMBRE = "sombre" in sys.argv
OUT = f"/tmp/albert-{L}{'-sombre' if SOMBRE else ''}"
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
        await pg.goto(B.replace("5173", "5174") + "?etat=complet&admin=oui&secteurs=oui&poste=oui&albert=oui")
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

        volet = f.locator(".volet-tableur")
        await va("E3")
        await f.locator(".grille").first.click(position={"x": 400, "y": 200})
        await K.press("Control+j")
        await pg.wait_for_timeout(1500)
        await volet.wait_for()
        await photo("ouvert")
        await volet.locator("summary").click()
        voir("ce qui part", await volet.locator("pre").inner_text(), "« Élèves » : nombres")
        voir("aucune valeur", "Jean-Zay" in await volet.locator("pre").inner_text(), False)
        await volet.locator("summary").click()
        await volet.get_by_label("Votre demande").fill("Le total des élèves en primaire")
        await K.press("Enter")
        await volet.locator(".albert--attente").wait_for()
        boutons = volet.locator(".volet-albert__tour .fr-btn")
        await boutons.first.wait_for()
        voir("résultat vérifié", await volet.locator(".a-nettoyer").first.inner_text(), "Résultat : ")
        await photo("reponse")
        await boutons.nth(1).click()
        await pg.wait_for_timeout(400)
        voir("colonne remplie", await volet.locator(".est-bon").first.inner_text(), ":")
        await photo("colonne")
        await boutons.first.click()
        await pg.wait_for_timeout(300)
        voir("case écrite", await barre.input_value(), "=SOMME.SI(")
        await volet.get_by_label("Votre demande").fill("Une chose impossible")
        await volet.get_by_role("button", name="Demander", exact=True).click()
        await volet.locator(".albert--attente", has_text="second essai").wait_for()
        await pg.wait_for_timeout(1800)
        voir("corrigé au second essai", await volet.locator(".volet-albert__tour").last.inner_text(), "=MOYENNE(E2:E11)")
        await photo("second")
        await b.close()
    print("FAUTES", FAUTES)
    sys.exit(1 if FAUTES else 0)


asyncio.run(main())
