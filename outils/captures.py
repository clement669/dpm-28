"""
Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.

§CAPTURES — Les captures d'écran de la documentation intégrée (public/aide/captures).

Elles sont prises sur le banc d'essai, avec des données fictives : aucune donnée réelle n'y figure,
et il n'en doit jamais figurer. Chaque capture correspond à une image citée dans un article de
src/aide ; les tests du lot 8 vérifient qu'aucune ne manque.

À rejouer à chaque version qui change l'interface, y compris pour une retouche d'une fonction
ancienne : une capture périmée égare plus sûrement qu'une capture absente.
    npm run dev                      # dans un premier terminal
    python3 outils/captures.py       # nécessite : pip install playwright ; playwright install chromium
Une seule page :  python3 outils/captures.py calculer (les captures du tableur, en quelques secondes).
Option : CHROME=/chemin/vers/chrome pour utiliser un Chrome déjà installé.
"""
import asyncio
import os
import re
import sys
from pathlib import Path

from playwright.async_api import async_playwright

BANC = os.environ.get("BANC", "http://localhost:5173/banc-essai/")
SORTIE = Path(__file__).resolve().parent.parent / "public" / "aide" / "captures"


async def calculer(page, w, aller, capturer):
    """0.111.0 : le tableur. Une formule expliquée, les fonctions proposées, une règle de couleur."""
    async def va(a):
        await w.locator(".barre-formule__lieu").fill(a)
        await w.locator(".barre-formule__lieu").press("Enter")
        await page.wait_for_timeout(100)
    await aller("#/classeurs/1", 1500)
    await va("E12")
    await page.wait_for_timeout(300)
    await capturer("calculer")
    await va("B14")
    await page.keyboard.type("=som", delay=20)
    await page.wait_for_timeout(400)
    await capturer("calculer-formule")
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")
    await va("E2:E11")
    await w.get_by_role("button", name="Annuaire des écoles, trier, filtrer, cases à cocher, règles").click()
    await w.locator(".menu-texte__entree", has_text="conditionnelle").click()
    await w.locator(".volet-forme input").first.fill("100")
    await w.locator(".volet-forme [type=submit]").click()
    await w.locator("body").evaluate("() => { window.scrollTo(0, 0); document.querySelectorAll('.volet-tableur, .volet-tableur *').forEach((e) => { e.scrollTop = 0; }); }")
    await page.wait_for_timeout(500)
    await capturer("calculer-regles")
    # 0.113.0 : les couleurs lisibles sur un fond, et l'aperçu avant impression.
    await w.locator(".volet-tableur__tete button").click()
    await va("B1")
    await w.get_by_role("button", name="Couleur du texte", exact=True).click()
    await page.wait_for_timeout(400)
    await capturer("calculer-couleurs")
    await page.keyboard.press("Escape")
    await va("A1")
    await page.keyboard.press("Control+p")
    await w.locator(".imprimer-tableur__page").first.wait_for()
    await page.wait_for_timeout(500)
    await capturer("calculer-imprimer")
    await page.keyboard.press("Escape")
    # 0.114.0 : un tableau et ses réglages, puis deux rabats.
    await va("C5")
    await w.locator(".grille-propose button").first.click()
    await page.wait_for_timeout(300)
    await w.get_by_role("button", name="Tableau", exact=True).click()
    await page.wait_for_timeout(400)
    await capturer("calculer-tableau")
    await page.keyboard.press("Escape")
    for a, nom in (("C1:D1", "Écoles"), ("E1:G1", "Données élèves")):
        await va(a)
        await w.get_by_role("button", name="Lignes et colonnes, figer, notes").click()
        await w.locator(".menu-texte__entree", has_text="sous un rabat").first.click()
        await w.get_by_label("Nom du rabat").fill(nom)
        await page.keyboard.press("Enter")
        await page.wait_for_timeout(150)
    await w.get_by_role("button", name="Replier Écoles").click()
    await va("B3")
    await page.wait_for_timeout(400)
    await capturer("calculer-rabats")
    # 0.115.0 : une liste d'écoles choisie par critères.
    await va("A20")
    await w.get_by_role("button", name="Annuaire des écoles, trier, filtrer, cases à cocher, règles").click()
    await w.locator(".menu-texte__entree", has_text="Annuaire des écoles").first.click()
    await w.locator(".volet-ecoles__onglets button", has_text="Une liste").click()
    await w.locator(".criteres-ecole").get_by_label("Commune", exact=True).select_option("Chartres")
    await w.locator("body").evaluate("() => { window.scrollTo(0, 0); document.querySelectorAll('.volet-tableur, .volet-tableur *').forEach((e) => { e.scrollTop = 0; }); }")
    await page.wait_for_timeout(500)
    await capturer("calculer-ecoles")
    # 0.116.0 : une phrase comprise, puis le résumé d'une colonne.
    await w.locator(".volet-tableur__tete button").click()
    await w.get_by_role("button", name="Montrer Écoles").click()
    await va("E14")
    await page.keyboard.type("= moyenne élèves si genre = primaire", delay=10)
    await w.locator(".est-comprise").wait_for()
    await page.wait_for_timeout(300)
    await capturer("calculer-francais")
    await page.keyboard.press("Escape")
    await page.keyboard.press("Escape")
    # 0.119.0 : un graphique tout fait, avec son volet.
    await va("E5")
    await w.get_by_role("button", name="Ajouter un graphique").click()
    await w.locator(".graphique").wait_for()
    await capturer("calculer-graphique")
    await w.locator(".graphique").press("Delete")
    await w.locator(".volet-tableur__tete button").click()
    await w.locator(".grille").evaluate("(e) => { for (const x of [e, ...e.querySelectorAll('*')]) if (x.scrollLeft) x.scrollLeft = 0; }")
    # 0.120.0 : une vue gardée, puis la feuille entière remise.
    await va("F5:G5")
    await w.get_by_role("button", name="Lignes et colonnes, figer, notes").click()
    await w.locator(".menu-texte__entree", has_text="Masquer les colonnes").click()
    await w.get_by_role("button", name="Vues de la feuille").click()
    await w.get_by_label("Garder ce que je vois sous le nom").fill("Sans les classes")
    await w.get_by_role("button", name="Garder", exact=True).click()
    await capturer("calculer-vues")
    await w.get_by_role("button", name="Toute la feuille").click()
    for a, t in (("C4", "ÉCOLE DU BOURG"), ("F6", "'5"), ("G8", "25,1")):
        await va(a)
        await page.keyboard.type(t)
        await page.keyboard.press("Enter")
    await va("D5")
    await w.get_by_role("button", name="Annuaire des écoles, trier, filtrer, cases à cocher, règles").click()
    await w.locator(".menu-texte__entree", has_text="Résumer et vérifier").click()
    await w.locator("body").evaluate("() => window.scrollTo(0, 0)")
    await page.wait_for_timeout(500)
    await capturer("calculer-verifier")


async def calculer_document(navigateur):
    """0.117.0 : le tableau du classeur part dans un document de Rédiger, et y reste lié."""
    page = await navigateur.new_page(viewport={"width": 1100, "height": 760}, locale="fr-FR", timezone_id="Europe/Paris", device_scale_factor=1)
    import datetime
    await page.clock.install(time=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=1))).replace(hour=10, minute=0, second=0, microsecond=0))
    await page.goto(BANC + "?etat=complet")
    await page.wait_for_timeout(2800)
    w = page.frame_locator("#widget")

    async def photo(nom):
        await page.wait_for_timeout(500)
        await page.locator("#widget").screenshot(path=str(SORTIE / f"{nom}.png"), animations="disabled")
        print("capture :", nom)
    await w.locator("body").evaluate("() => { location.hash = '#/classeurs/1' }")
    await w.locator(".grille").wait_for()
    await page.wait_for_timeout(1200)
    await w.get_by_role("button", name="Fichier", exact=True).click()
    await w.locator(".menu-texte__entree", has_text="Insérer dans un document").click()
    await photo("calculer-document")
    await w.get_by_role("button", name="Créer le document").click()
    await w.locator(".procedure__texte table").wait_for()
    await page.wait_for_timeout(1500)
    await w.locator(".procedure__texte td").nth(12).click()
    await w.locator(".procedure__texte table").evaluate("(e) => window.scrollBy(0, e.getBoundingClientRect().top - 330)")
    await photo("documents-tableau")
    await page.close()


async def calculer_a_deux(navigateur):
    """0.112.0 : le tableur à plusieurs. Deux postes du banc côte à côte ; on photographie le premier."""
    page = await navigateur.new_page(viewport={"width": 2240, "height": 760}, locale="fr-FR", timezone_id="Europe/Paris", device_scale_factor=1)
    import datetime
    await page.clock.install(time=datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=1))).replace(hour=10, minute=0, second=0, microsecond=0))
    await page.goto(BANC + "?etat=complet&admin=oui&secteurs=oui&deux=oui")
    await page.add_style_tag(content="#cadres { display: flex !important; } iframe { flex: 0 0 1100px !important; width: 1100px !important; height: 740px !important; }")
    await page.wait_for_timeout(3000)
    moi, elle = page.frame_locator("#widget"), page.frame_locator("#widget2")
    for x in (moi, elle):
        await x.locator("body").evaluate("() => { location.hash = '#/classeurs/1' }")
        await x.locator(".grille").wait_for()
    await page.wait_for_timeout(1800)
    async def ecrire(x, a, t, fin=True):
        await x.locator(".barre-formule__lieu").fill(a)
        await x.locator(".barre-formule__lieu").press("Enter")
        await page.wait_for_timeout(100)
        await page.keyboard.type(t)
        if fin:
            await page.keyboard.press("Enter")
    async def photo(nom):
        await moi.locator("body").evaluate("() => window.scrollTo(0, 0)")
        await page.mouse.move(2235, 755)
        await page.wait_for_timeout(2000)
        await page.locator("#widget").screenshot(path=str(SORTIE / f"{nom}.png"), animations="disabled")
        print("capture :", nom)
    await ecrire(elle, "E4", "75")
    await page.wait_for_timeout(800)
    await ecrire(moi, "E10", "80")
    await page.wait_for_timeout(800)
    await ecrire(moi, "H7", "À revoir", False)
    await ecrire(elle, "H7", "À suivre", False)
    await page.evaluate("() => ['widget', 'widget2'].forEach((i) => document.getElementById(i).contentDocument.querySelector('[aria-label=\"Valider la saisie\"]').click())")
    await photo("calculer-plusieurs")
    await moi.locator(".classeur-conflit [aria-label=Fermer]").click()
    await moi.get_by_role("button", name="Historique").click()
    await moi.locator(".histoire__moment").last.click()
    await photo("calculer-historique")
    await page.close()


async def main():
    SORTIE.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        options = {"args": ["--lang=fr-FR"], **({"executable_path": os.environ["CHROME"]} if os.environ.get("CHROME") else {})}
        navigateur = await p.chromium.launch(**options)
        page = await navigateur.new_page(viewport={"width": 1100, "height": 760}, locale="fr-FR", timezone_id="Europe/Paris", device_scale_factor=1)
        # 0.88.0 : les captures se prennent à 10 h du jour, heure de Paris, quelle que soit l'heure réelle : le
        # statut automatique (§STATUT-AUTO) et les messages d'accueil ne dépendent plus du moment du lancement.
        import datetime
        dix_heures = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=1))).replace(hour=10, minute=0, second=0, microsecond=0)
        await page.clock.install(time=dix_heures)
        cadre = page.locator("#widget")
        # Lot 14 : sources de l'annuaire et fond de carte remplacés par des données fictives.
        fixtures = Path(__file__).resolve().parent.parent / "banc-essai" / "annuaire"
        def servir(fichier, type_="application/json"):
            async def f(route):
                await route.fulfill(status=200, content_type=type_, headers={"Access-Control-Allow-Origin": "*"}, body=(fixtures / fichier).read_bytes())
            return f
        await page.route(re.compile(r"https://data\.education\.gouv\.fr/.*fr-en-annuaire-education.*"), servir("education.json"))
        await page.route(re.compile(r"https://data\.education\.gouv\.fr/.*fr-en-ecoles-effectifs-nb_classes.*"), servir("effectifs.json"))
        await page.route(re.compile(r"https://data\.education\.gouv\.fr/.*fr-en-etablissements-fermes.*"), servir("fermees.json"))
        await page.route(re.compile(r"https://data\.education\.gouv\.fr/.*fr-en-college-effectifs-niveau-sexe-lv.*"), servir("colleges.json"))
        await page.route(re.compile(r"https://data\.education\.gouv\.fr/.*fr-en-ips-ecoles-ap2022.*"), servir("ips.json"))
        await page.route(re.compile(r"https://data\.education\.gouv\.fr/.*fr-en-territoires-educatifs-ruraux.*"), servir("ter.json"))
        await page.route(re.compile(r"https://api\.insee\.fr/melodi/.*"), servir("naissances.json"))
        await page.route(re.compile(r"https://data\.statistiques\.developpement-durable\.gouv\.fr/dido/.*"), servir("logements.json"))
        await page.route(re.compile(r"https://api-lannuaire\.service-public\.gouv\.fr/.*"), servir("mairies.json"))
        await page.route(re.compile(r"https://tabular-api\.data\.gouv\.fr/.*"), servir("maires.json"))
        await page.route(re.compile(r"https://data\.geopf\.fr/.*"), servir("tuile.png", "image/png"))
        # Lot 15 : contours des communes et Base Adresse Nationale (fictifs eux aussi).
        await page.route(re.compile(r"https://geo\.api\.gouv\.fr/departements/28/communes.*"), servir("communes.json"))
        await page.route(re.compile(r"https://api-adresse\.data\.gouv\.fr/.*"), servir("ban.json"))
        w = page.frame_locator("#widget")

        async def ouvrir(requete="", attente=2800):
            await page.goto(BANC + "?etat=complet" + requete)
            await page.wait_for_timeout(attente)

        async def aller(adresse, attente=1200):
            await w.locator("body").evaluate(f"() => {{ location.hash = '{adresse}' }}")
            await page.wait_for_timeout(attente)

        async def capturer(nom):
            await cadre.screenshot(path=str(SORTIE / f"{nom}.png"), animations="disabled")
            print("capture :", nom)

        await ouvrir()
        if "calculer" in sys.argv:
            await calculer(page, w, aller, capturer)
            await calculer_document(navigateur)
            await calculer_a_deux(navigateur)
            await navigateur.close()
            return
        await capturer("accueil")
        await aller("#/mes-dossiers")
        await capturer("dossiers-liste")
        await w.get_by_role("radio", name="Calendrier").click()
        await page.wait_for_timeout(900)
        await capturer("dossiers-calendrier")
        await aller("#/dossiers/1", 1500)
        await capturer("fiche")
        await w.locator(".documents").scroll_into_view_if_needed()
        await w.locator(".documents").screenshot(path=str(SORTIE / "documents.png"), animations="disabled")
        print("capture : documents")
        # Version 0.91.0 : les campagnes auprès des écoles (§CAMPAGNES), sur le dossier fictif « Enquête effectifs 1D ».
        await aller("#/dossiers/3", 1500)
        await w.locator(".campagnes").scroll_into_view_if_needed()
        await page.wait_for_timeout(400)
        # La barre du haut, collée, couvrirait le titre du bloc : je la cache le temps de la capture.
        await w.locator("body").evaluate("() => document.querySelector('.barre').style.visibility = 'hidden'")
        await w.locator(".campagnes").screenshot(path=str(SORTIE / "campagnes.png"), animations="disabled")
        await w.locator("body").evaluate("() => document.querySelector('.barre').style.visibility = ''")
        print("capture : campagnes")
        await w.locator(".campagnes").get_by_role("button", name="Relancer les 3 qui n'ont pas répondu").click()
        await page.wait_for_timeout(900)
        await capturer("campagnes-relance")
        await w.locator(".fenetre").get_by_role("button", name="Annuler").click()
        await page.wait_for_timeout(500)
        await aller("#/dossiers/1", 1500)
        await w.get_by_role("button", name="Préparer l'édition suivante").click()
        await page.wait_for_timeout(700)
        await capturer("edition")
        await w.get_by_role("button", name="Annuler").click()
        await w.locator("body").evaluate("() => scrollTo(0, 0)")
        await w.get_by_role("button", name="Ajouter une situation à « Préparer la note au DASEN »").click()
        await page.wait_for_timeout(400)
        await w.get_by_role("radio", name="En attente de signature").click()
        await page.wait_for_timeout(500)
        await capturer("situation")
        await w.get_by_role("button", name="Fermer").click()
        await aller("#/")
        await w.get_by_role("button", name="Notifications").first.click()
        await page.wait_for_timeout(600)
        await capturer("notifications")
        await w.get_by_role("button", name="Notifications").first.click()
        await w.get_by_role("button", name="Une pause ? Une blague pour décompresser").click()
        await page.wait_for_timeout(4300)
        await capturer("pause")
        await w.get_by_role("button", name="Fermer").click()
        await aller("#/reglages")
        await capturer("reglages")
        # Lot 10 : personnalisation
        await aller("#/")
        await w.get_by_role("button", name="Personnaliser l'accueil").click()
        await page.wait_for_timeout(500)
        await w.locator("body").evaluate("() => { document.querySelector('.personnaliser').scrollIntoView(); scrollBy(0, -96) }")
        await page.wait_for_timeout(300)
        await capturer("personnaliser")
        await w.get_by_role("button", name="Terminer").click()
        await aller("#/profil")
        await w.get_by_role("radio", name="Emoji").click()
        await page.wait_for_timeout(300)
        await w.get_by_role("radio", name="🦉").click()
        await w.get_by_role("radio", name="Glycine").click()
        await page.wait_for_timeout(700)
        await w.locator(".choix-avatar").screenshot(path=str(SORTIE / "avatar.png"), animations="disabled")
        print("capture : avatar")
        # Lot 11 : congés et calendrier
        await aller("#/conges/2", 1500)
        await capturer("conges")
        await aller("#/calendrier", 1500)
        await capturer("calendrier")
        # Lot 13 : congés de toute une année, courriel
        await ouvrir("&admin=oui")
        await aller("#/conges", 1500)
        await w.get_by_role("button", name="Préparer l'ouverture").click()
        await page.wait_for_timeout(600)
        await capturer("conges-annee")
        await w.get_by_role("button", name="Annuler").click()
        await aller("#/dossiers/1", 1500)
        await w.get_by_role("button", name="Envoyer un point sur ce dossier par courriel").click()
        await page.wait_for_timeout(600)
        await capturer("courriel")
        await w.get_by_role("button", name="Annuler").click()
        # Lot 14 : annuaire, fiche ouverte
        await aller("#/annuaire", 1500)
        await w.locator("body").evaluate("() => location.hash = '#/annuaire/' + encodeURIComponent('mairie:banc-mairie-1')")
        await page.wait_for_timeout(1200)
        await capturer("annuaire")
        # 0.30.0 : les effectifs du constat, sur la fiche d'une école (deux rentrées fictives).
        await w.locator("body").evaluate("() => location.hash = '#/annuaire/' + encodeURIComponent('uai:0289901A')")
        await page.wait_for_timeout(1200)
        await w.locator(".effectifs-ecole").scroll_into_view_if_needed()
        await page.wait_for_timeout(400)
        await capturer("annuaire-effectifs")
        # 0.33.0 : l'école dans le temps (données publiées fictives de 2009 à 2025, et le constat de 2026).
        await w.get_by_role("button", name="Voir dans le temps").click()
        await page.wait_for_timeout(1200)
        await capturer("annuaire-temps")
        await w.locator(".fenetre").get_by_role("button", name="Fermer").first.click()
        await page.wait_for_timeout(400)
        # Lot 15 : la carte, couche des secteurs de collège, un secteur choisi
        await ouvrir("&secteurs=oui")
        await aller("#/carte/zone/secteurs/0289904D", 2500)
        await w.locator("label", has_text="Secteurs de collège").click()
        await page.wait_for_timeout(2500)
        await capturer("carte")
        # 0.37.0 : l'évolution des élèves sur trois ans, en dégradé par commune lissé.
        await w.locator("label", has_text="Communes").first.click()
        await w.locator("label", has_text="Élèves").filter(has_text="pourcentage").click()
        await w.locator("label", has_text="Lisser avec les communes voisines").click()
        await page.wait_for_timeout(1500)
        await capturer("carte-evolution")
        await w.locator("label", has_text="Aucune").first.click()
        # Lot 18, refait en 0.86.0 : le correcteur dans Rédiger, une bulle ouverte sur une faute d'accord.
        # Sur un banc neuf (aucune image insérée), juste avant un nouveau départ : la phrase tapée ne reste
        # dans aucune autre capture.
        try:
            await aller("#/documents", 1200)
            await w.get_by_role("link", name="Compte rendu de la réunion de division").click()
            await w.locator(".procedure__texte").wait_for()
            await page.wait_for_timeout(1000)
            await w.locator(".procedure__texte > p").last.click()
            await page.keyboard.press("End")
            await page.keyboard.press("Enter")
            await page.keyboard.type("Les dossier de demande de dérogation doivent nous parvenir avant le 15 Janvier ; merci de prévoir un RDV.")
            faute = w.locator(".procedure__texte .cor", has_text="dossier").first
            await faute.wait_for(timeout=20000)
            await faute.evaluate("e => e.scrollIntoView({ block: 'center' })")
            await page.wait_for_timeout(300)
            await faute.click()
            await page.wait_for_timeout(700)
            await capturer("correcteur")
            await page.keyboard.press("Escape")
        except Exception as e:  # noqa: BLE001
            print("capture gardée (étape en échec) : correcteur :", str(e).splitlines()[0][:120])
            await page.keyboard.press("Escape")
        # Lot 16 : les courriers, rédigés sur leur feuille, à partir d'un modèle de l'équipe.
        await ouvrir()
        await aller("#/courriers", 2500)
        for i in range(3):
            await w.locator(".courriers-liste label").nth(i).click()
        await w.locator("label[for=par-commune]").click()
        await w.get_by_role("button", name=re.compile("Écrire le courrier")).click()
        await page.wait_for_timeout(1200)
        await w.locator("#modele-equipe").select_option(label="EILE : information des maires")
        await page.wait_for_timeout(1500)
        await capturer("courriers")
        # 0.86.0 : depuis 0.57, un courrier écrit s'ouvre dans Rédiger. Le modèle Word reste sur la page des
        # courriers ; le correcteur se montre dans Rédiger (plus bas). Une étape en échec garde son ancienne
        # image et n'arrête pas les autres (§CAPTURES-TOLERANCE).
        try:
            # Version 0.18.1 : une vraie lettre (fictive) transformée en modèle.
            await w.locator("label[for=source-word]").click()
            await w.locator(".zone-word__depot input").set_input_files(str(Path(__file__).resolve().parent.parent / "banc-essai" / "courriers" / "lettre-exemple.docx"))
            await w.locator(".modele-word__trouvailles").wait_for(timeout=15000)
            await page.wait_for_timeout(800)
            await w.locator(".modele-word__trouvailles").scroll_into_view_if_needed()
            await capturer("courriers-word")
        except Exception as e:  # noqa: BLE001
            print("capture gardée (étape en échec) : courriers-word :", str(e).splitlines()[0][:120])
            await page.keyboard.press("Escape")
        await aller("#/organigramme", 1500)
        await capturer("organigramme")
        # Version 0.20.1 : une note numérisée (fictive) jointe à un dossier, et ses dates.
        await aller("#/dossiers/1", 1500)
        await w.locator(".documents input[type=file]").set_input_files(str(Path(__file__).resolve().parent.parent / "banc-essai" / "ocr" / "note-numerisee.pdf"))
        await w.locator(".document", has_text="note-numerisee").locator(".document__meta", has_text="Texte reconnu").wait_for(timeout=60000)
        await w.get_by_role("button", name=re.compile("Placer les dates de « note")).click()
        await w.locator(".dates-trouvees").wait_for(timeout=60000)
        await page.wait_for_timeout(400)
        await capturer("numerisation")
        await page.keyboard.press("Escape")
        # Version 0.21.0 : un document avec l'en-tête de courrier (papier à en-tête fictif), le choix des agents, une image.
        await aller("#/documents", 1200)
        await w.get_by_role("link", name="Compte rendu de la réunion de division").click()
        await w.locator(".procedure__texte").wait_for()
        await page.wait_for_timeout(1000)
        await w.get_by_role("button", name=re.compile("Insérer l'en-tête")).click()
        await w.locator(".en-tete").wait_for()
        await w.locator(".en-tete__suivi").click()
        await w.locator(".bulle-flottante .choix-agents").wait_for()
        await w.locator(".choix-agents__agent", has_text="Julie").click()
        await page.wait_for_timeout(300)
        await page.keyboard.press("Escape")
        await w.locator(".procedure__texte > p").first.click()
        await w.locator(".en-tete").evaluate("e => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -170); }")
        await page.wait_for_timeout(500)
        await capturer("redaction-entete")
        await w.locator(".procedure__texte > p").last.click()
        await w.locator(".ruban--procedure input[type=file]").set_input_files(str(Path(__file__).resolve().parent.parent / "public" / "aide" / "captures" / "carte.png"))
        await w.locator(".image-ecrit img").wait_for(timeout=30000)
        await w.locator(".image-ecrit").click()
        await w.get_by_role("button", name="Texte à droite").click()
        await page.wait_for_timeout(300)
        await w.locator(".image-ecrit").evaluate("e => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -260); }")
        await page.wait_for_timeout(500)
        await capturer("redaction-image")
        # Version 0.20.2 : une procédure, avec une collègue (fictive) qui écrit dans le même paragraphe.
        await aller("#/procedures/1", 2000)
        collegue = """([titre, texte, presence]) => {
          const t = window.banc.tables;
          const taille = (n) => n.text !== undefined ? n.text.length : 2 + (n.content || []).reduce((s, x) => s + taille(x), 0);
          const etapes = [...t.get('EtapesProcedures').lignes.entries()].filter(([, l]) => l.Procedure === 1).sort((a, b) => a[0] - b[0]);
          let v = 0;
          for (const [, l] of etapes) { const n = JSON.parse(l.Etapes).length; if (l.Base === v) v += n; }
          const doc = JSON.parse(t.get('Procedures').lignes.get(1).Contenu);
          let pos = 0;
          for (const n of doc.content) { pos += taille(n); if (n.type === 'heading' && n.content[0].text === titre) break; }
          pos += 1;
          const signal = [...t.get('Signal').lignes.keys()][0];
          const quand = Math.floor(Date.now() / 1000);
          window.banc.appliquer([
            presence
              ? ['AddRecord', 'PresencesProcedures', null, { Procedure: 1, Email: 'helene.morin@ac-orleans-tours.fr', Client: 'capture', Selection: JSON.stringify({ ancre: pos + texte.length, tete: pos + texte.length, version: v }), Moment: quand }]
              : ['AddRecord', 'EtapesProcedures', null, { Procedure: 1, Base: v, Etapes: JSON.stringify([{ stepType: 'replace', from: pos, to: pos, slice: { content: [{ type: 'text', text: texte }] } }]), Client: 'capture', Auteur: 'helene.morin@ac-orleans-tours.fr', Moment: quand }],
            ['UpdateRecord', 'Signal', signal, { Direct: 'Procedures:1:' + Math.random() }],
          ]);
        }"""
        quand = w.locator(".procedure__texte h2", has_text="Quand").locator("xpath=following-sibling::p[1]")
        await quand.evaluate("p => { p.closest('.procedure__texte').focus(); const r = document.createRange(); r.selectNodeContents(p); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r); }")
        await page.keyboard.type(" Le calendrier précis figure dans la note de service.", delay=8)
        await page.wait_for_timeout(600)
        await page.evaluate(collegue, ["Quand", "Dès réception de la note de service. ", False])
        await page.evaluate(collegue, ["Quand", "Dès réception de la note de service. ", True])
        await page.wait_for_timeout(1500)
        await capturer("procedures")
        await aller("#/procedures", 1500)
        await capturer("procedures-liste")
        # Version 0.20.3 : un document nouveau, et le choix de son point de départ.
        await aller("#/documents", 1200)
        await w.get_by_role("button", name="Nouveau document").first.click()
        await w.locator("#nd-titre").fill("Compte rendu de la réunion de division du 8 décembre")
        await w.locator(".modele-document", has_text="Compte rendu de réunion").click()
        await page.mouse.move(0, 0)
        await page.wait_for_timeout(300)
        await capturer("documents-nouveau")
        await page.keyboard.press("Escape")
        # Version 0.20.0 : le registre du courrier départ.
        await aller("#/registre", 1500)
        await capturer("registre")
        # Version 0.22.0 : la boîte à outils, ouverte depuis la barre du bord droit.
        await aller("#/", 1200)
        await w.locator('.boite-barre__bouton[aria-label="Boîte à outils : tous les outils"]').click()
        await w.locator(".lateral .boite-carte").first.wait_for()
        await page.mouse.move(0, 0)
        await page.wait_for_timeout(600)
        await capturer("boite-a-outils")
        await page.keyboard.press("Escape")
        # 0.101.0 : Annoter une image, sur une capture fictive de l'accueil.
        try:
            await aller("#/outils/image-annoter", 1200)
            await w.locator(".boite-outil input[type=file]").first.set_input_files(os.path.abspath("banc-essai/images/capture-accueil.png"))
            svg = w.locator(".annoter-svg")
            await svg.wait_for(timeout=20000)
            await svg.evaluate("e => { e.closest('.annoter-toile').scrollIntoView({ block: 'start' }); window.scrollBy(0, -260); }")
            await page.wait_for_timeout(400)
            bb = await svg.bounding_box()
            pt = lambda fx, fy: (bb["x"] + bb["width"] * fx, bb["y"] + bb["height"] * fy)
            async def tirer(a, c):
                await page.mouse.move(*pt(*a)); await page.mouse.down(); await page.mouse.move(*pt(*c), steps=6); await page.mouse.up(); await page.wait_for_timeout(150)
            await tirer((0.55, 0.55), (0.36, 0.33))
            await w.locator(".annoter-outil[title^=Encadré]").click()
            await tirer((0.03, 0.12), (0.30, 0.25))
            await w.locator(".annoter-outil[title^=Numéro]").click()
            await page.mouse.click(*pt(0.04, 0.40)); await page.wait_for_timeout(150)
            await page.mouse.click(*pt(0.04, 0.57)); await page.wait_for_timeout(150)
            await w.locator(".annoter-outil[title^=Flouter]").click()
            await tirer((0.76, 0.02), (0.995, 0.08))
            await w.locator(".annoter-outil[title^=Texte]").click()
            await page.mouse.click(*pt(0.40, 0.66)); await page.wait_for_timeout(200)
            await page.keyboard.type("Cliquer ici pour valider")
            await page.keyboard.press("Enter")
            await page.mouse.move(0, 0)
            await page.wait_for_timeout(400)
            await capturer("boite-annoter-image")
        except Exception as e:
            print("capture boite-annoter-image impossible :", e)
        # 0.100.0 : Retoucher un PDF, sur la demande fictive : le titre cherché, retapé, en aperçu.
        try:
            await aller("#/outils/retoucher", 1200)
            await w.locator(".boite-outil input[type=file]").first.set_input_files(os.path.abspath("banc-essai/formulaires/demande-fictive.pdf"))
            await w.locator(".retoucher-page img").wait_for(timeout=60000)
            await w.locator("#retoucher-cherche").fill("sortie scolaire")
            await w.locator("#retoucher-cherche").press("Enter")
            await w.locator("#retoucher-texte").wait_for(timeout=10000)
            await w.locator("#retoucher-texte").fill("SORTIE PÉDAGOGIQUE")
            await w.locator(".retoucher-atelier").evaluate("e => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -170); }")
            await page.mouse.move(0, 0)
            await page.wait_for_timeout(600)
            await capturer("boite-retoucher")
        except Exception as e:
            print("capture boite-retoucher impossible :", e)
        # 0.99.0 : Convertir un document, sur la demande fictive (un PDF).
        try:
            await aller("#/outils/convertir", 1200)
            await w.locator(".boite-outil input[type=file]").first.set_input_files(os.path.abspath("banc-essai/formulaires/demande-fictive.pdf"))
            await w.locator(".convertir-carte").first.wait_for(timeout=30000)
            await page.mouse.move(0, 0)
            await page.wait_for_timeout(500)
            await capturer("boite-convertir")
        except Exception as e:
            print("capture boite-convertir impossible :", e)
        # 0.98.0 : Remettre le drapeau en couleurs, sur le courrier fictif scanné.
        try:
            await aller("#/outils/drapeau", 1200)
            await w.locator(".boite-outil input[type=file]").first.set_input_files(os.path.abspath("banc-essai/drapeau/courrier-fictif-scanne.png"))
            await w.locator(".drapeau-zoom img").first.wait_for(timeout=60000)
            await w.locator(".drapeau-atelier").evaluate("e => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -150); }")
            await page.mouse.move(0, 0)
            await page.wait_for_timeout(700)
            await capturer("boite-drapeau")
        except Exception as e:
            print("capture boite-drapeau impossible :", e)
        # 0.97.0 : Améliorer un scan, sur la note fictive numérisée, à la loupe.
        try:
            await aller("#/outils/ameliorer", 1200)
            await w.locator(".boite-outil input[type=file]").first.set_input_files(os.path.abspath("banc-essai/ocr/note-numerisee.png"))
            await w.locator(".ameliorer__vue--apres img").wait_for(timeout=60000)
            await w.get_by_role("button", name="Loupe : comparer de près").click()
            await page.wait_for_timeout(500)
            await w.locator(".ameliorer").evaluate("e => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); }")
            await w.locator(".ameliorer__defile").first.evaluate("e => { e.scrollTop = 180; e.scrollLeft = 120; }")
            await page.mouse.move(0, 0)
            await page.wait_for_timeout(600)
            await capturer("boite-ameliorer")
        except Exception as e:
            print("capture boite-ameliorer impossible :", e)
        # 0.96.0 : Créer un formulaire PDF, sur le formulaire fictif du banc ; un champ choisi.
        try:
            await aller("#/outils/formulaire", 1200)
            await w.locator(".boite-outil input[type=file]").first.set_input_files(os.path.abspath("banc-essai/formulaires/demande-fictive.pdf"))
            await w.locator(".formulaire-champ").first.wait_for(timeout=60000)
            await w.locator(".formulaire-champ", has_text="Date de la sortie").click()
            await page.mouse.move(0, 0)
            await page.wait_for_timeout(600)
            await capturer("boite-formulaire")
        except Exception as e:
            print("capture boite-formulaire impossible :", e)
        # 0.109.0 : Rapprocher deux tableaux, sur les deux classeurs fictifs.
        try:
            await aller("#/outils/rapprocher", 1200)
            for n in ["Enquete fictive.xlsx", "Effectifs fictifs.xlsx"]:
                await w.locator(".rapprocher input[type=file]").first.set_input_files(os.path.abspath("banc-essai/tableaux/" + n))
                await page.wait_for_timeout(900)
            await w.locator(".rapprocher-bilan").wait_for(timeout=10000)
            await w.locator(".rapprocher").evaluate("e => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); }")
            await page.mouse.move(0, 0)
            await page.wait_for_timeout(600)
            await capturer("boite-rapprocher")
        except Exception as e:
            print("capture boite-rapprocher impossible :", e)
        await calculer(page, w, aller, capturer)
        await calculer_document(navigateur)
        await calculer_a_deux(navigateur)
        # Version 0.26.0 : une liste partagée par une collègue (fictive).
        await aller("#/listes", 1200)
        await w.locator(".listes__lien", has_text="Écoles à relancer").click()
        await page.wait_for_timeout(800)
        await capturer("listes")
        # Version 0.29.0 : Rechercher partout (Ctrl K).
        await aller("#/", 1200)
        await w.locator(".rond.fr-icon-search-line").click()
        await w.locator(".console__saisie input").fill("luce")
        await page.wait_for_timeout(600)
        await capturer("recherche")
        await w.locator(".console__saisie input").press("Escape")
        # Version 0.27.0 : la messagerie chiffrée, une conversation avec une collègue (fictive) ;
        # 0.28.0 : un repère partagé (« Où j'en suis », depuis la fiche d'un dossier).
        await aller("#/dossiers/1", 1500)
        await w.locator(".tchat-bouton").click()
        await w.locator(".tchat-fenetre__action.fr-icon-chat-new-line").click()
        await w.locator(".tchat-recherche input").fill("Morin")
        await w.locator(".tchat-ligne__bouton").first.click()
        await w.locator(".tchat-nouvelle__pied button").click()
        await page.wait_for_timeout(1200)
        await w.locator(".tchat-conv__champ").fill("Bonjour Hélène, as-tu reçu les effectifs de Lucé ?")
        await w.locator(".tchat-conv__champ").press("Enter")
        await page.wait_for_timeout(900)
        await w.locator(".tchat-conv__champ").fill("Je les intègre ici dès ce soir.")
        await w.locator(".tchat-conv__plus").click()
        await w.locator(".tchat-menu__choix").first.click()
        await page.wait_for_timeout(1500)
        if await w.locator(".tchat-conv__suggestion-fermer").count():
            await w.locator(".tchat-conv__suggestion-fermer").click()
        await page.mouse.move(0, 0)
        await page.wait_for_timeout(500)
        await capturer("messagerie")
        await w.locator(".tchat-fenetre__action.fr-icon-subtract-line").click()
        # 0.87.0 : depuis la 0.86.0, la messagerie restée ouverte se rouvre au lancement ; on l'oublie ici,
        # sans quoi elle couvre les captures suivantes (et le bouton « Filtres » de la carte scolaire).
        await w.locator("body").evaluate("() => localStorage.removeItem('dpm-tchat-ouverte')")
        await ouvrir("&theme=sombre")
        await capturer("theme-sombre")
        await ouvrir("&role=Chef%20de%20division&bureau=Division")
        await aller("#/pilotage", 1500)
        await capturer("pilotage")
        await aller("#/indicateurs", 1800)
        await capturer("indicateurs")
        # 0.34.0 : la carte scolaire (écoles fictives de 2009 à 2025, constat de 2026), vue par
        # l'administrateur, qui saisit les seuils (0.35.1).
        await ouvrir("&admin=oui&secteurs=oui")
        await aller("#/carte-scolaire", 2500)
        await w.get_by_role("button", name="Filtres").click()
        await page.wait_for_timeout(400)
        await capturer("carte-scolaire")
        await w.get_by_role("button", name="Filtres").click()
        # 0.35.1 : les seuils d'ouverture et de fermeture, saisis dans les réglages.
        await w.get_by_role("button", name="Réglages").click()
        await page.wait_for_timeout(500)
        for libelle, ouverture, fermeture in [("Maternelle", "27", "21"), ("Élémentaire", "26", "20"), ("Primaire", "24", "19"), ("REP", "22", "")]:
            await w.get_by_label(f"{libelle} : seuil d'ouverture").fill(ouverture)
            await w.get_by_label(f"{libelle} : seuil de fermeture").fill(fermeture)
        await w.locator(".lateral").get_by_role("button", name="Enregistrer").evaluate("b => b.click()")
        await page.wait_for_timeout(500)
        await capturer("carte-scolaire-reglages")
        await w.locator(".lateral").get_by_role("button", name="Fermer").first.click()
        await page.wait_for_timeout(300)
        # 0.35.3 : les classes du premier degré, avec les mesures que les seuils appellent et un ajustement global.
        await w.locator(".env").get_by_role("button", name="Suivre les seuils").click()
        await w.locator("#env-reserve").fill("2")
        await page.wait_for_timeout(500)
        await w.locator(".env").evaluate("e => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); }")
        await capturer("carte-scolaire-classes")
        # 0.35.0 : les projections, puis le détail d'une école.
        await w.get_by_role("tab", name="Projections").click()
        await page.wait_for_timeout(600)
        await w.locator(".cs-onglets").evaluate("e => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); }")
        await capturer("carte-scolaire-projections")
        # 0.42.0 : le zoom des années, sur la courbe des projections (la rentrée suivante écrite au-delà).
        courbe = w.locator(".courbe-pj").first
        await courbe.locator(".zoom__poignee").first.focus()
        for _ in range(7):
            await page.keyboard.press("ArrowRight")
        await page.wait_for_timeout(600)
        await courbe.screenshot(path=str(SORTIE / "carte-scolaire-zoom.png"), animations="disabled")
        print("capture : carte-scolaire-zoom")
        await courbe.locator(".courbe-pj__tout").click()
        await page.wait_for_timeout(300)
        await w.get_by_role("button", name="École élémentaire des Tilleuls", exact=True).click()
        await page.wait_for_timeout(600)
        await w.get_by_role("button", name="Une classe de moins").click()
        await page.wait_for_timeout(200)
        await capturer("carte-scolaire-projection-ecole")
        # 0.39.0 : la structure des classes de la même école.
        await w.locator(".pj-structure").evaluate("e => e.scrollIntoView({ block: 'center' })")
        await page.wait_for_timeout(300)
        await capturer("carte-scolaire-structure")
        await w.locator(".fenetre").get_by_role("button", name="Fermer").first.click()
        # 0.41.0 : les naissances par commune, dans « Méthode et paramètres ».
        await w.get_by_role("button", name="Méthode et paramètres").click()
        await page.wait_for_timeout(700)
        await w.locator(".pj-naissances").first.evaluate("e => e.scrollIntoView({ block: 'center' })")
        await page.wait_for_timeout(300)
        await capturer("carte-scolaire-naissances")
        await w.locator(".lateral").get_by_role("button", name="Fermer").first.click()
        await page.wait_for_timeout(300)
        # 0.40.0 : la liste des mesures, puis les scénarios et leur comparaison.
        await w.get_by_role("button", name="Liste des mesures").click()
        await page.wait_for_timeout(800)
        await capturer("carte-scolaire-liste-mesures")
        await w.locator(".fenetre").get_by_role("button", name="Fermer").first.click()
        await page.wait_for_timeout(300)
        await w.get_by_role("button", name="Scénarios").click()
        await page.wait_for_timeout(600)
        await w.locator("#sc-nom").fill("Proposition au comité technique")
        await w.get_by_role("button", name="Enregistrer mes mesures comme scénario").click()
        await page.wait_for_timeout(1000)
        await w.locator(".lateral").get_by_role("button", name="Comparer").click()
        await page.wait_for_timeout(900)
        await capturer("carte-scolaire-scenarios")
        await w.locator(".fenetre").get_by_role("button", name="Fermer").first.click()
        await page.wait_for_timeout(300)
        await w.locator(".lateral").get_by_role("button", name="Fermer").first.click()
        await page.wait_for_timeout(300)
        # 0.35.2 : les prévisions des directeurs (fictives) et une photo comparée.
        await w.get_by_role("button", name="Photos").click()
        await page.wait_for_timeout(400)
        await w.locator("#pj-photo-nom").fill("Avant le comité technique")
        await w.get_by_role("button", name="Prendre la photo de la rentrée 2027").evaluate("b => b.click()")
        await page.wait_for_timeout(800)
        await w.locator(".lateral").get_by_role("button", name="Fermer").first.click()
        await page.wait_for_timeout(300)
        await w.locator(".pj-outils").evaluate("e => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); }")
        await capturer("carte-scolaire-previsions")
        # 0.36.0 : la vue en courbes plein écran, trois communes comparées en base 100.
        await w.get_by_role("button", name="Courbes", exact=True).click()
        await page.wait_for_timeout(800)
        await w.locator(".courbes").get_by_role("button", name="Communes").click()
        await w.locator("#courbes-base100").check(force=True)
        await page.wait_for_timeout(700)
        svg = await w.locator(".courbes__graphique svg").bounding_box()
        await page.mouse.move(svg["x"] + svg["width"] * 0.55, svg["y"] + 120)
        await page.wait_for_timeout(400)
        await capturer("carte-scolaire-courbes")
        # 0.43.0 : les naissances (trois ans plus tôt) superposées aux mêmes communes.
        await w.locator(".courbes").get_by_role("group", name="Superposer").get_by_role("button", name="Naissances").click()
        await page.wait_for_timeout(900)
        svg = await w.locator(".courbes__graphique svg").bounding_box()
        await page.mouse.move(svg["x"] + svg["width"] * 0.6, svg["y"] + 120)
        await page.wait_for_timeout(400)
        await capturer("carte-scolaire-superposition")
        await w.locator(".courbes").get_by_role("group", name="Superposer").get_by_role("button", name="Rien").click()
        await w.locator("#courbes-base100").uncheck(force=True)
        await page.wait_for_timeout(300)
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(300)
        # 0.36.1 : les collèges et leur projection, puis le détail d'un collège.
        await w.get_by_role("tab", name="Collèges").click()
        await page.wait_for_timeout(700)
        # 0.41.1 : les 6e d'après un fichier Secto (fictif), importé avant la capture des collèges.
        await w.get_by_role("button", name="Importer Secto").click()
        await page.wait_for_timeout(500)
        await w.locator("#secto-fichiers").set_input_files(os.path.abspath("banc-essai/secto/Secto fictif.xlsx"))
        await page.wait_for_timeout(900)
        await capturer("carte-scolaire-secto")
        await w.locator(".fenetre").get_by_role("button", name="Enregistrer pour la rentrée").click()
        await page.wait_for_timeout(1200)
        await w.locator(".fenetre").get_by_role("button", name="Fermer").first.click()
        await page.wait_for_timeout(500)
        await w.locator(".cs-onglets").evaluate("e => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); }")
        await capturer("carte-scolaire-colleges")
        await w.get_by_role("button", name="Collège Les Trois Ponts").click()
        await page.wait_for_timeout(600)
        await w.locator(".fenetre .pj-detail").scroll_into_view_if_needed()
        await capturer("carte-scolaire-college")
        await w.locator(".fenetre").get_by_role("button", name="Fermer").first.click()
        # 0.80.0 : la sectorisation des rues du Département (fichier fictif), son import puis l'onglet.
        await w.get_by_role("tab", name="Sectorisation").click()
        await page.wait_for_timeout(500)
        await w.get_by_role("button", name="Importer le fichier du Département").click()
        await page.wait_for_timeout(500)
        await w.locator("#sr-fichier").set_input_files(os.path.abspath("banc-essai/secto/Secto du Departement fictif.xlsx"))
        await page.wait_for_timeout(900)
        await w.locator(".fenetre h3").first.scroll_into_view_if_needed()
        await capturer("carte-scolaire-sectorisation-import")
        await w.locator(".fenetre").get_by_role("button", name=re.compile("Enregistrer pour")).click()
        await page.wait_for_timeout(1500)
        await w.locator(".fenetre").get_by_role("button", name="Fermer").first.click()
        await page.wait_for_timeout(500)
        await w.locator("#sr-adresse").fill("45 av du colonel fauvel")
        await page.wait_for_timeout(400)
        await w.locator(".cs-onglets").evaluate("e => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); }")
        await capturer("carte-scolaire-sectorisation")
        # 0.108.0 : affecter les élèves de l'extraction ONDE fictive, deux cas douteux tranchés.
        await w.get_by_role("button", name="Affecter les élèves").click()
        await page.wait_for_timeout(500)
        await w.locator("#se-fichier").set_input_files(os.path.abspath("banc-essai/secto/Extraction ONDE eleves fictive.xlsx"))
        await page.wait_for_timeout(1200)
        await w.locator(".se-doute__choix").nth(0).select_option(label="LES TROIS PONTS")
        await page.wait_for_timeout(400)
        await w.locator(".se-chiffres").scroll_into_view_if_needed()
        await capturer("carte-scolaire-affecter")
        await w.locator(".fenetre").get_by_role("button", name="Fermer").first.click()
        await page.wait_for_timeout(500)
        # 0.89.0 : les mesures décidées (fictives) et les conditionnelles à trancher au constat.
        await w.get_by_role("tab", name="Mesures").click()
        await page.wait_for_timeout(800)
        await w.locator(".cs-onglets").evaluate("e => { e.scrollIntoView({ block: 'start' }); window.scrollBy(0, -90); }")
        await capturer("carte-scolaire-mesures")
        await w.get_by_role("button", name="Trancher les conditionnelles").click()
        await page.wait_for_timeout(700)
        await capturer("carte-scolaire-conditionnelles")
        await w.locator(".fenetre").get_by_role("button", name="Fermer").first.click()
        await page.wait_for_timeout(500)
        # 0.92.0 : l'arrêté de la phase 1 et les courriers aux maires (fictifs).
        await w.get_by_role("button", name="Arrêté et courriers").click()
        await page.wait_for_timeout(1200)
        await capturer("carte-scolaire-arrete")
        await w.locator(".fenetre").get_by_role("tab", name="Courriers aux maires").click()
        await page.wait_for_timeout(500)
        await capturer("carte-scolaire-arrete-courriers")
        await w.locator(".fenetre").get_by_role("button", name="Fermer").first.click()
        await page.wait_for_timeout(500)
        await w.get_by_role("tab", name="Collèges").click()
        # 0.38.0 : la fiche d'une école, prête à télécharger en PDF.
        await w.get_by_role("button", name="Fiches").click()
        await page.wait_for_timeout(600)
        await w.locator(".fiches-choix").get_by_role("button", name="École").click()
        await w.locator(".fiches-choix input[type=search]").fill("tilleuls")
        await page.wait_for_timeout(300)
        await w.locator(".courbes__suggestions button").first.click()
        await page.wait_for_timeout(800)
        await capturer("carte-scolaire-fiche")
        await w.locator(".fenetre").get_by_role("button", name="Fermer").first.click()
        # 0.38.1 : le mode présentation, sur la vue des classes du premier degré.
        await w.get_by_role("button", name="Présenter").click()
        await page.wait_for_timeout(700)
        for _ in range(3):
            await page.keyboard.press("ArrowRight")
        await page.wait_for_timeout(600)
        await capturer("carte-scolaire-presentation")
        await page.keyboard.press("Escape")
        await page.wait_for_timeout(300)
        await w.get_by_role("tab", name="Écoles").click()
        # 0.31.0 : la feuille de route, ouverte sur « Vous êtes ici » (la 0.30 vue, la suite nouvelle).
        await ouvrir("&vue=0.30.1")
        await aller("#/feuille-de-route", 2000)
        await capturer("feuille-de-route")
        await navigateur.close()


asyncio.run(main())
