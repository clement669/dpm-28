# Installer le widget dans Grist (lot 0)

Adresse du widget : **https://clement669.github.io/dpm-28/**

## 1. Créer le document

1. Dans votre espace sur grist.numerique.gouv.fr, créez un document vide, par exemple
   « Pilotage DPM ».
2. Le document contient une table « Table1 » : gardez-la pour l'instant, le widget a besoin d'être
   rattaché à une table, même s'il ne s'en sert pas.

## 2. Ajouter la page du widget

1. Cliquez sur **Ajouter nouveau**, puis **Ajouter une page**.
2. Choisissez le widget **Personnalisé**, avec les données de **Table1**, puis validez.
3. Dans le panneau de droite, onglet du widget, choisissez l'option d'**URL personnalisée** et
   collez l'adresse du widget.
4. Grist demande quel accès donner au widget : choisissez **Accès complet au document** et acceptez.
5. Renommez la page (par exemple « Pilotage »). Pour l'afficher en grand, repliez le panneau de
   gauche et agrandissez le widget.

## 3. Premier lancement

1. Le widget indique que les tables « Connexions » et « Agents » manquent : cliquez sur
   **Créer les tables**. Deux nouvelles pages apparaissent dans Grist ; c'est normal.
2. La carte « Identification » doit afficher votre nom et votre adresse.
3. La carte « Fiche agent » propose de vous ajouter : choisissez votre rôle et votre bureau.
4. Toutes les cartes doivent être vertes. Faites une capture d'écran de ce qui ne l'est pas.

## 4. Test à plusieurs

1. Partagez le document avec un ou deux collègues, avec le rôle **Éditeur** (le widget doit
   pouvoir écrire dans « Connexions »).
2. Chacun ouvre la page : chacun doit voir **son propre** nom dans la carte « Identification ».
3. Dans la table « Connexions », vous devez voir une ligne par personne connectée, avec la bonne
   adresse. Après « Se déconnecter » (menu du profil, en haut à droite), la ligne disparaît.

## Si quelque chose ne va pas

| Symptôme | Cause probable |
| --- | --- |
| « Grist ne répond pas » | L'accès du widget n'est pas « Accès complet au document » |
| Page blanche | Mauvaise adresse, ou publication GitHub Pages pas encore terminée |
| Email vide dans « Identification » | La colonne « Email » de « Connexions » a perdu sa formule de déclenchement `user.Email` |
| Carte « ressource extérieure » orange | Notez l'adresse affichée et transmettez-la |
