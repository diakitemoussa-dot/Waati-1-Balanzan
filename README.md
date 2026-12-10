# Waati 1 : Balanzan — simulation 3D

Simulation 3D interactive de la **Grande Salle** et de la **cour** de *La Pyramide du Souvenir* (Bamako.ai, Saison 4).

- **Plan**, **Orbite** et **Visite** à la première personne (touches 1, 2, 3 ; Z Q S D ou flèches pour marcher).
- **Mesures** (touche C) : cliquez une pièce du modèle pour lire sa longueur, sa largeur, sa hauteur et sa matière.
- Apparition en **dessin au crayon** qui reprend ses couleurs (bouton « Crayon » pour la rejouer ; `?nocrayon` pour la couper).

Three.js r160, sans compilation : tout est dans ce dossier.

## Lancer en local

```
node serve.mjs
```

puis ouvrir http://localhost:8080/

## Organisation

- `index.html`, `css/`, `js/` : l'application (voir `LISEZMOI.txt` pour le détail de chaque module).
- `assets/pyramide.glb` : le modèle 3D (export de Blender). `assets/donnees.json` : repères lus dans Blender.
- `assets/arbres/` : modèles d'arbres, animés par le code (vent).
- `vendor/three/` : Three.js r160 (licence MIT).

## Crédits

Three.js — licence MIT. Les modèles d'arbres de `assets/arbres/` sont des modèles 3D de tiers : leurs sources et licences sont à compléter ici.
