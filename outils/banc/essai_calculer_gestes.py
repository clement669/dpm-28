"""
§BANC-CALCULER-GESTES — Le lot « gestes du quotidien » du tableur (version 0.113.0) : couleurs assorties, bordures,
cases à cocher, figer par l'en-tête, plein écran, impression.
python3 outils/banc/essai_calculer_gestes.py [largeur] [sombre] ; captures dans /tmp/gestes-*.png
"""
import asyncio
import sys
from playwright.async_api import async_playwright
from sources import BANC as B, CHROME, sources

L = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1366)
SOMBRE = "sombre" in sys.argv
OUT = f"/tmp/gestes-{L}{'-sombre' if SOMBRE else ''}"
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

        # Couleurs : un fond foncé rend le texte clair, et les teintes proposées suivent.
        await va("I3:K3")
        await K.type("Suivi")
        await K.press("Control+Enter")
        await bouton("Couleur de fond")
        await f.locator(".palette-tableur__pastille[title='Vert émeraude foncé']").click()
        voir("texte passé en clair", await aide.inner_text(), "passé en clair")
        await bouton("Couleur du texte")
        voir("première couleur proposée", await f.locator(".palette-tableur__pastilles--grandes button").first.get_attribute("title"), "Vert émeraude pâle")
        await pg.screenshot(path=OUT + "-couleurs.png")
        await K.press("Escape")

        # Bordures : un contour épais bleu, puis l'intérieur en pointillés, sans fermer la fenêtre.
        await va("I5:K8")
        await bouton("Bordures")
        await f.get_by_role("radio", name="Épais").click()
        await f.locator(".menu-texte__entree", has_text="Couleur :").click()
        await f.locator(".palette-tableur__pastille[title='Bleu France foncé']").click()
        await f.get_by_role("button", name="Contour", exact=True).click()
        await f.get_by_role("radio", name="Pointillés").click()
        await f.get_by_role("button", name="Intérieur", exact=True).click()
        await pg.screenshot(path=OUT + "-bordures.png")
        voir("contour bleu et épais", await fr.evaluate("() => [...document.querySelectorAll('.case-bords')].some((e) => getComputedStyle(e).borderTopColor === 'rgb(0, 0, 145)' && getComputedStyle(e).borderTopWidth === '3px')"), True)
        await K.press("Escape")

        # Cases à cocher : « x » devient coché, le vide décoché ; clic, barre d'espace, saisie.
        await va("L10")
        await K.type("x")
        await K.press("Enter")
        await va("L10:L13")
        await bouton("Annuaire des écoles, trier, filtrer, cases à cocher, règles")
        await entree("Cases à cocher")
        voir("quatre cases, une cochée", (await f.locator(".coche--case").count(), await f.locator(".coche.est-cochee").count()), (4, 1))
        await f.locator(".coche--case").nth(1).click()
        await pg.wait_for_timeout(80)
        voir("cochée au clic", (await barre.input_value(), await lieu.input_value()), ("VRAI", "L11"))
        await K.press("ArrowDown")
        await K.press(" ")
        voir("cochée à la barre d'espace", await barre.input_value(), "VRAI")
        await va("M10:M13")
        await bouton("Annuaire des écoles, trier, filtrer, cases à cocher, règles")
        await entree("Boutons à bascule")
        await f.locator(".coche--bascule").first.click()
        await va("N10")
        await K.type("=NB.SI(L10:M13;VRAI)")
        await K.press("Enter")
        await va("N10")
        voir("comptées par une formule", await f.locator(".case__texte", has_text="4").count() > 0, True)

        # Figer par l'en-tête d'une ligne.
        g = await f.locator(".grille").bounding_box()
        await pg.mouse.click(g["x"] + 15, g["y"] + 22 + 50, button="right")
        await pg.wait_for_timeout(200)
        await pg.screenshot(path=OUT + "-figer.png")
        await entree("Figer les lignes 1 à 2")
        await pg.mouse.move(g["x"] + 400, g["y"] + 200)
        await pg.mouse.wheel(0, 900)
        await pg.wait_for_timeout(200)
        voir("deux lignes figées", await f.locator(".grille-fige--l").count(), 1)
        await pg.mouse.wheel(0, -2000)

        # Impression : la feuille, puis la sélection.
        await va("A1")
        await K.press("Control+p")
        await f.locator(".imprimer-tableur__page").first.wait_for()
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT + "-imprimer.png")
        await fr.evaluate("() => { window.print = () => { window.imprimees = document.querySelectorAll('#impression-tableur .page-tableur').length; window.dispatchEvent(new Event('afterprint')); }; }")
        await f.locator(".imprimer-tableur__reglages .fr-btn").click()
        await pg.wait_for_timeout(500)
        voir("pages envoyées à l'imprimante", await fr.evaluate("() => window.imprimees") > 0, True)
        voir("la feuille d'impression est repartie", await f.locator("#impression-tableur").count(), 0)
        await K.press("Escape")
        await pg.wait_for_timeout(300)

        # Plein écran, menu flottant, retour.
        await bouton("Plein écran")
        await pg.wait_for_timeout(400)
        voir("en-tête effacé", (await f.locator(".classeur-tete").is_visible(), await f.locator(".barre__marque").is_visible()), (False, False))
        await pg.screenshot(path=OUT + "-plein.png")
        await f.locator(".burger").click()
        await pg.wait_for_timeout(400)
        await pg.screenshot(path=OUT + "-plein-menu.png")
        voir("le menu est là", await f.locator(".panneau--menu").is_visible(), True)
        await K.press("Escape")
        await pg.wait_for_timeout(300)
        if await f.get_by_role("button", name="Quitter le plein écran").count():
            await bouton("Quitter le plein écran")
        voir("en-tête revenu", await f.locator(".classeur-tete").is_visible(), True)
        await b.close()
    print("FAUTES :", FAUTES)
    sys.exit(1 if FAUTES else 0)

asyncio.run(main())
