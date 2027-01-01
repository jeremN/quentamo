# Quentamo · Forma

Éditeur 3D de personnages adultes pour le navigateur, avec export de personnages habillés et articulés vers Blender.

![Interface de Forma](docs/studio.png)

## Lancement

Avec Node 22.12+ et npm, depuis la racine du dépôt, exécuter les commandes suivantes.

```sh
npm ci
npm run dev
```

Ouvrir l'adresse locale affichée. Pour produire une version statique, utiliser `npm run build` et servir le dossier `dist` en HTTP avec `npm run preview`. Les fichiers de données et le module WebAssembly sont inclus. Aucun service d’IA ni clé API ne sont nécessaires.

## Créer et comparer

1. Choisir un des cinq personnages. Faire glisser pour tourner et utiliser la molette pour zoomer.
2. Dans **Face**, régler **Stylization** pour modifier la géométrie des pommettes, des yeux, du nez et du menton. Le curseur modifie des formes anatomiques. Le matériau reste le même.
3. Dans **Body**, ajuster la stature et la musculature. Dans **Look**, choisir les textures, la coiffure et les vêtements.
4. Utiliser **Pin reference** pour figer la moitié gauche de la vue. Garder la même caméra pour comparer. Les dés génèrent une variation du visage. Les flèches permettent d’annuler et de rétablir les modifications.
5. Avec **Pose**, régler le haut du corps. **Idle** lance un cycle de quatre secondes. **Save** télécharge les paramètres JSON. Le dossier permet de les recharger.

## Blender

**Export** crée un GLB avec UV, textures intégrées, squelette de 163 os et quatre influences au maximum par sommet. Cocher l’animation pour inclure la pose courante et le cycle. Sans animation, le fichier s’ouvre en pose de repos. Dans Blender, passer par **Fichier → Importer → glTF 2.0**, puis activer l’aperçu des matériaux. Sélectionner l’armature en mode Pose pour l’animer.

Pour créer un fichier Blender avec caméra et éclairage de portrait, exporter le modèle Silas avec animation et lancer la commande suivante avec Blender 4.3.

```sh
blender -b --python-exit-code 1 -P tools/blender.py -- Silas.glb Silas.blend
```

Le script vérifie les poids, les UV, les images intégrées et le déplacement de la peau entre deux images. La caméra est cadrée pour Silas. Adapter la hauteur pour les autres modèles. Les contrôles de l’éditeur restent dans le JSON. La géométrie exportée incorpore les réglages choisis.

## Architecture et tests

- Rust et Bevy ECS composent les couches de déformation dans le module WASM. Le navigateur recalcule les positions articulaires et ajuste les accessoires.
- Three.js gère la vue 3D et l’export glTF. Le moteur tente WebGPU avec repli WebGL 2. La validation locale a utilisé WebGL 2.
- Avec le serveur de développement actif et Chromium installé dans `/usr/bin/chromium`, lancer `node tools/test.js` sous Linux pour vérifier le chargement, exporter Silas et capturer les cinq modèles dans `/tmp`. La variable URL permet de changer de serveur.
- Les limites actuelles incluent des intersections possibles aux réglages extrêmes, des cheveux en cartes texturées et des vêtements liés au squelette. Il reste à développer la simulation physique, les contrôleurs IK, les expressions et les matériaux de peau avancés.

### Recompiler le module de sculpture

```sh
rustup target add wasm32-unknown-unknown
cargo build --locked --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/atelier.wasm public/
```

### Origine des données

La topologie, les cibles de déformation, le squelette et les poids proviennent des [données MakeHuman](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data). Les textures, vêtements et accessoires proviennent du [pack système CC0 MakeHuman](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html). Merci à Data Collection AB, Joel Palmius, Jonas Hauquier et aux contributeurs de MakeHuman. La [licence CC0](public/CC0.md) concerne ces ressources.

Pour régénérer les données avec Python, NumPy et Pillow, extraire le pack système et lancer `python tools/pack.py CHEMIN_MAKEHUMAN/makehuman/data CHEMIN_PACK` depuis la racine. Le second dossier contient notamment skins, eyes et clothes. Les miniatures sont des captures du studio.

La police Inter, les icônes Lucide et les bibliothèques npm et Rust conservent leurs licences respectives.
