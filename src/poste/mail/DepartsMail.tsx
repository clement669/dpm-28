/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MAIL-DEPARTS — Version 0.104.0 : les messages sur le départ, visibles de toutes les pages. Dix secondes pour
 * se raviser, puis « envoyé » ; un échec reste affiché jusqu'à ce qu'on l'ait vu, avec le message prêt à repartir.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { activer } from "./magasin";
import { annulerEnvoi, DELAI_ENVOI_MS, Depart, oublierDepart, partirMaintenant, useDeparts } from "./redactions";
import { arreterSerie, oublierSerie, reprendreSerie, Serie, suspendreSerie, useSeries } from "./serie";

const versLaBoite = () => {
  if (!location.hash.startsWith("#/boite-mail")) location.hash = "#/boite-mail";
};

export function DepartsMail() {
  const l = useDeparts();
  const series = useSeries();
  return l.length + series.length ? createPortal(<div className="departs">{series.map((s) => <UneSerie key={s.id} s={s} />)}{l.map((d) => <UnDepart key={d.redaction.id} d={d} />)}</div>, document.body) : null;
}

/** 0.106.0 : un envoi en nombre (§MAIL-SERIE), avec son avancement, de quoi le suspendre et ce qui n'est pas parti. */
function UneSerie({ s }: { s: Serie }) {
  const [, battre] = useState(0);
  const attend = s.phase === "attente";
  useEffect(() => {
    if (!attend) return;
    const t = window.setInterval(() => battre((n) => n + 1), 250);
    return () => window.clearInterval(t);
  }, [attend]);
  const n = s.messages.length;
  const traites = s.faits.length + s.echecs.length;
  const reste = Math.max(0, Math.ceil((s.a - Date.now()) / 1000));
  const rates = s.echecs.length > 0;
  const partis = `${s.faits.length} message${s.faits.length > 1 ? "s" : ""} envoyé${s.faits.length > 1 ? "s" : ""}`;
  return (
    <div className={`depart m-verre-leger${s.phase === "fini" ? " depart--fini" : ""} depart--${s.phase === "fini" ? (rates ? "echec" : "parti") : s.phase === "pause" && s.raison ? "echec" : s.phase}`} role={s.raison ? "alert" : "status"}>
      <span className={`depart__icone ${s.phase === "fini" ? (rates ? "fr-icon-error-warning-line" : "fr-icon-checkbox-circle-line") : s.phase === "envoi" ? "fr-icon-refresh-line" : s.phase === "pause" && s.raison ? "fr-icon-error-warning-line" : "fr-icon-send-plane-line"}`} aria-hidden="true" />
      <div>
        <p><strong>{attend ? `${n} messages` : s.phase === "fini" ? (s.faits.length < n ? `${partis} sur ${n}` : partis) : `${s.faits.length} sur ${n} envoyé${s.faits.length > 1 ? "s" : ""}`}</strong>{attend && <span aria-hidden="true"> dans {reste} s</span>}{s.phase === "pause" && " · en pause"}</p>
        <p>{s.raison || s.titre}</p>
        {rates && (
          <details className="depart__rates" open={s.phase === "fini"}>
            <summary>{s.echecs.length > 1 ? `${s.echecs.length} messages à vérifier` : "1 message à vérifier"}</summary>
            <ul>{s.echecs.map((x) => <li key={x.cle}><strong>{x.nom}</strong> : {x.raison}</li>)}</ul>
          </details>
        )}
      </div>
      <span className="depart__gestes">
        {attend && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => arreterSerie(s.id)}>Annuler</button>}
        {s.phase === "envoi" && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => suspendreSerie(s.id)}>Pause</button>}
        {s.phase === "pause" && <button type="button" className="fr-btn fr-btn--sm" onClick={() => reprendreSerie(s.id)}>Reprendre</button>}
        {(s.phase === "envoi" || s.phase === "pause") && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline" onClick={() => arreterSerie(s.id)}>Arrêter</button>}
        {s.phase === "fini" && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-line" title="Fermer" onClick={() => oublierSerie(s.id)}>Fermer</button>}
      </span>
      {attend ? <span className="depart__temps" aria-hidden="true" style={{ animationDuration: `${DELAI_ENVOI_MS}ms` }} /> : s.phase !== "fini" && <span className="depart__avance" aria-hidden="true" style={{ transform: `scaleX(${traites / n})` }} />}
    </div>
  );
}

function UnDepart({ d }: { d: Depart }) {
  const [, battre] = useState(0);
  const attend = d.phase === "attente";
  useEffect(() => {
    if (!attend) return;
    const t = window.setInterval(() => battre((n) => n + 1), 250);
    return () => window.clearInterval(t);
  }, [attend]);
  const reste = Math.max(0, Math.ceil((d.a - Date.now()) / 1000));
  const id = d.redaction.id;
  const objet = d.redaction.objet.trim() || "Message sans objet";
  return (
    <div className={`depart m-verre-leger depart--${d.phase}`} role={d.phase === "echec" ? "alert" : "status"}>
      <span className={`depart__icone ${{ attente: "fr-icon-send-plane-line", envoi: "fr-icon-refresh-line", parti: "fr-icon-checkbox-circle-line", echec: "fr-icon-error-warning-line" }[d.phase]}`} aria-hidden="true" />
      <div>
        <p><strong>{{ attente: "Envoi", envoi: "Envoi en cours", parti: "Message envoyé", echec: d.redaction.erreur?.code === "incertain" ? "Envoi incertain" : "Message non envoyé" }[d.phase]}</strong>{attend && <span aria-hidden="true"> dans {reste} s</span>}</p>
        <p>{d.phase === "echec" ? d.texte : d.phase === "parti" && d.texte.endsWith(".") ? d.texte : `${objet} · ${d.texte}`}</p>
      </div>
      <span className="depart__gestes">
        {attend && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => { annulerEnvoi(id); versLaBoite(); }}>Annuler</button>}
        {attend && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-arrow-right-line" title="Envoyer tout de suite" onClick={() => partirMaintenant(id)}>Envoyer tout de suite</button>}
        {d.phase === "echec" && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary" onClick={() => { oublierDepart(id); activer(id); versLaBoite(); }}>Reprendre</button>}
        {(d.phase === "echec" || d.phase === "parti") && <button type="button" className="fr-btn fr-btn--sm fr-btn--tertiary-no-outline fr-icon-close-line" title="Fermer" onClick={() => oublierDepart(id)}>Fermer</button>}
      </span>
      {attend && <span className="depart__temps" aria-hidden="true" style={{ animationDuration: `${DELAI_ENVOI_MS}ms` }} />}
    </div>
  );
}
