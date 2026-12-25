"""
§BANC-CALCULER-VERIFIER — Formules en français courant et volet « Résumer et vérifier » (version 0.116.0).
python3 outils/banc/essai_calculer_verifier.py [largeur] [sombre] ; captures dans /tmp/verifier-*.png
"""
import asyncio
import sys
from playwright.async_api import async_playwright
from sources import BANC as B, CHROME, sources

L = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1366)
SOMBRE = "sombre" in sys.argv
OUT = f"/tmp/verifier-{L}{'-sombre' if SOMBRE else ''}"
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

        case = lambda: barre.input_value()

        # Des données fictives, avec leurs petits défauts, loin de celles du classeur.
        LIGNES = [["École", "Commune", "CM1", "CM2", "Classes", "Par classe"],
                  ["Les Tilleuls", "Dreux", "20", "24", "2", "=(N21+O21)/P21"],
                  ["Le Bourg", " LUISANT", "10", "'12", "1", "=(N22+O22)/P22"],
                  ["Jules-Ferry", "Dreux", "30", "27", "2", "28,5"],
                  ["Les Prés", "Nogent", "8", "9", "1", "=(N24+O24)/P24"],
                  ["Les Prés", "Nogent", "8", "9", "1", "=(N25+O25)/P25"]]
        await va("L20")
        for i, ligne in enumerate(LIGNES):
            await va(f"L{20 + i}")
            for t in ligne:
                await K.type(t)
                await K.press("Tab")
        listes = f.locator(".est-comprise")

        # Le français courant, sur des données ordinaires.
        await va("S21")
        await K.type("= moyenne CM1")
        await listes.wait_for()
        voir("compris", await listes.inner_text(), "La moyenne de « CM1 »")
        voir("résultat avant d'écrire", await listes.locator("strong").first.inner_text(), "15,2")
        await photo("francais")
        await K.press("Enter")
        await va("S21")
        voir("formule écrite", await case(), "=MOYENNE(N21:N25)")
        await va("S22")
        await K.type("=somme CM1 si commune = d")
        await pg.wait_for_timeout(100)
        voir("valeur proposée", await listes.inner_text(), "« Dreux »")
        await photo("condition")
        await K.press("Tab")
        voir("prise, pas encore validée", await case(), '=SOMME.SI.ENS(N21:N25;M21:M25;"Dreux")')
        await K.press("Enter")
        await va("S23")
        await K.type("= moyenne CP")
        await pg.wait_for_timeout(100)
        voir("colonne inconnue", await f.locator(".aide-fonction").inner_text(), "« CP »")
        await photo("inconnue")
        await K.press("Escape")
        voir("rien d'écrit", await case(), "")
        await va("R21")
        await K.type("=N21/P21")
        voir("une vraie formule reste tranquille", await listes.count(), 0)
        await K.press("Escape")
        await barre.click()
        await K.type("=nombre d'écoles à Dreux")
        await pg.wait_for_timeout(100)
        voir("dans la barre aussi", await listes.locator("strong").first.inner_text(), "2")
        await K.press("Escape")
        await K.press("Escape")

        # Le volet.
        await va("N22")
        await bouton("Annuaire des écoles, trier, filtrer, cases à cocher, règles")
        await entree("Résumer et vérifier")
        v = f.locator(".volet-tableur")
        await v.wait_for()
        await photo("volet")
        voir("résumé", await v.locator("section").nth(0).inner_text(), "CM1")
        voir("moyenne", await v.locator(".resume-chiffres").inner_text(), "15,2")
        n = await v.locator("section").nth(1).inner_text()
        for t in ("espaces en trop", "écrit comme du texte", "en majuscules", "répète une ligne"):
            voir("à nettoyer", n, t)
        await v.get_by_role("button", name="Tout corriger").click()
        await pg.wait_for_timeout(150)
        voir("reste les majuscules", await v.locator(".a-nettoyer").count(), 2)
        await va("O22")
        voir("nombre converti", await case(), "12")
        await v.get_by_role("button", name="Récrire").click()
        await va("M22")
        voir("nom récrit", await case(), "Luisant")
        await v.locator(".a-nettoyer").get_by_role("button", name="Surligner").click()
        await photo("doublon")
        e = v.locator(".formule-suspecte", has_text="Q23")
        voir("nombre parmi des formules", await e.inner_text(), "ne changera plus")
        await e.get_by_role("button", name="Corriger").click()
        await pg.wait_for_timeout(100)
        voir("corrigé", await case(), "=(N23+O23)/P23")
        await va("M22")
        await pg.wait_for_timeout(100)
        voir("valeurs fréquentes", await v.locator(".resume-frequentes li").count(), 3)
        await photo("frequentes")
        print("FAUTES", FAUTES)
        await b.close()

asyncio.run(main())
