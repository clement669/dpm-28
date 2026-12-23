"""
§BANC-CALCULER-DEUX — Calculer à plusieurs (version 0.112.0) : deux postes côte à côte sur le même classeur. Se voir,
écrire chacun de son côté, insérer une ligne pendant que l'autre remplit une case, écrire au même endroit au même
moment, relire l'historique, revenir en arrière.
python3 outils/banc/essai_calculer_deux.py [largeur d'un poste] [sombre] ; captures dans /tmp/deux-*.png
"""
import asyncio
import sys
from playwright.async_api import async_playwright
from sources import BANC as B, CHROME, sources

L = next((int(a) for a in sys.argv[1:] if a.isdigit()), 1366)
SOMBRE = "sombre" in sys.argv
OUT = f"/tmp/deux-{L}{'-sombre' if SOMBRE else ''}"
FAUTES = []


def voir(quoi, lu, attendu):
    bon = attendu in lu if isinstance(attendu, str) and isinstance(lu, str) and attendu else lu == attendu
    print("ok   " if bon else "FAUX ", quoi, ":", repr(lu)[:140], "" if bon else f"(attendu {attendu!r})")
    if not bon:
        FAUTES.append(quoi)


class Poste:
    def __init__(self, pg, sel):
        self.pg, self.sel, self.f = pg, sel, pg.frame_locator(sel)
        self.barre = self.f.locator(".barre-formule .champ-formule__texte")
        self.lieu = self.f.locator(".barre-formule__lieu")

    async def cadre(self):
        return await (await self.pg.query_selector(self.sel)).content_frame()

    async def va(self, a):
        await self.lieu.click()
        await self.lieu.fill(a)
        await self.pg.keyboard.press("Enter")
        await self.pg.wait_for_timeout(60)

    async def ecrit(self, a, t, fin="Enter"):
        await self.va(a)
        await self.pg.keyboard.type(t)
        if fin:
            await self.pg.keyboard.press(fin)

    async def lit(self, a):
        await self.va(a)
        return await self.barre.input_value()

    async def photo(self, nom):
        await (await self.cadre()).evaluate("() => window.scrollTo(0, 0)")
        await self.pg.locator(self.sel).screenshot(path=f"{OUT}-{nom}.png")


async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--lang=fr-FR"])
        H = 768 if L < 1900 else 1080
        ctx = await b.new_context(viewport={"width": L * 2 + 40, "height": H + 60}, locale="fr-FR", timezone_id="Europe/Paris", color_scheme="dark" if SOMBRE else "light")
        await sources(ctx, [])
        pg = await ctx.new_page()
        pg.set_default_timeout(8000)
        pg.on("pageerror", lambda e: FAUTES.append("ERREUR " + str(e)[:300]))
        await pg.goto(B + "?etat=complet&admin=oui&secteurs=oui&deux=oui")
        await pg.add_style_tag(content=f"#cadres {{ display: flex !important; }} iframe {{ flex: 0 0 {L}px !important; width: {L}px !important; height: {H}px !important; }}")
        await pg.wait_for_timeout(3500)
        moi, elle = Poste(pg, "#widget"), Poste(pg, "#widget2")
        for x in (moi, elle):
            c = await x.cadre()
            if SOMBRE:
                await c.evaluate("() => document.documentElement.setAttribute('data-fr-theme', 'dark')")
            await c.evaluate("() => location.hash = '#/classeurs/1'")
            await x.f.locator(".grille").wait_for()
        await pg.wait_for_timeout(2500)
        voir("chacun voit l'autre", (await moi.f.locator(".classeur-tete__presents .avatar").count(), await elle.f.locator(".classeur-tete__presents .avatar").count()), (1, 1))

        await elle.ecrit("E4", "75")
        await pg.wait_for_timeout(700)
        voir("sa saisie arrive et tout se recalcule", await moi.f.locator(".case__texte", has_text="1045").count(), 1)
        voir("sa case est encadrée à son nom", await moi.f.locator(".grille-collegue > span").all_inner_texts(), ["Hélène"])
        await pg.wait_for_timeout(1500)
        await moi.photo("presence")

        # Je remplis une case ; elle insère une ligne au-dessus.
        await moi.ecrit("K8", "=E8*2", None)
        await elle.va("A3")
        c2 = await elle.cadre()
        await elle.va("3:3")
        await pg.keyboard.press("Control++")
        await pg.wait_for_timeout(900)
        voir("ma saisie a suivi sa ligne", await moi.barre.input_value(), "=E9*2")
        await moi.barre.click()
        await pg.keyboard.press("Enter")
        await pg.wait_for_timeout(700)
        voir("elle est au bon endroit", (await moi.lit("K9"), await elle.lit("K9")), ("=E9*2", "=E9*2"))

        # Tous les deux dans la même case, au même moment.
        await moi.ecrit("L2", "le mien", None)
        await elle.ecrit("L2", "le sien", None)
        c1 = await moi.cadre()
        # Les deux cadres partagent la même page : un seul script valide chez l'un puis chez l'autre, sans réception entre les deux.
        await pg.evaluate("() => ['widget', 'widget2'].forEach((i) => document.getElementById(i).contentDocument.querySelector('[aria-label=\"Valider la saisie\"]').click())")
        await pg.wait_for_timeout(1200)
        a, z = await moi.lit("L2"), await elle.lit("L2")
        voir("même contenu des deux côtés", a == z and a in ("le mien", "le sien"), True)
        voir("les deux sont prévenus", (await moi.f.locator(".classeur-conflit").count(), await elle.f.locator(".classeur-conflit").count()), (1, 1))
        await moi.photo("conflit")
        await moi.f.locator(".classeur-conflit [aria-label=Fermer]").click(timeout=1500)

        # L'historique, puis le retour en arrière.
        await moi.f.get_by_role("button", name="Historique").click()
        await moi.f.locator(".histoire__moment").first.wait_for()
        voir("l'historique nomme les deux", "Hélène" in " ".join(await moi.f.locator(".histoire__moment strong").all_inner_texts()), True)
        await moi.f.locator(".histoire__moment").last.click()
        await pg.wait_for_timeout(500)
        voir("le classeur d'alors, sans la ligne ajoutée", await moi.f.locator(".classeur-regard").inner_text(), "Lecture seule")
        await moi.photo("historique")
        await moi.f.get_by_role("button", name="Revenir à cette version").click()
        await moi.f.locator(".fenetre__actions").get_by_role("button", name="Revenir à cette version").click()
        await pg.wait_for_timeout(1200)
        voir("revenu pour les deux", (await moi.lit("L2"), await elle.lit("L2")), ("", ""))
        await moi.va("A1")
        await pg.keyboard.press("Control+z")
        await pg.wait_for_timeout(1000)
        voir("annulé pour les deux", (await moi.lit("L2"), await elle.lit("L2")), (a, a))

        # Dans la liste, on voit qui y est ; en partant, on disparaît.
        await c1.evaluate("() => location.hash = '#/classeurs'")
        await pg.wait_for_timeout(1200)
        voir("la liste montre qui y est", await moi.f.locator(".procedure-carte__presents").count(), 1)
        await moi.photo("liste")
        voir("je ne suis plus sur le classeur", await elle.f.locator(".classeur-tete__presents").count(), 0)
        await b.close()
    print("FAUTES :", FAUTES)
    sys.exit(1 if FAUTES else 0)

asyncio.run(main())
