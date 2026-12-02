import { useEffect, useRef, useState } from "react";
import { Avatar } from "./Avatar";

type Panneau = "notifications" | "parametres" | "profil" | null;

interface Props {
  nom: string;
  email: string;
  role?: string;
  bureau?: string;
  onDeconnexion?: () => void;
}

/**
 * Barre du haut : nom de l'outil à gauche ; à droite, centre de notifications, paramètres et profil.
 * Chaque bouton ouvre un petit panneau ; un clic ailleurs ou la touche Échap le referme.
 */
export function BarreHaute({ nom, email, role, bureau, onDeconnexion }: Props) {
  const [ouvert, setOuvert] = useState<Panneau>(null);
  const zone = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ouvert) return;
    const clic = (e: MouseEvent) => {
      if (zone.current && !zone.current.contains(e.target as Node)) setOuvert(null);
    };
    const touche = (e: KeyboardEvent) => e.key === "Escape" && setOuvert(null);
    document.addEventListener("mousedown", clic);
    document.addEventListener("keydown", touche);
    return () => {
      document.removeEventListener("mousedown", clic);
      document.removeEventListener("keydown", touche);
    };
  }, [ouvert]);

  const basculer = (p: Panneau) => setOuvert((actuel) => (actuel === p ? null : p));

  return (
    <header className="barre">
      <div className="barre__marque">
        <span className="barre__logo fr-icon-dashboard-3-line" aria-hidden="true" />
        <div>
          <p className="barre__titre">Pilotage DPM</p>
          <p className="barre__sous-titre">DSDEN d'Eure-et-Loir · Division de la prospective et des moyens</p>
        </div>
      </div>

      <div className="barre__actions" ref={zone}>
        <button
          className="rond fr-icon-notification-3-line"
          title="Notifications"
          aria-label="Notifications"
          aria-expanded={ouvert === "notifications"}
          onClick={() => basculer("notifications")}
        />
        <button
          className="rond fr-icon-settings-5-line"
          title="Paramètres"
          aria-label="Paramètres"
          aria-expanded={ouvert === "parametres"}
          onClick={() => basculer("parametres")}
        />
        <button
          className="rond rond--avatar"
          title="Mon profil"
          aria-label="Mon profil"
          aria-expanded={ouvert === "profil"}
          onClick={() => basculer("profil")}
        >
          <Avatar nom={nom} email={email} />
        </button>

        {ouvert === "notifications" && (
          <div className="panneau" role="dialog" aria-label="Notifications">
            <p className="panneau__titre">Notifications</p>
            <p className="panneau__vide">
              <span className="fr-icon-notification-3-line" aria-hidden="true" /> Aucune notification pour l'instant.
            </p>
          </div>
        )}
        {ouvert === "parametres" && (
          <div className="panneau" role="dialog" aria-label="Paramètres">
            <p className="panneau__titre">Paramètres</p>
            <p className="panneau__vide">Vos réglages personnels arriveront dans un prochain lot.</p>
          </div>
        )}
        {ouvert === "profil" && (
          <div className="panneau" role="dialog" aria-label="Mon profil">
            <div className="profil">
              <Avatar nom={nom} email={email} taille="lg" />
              <div>
                <p className="profil__nom">{nom || email}</p>
                <p className="profil__detail">{email}</p>
                {role && (
                  <p className="profil__detail">
                    {role}
                    {bureau ? ` · ${bureau}` : ""}
                  </p>
                )}
              </div>
            </div>
            {onDeconnexion && (
              <button className="fr-btn fr-btn--tertiary fr-btn--sm fr-btn--icon-left fr-icon-logout-box-r-line" onClick={onDeconnexion}>
                Se déconnecter
              </button>
            )}
          </div>
        )}
      </div>
    </header>
  );
}
