# API des widgets Grist (copie)

Fichiers copiés sans modification depuis le dossier `app/plugin` du dépôt
[gristlabs/grist-core](https://github.com/gristlabs/grist-core), commit
`cd3f1cbdf296be3ed031d0ad4aeffa042cb43015` (2 décembre 2026). Licence Apache 2.0 (voir `LICENSE.txt`
et `NOTICE.txt`).

Pourquoi une copie : les widgets chargent d'habitude `grist-plugin-api.js` depuis un serveur de Grist
Labs. L'intégrer au widget évite toute ressource extérieure. Le paquet npm `grist-plugin-api`
(2018) est trop ancien pour servir.

Mise à jour : recopier le dossier `app/plugin` d'un commit plus récent, puis lancer `npm test` et
`npm run build`.
