/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-DESTINATAIRES — Version 0.104.0 : une ligne « À », « Copie » ou « Copie cachée ». Trois lettres proposent
 * les collègues, un bureau entier, les écoles et mairies de l'annuaire, puis ceux à qui l'agent a déjà écrit. Une
 * adresse collée, ou toute une liste, se découpe d'elle-même. Retour arrière reprend la dernière.
 */
import { ClipboardEvent, KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { useMagasin } from "../../donnees/magasin";
import { useFichesAnnuaire } from "../../ecrans/Annuaire";
import { nomAgent } from "../../lib/agents";
import { lirePersonnes, nomDe, Personne } from "../../lib/mail";
import { adresseExterieure } from "../../lib/mailContexte";
import { ADRESSE, Contact, sansDoublons, suggerer } from "../../lib/mailEcrire";
import { AvatarMail } from "./AvatarMail";
import { contactsEcrits } from "./redactions";

/** Tous ceux à qui l'on peut écrire d'ici : l'équipe, ses bureaux, l'annuaire, et les adresses déjà utilisées. */
export function useContacts(): Contact[] {
  const m = useMagasin();
  const fiches = useFichesAnnuaire();
  return useMemo(() => {
    const agents = m.agents.filter((a) => a.actif && ADRESSE.test(a.email));
    const bureaux = [...new Set(agents.flatMap((a) => a.bureaux))].sort((a, b) => a.localeCompare(b, "fr"));
    const groupe = (nom: string, l: typeof agents): Contact => ({ nom, adresse: nom, detail: `${l.length} personnes`, sorte: "groupe", personnes: l.map((a) => ({ nom: nomAgent(a), adresse: a.email })) });
    return [
      ...agents.map((a): Contact => ({ nom: nomAgent(a), adresse: a.email, detail: a.bureaux.join(", "), sorte: "agent" })),
      ...bureaux.map((b) => groupe(`Bureau ${b}`, agents.filter((a) => a.bureaux.includes(b)))).filter((g) => g.personnes!.length > 1),
      groupe("Toute la division", agents),
      ...fiches.filter((f) => ADRESSE.test(f.courriel.trim())).map((f): Contact => ({ nom: f.nom, adresse: f.courriel.trim(), detail: [f.commune, f.uai].filter(Boolean).join(" · "), sorte: "fiche" })),
      ...Object.entries(contactsEcrits()).map(([adresse, c]): Contact => ({ nom: c.nom || adresse, adresse, detail: "", sorte: "vu" })),
    ];
  }, [m.agents, fiches]);
}

interface Props {
  libelle: string;
  valeur: Personne[];
  onChange: (l: Personne[]) => void;
  contacts: Contact[];
  /** Ceux qui sont déjà sur une autre ligne : on ne les propose pas deux fois. */
  ailleurs: Personne[];
  autoFocus?: boolean;
  children?: React.ReactNode;
}

export function ChampDestinataires({ libelle, valeur, onChange, contacts, ailleurs, autoFocus, children }: Props) {
  const id = useId();
  const [texte, setTexte] = useState("");
  const [rang, setRang] = useState(0);
  const [ouvert, setOuvert] = useState(false);
  const champ = useRef<HTMLInputElement>(null);
  const poids = useMemo(() => new Map(Object.entries(contactsEcrits()).map(([a, c]) => [a, c.n])), [texte === ""]); // eslint-disable-line react-hooks/exhaustive-deps
  const l = useMemo(() => (ouvert ? suggerer(texte, contacts, poids, [...valeur, ...ailleurs].map((p) => p.adresse)) : []), [texte, contacts, valeur, ailleurs, ouvert, poids]);
  useEffect(() => {
    if (autoFocus) champ.current?.focus();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const ajouter = (p: Personne[]) => {
    onChange(sansDoublons([...valeur, ...p]));
    setTexte("");
    setRang(0);
  };
  const prendre = (c: Contact) => ajouter(c.personnes ?? [{ nom: c.nom === c.adresse ? "" : c.nom, adresse: c.adresse }]);
  /** Ce qui est tapé devient une adresse ; ce qui n'en est pas une reste visible, en rouge. */
  const valider = (t = texte) => {
    const s = t.replace(/[\r\n\t]+/g, ",").trim();
    if (!s) return;
    const lues = lirePersonnes(s);
    // Un nom de l'annuaire est repris pour une adresse connue.
    ajouter(lues.length ? lues.map((p) => (p.nom ? p : { ...p, nom: contacts.find((c) => c.adresse.toLowerCase() === p.adresse.toLowerCase() && c.nom !== c.adresse)?.nom ?? "" })) : [{ nom: "", adresse: s }]);
  };
  const touche = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.ctrlKey || e.metaKey) return;
    if (l.length && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
      e.preventDefault();
      setRang((rang + (e.key === "ArrowDown" ? 1 : -1) + l.length) % l.length);
    } else if ((e.key === "Enter" || e.key === "Tab") && texte.trim()) {
      e.preventDefault();
      if (l[rang]) prendre(l[rang]);
      else valider();
    } else if (e.key === "Enter") e.preventDefault();
    else if (e.key === "," || e.key === ";") {
      e.preventDefault();
      valider();
    } else if (e.key === "Backspace" && !texte && valeur.length) {
      e.preventDefault();
      onChange(valeur.slice(0, -1));
    } else if (e.key === "Escape" && l.length) {
      e.stopPropagation();
      setOuvert(false);
    }
  };
  const coller = (e: ClipboardEvent<HTMLInputElement>) => {
    const t = e.clipboardData.getData("text/plain");
    if (!t.includes("@") || texte) return;
    e.preventDefault();
    valider(t);
  };
  return (
    <div className="ecrire-ligne">
      <label htmlFor={id}>{libelle}</label>
      <div className="ecrire-personnes" onMouseDown={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); champ.current?.focus(); } }}>
        {valeur.map((p) => {
          const faux = !ADRESSE.test(p.adresse);
          return (
            <span key={p.adresse} className={`ecrire-personne${faux ? " ecrire-personne--fausse" : ""}`} title={faux ? "Cette adresse n'est pas complète : cliquez pour la corriger" : `${p.adresse}${adresseExterieure(p.adresse) ? " (extérieur)" : ""}`}>
              {faux ? <span className="fr-icon-error-warning-line fr-icon--sm" aria-hidden="true" /> : <AvatarMail personne={p} taille="sm" />}
              <button type="button" className="ecrire-personne__nom" tabIndex={-1} aria-label={`Corriger ${nomDe(p)}`} onClick={() => { onChange(valeur.filter((x) => x !== p)); setTexte(p.adresse); setOuvert(false); champ.current?.focus(); }}>{nomDe(p)}</button>
              <button type="button" className="ecrire-personne__oter fr-icon-close-line" tabIndex={-1} title="Retirer" aria-label={`Retirer ${nomDe(p)}`} onClick={() => { onChange(valeur.filter((x) => x !== p)); champ.current?.focus(); }} />
            </span>
          );
        })}
        <input
          ref={champ} id={id} type="text" autoComplete="off" spellCheck={false} value={texte}
          role="combobox" aria-expanded={l.length > 0} aria-controls={`${id}-l`} aria-autocomplete="list" aria-activedescendant={l.length ? `${id}-${rang}` : undefined}
          onChange={(e) => { setTexte(e.target.value); setRang(0); setOuvert(true); }} onKeyDown={touche} onPaste={coller} onBlur={() => { setOuvert(false); valider(); }}
        />
        {l.length > 0 && (
          <ul id={`${id}-l`} className="ecrire-propositions m-verre-leger" role="listbox" aria-label="Contacts proposés">
            {l.map((c, i) => (
              <li key={c.sorte + c.adresse} id={`${id}-${i}`} role="option" aria-selected={i === rang} onMouseEnter={() => setRang(i)} onMouseDown={(e) => { e.preventDefault(); prendre(c); }}>
                {c.sorte === "groupe" ? <span className="ecrire-propositions__groupe fr-icon-team-line fr-icon--sm" aria-hidden="true" /> : <AvatarMail personne={c} icone={c.sorte === "fiche" ? "fr-icon-building-line" : undefined} />}
                <span><strong>{c.nom}</strong><small>{c.sorte === "groupe" ? c.detail : [c.nom === c.adresse ? "" : c.adresse, c.detail].filter(Boolean).join(" · ")}</small></span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {children}
    </div>
  );
}
