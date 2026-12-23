/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-AVATAR — Version 0.103.0 : la pastille d'un expéditeur. Un collègue garde l'avatar qu'il a choisi ; une
 * école ou une mairie montre son icône ; les autres, leurs initiales sur une teinte qui reste la même.
 */
import { Avatar } from "../../components/Avatar";
import { useMagasin } from "../../donnees/magasin";
import { avatarParDefaut } from "../../lib/personnalisation";
import { nomDe, Personne } from "../../lib/mail";

export function AvatarMail({ personne, taille = "md", icone }: { personne: Personne | undefined; taille?: "sm" | "md" | "lg"; icone?: string }) {
  const m = useMagasin();
  const adresse = personne?.adresse ?? "";
  const nom = nomDe(personne);
  if (m.agents.some((a) => a.email.toLowerCase() === adresse.toLowerCase())) return <Avatar nom={nom} email={adresse} taille={taille} />;
  const { teinte } = avatarParDefaut(adresse || nom);
  return <Avatar nom={nom} email={adresse} taille={taille} reglage={icone ? { type: "icone", teinte, valeur: icone } : { type: "initiales", teinte, valeur: "" }} />;
}
