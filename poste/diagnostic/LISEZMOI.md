# Pilotage DPM — diagnostic du poste

Un petit programme Windows (.exe, sans installation) qui répond à une question : **ce poste pourrait-il
faire tourner Pilotage DPM hors du navigateur ?** Il vérifie, depuis le réseau de la DSDEN :

1. que le poste accepte de lancer un .exe non signé (s'il s'ouvre, c'est oui) ;
2. que Grist répond à un programme, malgré le proxy et la protection anti-robots du site ;
3. que Grist reconnaît une **clé API** (sans passer par ProConnect) ;
4. que le document Pilotage est lisible avec cette clé (si l'on donne son identifiant) ;
5. qu'Albert répond (avec ou sans clé).

Chaque appel est fait deux fois : par le programme lui-même (bibliothèque reqwest, TLS de Windows,
proxy des réglages Internet) et par PowerShell (la pile réseau de Windows, qui suit aussi un script de
proxy .pac). On sait ainsi quelle voie retenir pour la vraie version.

Les clés ne sont **jamais enregistrées** ; le rapport à copier ne contient ni clé ni adresse électronique.

## Fabrication

Le .exe est fabriqué par GitHub (`.github/workflows/diagnostic-poste.yml`) sur un Windows, avec Tauri 2.
Il se télécharge dans l'onglet **Actions** du dépôt : dernière exécution de « Diagnostic du poste
(.exe) », section *Artifacts*, « Pilotage-DPM-diagnostic » (un .zip qui contient le .exe).

En local (Windows, Rust et Node installés) : `npx @tauri-apps/cli@2 build --no-bundle` dans ce dossier.

## Fichiers

- `ui/index.html` : l'écran (§POSTE-DIAGNOSTIC-ECRAN), sans étape de construction.
- `src-tauri/src/main.rs` : les appels réseau et la lecture du proxy (§POSTE-DIAGNOSTIC-COEUR).
- `src-tauri/icons/` : l'icône, tirée de `icone.png`.
