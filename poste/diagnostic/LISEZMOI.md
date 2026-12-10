# Pilotage DPM — diagnostic du poste

Un petit programme Windows (.exe, sans installation) qui répond à une question : **ce poste pourrait-il
faire tourner Pilotage DPM hors du navigateur ?** Il vérifie, depuis le réseau de la DSDEN :

1. que le poste accepte de lancer un .exe non signé (s'il s'ouvre, c'est oui) ;
2. que Grist répond à un programme, malgré le proxy et la protection anti-robots du site ;
3. que Grist reconnaît une **clé API** (sans passer par ProConnect) ;
4. que le document Pilotage est lisible avec cette clé (si l'on donne son identifiant) ;
5. qu'Albert répond (avec ou sans clé).

Chaque appel est fait deux fois : par le programme lui-même (bibliothèque reqwest, TLS de Windows, en
suivant le proxy que Windows indique pour l'adresse : détection automatique WPAD, script .pac ou proxy fixe)
et par WinINet, la pile réseau d'Office (qui trouve le proxy et s'y identifie avec la session Windows). On
sait ainsi quelle voie retenir pour la vraie version.

**Version 0.2 (10 déc. 2026)**, d'après le premier rapport : sur le poste de la DSDEN, le proxy n'est connu
que par détection automatique ; reqwest ne la fait pas et tentait une connexion directe (erreur 10060). Le
logiciel demande désormais le proxy à Windows. Le champ du document accepte l'adresse entière. La réponse
d'Albert n'est plus coupée avant d'être lue. PowerShell est retiré : il avait passé le test, et lancer
PowerShell caché est un comportement qui alarme les antivirus.

Les clés ne sont **jamais enregistrées** ; le rapport à copier ne contient ni clé ni adresse électronique.

## Fabrication

Le .exe est fabriqué par GitHub (`.github/workflows/diagnostic-poste.yml`) sur un Windows, avec Tauri 2.
Il se télécharge dans l'onglet **Actions** du dépôt : dernière exécution de « Diagnostic du poste
(.exe) », section *Artifacts*, « Pilotage-DPM-diagnostic » (un .zip qui contient le .exe et son empreinte
SHA-256, aussi affichée dans le résumé de l'exécution).

En local (Windows, Rust et Node installés) : `npx @tauri-apps/cli@2 build --no-bundle` dans ce dossier.

## Fichiers

- `ui/index.html` : l'écran (§POSTE-DIAGNOSTIC-ECRAN), sans étape de construction.
- `src-tauri/src/main.rs` : les appels réseau et la lecture du proxy (§POSTE-DIAGNOSTIC-COEUR).
- `src-tauri/src/reseau_windows.rs` : la découverte du proxy par WinHTTP et l'appel par WinINet
  (§POSTE-DIAGNOSTIC-WINDOWS).
- `src-tauri/icons/` : l'icône, tirée de `icone.png`.
