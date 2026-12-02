import { initiales } from "../lib/agents";

/** Couleurs « illustratives » du DSFR, choisies de façon stable à partir de l'adresse. */
const TEINTES = ["green-tilleul-verveine", "green-menthe", "blue-ecume", "purple-glycine", "pink-tuile", "yellow-tournesol", "orange-terre-battue", "brown-cafe-creme"];

function teinte(cle: string): string {
  let somme = 0;
  for (const c of cle) somme = (somme * 31 + c.charCodeAt(0)) >>> 0;
  return TEINTES[somme % TEINTES.length];
}

export function Avatar({ nom, email, taille = "md" }: { nom: string; email: string; taille?: "sm" | "md" | "lg" }) {
  const t = teinte(email || nom);
  return (
    <span
      className={`avatar avatar--${taille}`}
      style={{ background: `var(--background-contrast-${t})`, color: `var(--text-label-${t})` }}
      aria-hidden="true"
    >
      {initiales(nom, email)}
    </span>
  );
}
