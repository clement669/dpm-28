/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-ATTENTES-ECRAN — Version 0.105.0 : les messages envoyés dont on attend la réponse. Une réponse reçue les
 * retire d'elle-même ; sinon « Relancer » ouvre un message déjà écrit, à relire, dans la même conversation.
 */
import { Fenetre } from "../../components/Fenetre";
import { Galet } from "../../components/Matiere";
import { Attente, echeanceDans, jours, quiAttendu } from "../../lib/mailRegles";
import { objetReponse } from "../../lib/mailEcrire";
import { AvatarMail } from "./AvatarMail";
import { ouvrirAttentes } from "./gestes";
import { compteDe } from "./magasin";
import { MenuMail } from "./MenuMail";
import { ecrire } from "./redactions";
import { finirAttente, repousser, useAttentes } from "./regles";

const leJour = (t: number) => new Date(t).toLocaleDateString("fr-FR", { day: "numeric", month: "long" }).replace(/^1 /, "1er ");

/** §MAIL-RELANCER — Le ton reste courtois ; l'agent relit et corrige avant d'envoyer. */
export function relancer(a: Attente) {
  ouvrirAttentes(false);
  ecrire({
    compte: a.compte, a: a.a, objet: objetReponse(a.objet), enReponseA: a.id, references: [...a.references, a.id], attendre: 7, relance: a.id,
    html: `<p>Bonjour,</p><p></p><p>Sauf erreur de ma part, je n'ai pas reçu de réponse à mon message du ${leJour(a.envoye)}. Pourriez-vous me dire où vous en êtes ?</p><p></p><p>Je vous en remercie par avance.</p>`,
  });
}

export function FenetreAttentes() {
  const l = [...useAttentes()].sort((a, b) => a.echeance - b.echeance);
  const maintenant = Date.now();
  return (
    <Fenetre titre="En attente de réponse" onFermer={() => ouvrirAttentes(false)}>
      {l.length ? (
        <ul className="mail-attendus">
          {l.map((a) => {
            const tard = a.echeance <= maintenant;
            const depuis = jours(maintenant - a.envoye);
            return (
              <li key={a.id}>
                <AvatarMail personne={a.a[0]} />
                <div>
                  <p><strong>{quiAttendu(a)}</strong> {tard && <span className="mail-etiquette mail-etiquette--important">En retard</span>}</p>
                  <p>{a.objet || "(sans objet)"}</p>
                  <p className="texte-discret">Envoyé {depuis ? `il y a ${depuis} jour${depuis > 1 ? "s" : ""}` : "aujourd'hui"}{compteDe(a.compte) ? ` · ${compteDe(a.compte)!.nom}` : ""}{tard ? "" : ` · rappel le ${leJour(a.echeance)}`}</p>
                </div>
                <button type="button" className={`fr-btn fr-btn--sm${tard ? "" : " fr-btn--secondary"}`} onClick={() => relancer(a)}>Relancer</button>
                <MenuMail
                  libelle={`Autres actions pour « ${a.objet} »`}
                  entrees={[
                    { libelle: "Attendre encore 3 jours", icone: "fr-icon-time-line", faire: () => repousser(a.id, echeanceDans(3, Date.now())) },
                    { libelle: "Attendre encore une semaine", icone: "fr-icon-time-line", faire: () => repousser(a.id, echeanceDans(7, Date.now())) },
                    { libelle: "Ne plus attendre", icone: "fr-icon-check-line", aide: "Répondu par téléphone, par exemple", separe: true, faire: () => finirAttente(a.id) },
                  ]}
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mail-vide">
          <Galet icone="fr-icon-checkbox-circle-line" teinte="green-emeraude" taille={4} />
          <p><strong>Vous n'attendez plus de réponse</strong></p>
          <p className="texte-discret">En écrivant un message, choisissez « Réponse attendue » dans le volet de droite : je vous préviens si elle tarde.</p>
        </div>
      )}
    </Fenetre>
  );
}
