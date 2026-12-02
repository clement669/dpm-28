import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
// Système de design de l'État : styles, police Marianne et icônes, tous servis avec le widget.
import "@gouvfr/dsfr/dist/dsfr.min.css";
import "@gouvfr/dsfr/dist/utility/icons/icons.min.css";
import "./styles/app.css";
import { App } from "./App";

createRoot(document.getElementById("racine")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
