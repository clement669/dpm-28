"""
§BANC-BALAYAGE — 0.82.0 (passe qualité) : faire le tour de toutes les pages et en rapporter ce qui cloche.

Pour chaque page : une capture dans /tmp/passe/, le titre, un éventuel défilement horizontal, les éléments qui
débordent à droite, les alertes d'erreur affichées, les erreurs de la console. À lancer avant une livraison
qui touche à l'apparence, au moins en 1366 × 768 et 1920 × 1080, en clair et en sombre :

    python3 outils/banc/balayage.py 5173 1366 768 light P1366
    python3 outils/banc/balayage.py 5174 1920 1080 dark  S1920    (5174 : le banc en mode logiciel)

Le serveur du banc doit tourner (LISEZMOI.md). Le thème sombre se force dans la page (data-fr-theme), quel
que soit le réglage enregistré au banc.
"""
import asyncio, sys, json
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))  # 0.87.0 : où que le dépôt soit cloné
from playwright.async_api import async_playwright
from sources import CHROME, sources
PORT = sys.argv[1]; W=int(sys.argv[2]); H=int(sys.argv[3]); THEME=sys.argv[4]; TAG=sys.argv[5]
BANC=f"http://localhost:{PORT}/banc-essai/"
PAGES = ["#/", "#/mes-dossiers", "#/dossiers/1", "#/bureaux/1D", "#/division", "#/calendrier", "#/conges", "#/annuaire", "#/carte", "#/carte-scolaire",
 "#/courriers", "#/correcteur", "#/registre", "#/procedures", "#/documents", "#/classeurs", "#/classeurs/1", "#/listes", "#/outils",
 "#/aide", "#/reglages", "#/profil", "#/equipe", "#/pilotage", "#/indicateurs", "#/technicien", "#/diagnostic",
 "#/modeles", "#/organigramme", "#/feuille-de-route", "#/etiquettes", "#/installer", "#/pilotage/1", "#/technicien/impression"]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=["--lang=fr-FR"])
        ctx = await b.new_context(viewport={"width": W, "height": H}, locale="fr-FR", color_scheme=THEME)
        await sources(ctx, [])
        pg = await ctx.new_page(); logs=[]
        pg.on("pageerror", lambda e: logs.append("PAGEERROR "+str(e)[:300]))
        pg.on("console", lambda m: logs.append("CONSOLE "+m.text[:300]) if m.type in ("error","warning") and "TUNNEL" not in m.text else None)
        await pg.goto(BANC + "?etat=complet&admin=oui&secteurs=oui"); await pg.wait_for_timeout(5000)
        fr = [x for x in pg.frames if x != pg.main_frame][0]
        if THEME == "dark": await fr.evaluate("() => document.documentElement.setAttribute('data-fr-theme', 'dark')")
        Path("/tmp/passe").mkdir(exist_ok=True)
        for h in PAGES:
            logs.clear()
            await fr.evaluate(f"() => location.hash = '{h}'"); await pg.wait_for_timeout(2200)
            info = await fr.evaluate("""() => {
              const d=document.documentElement; const out=[];
              for (const el of document.querySelectorAll('body *')) { const r=el.getBoundingClientRect();
                if (r.width>0 && r.right > innerWidth+2 && getComputedStyle(el).position!=='fixed') { out.push((el.className||el.tagName).toString().slice(0,60)+' r='+Math.round(r.right)); if(out.length>4)break; } }
              const titre=(document.querySelector('h1')||{}).innerText||'';
              const err=[...document.querySelectorAll('.fr-alert--error, [role=alert]')].map(e=>e.innerText.slice(0,120));
              return {titre, hscroll: d.scrollWidth>d.clientWidth+1, deborde: out, err};
            }""")
            nom = h.strip("#/").replace("/","_") or "accueil"
            await pg.screenshot(path=f"/tmp/passe/{TAG}-{nom}.png")
            print(h, json.dumps(info, ensure_ascii=False), "| logs:", logs[:4])
        await b.close()
asyncio.run(main())
