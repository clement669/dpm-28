"""
§BANC-CALCULER-VUES — Les vues enregistrées du tableur (version 0.120.0).
python3 outils/banc/essai_calculer_vues.py [largeur] [sombre] ; captures dans /tmp/vues-*.png
"""
import asyncio
import sys
from playwright.async_api import async_playwright
from sources import BANC as B, CHROME, sources

L = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1366)
SOMBRE = "sombre" in sys.argv
OUT = f"/tmp/vues-{L}{'-sombre' if SOMBRE else ''}"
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

        bulle, vues = f.locator(".bulle-vues"), f.get_by_role("button", name="Vues de la feuille")
        lignes = lambda: f.locator(".grille-tetes--l .grille-tete").evaluate_all("(xs) => xs.map((x) => Number(x.textContent)).filter((n) => n && n <= 12).sort((a, b) => a - b)")
        await vues.click()
        voir("sans rien de caché", await bulle.inner_text(), "Filtrez, masquez")
        await photo("vide")
        await K.press("Escape")
        # Filtrer les maternelles, masquer deux colonnes, garder.
        await va("D3")
        await K.press("Control+l")
        await f.locator(".bouton-filtre").nth(3).click()
        await pg.wait_for_timeout(200)
        await photo("filtre")
        await f.locator(".filtre-colonne__liste label", has_text="Primaire").click()
        await f.get_by_role("button", name="Filtrer", exact=True).last.click()
        await va("F3:G3")
        await bouton("Lignes et colonnes, figer, notes")
        await f.locator(".menu-texte__entree", has_text="Masquer les colonnes").click()
        await vues.click()
        await f.get_by_label("Garder ce que je vois sous le nom").fill("Sans les primaires")
        await photo("garder")
        await f.get_by_role("button", name="Garder", exact=True).click()
        await pg.wait_for_timeout(200)
        voir("vue active", await vues.inner_text(), "Sans les primaires")
        await photo("gardee")
        filtrees = await lignes()
        await f.get_by_role("button", name="Toute la feuille").click()
        await pg.wait_for_timeout(200)
        voir("toute la feuille", [len(await lignes()) > len(filtrees), await vues.inner_text()], [True, "Vues"])
        await vues.click()
        await f.locator(".bulle-vues__choix", has_text="Sans les primaires").click()
        await pg.wait_for_timeout(200)
        voir("vue retrouvée", await lignes(), filtrees)
        await photo("retrouvee")
        await vues.click()
        await f.get_by_role("button", name="Renommer « Sans les primaires »").click()
        await K.type("Maternelles et élémentaires")
        await K.press("Enter")
        await pg.wait_for_timeout(150)
        voir("renommée", await vues.inner_text(), "Maternelles et élémentaires")
        await photo("renommee")
        await f.get_by_role("button", name="Retirer « Maternelles et élémentaires »").click()
        await pg.wait_for_timeout(150)
        voir("retirée", await f.locator(".bulle-vues__choix").count(), 1)
        await b.close()
    print("FAUTES", FAUTES)
    sys.exit(1 if FAUTES else 0)


asyncio.run(main())
