# Essais dans un navigateur piloté

Pour vérifier une fonction comme le ferait un collègue (cliquer, glisser, lire ce qui s'affiche,
faire des captures), j'utilise Playwright (Python) et Chrome, sur le banc d'essai.

1. Lancer le serveur de développement, à la racine du dépôt :
   `(nohup npm run dev -- --port 5173 > /tmp/dev.log 2>&1 &)`
   (à relancer après une longue pause).
2. Écrire un script sur le modèle de `exemple_courbes.py`, qui appelle `sources()` (les services
   publics simulés, `sources.py`) puis ouvre `BANC + "?etat=complet&admin=oui&secteurs=oui"`.
   Le widget est dans l'iframe `#widget` ; on navigue en changeant son `location.hash`
   (`#/carte-scolaire`, `#/dossiers`…).
3. Lancer : `python3 outils/banc/mon_essai.py` ; les captures vont dans /tmp, à regarder.

Les captures de l'aide ont leur propre script, `outils/captures.py` (voir le README).

Prérequis : `pip install playwright --break-system-packages` ; Chrome dans `/usr/bin/google-chrome`
(sinon `python3 -m playwright install chromium` et retirer `executable_path`).

Aucune donnée réelle dans ces scripts ni dans leurs fichiers : seulement les fictives du banc.

Avant une livraison qui touche à l'apparence : `balayage.py` fait le tour de toutes les pages (captures,
débordements, erreurs), à lancer en 1366 et 1920 px, en clair et en sombre (voir son en-tête).
