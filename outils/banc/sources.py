"""
Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.

§BANC-SOURCES — Les sources publiques simulées, pour essayer l'outil dans un navigateur piloté (Playwright).

Le banc d'essai (banc-essai/) simule le document Grist ; ce module simule, lui, les services publics que
l'outil interroge (data.education.gouv.fr, Insee, SDES, Service-Public, IGN, BAN…) en servant les
fichiers fictifs de banc-essai/annuaire/. Chaque script d'essai l'appelle avant d'ouvrir le banc :

    from sources import sources, BANC
    await sources(contexte, [])
    await page.goto(BANC + "?etat=complet&admin=oui&secteurs=oui")

Le serveur de développement doit tourner : npm run dev -- --port 5173 (voir LISEZMOI.md).
"""
import re
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
BANC = "http://localhost:5173/banc-essai/"
D = str(RACINE / "banc-essai" / "annuaire") + "/"
CHROME = "/usr/bin/google-chrome"


async def sources(ctx, appels):
    async def servir(route, fichier, type_="application/json"):
        appels.append(route.request.url)
        corps = b"[]" if fichier is None else open(D+fichier, "rb").read()
        await route.fulfill(status=200, content_type=type_, headers={"Access-Control-Allow-Origin": "*"}, body=corps)
    await ctx.route(re.compile(r"https://data\.education\.gouv\.fr/.*fr-en-annuaire-education.*"), lambda r: servir(r, "education.json"))
    await ctx.route(re.compile(r"https://data\.education\.gouv\.fr/.*fr-en-ecoles-effectifs-nb_classes.*"), lambda r: servir(r, "effectifs.json"))
    await ctx.route(re.compile(r"https://data\.education\.gouv\.fr/.*fr-en-etablissements-fermes.*"), lambda r: servir(r, "fermees.json"))
    await ctx.route(re.compile(r"https://data\.education\.gouv\.fr/.*fr-en-college-effectifs-niveau-sexe-lv.*"), lambda r: servir(r, "colleges.json"))
    await ctx.route(re.compile(r"https://data\.education\.gouv\.fr/.*fr-en-ips-ecoles-ap2022.*"), lambda r: servir(r, "ips.json"))
    await ctx.route(re.compile(r"https://data\.education\.gouv\.fr/.*fr-en-territoires-educatifs-ruraux.*"), lambda r: servir(r, "ter.json"))
    await ctx.route(re.compile(r"https://api\.insee\.fr/melodi/.*"), lambda r: servir(r, "naissances.json"))
    await ctx.route(re.compile(r"https://data\.statistiques\.developpement-durable\.gouv\.fr/dido/.*"), lambda r: servir(r, "logements.json"))
    await ctx.route(re.compile(r"https://api-lannuaire\.service-public\.gouv\.fr/.*"), lambda r: servir(r, "mairies.json"))
    await ctx.route(re.compile(r"https://tabular-api\.data\.gouv\.fr/.*"), lambda r: servir(r, "maires.json"))
    await ctx.route(re.compile(r"https://data\.geopf\.fr/.*"), lambda r: servir(r, "tuile.png", "image/png"))
    await ctx.route(re.compile(r"https://geo\.api\.gouv\.fr/departements/28/communes.*"), lambda r: servir(r, "communes.json"))
    await ctx.route(re.compile(r"https://geo\.api\.gouv\.fr/communes_associees_deleguees.*"), lambda r: servir(r, None))
    await ctx.route(re.compile(r"https://api-adresse\.data\.gouv\.fr/.*"), lambda r: servir(r, "ban.json"))
