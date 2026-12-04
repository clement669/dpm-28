# Le correcteur

`travailleur.js` est le travailleur (Web Worker) du correcteur de Pilotage DPM : il charge
Grammalecte et relit les textes qu'on lui envoie, sur le poste, sans aucun appel extérieur
(voir le repère `§CORRECTEUR-TRAVAILLEUR`).

## Grammalecte

`vendor/grammalecte-sdk/grammalecte/` contient Grammalecte 2.1.2 (Olivier R. et contributeurs,
licence GNU GPL v3, texte dans `LICENCE-GRAMMALECTE.txt`, sources sur https://grammalecte.net),
dans la version déjà construite pour le navigateur que distribue le greffon libre
ONLYOFFICE/plugin-grammalecte (dossier `vendor/grammalecte-sdk`). Seuls les fichiers utiles
sont gardés (le dictionnaire « toutes variantes » `fr-allvars.json`, sans les dictionnaires
classique et réforme 1990, ni les données de tests).

**Modification apportée** (4 décembre 2026) : dans `fr/mfsp.js`, ligne 102, `window.grammalecte["conj"]`
est remplacé par `window.grammalecte["mfsp"]`. La version d'origine initialisait par erreur le
module de conjugaison au lieu de celui des formes masculin, féminin, singulier, pluriel, si bien
que ce dernier restait inactif.

Pour passer à une version plus récente : remplacer le dossier par une construction JavaScript de
Grammalecte, garder la même arborescence, vérifier la liste des fichiers de `travailleur.js` et
relancer les tests (`src/lib/lot18.test.ts` charge le travailleur tel qu'il est publié).
