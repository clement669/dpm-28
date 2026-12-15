/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MATIERE-COMPOSANTS — 0.82.0 : les matériaux de l'outil en composants (styles : §MATIERE, guide :
 * docs/MATIERE.md). Pour un nouvel écran, partir d'ici plutôt que d'écrire de nouvelles ombres :
 *
 *   <Surface>…</Surface>                     un bloc posé (comme .bloc)
 *   <Surface vivante as="button">…</Surface> une carte qui prend la lumière et se soulève au survol
 *   <Verre>…</Verre>, <Verre leger>          une plaque de verre (modale, panneau ; menu, bulle)
 *   <Galet teinte="bleu-ecume" icone="…" />  la pastille d'icône bombée des tuiles
 *
 * Chacun accepte `as` (la balise), `className` et tout attribut HTML.
 */
import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";

type Polymorphe<P> = P & { as?: ElementType; className?: string; children?: ReactNode } & Omit<ComponentPropsWithoutRef<"div">, "className" | "children">;

const classes = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(" ");

/** Une surface posée ; `vivante` : reflet qui suit le pointeur, soulèvement au survol, appui qui répond. */
export function Surface({ as: Balise = "div", vivante = false, className, children, ...reste }: Polymorphe<{ vivante?: boolean }>) {
  return (
    <Balise className={classes(vivante ? "m-surface-vivante" : "m-surface", className)} {...reste}>
      {children}
    </Balise>
  );
}

/** Une plaque de verre dépoli (réfractant dans le logiciel) ; `leger` pour un menu, une bulle, un toast. */
export function Verre({ as: Balise = "div", leger = false, className, children, ...reste }: Polymorphe<{ leger?: boolean }>) {
  return (
    <Balise className={classes(leger ? "m-verre-leger" : "m-verre", className)} {...reste}>
      {children}
    </Balise>
  );
}

/**
 * La pastille d'icône bombée. `teinte` : une couleur illustrative du DSFR (« blue-ecume », « green-menthe »…),
 * qui donne le fond (background-contrast) et l'icône (text-label) ; `icone` : une classe d'icône DSFR.
 */
export function Galet({ teinte = "blue-france", icone, taille = 3, className }: { teinte?: string; icone: string; taille?: number; className?: string }) {
  return (
    <span
      className={classes("m-galet", icone, className)}
      aria-hidden="true"
      style={{
        display: "inline-flex",
        alignItems: "center",
        justifyContent: "center",
        width: `${taille}rem`,
        height: `${taille}rem`,
        borderRadius: `${taille * 0.29}rem`,
        backgroundColor: `var(--background-contrast-${teinte})`,
        color: `var(--text-label-${teinte}, var(--text-action-high-${teinte}))`,
      }}
    />
  );
}

/**
 * Un emplacement « fantôme » qui attend ses données (§MATIERE-FANTOME) : un bloc gris
 * où passe une lueur lente. `hauteur` et `largeur` en rem ou en toute unité CSS.
 * Il est muet pour les lecteurs d'écran : annoncez le chargement à côté (aria-busy…).
 */
export function Fantome({ hauteur = "1rem", largeur = "100%", rayon, className }: { hauteur?: string; largeur?: string; rayon?: string; className?: string }) {
  return <span className={classes("m-fantome", className)} aria-hidden="true" style={{ height: hauteur, width: largeur, borderRadius: rayon }} />;
}

/**
 * Un groupe de choix en rainure, avec la perle qui glisse (§MATIERE-PISTES).
 * Donnez à l'enfant choisi aria-pressed, aria-selected ou aria-checked : la perle le suit.
 */
export function Piste({ as: Balise = "div", className, children, ...reste }: Polymorphe<object>) {
  return (
    <Balise className={classes("m-piste", className)} {...reste}>
      {children}
    </Balise>
  );
}
