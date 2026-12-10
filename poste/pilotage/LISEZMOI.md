# Pilotage DPM pour Windows

Le même Pilotage DPM, mais dans un logiciel Windows (.exe, sans installation) au lieu d'un widget dans
Grist. Il fait lui-même ce qu'une page web ne peut pas faire, parce que les serveurs refusent les appels
venus d'une page (CORS) :

- parler à **Grist avec une clé API** (sans passer par ProConnect ni par le navigateur) ;
- appeler **Albert**, l'IA de l'État, directement.

Pour l'instant, c'est un outil de développement, **pour le technicien de l'outil seul**. Une diffusion à
l'équipe attendra l'accord du service informatique (signature du code, liste blanche de l'antivirus).

## Où en est-on

- **0.1 (10 déc. 2026)** : le squelette. Au premier lancement, l'écran des réglages demande l'adresse du
  document, la clé Grist et la clé Albert (facultative), les range dans le coffre de Windows, puis vérifie
  chacune (clé reconnue, document lisible, Albert répond) en suivant le proxy de la DSDEN.
- **0.2 (10 déc. 2026)** : l'outil complet, par la clé. Second transport (`src/poste/transportPoste.ts`,
  §POSTE-TRANSPORT) : tables lues et écrites par l'API REST, pièces jointes, lecture ciblée par l'API SQL.
  Les changements des collègues : la ligne de « Signal » est relue toutes les 4 secondes (fenêtre
  visible). Liens extérieurs ouverts dans le navigateur habituel ; fichiers produits par l'outil
  enregistrés dans Téléchargements (bandeau « Ouvrir ») ; documents « à ouvrir » ouverts dans leur
  application ; téléchargement du document Grist par la clé (§POSTE-NAVIGATEUR). Réglages du poste
  accessibles par le pied de page.
- **0.3 (10 déc. 2026)** : Albert dans l'outil. Sur chaque pièce jointe d'un dossier, « Résumer avec
  Albert » (icône étincelles) : résumé, points essentiels, demandes et échéances, ce qui est cité
  (`src/poste/FenetreResume.tsx`, §POSTE-RESUME ; consigne et lecture dans `src/lib/albert.ts`, §ALBERT).
  Le modèle est choisi parmi ceux qu'Albert propose (gemma-4 d'abord). Rien n'est écrit dans le dossier :
  « Copier le résumé », ou « Placer les dates en jalons » (l'outil habituel, sans IA).

## Comment il marche

- **Interface** : celle du widget, construite en mode « poste » (`npm run build:poste`, dans
  `poste/pilotage/dist`). Dans ce mode, `__POSTE__` vaut true et l'interface commence par les réglages du
  poste (`src/poste/ReglagesPoste.tsx`). Elle appelle le programme par `src/poste/pont.ts`.
- **Programme** (Rust, Tauri 2) : `src-tauri/src/main.rs` (§POSTE-PILOTAGE-COEUR, les commandes),
  `coffre.rs` (§POSTE-PILOTAGE-COFFRE), `reseau.rs` (§POSTE-PILOTAGE-RESEAU). La découverte du proxy
  (WinHTTP, détection automatique WPAD comprise) est celle du diagnostic du poste, partagée telle quelle
  (`poste/diagnostic/src-tauri/src/reseau_windows.rs`).
- **Les clés** sont rangées dans le **Gestionnaire d'identification de Windows** (Panneau de configuration >
  Gestionnaire d'identification > Informations d'identification Windows, entrées « Pilotage DPM »),
  chiffré par la session Windows. Elles ne quittent le programme que pour partir vers Grist ou Albert ;
  l'interface sait seulement si elles sont là. La clé Grist ne part que vers le serveur du document.

## Au banc d'essai

`npm run dev -- --mode poste`, puis la page habituelle du banc (`/banc-essai/?etat=complet&admin=oui`) :
l'outil se croit dans le logiciel, et le banc joue le rôle du programme avec le faux document
(§BANC-POSTE ; les gestes sont notés dans `banc.poste`, dans la console de la page). Avec `&albert=oui`,
le banc a une clé Albert et répond un résumé fictif.

## Fabrication

Le .exe est fabriqué par GitHub (`.github/workflows/poste-pilotage.yml`) sur un Windows. Il se télécharge
dans l'onglet **Actions** du dépôt : dernière exécution de « Pilotage DPM pour Windows (.exe) », section
*Artifacts*, « Pilotage-DPM-Windows » (un .zip qui contient le .exe et son empreinte SHA-256, aussi
affichée dans le résumé de l'exécution).

En local (Windows, Rust et Node installés), depuis la racine du dépôt : `npm run build:poste`, puis
`npx @tauri-apps/cli@2 build --no-bundle` dans ce dossier.

Au premier lancement, Windows (SmartScreen) et l'antivirus peuvent alerter : le .exe n'est pas signé.
« Informations complémentaires », puis « Exécuter quand même ».
