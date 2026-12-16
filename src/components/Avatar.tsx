/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §PERSONNALISATION-AVATAR — L'avatar d'une personne : celui qu'elle a choisi, ou celui tiré au sort à son arrivée.
 */
import { useStatuts } from "../hooks/useStatut";
import { useAgentsSiDispo, useAvatars } from "../donnees/magasin";
import { statutLisible } from "../lib/statut";
import { initiales } from "../lib/agents";
import { avatarParDefaut, ReglageAvatar } from "../lib/personnalisation";

/**
 * Avatar d'une personne : celui qu'elle a choisi dans « Mon profil », sinon un avatar tiré au sort
 * une fois pour toutes (initiales, emoji ou icône, sur une couleur illustrative du DSFR).
 * Toujours décoratif : le nom est écrit à côté.
 */
export function Avatar({ nom, email, taille = "md", reglage, statut = false }: { nom: string; email: string; taille?: "sm" | "md" | "lg" | "xl"; reglage?: ReglageAvatar; statut?: boolean }) {
  const avatars = useAvatars();
  const agents = useAgentsSiDispo();
  // 0.29.1 : la pastille du statut choisi (§STATUT), là où l'appelant la demande ; 0.88.0 : ou l'automatique (§STATUT-AFFICHE).
  const statutDe = useStatuts();
  const s = statut ? statutDe(agents?.find((x) => x.email.toLowerCase() === email.trim().toLowerCase())) : null;
  const avatar = <AvatarSeul nom={nom} email={email} taille={taille} reglage={reglage} avatars={avatars} />;
  if (!s) return avatar;
  return (
    <span className={`avatar-statut avatar-statut--${taille}`} title={statutLisible(s)}>
      {avatar}
      <span className={`pastille-statut pastille-statut--${s.def.couleur}`} aria-hidden="true" />
    </span>
  );
}

function AvatarSeul({ nom, email, taille, reglage, avatars }: { nom: string; email: string; taille: "sm" | "md" | "lg" | "xl"; reglage?: ReglageAvatar; avatars: Map<string, ReglageAvatar> | null }) {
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
        // 0.29.4 : les initiales sont dessinées par la feuille de style, pas écrites : un bouton qui porte
        // un avatar garde ainsi un nom accessible cohérent avec ce qu'on voit (« Mon profil »).
        <span className="avatar__initiales" data-initiales={initiales(nom, email)} />
      )}
    </span>
  );
}
