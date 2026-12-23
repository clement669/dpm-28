# Auteur et licence

## L'auteur

**Pilotage DPM** a été conçu et développé par **Clément Gagnot**, Division de la prospective et
des moyens, DSDEN d'Eure-et-Loir.

Coordonnées professionnelles à jour : **clement.gagnot@ac-orleans-tours.fr**

Copyright (C) 2026 Clément Gagnot.

L'outil est né de mon initiative, avec l'accord de ma hiérarchie, sans commande ni instruction
particulière ; je l'ai réalisé pour partie sur mon temps personnel et pour partie sur mon temps de
travail. Il a été créé pour l'usage interne de ma division, afin de pallier des moyens limités et
des outils peu adaptés à nos besoins.

## La licence

Ce programme est un logiciel libre : vous pouvez le redistribuer et le modifier selon les termes
de la **GNU Affero General Public License** telle que publiée par la Free Software Foundation,
**version 3** de la licence ou, à votre choix, toute version ultérieure (identifiant SPDX :
`AGPL-3.0-or-later`). Son texte intégral figure dans le fichier [LICENSE](LICENSE).

Ce programme est distribué dans l'espoir qu'il sera utile, mais **sans aucune garantie** ; sans
même la garantie implicite de qualité marchande ou d'adéquation à un usage particulier. Voir la
licence pour plus de détails.

L'AGPL v3 figure parmi les licences que les administrations peuvent retenir pour la réutilisation
de leurs codes sources (article D. 323-2-1 du code des relations entre le public et
l'administration).

## Conditions supplémentaires (article 7 de la licence)

Conformément à l'article 7 de la GNU AGPL v3, les conditions supplémentaires suivantes
s'appliquent à l'ensemble des fichiers de ce dépôt, à l'exception du dossier
`vendor/grist-plugin-api/`, qui conserve sa propre licence (Apache 2.0).

**1. Mention d'auteur (article 7, b).** Toute copie, version modifiée ou œuvre fondée sur ce
programme doit conserver, de manière clairement visible pour les utilisateurs de son interface,
la mention « Pilotage DPM, conçu et développé par Clément Gagnot », accompagnée des coordonnées
professionnelles de l'auteur telles qu'elles figurent dans la dernière version de ce fichier
publiée par l'auteur. Cette mention fait partie des « mentions légales appropriées »
(Appropriate Legal Notices) que l'interface affiche, en particulier en pied de page et dans la
page « À propos » de l'aide. Elle ne peut être ni supprimée, ni masquée, ni rendue illisible.
Elle doit aussi être conservée dans les en-têtes des fichiers sources, dans ce fichier et dans le
README.

**2. Versions modifiées (article 7, c).** Une version modifiée doit être signalée comme telle,
de manière raisonnable, avec la date et l'auteur des modifications ; elle ne doit pas être
présentée comme la version d'origine, ni laisser croire que l'auteur l'a approuvée.

**3. Nom de l'outil (article 7, e).** La présente licence n'accorde aucun droit d'utiliser le
nom « Pilotage DPM » pour désigner une version modifiée, sauf accord écrit de l'auteur. Une
version modifiée peut en revanche indiquer qu'elle est « fondée sur Pilotage DPM, de Clément
Gagnot ».

### English version of the additional terms

Pursuant to section 7 of the GNU AGPL v3, the following additional terms apply to all files in
this repository except `vendor/grist-plugin-api/` (Apache 2.0):

1. *Author attribution (section 7(b)).* Any copy, modified version or work based on this
   program must preserve, in a clearly visible manner for the users of its interface, the
   notice "Pilotage DPM, conçu et développé par Clément Gagnot" together with the author's
   professional contact details as stated in the latest version of this file published by the
   author. This notice is part of the Appropriate Legal Notices displayed by the interface
   (page footer and "À propos" help page) and must not be removed, hidden or made illegible. It
   must also be preserved in source file headers, in this file and in the README.
2. *Modified versions (section 7(c)).* Modified versions must be reasonably marked as such,
   with the date and author of the modifications, and must not be represented as the original
   version or as endorsed by the author.
3. *Name (section 7(e)).* This license grants no right to use the name "Pilotage DPM" for a
   modified version without the author's written consent.

## Ce que je vous demande, au-delà de la licence

La licence autorise toute personne à modifier l'outil, à condition de respecter ses termes. Je
vous serais néanmoins reconnaissant, avant toute reprise ou adaptation, de **prendre contact avec
moi** : je connais les recoins de l'outil, et une conversation épargne souvent bien des heures.

## Reprendre l'outil dans une autre administration

Une administration qui souhaiterait s'approprier l'outil peut s'adresser à moi. Selon ce que
permettent les règles applicables aux agents publics et l'accord de ma hiérarchie, je suis
disposé à étudier :

- une **licence distincte**, pour un usage qui ne voudrait pas des obligations de réciprocité de
  l'AGPL ;
- un **accompagnement** : installation, adaptation aux besoins du service, formation,
  maintenance.

## Grammalecte

Le correcteur (dossier `public/correcteur/vendor`) intègre Grammalecte, version 2.1.2, d'Olivier
R. et de ses contributeurs, sous licence GNU GPL version 3 (texte dans
`public/correcteur/LICENCE-GRAMMALECTE.txt` ; sources sur grammalecte.net). La version utilisée
est celle, déjà construite pour le navigateur, que distribue le greffon libre de Grammalecte pour
ONLYOFFICE ; une ligne y a été corrigée, décrite dans `public/correcteur/LISEZMOI.md`. La GPL v3
et l'AGPL v3 sont compatibles : l'ensemble reste distribué sous AGPL v3, Grammalecte sous sa
propre licence.

## Polices du PDF : Marianne et Liberation Sans

L'export en PDF des écrits intègre au fichier les lettres utilisées des polices **Marianne**
(fournie avec le DSFR) et **Liberation Sans** 2.1.5 (Red Hat, Google ; licence SIL Open Font
License 1.1, texte dans `src/polices/LICENCE-LIBERATION.txt`), qui remplace Arial avec exactement
les mêmes largeurs de lettres. Le profil de couleur sRVB des PDF est écrit par l'outil lui-même.

## Icônes : DSFR et Remix Icon

Le catalogue des icônes à insérer dans les écrits (`public/icones/catalogue.json`, fabriqué par
`outils/icones.mjs`) reprend les icônes du Système de design de l'État (paquet `@gouvfr/dsfr`) et
celles de **Remix Icon** 4.5.0 (Remix Design) qui n'y sont pas, sous licence Apache 2.0 (texte dans
`public/icones/LICENCE-REMIXICON.txt`). La version est volontairement tenue à la 4.5.0 : les
versions suivantes de Remix Icon sont publiées sous une licence propre, qui n'est plus une licence
libre au sens strict.

## Tesseract, pdf.js et pdf-lib

La lecture des documents numérisés (dossier `ocr/` de la publication, copié depuis les
dépendances au moment de la construction) s'appuie sur :

- **Tesseract.js** 7.0.0 et son moteur **tesseract.js-core** 7.0.0, portage pour le navigateur du
  moteur de reconnaissance Tesseract, sous licence Apache 2.0 (texte dans
  `ocr/LICENCE-TESSERACT.txt`) ;
- les données du français **fra** (version « best_int » 4.0.0), issues du dépôt tessdata du
  projet Tesseract (Apache 2.0), distribuées par le paquet `@tesseract.js-data/fra` ;
- **pdf.js** 6.5 de la fondation Mozilla (paquet `pdfjs-dist`), sous licence Apache 2.0 ;
- **pdf-lib** 1.17.1 d'Andrew Dillon, sous licence MIT.

Ces licences sont compatibles avec l'AGPL v3 ; chaque bibliothèque reste sous sa propre licence.

## HyperFormula

« Rapprocher deux tableaux » recalcule ses formules avec **HyperFormula** 3.5.0 de Handsontable (code source :
<https://github.com/handsontable/hyperformula>, paquet `hyperformula`), sous licence **GNU GPL v3** (texte dans
`licences/LICENCE-HYPERFORMULA.txt` de la publication). L'article 13 de la GPL v3 permet de la réunir à un programme sous
AGPL v3 ; HyperFormula reste sous sa propre licence, et mes conditions supplémentaires ne s'y appliquent pas. La version
est volontairement tenue à la 3.5.0 : à partir de la 4.0.0, HyperFormula n'est plus un logiciel libre.

## prosemirror-collab

L'édition à plusieurs des procédures s'appuie sur **prosemirror-collab** 1.3.1 de Marijn
Haverbeke, sous licence MIT, comme le reste de l'éditeur (ProseMirror, par l'intermédiaire de
TipTap, dont les modules de style de texte et d'alignement, sous licence MIT). La règle qui départage les envois simultanés (§PROCEDURES-JOURNAL) est propre à l'outil.

## Le Système de design de l'État

L'interface utilise le Système de design de l'État (DSFR). Son code est libre, mais la marque de
l'État (bloc-marque, Marianne, typographie Marianne) est réservée aux sites de l'État. Une
réutilisation hors de l'État doit retirer ces éléments de marque, conformément aux conditions
d'utilisation du DSFR.
