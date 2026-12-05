/*
 * Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
 * Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
 *
 * §MESSAGERIE-AUTOCOLLANTS — Version 0.28.3 (lot 17c) : les autocollants maison.
 *
 * Décision du 3 décembre 2026 : pas de GIF de services tiers, des autocollants maison dans l'esprit
 * du DSFR. Chacun est un petit dessin vectoriel : une pastille aux couleurs illustratives du DSFR,
 * un liseré blanc (l'effet « autocollant »), un pictogramme simple et un mot du quotidien de la
 * division. Ils sont dessinés ici, en code : rien n'est chargé d'ailleurs, et ils restent nets à
 * toutes les tailles. Le message ne transporte que l'identifiant (« merci »), chiffré comme le reste.
 */

interface Autocollant {
  id: string;
  texte: string;
  /** Couleur de fond, couleur du pictogramme et du texte. */
  fond: string;
  encre: string;
  /** Forme de la pastille : rond, bulle, étiquette ou étoile. */
  forme: "rond" | "bulle" | "etiquette" | "etoile";
  picto: string;
  rotation: number;
}

// Pictogrammes dessinés pour l'occasion, dans une boîte de 40 × 40.
const P = {
  coche: '<path d="M8 21 l8 8 l16 -18" fill="none" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>',
  coeur: '<path d="M20 34 C6 24 4 16 8 11 C12 6 18 8 20 13 C22 8 28 6 32 11 C36 16 34 24 20 34 Z" stroke="none"/>',
  tasse: '<path d="M8 14 h20 v10 a8 8 0 0 1 -8 8 h-4 a8 8 0 0 1 -8 -8 Z" stroke="none"/><path d="M28 16 h3 a4 4 0 0 1 0 8 h-3" fill="none" stroke-width="3"/><path d="M14 6 q-2 3 0 5 M20 4 q-2 3 0 6" fill="none" stroke-width="2.5" stroke-linecap="round"/>',
  plume: '<path d="M30 6 C18 8 10 18 9 31 l3 -1 C14 22 20 15 30 6 Z" stroke="none"/><path d="M8 34 l6 -6" stroke-width="3" stroke-linecap="round"/>',
  etoile: '<path d="M20 5 l4.5 9.5 l10.5 1.4 l-7.7 7.2 l2 10.4 l-9.3 -5.1 l-9.3 5.1 l2 -10.4 l-7.7 -7.2 l10.5 -1.4 Z" stroke="none"/>',
  bras: '<path d="M10 30 c0 -8 4 -12 8 -14 l2 -8 c1 -3 6 -3 6 1 l-1 7 h6 c3 0 4 3 3 5 l-3 9 c-1 2 -2 3 -5 3 h-12 c-2 0 -4 -1 -4 -3 Z" stroke="none"/>',
  horloge: '<circle cx="20" cy="20" r="13" fill="none" stroke-width="3.5"/><path d="M20 12 v8 l6 4" fill="none" stroke-width="3.5" stroke-linecap="round"/>',
  soleil: '<circle cx="20" cy="20" r="7" stroke="none"/><path d="M20 4 v5 M20 31 v5 M4 20 h5 M31 20 h5 M8.7 8.7 l3.5 3.5 M27.8 27.8 l3.5 3.5 M8.7 31.3 l3.5 -3.5 M27.8 12.2 l3.5 -3.5" stroke-width="3" stroke-linecap="round"/>',
  bulles: '<path d="M6 10 h18 a3 3 0 0 1 3 3 v9 a3 3 0 0 1 -3 3 h-10 l-6 5 v-5 h-2 a3 3 0 0 1 -3 -3 v-9 a3 3 0 0 1 3 -3 Z" stroke="none"/><path d="M30 17 h4 a3 3 0 0 1 3 3 v8 a3 3 0 0 1 -3 3 v4 l-5 -4 h-8 a3 3 0 0 1 -3 -3" fill="none" stroke-width="2.5"/>',
  oeil: '<path d="M4 20 C10 10 30 10 36 20 C30 30 10 30 4 20 Z" fill="none" stroke-width="3.5"/><circle cx="20" cy="20" r="5" stroke="none"/>',
  muscle: '<path d="M8 28 c0 -6 3 -9 6 -10 l1 -7 c0 -3 5 -4 6 -1 l1 5 c5 -2 11 1 11 7 c0 5 -4 9 -10 9 h-11 c-2 0 -4 -1 -4 -3 Z" stroke="none"/>',
  feu: '<path d="M20 4 c2 7 10 10 10 19 a10 10 0 0 1 -20 0 c0 -5 3 -8 5 -10 c0 3 1 5 3 6 c0 -6 1 -11 2 -15 Z" stroke="none"/>',
};

export const AUTOCOLLANTS: Autocollant[] = [
  { id: "merci", texte: "Merci !", fond: "#e3e3fd", encre: "#000091", forme: "bulle", picto: P.coeur, rotation: -4 },
  { id: "bravo", texte: "Bravo !", fond: "#feecc2", encre: "#716043", forme: "etoile", picto: P.etoile, rotation: 3 },
  { id: "recu", texte: "Bien reçu", fond: "#c3fad5", encre: "#18753c", forme: "rond", picto: P.coche, rotation: -2 },
  { id: "moi", texte: "Je m'en occupe", fond: "#fee9e5", encre: "#a94645", forme: "etiquette", picto: P.bras, rotation: 2 },
  { id: "signe", texte: "C'est signé !", fond: "#fbe8ff", encre: "#6e445a", forme: "etiquette", picto: P.plume, rotation: -3 },
  { id: "cafe", texte: "Pause café ?", fond: "#f3e2d9", encre: "#7a3b1f", forme: "rond", picto: P.tasse, rotation: 4 },
  { id: "courage", texte: "Courage !", fond: "#fceeac", encre: "#716043", forme: "bulle", picto: P.muscle, rotation: -3 },
  { id: "reunion", texte: "En réunion", fond: "#e8edff", encre: "#2f4077", forme: "etiquette", picto: P.horloge, rotation: 2 },
  { id: "regarde", texte: "Je regarde", fond: "#dee5fd", encre: "#000091", forme: "rond", picto: P.oeil, rotation: -2 },
  { id: "parler", texte: "On en parle ?", fond: "#e6feda", encre: "#447049", forme: "bulle", picto: P.bulles, rotation: 3 },
  { id: "urgent", texte: "Urgent", fond: "#ffe9e9", encre: "#c9191e", forme: "etoile", picto: P.feu, rotation: -4 },
  { id: "weekend", texte: "Bon week-end !", fond: "#fff6c4", encre: "#716043", forme: "rond", picto: P.soleil, rotation: 2 },
];

/** La forme de la pastille, dans une boîte de 120 × 120. */
function forme(f: Autocollant["forme"]): string {
  switch (f) {
    case "rond":
      return '<circle cx="60" cy="60" r="50"/>';
    case "bulle":
      return '<path d="M20 18 h80 a12 12 0 0 1 12 12 v52 a12 12 0 0 1 -12 12 h-46 l-20 16 v-16 h-14 a12 12 0 0 1 -12 -12 v-52 a12 12 0 0 1 12 -12 Z"/>';
    case "etiquette":
      return '<rect x="10" y="20" width="100" height="80" rx="18"/>';
    case "etoile": {
      const pts: string[] = [];
      for (let i = 0; i < 24; i++) {
        const r = i % 2 ? 44 : 54;
        const a = (Math.PI * 2 * i) / 24 - Math.PI / 2;
        pts.push(`${(60 + r * Math.cos(a)).toFixed(1)},${(60 + r * Math.sin(a)).toFixed(1)}`);
      }
      return `<polygon points="${pts.join(" ")}"/>`;
    }
  }
}

/** Le dessin d'un autocollant, en SVG. */
export function svgAutocollant(a: Autocollant): string {
  const long = a.texte.length > 11;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" role="img" aria-label="${a.texte}">
  <g transform="rotate(${a.rotation} 60 60)">
    <g fill="#fff" stroke="#fff" stroke-width="10" stroke-linejoin="round">${forme(a.forme)}</g>
    <g fill="${a.fond}" stroke="${a.encre}" stroke-opacity="0.18" stroke-width="2">${forme(a.forme)}</g>
    <g transform="translate(33 ${a.forme === "bulle" ? 22 : 24}) scale(1.35)" fill="${a.encre}" stroke="${a.encre}">${a.picto}</g>
    <text x="60" y="${a.forme === "bulle" ? 88 : 92}" text-anchor="middle" font-family="Marianne, Arial, sans-serif" font-weight="800" font-size="${long ? 13 : 17}" fill="${a.encre}">${a.texte}</text>
  </g>
</svg>`;
}

/** Un autocollant, en image (l'adresse est fabriquée sur le poste, sans rien télécharger). */
export function ImageAutocollant({ id, taille = 112 }: { id: string; taille?: number }) {
  const a = AUTOCOLLANTS.find((x) => x.id === id);
  if (!a) return <span className="bulle-tchat__retire">Autocollant inconnu</span>;
  return <img className="autocollant" src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgAutocollant(a))}`} width={taille} height={taille} alt={a.texte} draggable={false} />;
}

/** La planche des autocollants, pour en choisir un. */
export function PlancheAutocollants({ onChoisir }: { onChoisir: (id: string) => void }) {
  return (
    <div className="planche-autocollants" role="group" aria-label="Autocollants">
      {AUTOCOLLANTS.map((a) => (
        <button key={a.id} type="button" className="planche-autocollants__choix" title={a.texte} aria-label={a.texte} onClick={() => onChoisir(a.id)}>
          <ImageAutocollant id={a.id} taille={64} />
        </button>
      ))}
    </div>
  );
}
