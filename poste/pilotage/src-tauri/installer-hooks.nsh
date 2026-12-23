; Pilotage DPM — conçu et développé par Clément Gagnot (clement.gagnot@ac-orleans-tours.fr).
; Licence GNU AGPL v3 ou ultérieure, avec conditions supplémentaires : voir AUTEUR-ET-LICENCE.md.
;
; §POSTE-PAR-DEFAUT-DESINSTALLER — Lot 10 (0.107.0) : à la désinstallation, j'efface ce que le logiciel a
; inscrit pour ouvrir les PDF, les .eml, les .ics et les liens mailto: (ouverture.rs). Windows rend alors
; ces fichiers à l'application choisie avant. Rien d'autre n'est touché.

!macro NSIS_HOOK_POSTUNINSTALL
  DeleteRegKey HKCU "Software\Classes\PilotageDPM.pdf"
  DeleteRegKey HKCU "Software\Classes\PilotageDPM.eml"
  DeleteRegKey HKCU "Software\Classes\PilotageDPM.ics"
  DeleteRegKey HKCU "Software\Classes\PilotageDPM.mailto"
  DeleteRegValue HKCU "Software\Classes\.pdf\OpenWithProgids" "PilotageDPM.pdf"
  DeleteRegValue HKCU "Software\Classes\.eml\OpenWithProgids" "PilotageDPM.eml"
  DeleteRegValue HKCU "Software\Classes\.ics\OpenWithProgids" "PilotageDPM.ics"
  DeleteRegValue HKCU "Software\RegisteredApplications" "Pilotage DPM"
  DeleteRegKey HKCU "Software\Pilotage DPM\Capabilities"
  DeleteRegKey /ifempty HKCU "Software\Pilotage DPM"
!macroend
