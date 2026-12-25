"""
§BANC-CALCULER-ECOLES — L'annuaire dans le tableur (version 0.115.0) : liste selon des critères, colonnes complétées,
une école donnée par donnée, tableau actualisé, aperçu sous la souris.
python3 outils/banc/essai_calculer_ecoles.py [largeur] [sombre] ; captures dans /tmp/ecoles-*.png
"""
import asyncio
import sys
from playwright.async_api import async_playwright
from sources import BANC as B, CHROME, sources

L = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1366)
SOMBRE = "sombre" in sys.argv
OUT = f"/tmp/ecoles-{L}{'-sombre' if SOMBRE else ''}"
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

        async def tete(lettre, bouton_="left", dx=0):
            """Le milieu de l'en-tête d'une colonne, à l'écran."""
            b_ = await f.locator(".grille-tetes--c .grille-tete").filter(has_text=lettre).first.bounding_box()
            return b_["x"] + b_["width"] / 2 + dx, b_["y"] + b_["height"] / 2

        # Une liste d'écoles d'une commune, posée loin des données.
        await va("L20")
        await bouton("Annuaire des écoles, trier, filtrer, cases à cocher, règles")
        await entree("Annuaire des écoles")
        await f.locator(".volet-ecoles__onglets").wait_for()
        await pg.wait_for_timeout(500)
        voir("onglet de départ", await f.locator(".volet-ecoles__onglets [aria-pressed=true]").inner_text(), "Une liste")
        statut = f.locator(".volet-ecoles__pied [role=status]")
        voir("toutes les écoles", await statut.inner_text(), "5 écoles")
        await f.locator(".criteres-ecole").get_by_label("Commune", exact=True).select_option("Chartres")
        voir("trois à Chartres", await statut.inner_text(), "3 écoles")
        await bouton("Ajouter un critère")
        await f.locator(".critere-ecole").nth(2).locator("input").fill("100")
        voir("une de plus de 100 élèves", await statut.inner_text(), "1 école")
        await photo("criteres")
        await f.get_by_role("button", name="Retirer le critère Élèves").click()
        await bouton("Sur une nouvelle feuille")
        await pg.wait_for_timeout(300)
        voir("nouvelle feuille", await f.locator(".onglet-feuille.est-active, [role=tab][aria-selected=true]").first.inner_text(), "Écoles")
        voir("à jour", await f.locator(".actualiser-ecoles").inner_text(), "à jour")
        await photo("liste")

        # Une valeur changée à la main se voit, puis s'actualise.
        await va("E3")
        await K.type("999")
        await K.press("Enter")
        await va("E3")
        voir("une case diffère", await f.locator(".actualiser-ecoles").inner_text(), "1 case diffère")
        await f.get_by_role("button", name="Actualiser").click()
        await pg.wait_for_timeout(200)
        voir("remise à jour", "999" in await f.locator(".barre-formule .champ-formule__texte").input_value(), False)

        # Des colonnes complétées.
        await bouton("Compléter")
        await f.locator(".choix-champs").get_by_label("Circonscription", exact=True).check()
        await f.locator(".choix-champs").get_by_label("Téléphone", exact=True).check()
        await photo("completer")
        await f.get_by_role("button", name="Ajouter 2 colonnes à droite").click()
        await pg.wait_for_timeout(300)
        await va("F1")
        voir("colonne ajoutée", await barre.input_value(), "Téléphone")

        # Une école, donnée par donnée.
        await va("B12")
        await bouton("Une école")
        await f.get_by_label("Chercher un établissement").fill("coquelicots")
        await f.locator(".volet-ecoles .liste-fonctions button").first.click()
        await photo("une")
        await f.locator(".donnees-ecole button", has_text="Élèves").first.click()
        await pg.wait_for_timeout(150)
        voir("la case suivante est prête", await lieu.input_value(), "C12")
        await va("B12")
        voir("la donnée est écrite", await barre.input_value(), "87")
        await f.locator(".volet-tableur__tete button").click()

        # La souris s'arrête sur un UAI.
        x, y = await tete("A")
        r = await f.locator(".case", has_text="0289901A").first.bounding_box()
        await pg.mouse.move(r["x"] + 200, r["y"] + 8)
        await pg.mouse.move(r["x"] + 20, r["y"] + 8, steps=4)
        await pg.wait_for_timeout(900)
        voir("aperçu", await f.locator(".apercu-ecole").inner_text(), "Tilleuls")
        await photo("apercu")
        await pg.mouse.move(r["x"] + 60, r["y"] + 60, steps=4)
        await pg.wait_for_timeout(400)
        voir("on peut rejoindre l'aperçu", await f.locator(".apercu-ecole a").count(), 1)
        await b.close()
    print("FAUTES :", FAUTES)


asyncio.run(main())
