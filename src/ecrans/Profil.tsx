/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §REGLAGES-PROFIL — Mon profil : prénom, nom, accord des titres, anniversaire, avatar.
 */
import { useRef, useState } from "react";
import { Nuancier } from "../components/Nuancier";
import { avatarParDefaut, EMOJIS, ICONES, ReglageAvatar, TEINTES, TypeAvatar } from "../lib/personnalisation";
import { reduirePhoto } from "../lib/photo";
import { BoutonAide } from "../components/Aide";
import { ChampTexte } from "../components/ChampTexte";
import { Avatar } from "../components/Avatar";
import { useMagasin } from "../donnees/magasin";
import { libelleRole, lireAnniversaire, lirePoste, nomAgent } from "../lib/agents";
import { GENRES } from "../lib/referentiels";
import { peutGererEquipe } from "../lib/droits";

const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** Mon profil : informations modifiables par la personne elle-même. */
export function Profil() {
  const m = useMagasin();
  const moi = m.moi!;
  const an = lireAnniversaire(moi.anniversaire);
  const [jour, setJour] = useState<number | null>(an?.jour ?? null);
  const [mois, setMois] = useState<number | null>(an?.mois ?? null);
  const [erreurPoste, setErreurPoste] = useState("");
  const enregistrer = (avant: Record<string, unknown>, apres: Record<string, unknown>) => void m.modifier("Agents", moi.id, avant, apres);
  /** Enregistré quand le jour et le mois sont choisis tous les deux (ou effacés tous les deux). */
  const changerAnniversaire = (j: number | null, mo: number | null) => {
    setJour(j);
    setMois(mo);
    if ((j === null) !== (mo === null)) return;
    const valeur = j && mo ? `${String(j).padStart(2, "0")}/${String(mo).padStart(2, "0")}` : "";
    if (valeur !== moi.anniversaire) enregistrer({ Anniversaire: moi.anniversaire }, { Anniversaire: valeur });
  };

  return (
    <>
      <div className="entete-page">
        <div className="carte-personne__tete">
          <Avatar nom={nomAgent(moi)} email={moi.email} taille="lg" />
          <div>
            <h1 className="titre-page">Mon profil <BoutonAide cible="reglages#profil" /></h1>
            <span className="texte-discret">{moi.email}</span>
          </div>
        </div>
      </div>

      <ChoixAvatar />

      <section className="bloc">
        <dl className="fiche__infos fr-my-0">
          <div>
            <dt>Prénom</dt>
            <dd><ChampTexte valeur={moi.prenom} libelle="Prénom" obligatoire onEnregistrer={(v) => enregistrer({ Prenom: moi.prenom }, { Prenom: v })} /></dd>
          </div>
          <div>
            <dt>Nom</dt>
            <dd><ChampTexte valeur={moi.nom} libelle="Nom" obligatoire onEnregistrer={(v) => enregistrer({ Nom: moi.nom }, { Nom: v })} /></dd>
          </div>
          <div>
            <dt><label htmlFor="genre">Accord des titres</label></dt>
            <dd>
              <select id="genre" className="fr-select fr-select--sm" value={moi.genre} onChange={(e) => enregistrer({ Genre: moi.genre }, { Genre: e.target.value })}>
                <option value="">Non renseigné</option>
                {GENRES.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
              <span className="fr-hint-text">Facultatif. Sert à écrire « Cheffe » ou « Chef ».</span>
            </dd>
          </div>
          <div>
            <dt>Anniversaire</dt>
            <dd>
              <span className="anniversaire">
                <select className="fr-select fr-select--sm" aria-label="Jour" value={jour ?? ""} onChange={(e) => changerAnniversaire(Number(e.target.value) || null, mois)}>
                  <option value="">Jour</option>
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((j) => (
                    <option key={j} value={j}>{j}</option>
                  ))}
                </select>
                <select className="fr-select fr-select--sm" aria-label="Mois" value={mois ?? ""} onChange={(e) => changerAnniversaire(jour, Number(e.target.value) || null)}>
                  <option value="">Mois</option>
                  {MOIS.map((nom, i) => (
                    <option key={nom} value={i + 1}>{nom}</option>
                  ))}
                </select>
              </span>
              <span className="fr-hint-text">Facultatif, sans l'année. Visible de vous seul.</span>
            </dd>
          </div>
          <div>
            <dt>Poste</dt>
            <dd>
              <ChampTexte
                valeur={moi.poste}
                libelle="Numéro de poste"
                placeholder="4512"
                onEnregistrer={(v) => {
                  const p = lirePoste(v);
                  if (p === null) return setErreurPoste("Un numéro de poste compte de trois à six chiffres (par exemple 4512).");
                  setErreurPoste("");
                  enregistrer({ Poste: moi.poste }, { Poste: p });
                }}
              />
              {erreurPoste ? <span className="fr-error-text">{erreurPoste}</span> : <span className="fr-hint-text">Votre numéro de poste MiCollab, quatre chiffres en général : vos collègues vous appellent d'un clic depuis l'organigramme.</span>}
            </dd>
          </div>
          <div>
            <dt>Rôle</dt>
            <dd>{libelleRole(moi)}</dd>
          </div>
          <div>
            <dt>Bureaux</dt>
            <dd>{moi.bureaux.join(", ") || "—"}</dd>
          </div>
        </dl>
        <p className="texte-discret fr-text--sm fr-mt-2w fr-mb-0">
          {peutGererEquipe(moi) ? (
            <>Le rôle et les bureaux se modifient dans <a href="#/equipe">Gérer l'équipe</a>.</>
          ) : (
            "Le rôle et les bureaux sont modifiés par le chef de division ou l'administrateur de l'outil."
          )}
        </p>
      </section>
    </>
  );
}

const TYPES: { valeur: TypeAvatar; libelle: string; icone: string }[] = [
  { valeur: "initiales", libelle: "Initiales", icone: "fr-icon-font-size" },
  { valeur: "emoji", libelle: "Emoji", icone: "fr-icon-emoji-sticker-line" },
  { valeur: "icone", libelle: "Icône", icone: "fr-icon-star-line" },
  { valeur: "photo", libelle: "Photo", icone: "fr-icon-camera-line" },
];

const auHasard = <T,>(liste: readonly T[]): T => liste[Math.floor(Math.random() * liste.length)];

/** Choix de l'avatar : initiales, emoji, icône ou photo, sur une couleur au choix. */
function ChoixAvatar() {
  const m = useMagasin();
  const moi = m.moi!;
  const p = m.parametres;
  const actuel = p.avatar ?? avatarParDefaut(moi.email);
  // L'aperçu suit les clics sans attendre l'enregistrement.
  const [apercu, setApercu] = useState<ReglageAvatar | null>(null);
  const a = apercu ?? actuel;
  const [erreur, setErreur] = useState("");
  const [photoPrete, setPhotoPrete] = useState(a.type === "photo" ? a.valeur : "");
  const fichier = useRef<HTMLInputElement>(null);

  const choisir = (n: ReglageAvatar | null) => {
    setErreur("");
    setApercu(n ?? avatarParDefaut(moi.email));
    void m.enregistrerParametres({ ...p, avatar: n });
  };
  const changerType = (type: TypeAvatar) => {
    if (type === a.type) return;
    if (type === "photo") {
      if (photoPrete) choisir({ ...a, type, valeur: photoPrete });
      else fichier.current?.click();
      return;
    }
    const valeur = type === "emoji" ? auHasard(EMOJIS) : type === "icone" ? auHasard(ICONES) : "";
    choisir({ ...a, type, valeur });
  };
  const lirePhoto = async (f: File | undefined) => {
    if (!f) return;
    try {
      const valeur = await reduirePhoto(f);
      setPhotoPrete(valeur);
      choisir({ ...a, type: "photo", valeur });
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Cette image n'a pas pu être lue.");
    } finally {
      if (fichier.current) fichier.current.value = "";
    }
  };
  const tirerAuSort = () => {
    const type = auHasard<TypeAvatar>(["initiales", "emoji", "icone"]);
    choisir({ type, teinte: auHasard(TEINTES), valeur: type === "emoji" ? auHasard(EMOJIS) : type === "icone" ? auHasard(ICONES) : "" });
  };

  return (
    <section className="bloc choix-avatar" aria-labelledby="titre-avatar">
      <h2 className="bloc__titre" id="titre-avatar"><span className="fr-icon-user-line" aria-hidden="true" /> Mon avatar</h2>
      <div className="choix-avatar__corps">
        <div className="choix-avatar__apercu">
          <Avatar nom={nomAgent(moi)} email={moi.email} taille="xl" reglage={a} />
          <button type="button" className="fr-btn fr-btn--tertiary fr-btn--sm" onClick={tirerAuSort}>
            <span aria-hidden="true">🎲</span>&nbsp;Au hasard
          </button>
        </div>
        <div className="choix-avatar__reglages">
          <div className="segments" role="radiogroup" aria-label="Type d'avatar">
            {TYPES.map((t) => (
              <button key={t.valeur} type="button" role="radio" aria-checked={a.type === t.valeur} className="segments__option" onClick={() => changerType(t.valeur)}>
                <span className={`${t.icone} fr-icon--sm`} aria-hidden="true" /> {t.libelle}
              </button>
            ))}
          </div>

          {a.type === "emoji" && (
            <div className="grille-avatar" role="radiogroup" aria-label="Emoji">
              {EMOJIS.map((e) => (
                <button key={e} type="button" role="radio" aria-checked={a.valeur === e} className="grille-avatar__choix grille-avatar__choix--emoji" onClick={() => choisir({ ...a, valeur: e })}>{e}</button>
              ))}
            </div>
          )}
          {a.type === "icone" && (
            <div className="grille-avatar" role="radiogroup" aria-label="Icône">
              {ICONES.map((i) => (
                <button key={i} type="button" role="radio" aria-checked={a.valeur === i} aria-label={i.replace("fr-icon-", "").replace(/-line$/, "").replace(/-\d$/, "")} className={`grille-avatar__choix ${i}`} onClick={() => choisir({ ...a, valeur: i })} />
              ))}
            </div>
          )}
          {a.type === "photo" && (
            <p className="fr-mb-2w">
              <button type="button" className="fr-btn fr-btn--secondary fr-btn--sm fr-icon-image-add-line fr-btn--icon-left" onClick={() => fichier.current?.click()}>
                Choisir une autre photo
              </button>
            </p>
          )}
          <input ref={fichier} type="file" accept="image/*" className="fr-sr-only" tabIndex={-1} aria-hidden="true" onChange={(e) => void lirePhoto(e.target.files?.[0])} />
          {erreur && <p className="fr-error-text fr-mt-0" role="alert">{erreur}</p>}

          {a.type !== "photo" && (
            <>
              <p className="fr-text--sm fr-mb-1w">Couleur</p>
              <Nuancier libelle="Couleur de l'avatar" valeur={a.teinte} onChoisir={(teinte) => choisir({ ...a, teinte })} />
            </>
          )}

          <p className="fr-hint-text fr-mt-2w fr-mb-0">
            Votre avatar est visible de toute l'équipe, à côté de votre nom.
            {a.type === "photo" && " La photo est réduite à 160 × 160 pixels et rangée dans le document Grist de la division ; elle n'est envoyée nulle part ailleurs."}
            {p.avatar && (
              <>
                {" "}
                <button type="button" className="fr-link fr-text--sm lien-bouton" onClick={() => choisir(null)}>Reprendre l'avatar tiré au sort à mon arrivée</button>
              </>
            )}
          </p>
        </div>
      </div>
    </section>
  );
}
