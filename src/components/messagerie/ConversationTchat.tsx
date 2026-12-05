/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MESSAGERIE-CONVERSATION — Version 0.27.0 (lot 17b) : une conversation ouverte.
 *
 * Les bulles (les miennes à droite, en bleu), regroupées par jour et par auteur ; les réponses
 * citent le message d'origine ; les réactions s'ajoutent d'un clic. Accusés de lecture (décision du
 * 5 décembre 2026) : « Vu » sous mon dernier message lu en tête-à-tête ; en groupe, la petite
 * pastille de chaque lecteur sous le dernier message qu'il a lu, son nom au survol.
 *
 * Hors des horaires (le week-end, un jour férié, avant 7 h 30, après 17 h 30), une pastille propose
 * d'envoyer le message au prochain jour ouvré à 8 h 30 (§TCHAT-HORAIRES). Une suggestion, jamais
 * une obligation : on l'ignore, on la ferme, ou on la suit d'un clic.
 */
import { FormEvent, KeyboardEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useMagasin } from "../../donnees/magasin";
import { useMessagerie } from "../../hooks/useMessagerie";
import { Agent, nomAgent } from "../../lib/agents";
import { apercu, Contenu, Conversation, dernieresLectures, directVivant, estCache, suiveurs, envoiDiffereSuggere, messagesDe, MessageTchat, quandLisible, REACTIONS, reactionsDe, sameDay, suite } from "../../lib/tchat";
import { glissePortable, lireIci, repereGlisse } from "../../lib/ici";
import { Repere } from "../../lib/reperes";
import { Avatar } from "../Avatar";
import { BulleFlottante } from "../BulleFlottante";
import { ChoixRepere } from "../Contexte";
import { ObjetRepere } from "./ObjetRepere";

const heure = (s: number) => new Date(s * 1000).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" });
function jourLisible(s: number) {
  const d = new Date(s * 1000);
  const auj = new Date();
  const hier = new Date(auj.getFullYear(), auj.getMonth(), auj.getDate() - 1);
  if (d.toDateString() === auj.toDateString()) return "Aujourd'hui";
  if (d.toDateString() === hier.toDateString()) return "Hier";
  return d.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });
}

export function ConversationTchat({ conversation: c, visible }: { conversation: Conversation; visible: boolean }) {
  const m = useMagasin();
  const t = useMessagerie()!;
  const moi = m.moi!;
  const [texte, setTexte] = useState("");
  const [reponse, setReponse] = useState<MessageTchat | null>(null);
  const [palette, setPalette] = useState<number | null>(null);
  const [differer, setDifferer] = useState(false);
  const [suggestionFermee, setSuggestionFermee] = useState(false);
  const [envoi, setEnvoi] = useState(false);
  const [menu, setMenu] = useState<"" | "menu" | "choisir">("");
  const [ici, setIci] = useState<Repere | null>(null);
  const [survolGlisse, setSurvolGlisse] = useState(false);
  const boutonPlus = useRef<HTMLButtonElement>(null);
  const [erreur, setErreur] = useState("");
  const [instant, setInstant] = useState(Math.floor(Date.now() / 1000));
  const fil = useRef<HTMLDivElement>(null);
  const champ = useRef<HTMLTextAreaElement>(null);
  const enBas = useRef(true);

  useEffect(() => {
    const x = window.setInterval(() => setInstant(Math.floor(Date.now() / 1000)), 30000);
    return () => window.clearInterval(x);
  }, []);
  const tous = useMemo(() => messagesDe(m.messagesTchat, c.id, moi.email, instant), [m.messagesTchat, c.id, moi.email, instant]);
  const bulles = tous.filter((x) => !estCache(t.contenus.get(x.id)));
  const membres = useMemo(() => c.membres.map((id) => m.agents.find((a) => a.id === id)).filter((a): a is Agent => Boolean(a)), [c.membres, m.agents]);
  const parEmail = (e: string) => m.agents.find((a) => a.email.toLowerCase() === e.toLowerCase());
  const visibles = bulles.filter((x) => !x.visibleLe || x.visibleLe <= instant);
  const lectures = useMemo(() => dernieresLectures(visibles, c, m.lecturesTchat, membres.filter((a) => a.id !== moi.id)), [visibles, c, m.lecturesTchat, membres, moi.id]);
  const suggestion = useMemo(() => envoiDiffereSuggere(new Date(instant * 1000)), [instant]);

  // Le fil descend au dernier message, sauf si l'on est remonté lire plus haut.
  useLayoutEffect(() => {
    const f = fil.current;
    if (f && enBas.current) f.scrollTop = f.scrollHeight;
  }, [bulles.length, t.contenus.size]);
  // Lu dès que la conversation est sous les yeux.
  const dernier = visibles[visibles.length - 1]?.id ?? 0;
  useEffect(() => {
    if (!visible || !dernier) return;
    const lire = () => document.visibilityState === "visible" && t.marquerLu(c, Math.max(...tous.filter((x) => !x.visibleLe || x.visibleLe <= instant).map((x) => x.id)));
    lire();
    document.addEventListener("visibilitychange", lire);
    return () => document.removeEventListener("visibilitychange", lire);
  }, [visible, dernier, c.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    champ.current?.focus();
  }, [c.id]);

  const envoyer = async (e?: FormEvent) => {
    e?.preventDefault();
    const x = texte.trim();
    if (!x || envoi) return;
    setEnvoi(true);
    setErreur("");
    try {
      const contenu: Contenu = { t: "texte", texte: x, ...(reponse ? { reponse: reponse.id } : {}) };
      await t.envoyer(c, contenu, differer && suggestion ? Math.floor(suggestion.getTime() / 1000) : undefined);
      setTexte("");
      if (champ.current) champ.current.style.height = "";
      setReponse(null);
      setDifferer(false);
      enBas.current = true;
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "Le message n'est pas parti. Réessayez.");
    } finally {
      setEnvoi(false);
      champ.current?.focus();
    }
  };
  // §MESSAGERIE-PARTAGER — 0.28.0 : un repère (où j'en suis, ou un élément choisi), avec le texte en cours comme mot.
  const partager = async (repere: Repere, ici = false) => {
    setMenu("");
    setErreur("");
    try {
      await t.envoyer(c, { t: "repere", repere, ...(texte.trim() ? { mot: texte.trim() } : {}), ...(ici ? { ici: true } : {}) });
      setTexte("");
      if (champ.current) champ.current.style.height = "";
      enBas.current = true;
    } catch (x) {
      setErreur(x instanceof Error ? x.message : "Le repère n'est pas parti. Réessayez.");
    }
  };
  const touche = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void envoyer();
    }
    if (e.key === "Escape" && reponse) setReponse(null);
  };
  const citation = (id: number) => {
    const x = tous.find((y) => y.id === id);
    const cc = x && t.contenus.get(x.id);
    return x ? { auteur: nomAgent(parEmail(x.auteur)) || x.auteur, texte: x.supprime ? "Message retiré" : apercu(cc) } : null;
  };

  if (!t.aUneCle(c))
    return (
      <div className="tchat-conv__attente">
        <span className="fr-icon-lock-line" aria-hidden="true" />
        <p>La clé de cette conversation n'est pas encore arrivée sur ce poste. Elle arrive dès qu'un autre membre ouvre l'outil.</p>
      </div>
    );

  return (
    <div
      className={`tchat-conv${survolGlisse ? " tchat-conv--depot" : ""}`}
      onDragOver={(e) => {
        if (!glissePortable(e.dataTransfer)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = e.dataTransfer.effectAllowed === "move" ? "move" : "copy";
        setSurvolGlisse(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setSurvolGlisse(false);
      }}
      onDrop={(e) => {
        setSurvolGlisse(false);
        const r = repereGlisse(e.dataTransfer);
        if (!r) return;
        e.preventDefault();
        void partager(r);
      }}
    >
      {survolGlisse && (
        <div className="tchat-conv__depot" aria-hidden="true">
          <span className="fr-icon-download-line" /> Lâchez pour l'envoyer ici
        </div>
      )}
      <div
        ref={fil}
        className={`tchat-conv__fil${suggestion && !suggestionFermee ? " tchat-conv__fil--suggestion" : ""}`}
        onScroll={(e) => {
          const f = e.currentTarget;
          enBas.current = f.scrollHeight - f.scrollTop - f.clientHeight < 40;
        }}
      >
        {bulles.length === 0 && <p className="tchat-conv__vide">Écrivez le premier message. Il est chiffré sur ce poste avant de partir : seuls les membres de la conversation peuvent le lire.</p>}
        {bulles.map((x, i) => {
          const contenu = t.contenus.get(x.id);
          const mien = x.auteur.toLowerCase() === moi.email.toLowerCase();
          const auteur = parEmail(x.auteur);
          const precedent = bulles[i - 1];
          const enchaine = suite(precedent, x);
          const nouveauJour = !precedent || !sameDay(precedent.quand, x.quand);
          const differe = x.visibleLe > instant;
          const reactions = reactionsDe(x.id, tous, t.contenus);
          // En tête-à-tête, « Vu » ne s'affiche que sous le dernier message, s'il est de moi.
          const lus = c.nature === "directe" && i !== bulles.length - 1 ? [] : lectures.get(x.id) ?? [];
          const cite = contenu?.t === "texte" && contenu.reponse ? citation(contenu.reponse) : null;
          return (
            <div key={x.id}>
              {nouveauJour && <p className="tchat-conv__jour">{jourLisible(x.quand)}</p>}
              <div className={`bulle-tchat${mien ? " bulle-tchat--mienne" : ""}${enchaine && !nouveauJour ? " bulle-tchat--suite" : ""}${differe ? " bulle-tchat--differee" : ""}`}>
                {!mien && c.nature === "groupe" && (!enchaine || nouveauJour) ? <Avatar nom={nomAgent(auteur)} email={x.auteur} taille="sm" /> : !mien && c.nature === "groupe" ? <span className="bulle-tchat__place" /> : null}
                <div className="bulle-tchat__colonne">
                  {!mien && c.nature === "groupe" && (!enchaine || nouveauJour) && <span className="bulle-tchat__auteur">{auteur?.prenom || nomAgent(auteur) || x.auteur}</span>}
                  {contenu?.t === "repere" && !x.supprime ? (
                    contenu.direct ? (
                      <ObjetDirect x={x} contenu={contenu} mien={mien} prenom={auteur?.prenom || nomAgent(auteur)} tous={tous} />
                    ) : (
                      <ObjetRepere repere={contenu.repere} mot={contenu.mot} etiquette={contenu.ici ? (mien ? "Où j'en étais" : `Où ${auteur?.prenom || "il ou elle"} en était`) : "Repère"} />
                    )
                  ) : (
                  <div className="bulle-tchat__corps" title={heure(x.quand)}>
                    {cite && (
                      <span className="bulle-tchat__citation">
                        <strong>{cite.auteur}</strong>
                        {cite.texte}
                      </span>
                    )}
                    {x.supprime || contenu === null ? (
                      <span className="bulle-tchat__retire">{x.supprime ? "Message retiré" : "Message illisible sur ce poste"}</span>
                    ) : contenu?.t === "texte" ? (
                      <span className="bulle-tchat__texte">
                        <TexteAvecLiens texte={contenu.texte} />
                      </span>
                    ) : (
                      <span className="bulle-tchat__retire">Déchiffrement…</span>
                    )}
                    <span className="bulle-tchat__heure">{heure(x.quand)}</span>
                  </div>
                  )}
                  {differe && (
                    <span className="bulle-tchat__programme">
                      <span className="fr-icon-timer-line fr-icon--xs" aria-hidden="true" /> Programmé pour {quandLisible(new Date(x.visibleLe * 1000), new Date())}
                      <button type="button" className="fr-link fr-text--xs" onClick={() => void t.publierMaintenant(x)}>Envoyer maintenant</button>
                    </span>
                  )}
                  {reactions.size > 0 && (
                    <span className="bulle-tchat__reactions">
                      {[...reactions].map(([e, qui]) => {
                        const deMoi = qui.includes(moi.email.toLowerCase());
                        return (
                          <button key={e} type="button" className={`reaction-tchat${deMoi ? " est-mienne" : ""}`} title={qui.map((q) => nomAgent(parEmail(q)) || q).join(", ")} aria-pressed={deMoi} onClick={() => void t.reagir(c, x.id, e, deMoi)}>
                            {e} {qui.length > 1 && <span>{qui.length}</span>}
                          </button>
                        );
                      })}
                    </span>
                  )}
                  {lus.length > 0 && mien && (
                    <span className="bulle-tchat__lus">
                      {c.nature === "directe" ? (
                        <>Vu</>
                      ) : (
                        lus.map((a) => (
                          <span key={a.id} className="bulle-tchat__lecteur" title={`Lu par ${nomAgent(a)}`}>
                            <Avatar nom={nomAgent(a)} email={a.email} taille="sm" />
                          </span>
                        ))
                      )}
                    </span>
                  )}
                  {lus.length > 0 && !mien && c.nature === "groupe" && (
                    <span className="bulle-tchat__lus">
                      {lus.map((a) => (
                        <span key={a.id} className="bulle-tchat__lecteur" title={`Lu par ${nomAgent(a)}`}>
                          <Avatar nom={nomAgent(a)} email={a.email} taille="sm" />
                        </span>
                      ))}
                    </span>
                  )}
                </div>
                {!x.supprime && (contenu?.t === "texte" || contenu?.t === "repere") && (
                  <span className="bulle-tchat__actions">
                    <button type="button" className="fr-icon-reply-line" title="Répondre" aria-label="Répondre à ce message" onClick={() => { setReponse(x); champ.current?.focus(); }} />
                    <button type="button" className="fr-icon-emoji-sticker-line" title="Réagir" aria-label="Réagir à ce message" aria-expanded={palette === x.id} onClick={() => setPalette(palette === x.id ? null : x.id)} />
                    {mien && <button type="button" className="fr-icon-delete-line" title="Retirer le message" aria-label="Retirer ce message" onClick={() => void t.retirerMessage(x)} />}
                    {palette === x.id && (
                      <span className="bulle-tchat__palette" role="group" aria-label="Réactions">
                        {REACTIONS.map((e) => (
                          <button key={e} type="button" onClick={() => { setPalette(null); void t.reagir(c, x.id, e, Boolean(reactions.get(e)?.includes(moi.email.toLowerCase()))); }}>{e}</button>
                        ))}
                      </span>
                    )}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {suggestion && !suggestionFermee && (
        <div className={`tchat-conv__suggestion${differer ? " est-active" : ""}`} role="status">
          <span className="fr-icon-timer-line fr-icon--sm" aria-hidden="true" />
          <button type="button" className="tchat-conv__suggestion-texte" aria-pressed={differer} onClick={() => setDifferer(!differer)}>
            {differer ? `Envoi ${quandLisible(suggestion, new Date())}` : `Envoyer ${quandLisible(suggestion, new Date())} ?`}
          </button>
          <button type="button" className="fr-icon-close-line tchat-conv__suggestion-fermer" aria-label="Ignorer la suggestion" title="Ignorer" onClick={() => { setSuggestionFermee(true); setDifferer(false); }} />
        </div>
      )}

      <form className="tchat-conv__saisie" onSubmit={(e) => void envoyer(e)}>
        {reponse && (
          <div className="tchat-conv__reponse">
            <span className="fr-icon-reply-line fr-icon--sm" aria-hidden="true" />
            <span>
              Réponse à <strong>{citation(reponse.id)?.auteur}</strong> : {citation(reponse.id)?.texte}
            </span>
            <button type="button" className="fr-icon-close-line" aria-label="Annuler la réponse" onClick={() => setReponse(null)} />
          </div>
        )}
        {erreur && <p className="fr-error-text fr-mt-0">{erreur}</p>}
        <div className="tchat-conv__ligne">
          <button
            ref={boutonPlus}
            type="button"
            className="tchat-conv__plus fr-icon-add-line"
            aria-label="Partager où j'en suis, un élément de l'outil…"
            title="Partager…"
            aria-expanded={menu !== ""}
            onClick={() => {
              setIci(lireIci());
              setMenu(menu ? "" : "menu");
            }}
          />
          {menu === "menu" && ici && (
            <BulleFlottante ancre={boutonPlus.current} titre="Partager" onFermer={() => setMenu("")} largeur={20}>
              <div className="tchat-menu">
                <button type="button" className="tchat-menu__choix" onClick={() => void partager(ici, true)}>
                  <span className="tchat-menu__icone fr-icon-map-pin-user-line" aria-hidden="true" />
                  <span>
                    <strong>Où j'en suis</strong>
                    <span className="fr-hint-text">{ici.titre}</span>
                  </span>
                </button>
                <button
                  type="button"
                  className="tchat-menu__choix"
                  onClick={() => {
                    setMenu("");
                    void t.demarrerDirect(c).catch((x) => setErreur(x instanceof Error ? x.message : "Le partage n'a pas démarré."));
                  }}
                >
                  <span className="tchat-menu__icone tchat-menu__icone--direct fr-icon-live-line" aria-hidden="true" />
                  <span>
                    <strong>En direct, jusqu'à l'arrêt</strong>
                    <span className="fr-hint-text">Suit vos déplacements dans l'outil</span>
                  </span>
                </button>
                <button type="button" className="tchat-menu__choix" onClick={() => setMenu("choisir")}>
                  <span className="tchat-menu__icone fr-icon-search-line" aria-hidden="true" />
                  <span>
                    <strong>Un élément de l'outil…</strong>
                    <span className="fr-hint-text">École, commune, dossier, écrit</span>
                  </span>
                </button>
                {texte.trim() && <p className="fr-text--xs texte-discret fr-mb-0 fr-mt-1w">Votre texte en cours l'accompagnera.</p>}
              </div>
            </BulleFlottante>
          )}
          {menu === "choisir" && (
            <BulleFlottante ancre={boutonPlus.current} titre="Partager un élément" onFermer={() => setMenu("")} largeur={22}>
              <ChoixRepere onChoisir={(r) => partager(r)} />
            </BulleFlottante>
          )}
          <textarea
            ref={champ}
            className="tchat-conv__champ"
            rows={1}
            aria-label="Votre message"
            placeholder="Votre message…"
            value={texte}
            onChange={(e) => {
              setTexte(e.target.value);
              e.target.style.height = "auto";
              e.target.style.height = `${Math.min(e.target.scrollHeight, 160)}px`;
            }}
            onKeyDown={touche}
          />
          <button type="submit" className={`tchat-conv__envoyer ${differer ? "fr-icon-timer-line" : "fr-icon-send-plane-fill"}`} aria-label={differer ? "Programmer l'envoi" : "Envoyer"} title={differer ? "Programmer l'envoi" : "Envoyer (Entrée)"} disabled={!texte.trim() || envoi} />
        </div>
      </form>
    </div>
  );
}

/** §MESSAGERIE-LIENS — Les adresses web et les liens de l'outil (#/…) d'un message, cliquables. */
function TexteAvecLiens({ texte }: { texte: string }) {
  const morceaux: (string | { lien: string })[] = [];
  let debut = 0;
  for (const x of texte.matchAll(/(?:https?:\/\/|#\/)[^\s<>"]+[^\s<>".,;:!?)\]']/g)) {
    if (x.index! > debut) morceaux.push(texte.slice(debut, x.index));
    morceaux.push({ lien: x[0] });
    debut = x.index! + x[0].length;
  }
  if (debut < texte.length) morceaux.push(texte.slice(debut));
  return (
    <>
      {morceaux.map((m, i) =>
        typeof m === "string" ? (
          m
        ) : m.lien.startsWith("#/") ? (
          <a key={i} href={m.lien}>{m.lien}</a>
        ) : (
          <a key={i} href={m.lien} target="_blank" rel="noopener noreferrer">{m.lien}</a>
        ),
      )}
    </>
  );
}

/** §MESSAGERIE-OBJET-DIRECT — 0.28.1 : un partage en direct, avec « Suivre » ou « Arrêter ». */
function ObjetDirect({ x, contenu, mien, prenom, tous }: { x: MessageTchat; contenu: Extract<Contenu, { t: "repere" }>; mien: boolean; prenom: string; tous: MessageTchat[] }) {
  const m = useMagasin();
  const t = useMessagerie()!;
  const [instant, setInstant] = useState(Math.floor(Date.now() / 1000));
  useEffect(() => {
    const i = window.setInterval(() => setInstant(Math.floor(Date.now() / 1000)), 5000);
    return () => window.clearInterval(i);
  }, []);
  const vivant = directVivant(contenu, instant);
  const qui = suiveurs(x.id, tous, t.contenus).filter((e) => e !== x.auteur.toLowerCase());
  const noms = qui.map((e) => m.agents.find((a) => a.email.toLowerCase() === e)?.prenom || e);
  const etiquette = vivant ? (mien ? "Vous, en direct" : `${prenom}, en direct`) : contenu.direct?.actif ? "Partage interrompu" : "Partage terminé";
  return (
    <ObjetRepere repere={contenu.repere} mot={contenu.mot} etiquette={etiquette} enDirect={vivant}>
      {vivant && (
        <span className="objet-repere__actions">
          {mien ? (
            <>
              {noms.length > 0 && <span className="fr-text--xs texte-discret">Suivi par {noms.join(", ")}</span>}
              <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-stop-circle-line fr-btn--icon-left" onClick={() => void t.arreterDirect()}>Arrêter</button>
            </>
          ) : t.suivi === x.id ? (
            <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary fr-icon-eye-off-line fr-btn--icon-left" onClick={() => void t.nePlusSuivre()}>Ne plus suivre</button>
          ) : (
            <button type="button" className="fr-btn fr-btn--sm fr-icon-eye-line fr-btn--icon-left" onClick={() => void t.suivre(x)}>Suivre</button>
          )}
        </span>
      )}
    </ObjetRepere>
  );
}
