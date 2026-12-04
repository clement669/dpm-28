# Le registre du courrier départ

Un numéro pour chaque courrier qui part de la division, et son parcours jusqu'à l'envoi. Menu **Paramètres** → **Registre du courrier départ**.

![Le registre du courrier départ](captures/registre.png)

## Le numéro {#numero}

Chaque courrier enregistré reçoit un numéro de la forme **DPM-2026-0042** : la division, l'année, puis le rang du courrier dans l'année. Le compteur repart à 1 au 1er janvier.

Le numéro ne peut jamais être donné deux fois, même si deux collègues enregistrent un courrier au même instant : chaque courrier a sa ligne, et son numéro est le rang de cette ligne. Pour la même raison, un courrier ne s'efface pas du registre. Un courrier abandonné est **annulé** : il reste, barré, et son numéro n'est pas réattribué.

> 💡 Dans un courrier préparé avec l'outil, le champ **«Référence»** reprend le numéro dans chaque lettre (par exemple « Réf. : «Référence» », sous l'objet).

## Enregistrer un courrier {#enregistrer}

- Depuis **Courriers**, à l'étape d'envoi : **Enregistrer au registre**. L'objet, les destinataires et le signataire sont repris d'office.
- Depuis le registre : **Enregistrer un courrier**, pour un document préparé ailleurs (une note, un arrêté).

On précise la nature (courrier, note, arrêté, courriel, autre), le signataire et, si l'on veut, le dossier concerné.

## Le circuit {#circuit}

Un courrier suit le chemin du parapheur :

1. **En préparation**, pendant qu'on le rédige ;
2. **Au visa** : le chef de division vise le papillon du parapheur ;
3. **Au cabinet** : le parapheur est déposé pour signature ;
4. **Signé** : il est revenu signé ;
5. **Envoyé**.

Un **courriel** se signe soi-même : il passe directement de la préparation à l'envoi.

Le bouton de chaque ligne fait passer à l'étape suivante ; n'importe qui dans la division peut le faire, l'outil note qui et quand. En haut de la page, les cases **Au visa du chef**, **Au cabinet** et **Signés, à envoyer** comptent ce qui attend ; un clic filtre la liste.

Quand le courrier est rattaché à un dossier, le dossier le dit de lui-même : une [situation](aide:situations) « En attente de signature » s'ouvre au visa, puis au dépôt au cabinet, et se lève au retour signé. Sans dossier, le chef de division est prévenu par une notification au moment du visa.

## Le papillon et la version signée {#papillon}

Dans le détail d'un courrier (un clic sur son numéro) :

- **Imprimer le papillon du parapheur** : numéro, objet, destinataires, rédacteur et son poste, signataire, avec les cases du visa et des observations ;
- **Joindre la version signée** : le scan ou le PDF du courrier signé, rangé avec la ligne du registre ; un scan y est rendu cherchable et allégé (voir [Les documents numérisés](aide:numerisation)) ;
- **Annuler ce courrier**, s'il ne part pas.

## Les signataires {#signataires}

Le lien **Les signataires et leurs blocs de signature**, en bas du registre, montre qui signe habituellement et le bloc qui figure au bas des courriers. L'administrateur de l'outil les saisit ; ces noms ne vivent que dans le document Grist de la division.

Dans un courrier, le bouton **Signataire** du ruban pose le bloc de signature choisi d'un clic. Le [correcteur](aide:correcteur) laisse au bloc de signature les majuscules de l'usage.
