/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MESSAGERIE-POSTES — Version 0.27.0 (lot 17b) : vos postes et votre clé de secours.
 *
 * Chaque navigateur où vous ouvrez l'outil a sa propre clé, qui ne le quitte jamais. Un nouveau
 * poste se confirme depuis un poste déjà confirmé (un clic, après avoir comparé l'empreinte), ou
 * avec votre clé de secours : 40 caractères, montrés une seule fois, à garder hors de l'outil
 * (depuis 0.29.14, aussi dans le gestionnaire de mots de passe : §MESSAGERIE-MOTS-DE-PASSE).
 * Retirer un poste (perdu, rendu, réinstallé) change aussitôt la clé de vos conversations.
 */
import { useEffect, useState } from "react";
import { useMagasin } from "../../donnees/magasin";
import { useMessagerie } from "../../hooks/useMessagerie";
import { Poste, postesEnAttente, postesFiables, secoursDe } from "../../lib/tchat";
import { empreinte, normaliserSecret, secretValide } from "../../technique/chiffrement";
import { lirePressePapiers, proposerEnregistrement } from "../../technique/motsDePasse";

const date = (s: number) => (s ? new Date(s * 1000).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" }) : "");

/** L'empreinte d'un poste, calculée à l'affichage. */
export function Empreinte({ poste }: { poste: Poste | { publique: JsonWebKey | null } }) {
  const [e, setE] = useState("");
  useEffect(() => {
    if (poste.publique) void empreinte(poste.publique).then(setE);
  }, [poste.publique?.x]); // eslint-disable-line react-hooks/exhaustive-deps
  return <code className="empreinte-poste" title="Empreinte de la clé du poste : elle doit être la même des deux côtés">{e || "…"}</code>;
}

/** Ce poste attend sa confirmation : comment la donner. */
export function PosteEnAttente() {
  const t = useMessagerie()!;
  const m = useMagasin();
  const [secret, setSecret] = useState("");
  const [erreur, setErreur] = useState("");
  const [encours, setEncours] = useState(false);
  const [voir, setVoir] = useState(false);
  const aUnSecours = Boolean(m.moi && secoursDe(m.postes, m.moi));
  const restaurer = async () => {
    setEncours(true);
    setErreur("");
    try {
      await t.restaurer(secret);
      // 0.29.14 : la clé a servi ; le navigateur peut proposer de la garder (§MESSAGERIE-MOTS-DE-PASSE).
      if (m.moi) void proposerEnregistrement(m.moi.email, normaliserSecret(secret));
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "La clé de secours n'a pas pu être utilisée.");
    } finally {
      setEncours(false);
    }
  };
  return (
    <div className="tchat-panneau">
      <span className="tchat-panneau__icone fr-icon-lock-line" aria-hidden="true" />
      <h3 className="fr-h6 fr-mb-1w">Ce poste attend d'être confirmé</h3>
      <p className="fr-text--sm">
        Vos conversations sont chiffrées : un nouveau navigateur ne peut les lire qu'une fois reconnu comme le vôtre. Ouvrez l'outil sur un poste où la messagerie fonctionne déjà : il vous proposera de confirmer celui-ci.
      </p>
      <p className="fr-text--sm fr-mb-2w">
        Empreinte de ce poste : {t.poste && <Empreinte poste={t.poste} />}
      </p>
      {aUnSecours ? (
        <form
          className="tchat-secours"
          onSubmit={(e) => {
            e.preventDefault();
            void restaurer();
          }}
        >
          {/* 0.29.14 : un formulaire « de connexion » (identifiant, puis la clé comme mot de passe) :
              le gestionnaire de mots de passe propose de remplir la clé, puis de l'enregistrer. */}
          <input type="text" className="fr-sr-only" name="username" autoComplete="username" value={m.moi?.email ?? ""} readOnly tabIndex={-1} aria-hidden="true" />
          <label className="fr-label" htmlFor="tchat-secret">
            Ou utilisez votre clé de secours
            <span className="fr-hint-text">40 caractères ; les tirets et les espaces ne comptent pas. Sur iPhone, touchez le champ : Mots de passe la propose si vous l'y avez enregistrée.</span>
          </label>
          <div className="tchat-secours__saisie">
            <input
              id="tchat-secret"
              name="password"
              className="fr-input"
              type={voir ? "text" : "password"}
              autoComplete="current-password"
              autoCapitalize="characters"
              spellCheck={false}
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
              placeholder="XXXXX-XXXXX-…"
            />
            <button type="button" className={`fr-btn fr-btn--sm fr-btn--tertiary ${voir ? "fr-icon-eye-off-line" : "fr-icon-eye-line"} fr-btn--icon-left`} onClick={() => setVoir(!voir)}>{voir ? "Masquer" : "Afficher"}</button>
            <button
              type="button"
              className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-clipboard-line fr-btn--icon-left"
              onClick={() => void lirePressePapiers().then((x) => x && setSecret(x.trim()))}
            >
              Coller
            </button>
          </div>
          {erreur && <p className="fr-error-text">{erreur}</p>}
          <button type="submit" className="fr-btn fr-btn--sm fr-mt-1w" disabled={!secretValide(secret) || encours}>Confirmer avec la clé de secours</button>
        </form>
      ) : (
        <p className="fr-text--xs texte-discret">Vous n'avez pas encore de clé de secours : vous pourrez la créer depuis un poste confirmé, dans « Mes postes ».</p>
      )}
    </div>
  );
}

/** Mes postes, à confirmer ou retirer, et la clé de secours. */
export function MesPostes() {
  const t = useMessagerie()!;
  const m = useMagasin();
  const moi = m.moi!;
  const [secret, setSecret] = useState("");
  const [note, setNote] = useState(false);
  const [garde, setGarde] = useState<"" | "envoye" | "direct">("");
  const [aRetirer, setARetirer] = useState<Poste | null>(null);
  const [encours, setEncours] = useState(false);
  const [erreur, setErreur] = useState("");
  const fiables = new Set(postesFiables(m.postes, moi).map((p) => p.id));
  const miens = m.postes.filter((p) => p.agent === moi.id && p.nature === "poste" && p.etat !== "retire").sort((a, b) => b.creeLe - a.creeLe);
  const attente = postesEnAttente(m.postes, moi);
  const secours = secoursDe(m.postes, moi);
  const pret = t.statut === "pret";

  const faire = async (f: () => Promise<unknown>) => {
    setEncours(true);
    setErreur("");
    try {
      await f();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "L'opération n'a pas abouti.");
    } finally {
      setEncours(false);
    }
  };

  if (secret)
    return (
      <div className="tchat-panneau">
        <span className="tchat-panneau__icone fr-icon-lock-line" aria-hidden="true" />
        <h3 className="fr-h6 fr-mb-1w">Votre clé de secours</h3>
        <p className="fr-text--sm">Notez-la maintenant, hors de l'outil : elle ne sera plus jamais affichée. Elle permet de retrouver vos conversations sur un nouveau poste si vous n'avez plus accès aux anciens.</p>
        <p className="secret-secours" aria-label="Clé de secours">{secret}</p>
        <div className="fr-btns-group fr-btns-group--inline-sm fr-btns-group--icon-left fr-btns-group--sm">
          <button type="button" className="fr-btn fr-btn--secondary fr-icon-clipboard-line" onClick={() => void navigator.clipboard?.writeText(secret)}>Copier</button>
          <a
            className="fr-btn fr-btn--secondary fr-icon-download-line"
            download="cle-de-secours-messagerie.txt"
            href={`data:text/plain;charset=utf-8,${encodeURIComponent(`Pilotage DPM — clé de secours de la messagerie\r\n${moi.email}\r\n\r\n${secret}\r\n\r\nÀ garder hors de l'outil, comme un code de carte bancaire.\r\n`)}`}
          >
            Télécharger
          </a>
        </div>
        {/* 0.29.14 : la garder dans le gestionnaire de mots de passe (§MESSAGERIE-MOTS-DE-PASSE). Le
            formulaire, une fois envoyé, disparaît : c'est ce qui décide Safari à proposer de l'enregistrer. */}
        {garde ? (
          <p className="fr-text--sm fr-mt-2w tchat-secours__garde" role="status">
            <span className="fr-icon-lock-line fr-icon--sm" aria-hidden="true" />{" "}
            {garde === "direct"
              ? "Votre navigateur l'a enregistrée dans ses mots de passe."
              : "Si votre iPhone (ou votre navigateur) propose d'enregistrer le mot de passe, acceptez : il remplira la clé, avec Face ID, sur un nouveau poste."}
          </p>
        ) : (
          <form
            className="fr-mt-2w"
            onSubmit={(e) => {
              e.preventDefault();
              void proposerEnregistrement(moi.email, normaliserSecret(secret)).then((ok) => setGarde(ok ? "direct" : "envoye"));
            }}
          >
            <input type="text" className="fr-sr-only" name="username" autoComplete="username" value={moi.email} readOnly tabIndex={-1} aria-hidden="true" />
            <input type="password" className="fr-sr-only" name="password" autoComplete="new-password" value={normaliserSecret(secret)} readOnly tabIndex={-1} aria-hidden="true" />
            <button type="submit" className="fr-btn fr-btn--sm fr-icon-lock-line fr-btn--icon-left">Enregistrer dans mes mots de passe</button>
          </form>
        )}
        <div className="fr-checkbox-group fr-mt-2w">
          <input type="checkbox" id="tchat-note" checked={note} onChange={(e) => setNote(e.target.checked)} />
          <label className="fr-label" htmlFor="tchat-note">J'ai noté ma clé de secours en lieu sûr</label>
        </div>
        <button type="button" className="fr-btn fr-btn--sm fr-mt-2w" disabled={!note} onClick={() => { setSecret(""); setGarde(""); }}>Terminer</button>
      </div>
    );

  return (
    <div className="tchat-postes">
      {erreur && <p className="fr-error-text fr-mt-0">{erreur}</p>}
      {pret && attente.length > 0 && (
        <section className="tchat-postes__bloc tchat-postes__bloc--attente">
          <h3 className="fr-text--md fr-text--bold fr-mb-1w">À confirmer</h3>
          {attente.map((p) => (
            <div key={p.id} className="tchat-poste">
              <span className={`tchat-poste__icone ${/iPhone|Android|mobile/i.test(p.nom) ? "fr-icon-smartphone-line" : "fr-icon-computer-line"}`} aria-hidden="true" />
              <span className="tchat-poste__texte">
                <strong>{p.nom}</strong>
                <span className="fr-text--xs texte-discret">
                  Créé le {date(p.creeLe)} · empreinte <Empreinte poste={p} />
                </span>
              </span>
              <span className="tchat-poste__actions">
                <button type="button" className="fr-btn fr-btn--sm" disabled={encours} onClick={() => void faire(() => t.confirmerPoste(p.id))}>C'est moi</button>
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" disabled={encours} onClick={() => setARetirer(p)}>Refuser</button>
              </span>
            </div>
          ))}
          <p className="fr-text--xs texte-discret fr-mb-0">Comparez l'empreinte avec celle affichée sur l'autre poste avant de confirmer.</p>
        </section>
      )}

      <section className="tchat-postes__bloc">
        <h3 className="fr-text--md fr-text--bold fr-mb-1w">Mes postes</h3>
        {miens.map((p) => (
          <div key={p.id} className="tchat-poste">
            <span className={`tchat-poste__icone ${/iPhone|Android|mobile/i.test(p.nom) ? "fr-icon-smartphone-line" : "fr-icon-computer-line"}`} aria-hidden="true" />
            <span className="tchat-poste__texte">
              <strong>
                {p.nom}
                {p.id === t.poste?.id && <span className="fr-badge fr-badge--sm fr-badge--info fr-badge--no-icon fr-ml-1w">ce poste</span>}
                {p.etat === "attente" && <span className="fr-badge fr-badge--sm fr-badge--warning fr-badge--no-icon fr-ml-1w">en attente</span>}
                {p.etat === "confirme" && !fiables.has(p.id) && <span className="fr-badge fr-badge--sm fr-badge--error fr-badge--no-icon fr-ml-1w">non vérifié</span>}
              </strong>
              <span className="fr-text--xs texte-discret">
                {p.etat === "confirme" ? `Confirmé le ${date(p.confirmeLe)}` : `Créé le ${date(p.creeLe)}`} · <Empreinte poste={p} />
              </span>
            </span>
            {p.id !== t.poste?.id && (
              <span className="tchat-poste__actions">
                <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-delete-line" title="Retirer ce poste" aria-label={`Retirer le poste ${p.nom}`} disabled={encours} onClick={() => setARetirer(p)} />
              </span>
            )}
          </div>
        ))}
      </section>

      {aRetirer && (
        <div className="fr-alert fr-alert--warning fr-alert--sm fr-mb-2w">
          <p>
            Retirer « {aRetirer.nom} » ? Il ne recevra plus rien, et vos conversations changeront de clé. {aRetirer.etat === "attente" ? "Si ce n'était pas vous, prévenez l'administrateur." : ""}
          </p>
          <div className="fr-btns-group fr-btns-group--inline-sm fr-btns-group--sm fr-mt-1w">
            <button type="button" className="fr-btn" disabled={encours} onClick={() => void faire(async () => { await t.retirerPoste(aRetirer.id); setARetirer(null); })}>Retirer</button>
            <button type="button" className="fr-btn fr-btn--secondary" onClick={() => setARetirer(null)}>Annuler</button>
          </div>
        </div>
      )}

      <section className="tchat-postes__bloc">
        <h3 className="fr-text--md fr-text--bold fr-mb-1w">Clé de secours</h3>
        {secours ? (
          <p className="fr-text--sm">Créée le {date(secours.creeLe)}. Si vous l'avez perdue, créez-en une nouvelle : l'ancienne ne servira plus.</p>
        ) : (
          <p className="fr-text--sm">Sans clé de secours, perdre tous vos postes ferait perdre l'historique de vos conversations. Créez-la une fois, notez-la, et oubliez-la.</p>
        )}
        <button type="button" className={`fr-btn fr-btn--sm ${secours ? "fr-btn--secondary" : ""}`} disabled={!pret || encours} onClick={() => void faire(async () => setSecret(await t.nouveauSecret()))}>
          {secours ? "Créer une nouvelle clé de secours" : "Créer ma clé de secours"}
        </button>
      </section>
    </div>
  );
}
