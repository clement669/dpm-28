/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PERSONNALISATION-AVATAR — L'avatar d'une personne : celui qu'elle a choisi, ou celui tiré au sort à son arrivée.
 */
import { useAvatars } from "../donnees/magasin";
import { initiales } from "../lib/agents";
import { avatarParDefaut, ReglageAvatar } from "../lib/personnalisation";

/**
 * Avatar d'une personne : celui qu'elle a choisi dans « Mon profil », sinon un avatar tiré au sort
 * une fois pour toutes (initiales, emoji ou icône, sur une couleur illustrative du DSFR).
 * Toujours décoratif : le nom est écrit à côté.
 */
export function Avatar({ nom, email, taille = "md", reglage }: { nom: string; email: string; taille?: "sm" | "md" | "lg" | "xl"; reglage?: ReglageAvatar }) {
  const avatars = useAvatars();
  const a = reglage ?? avatars?.get(email.trim().toLowerCase()) ?? avatarParDefaut(email || nom);
  const style = { background: `var(--background-contrast-${a.teinte})`, color: `var(--text-label-${a.teinte})` };
  return (
    <span className={`avatar avatar--${taille} avatar--${a.type}`} style={style} aria-hidden="true">
      {a.type === "photo" ? (
        <img className="avatar__photo" src={a.valeur} alt="" draggable={false} />
      ) : a.type === "emoji" ? (
        <span className="avatar__emoji">{a.valeur}</span>
      ) : a.type === "icone" ? (
        <span className={`avatar__icone ${a.valeur}`} />
      ) : (
        initiales(nom, email)
      )}
    </span>
  );
}
