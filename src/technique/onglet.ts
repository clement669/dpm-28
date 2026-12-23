/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §ONGLET — Reconnaître cet onglet (ou cette fenêtre du logiciel) après un rechargement. Sert à la présence dans
 * les procédures et les documents, et, depuis la 0.112.0, dans les classeurs.
 */

/**
 * §PROCEDURES-PRESENCE-ONGLET — Version 0.21.7 : la présence est rattachée à l'onglet, pas à la
 * page. Quand l'outil se recharge (bannière de mise à jour, F5), la page partante n'a pas le temps
 * d'effacer sa ligne de présence : son curseur restait affiché, au nom de l'agent lui-même, jusqu'à
 * son expiration (45 secondes). L'identifiant gardé par l'onglet (sessionStorage) permet à la page
 * rechargée de reconnaître cette ligne comme la sienne : elle l'ignore, puis l'efface.
 * L'identifiant de l'édition à plusieurs, lui, reste propre à chaque page : le réutiliser ferait
 * prendre pour siennes des modifications de la page précédente.
 */
export function identifiantDuPoste(secours: string): string {
  try {
    // 0.73.3 : dans le logiciel pour Windows, une mise à jour relance le programme et efface la
    // mémoire de l'onglet (sessionStorage) : le curseur fantôme revenait. L'identifiant y est donc
    // gardé par fenêtre (« main », …), dans la mémoire du poste, qui survit au redémarrage.
    const fenetre = (window as unknown as { __TAURI__?: { window?: { getCurrentWindow(): { label: string } } } }).__TAURI__?.window?.getCurrentWindow().label;
    const memoire = fenetre ? localStorage : sessionStorage;
    // Le banc d'essai montre deux postes dans un même onglet : chacun a le sien. Dans Grist, frameElement est toujours vide.
    const cadre = window.frameElement?.id;
    const cle = fenetre ? `dpm.presence.fenetre:${fenetre}` : `dpm.presence.onglet${cadre ? `:${cadre}` : ""}`;
    let v = memoire.getItem(cle);
    if (!v) {
      v = `o-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      memoire.setItem(cle, v);
    }
    return v;
  } catch {
    return secours;
  }
}
