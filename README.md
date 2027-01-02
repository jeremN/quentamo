# Quentamo · Forma

Éditeur 3D de personnages adultes pour le navigateur, avec export de personnages habillés et articulés vers Blender.

![Interface de Forma](docs/studio.png)

### Comparaison dans Blender

Même personnage Silas à 64 % de stylisation, même caméra, même éclairage, 640 × 640 pixels et 32 échantillons Cycles. La version de droite utilise le nouveau calcul de proportions, le relief de peau, la cornée transparente et les courbes de cheveux.

| Avant, version 199abe3 | Avec les améliorations |
| --- | --- |
| ![Silas avant](public/before.png) | ![Silas après](public/after.png) |

## Lancement

Avec Node 22.12+ et npm, depuis la racine du dépôt, exécuter les commandes suivantes.

```sh
npm ci
npm run dev
```

Ouvrir l'adresse locale affichée. Pour produire une version statique, utiliser `npm run build` et servir le dossier `dist` en HTTP avec `npm run preview`. Les fichiers de données et le module WebAssembly sont inclus. Aucun service d’IA ni clé API ne sont nécessaires.

## Créer et comparer

1. Choisir un des cinq personnages. Faire glisser pour tourner et utiliser la molette pour zoomer.
2. Dans **Face**, régler **Stylization** pour modifier le relief du visage et l’éclairage des facettes. Les réglages de **Body** changent la silhouette. **Look** permet de choisir les textures, le grain de peau, la brillance, la couleur des joues, les cheveux et les vêtements.
3. Ouvrir **Variations**. La première ligne présente le même visage à 0, 45 et 95 % de stylisation. La deuxième ajoute trois variations de proportions. Modifier **Seed** et cliquer sur **Generate** pour explorer un autre lot. La même graine appliquée au même personnage de départ reproduit le même lot.
4. Cliquer sur un portrait pour l’adopter. **Pin reference** fige la moitié gauche de la vue. Garder la même caméra pour comparer. Les dés génèrent une variation aléatoire du visage. Les flèches permettent d’annuler et de rétablir les modifications.
5. Avec **Act**, contrôler les yeux, la bouche, les sourcils et le nez. Dans **Pose**, régler la posture, les doigts et les jambes. Choisir un mouvement et appuyer sur lecture. La barre du bas permet d’examiner une image. Le bouton de retour à gauche de cette barre rétablit la pose manuelle.
6. **Save** télécharge les paramètres JSON. Le dossier permet de les recharger, y compris les fichiers de la première version. Conserver ce fichier pour reprendre la sculpture.

![Comparaison de six variantes](docs/variations.png)

## Portrait et mouvement

Dans le studio, ouvrir `/?preset=portrait` ou `/?preset=braid`. La page `/portrait.html` compare les rendus Cycles à focale fixe. La première image provient du profil naturel au commit 7270e77. La seconde combine la nouvelle expression, les cartes 4K, les changements optiques et la transparence des sourcils et des cils.

| Avant | Portrait expressif |
| --- | --- |
| ![Avant](public/eyes-before.png) | ![Portrait](public/eyes-after.png) |

Pour reproduire le cadrage avec une scène convertie, lancer `blender -b portrait.blend -t 4 --python-exit-code 1 -P tools/closeup.py -- portrait.png`.

Charger [le profil portrait](public/portrait.json) ou [la tresse animée](public/braid.json) avec le bouton dossier. Les anciens profils héritent des paramètres par défaut pour les nouveaux réglages.

- **Look → Complexion**. Pupil size et Limbal ring agissent sur les deux yeux. La texture générée de 1024 × 1024 est incluse dans le GLB. La pupille garde sa taille pendant le clip.
- **Act**. Lid follow règle la réponse au regard vertical. Les commandes AU2, AU6 et AU12 s’inspirent du système FACS. Les deux sourcils externes et les deux commissures sont indépendants. Expression lines contrôle deux déformations de surface liées aux joues, au sourire, au plissement des yeux et aux sourcils.
- **Body → Skin glide**. Les clés musculaires incluent une composante tangentielle qui rapproche les points de la peau du ventre musculaire. Le vêtement reçoit 28 % du coefficient de glissement. L’effet dépend de la contraction et reste une approximation géométrique.
- **Look → Hair → Tail motion**. Sur Ponytail et Braid, lancer Walk pour voir le balancement. Un pendule amorti à 120 Hz pilote trois clés exportées. Dans Blender, le modificateur Tail dynamics applique les déplacements de Fibres aux courbes Groom. Le bouton **Back** cadre la nuque et le dos. Le lien `/?preset=braid` ouvre directement cette vue.
- **Look → Hair → Garment clearance**. Après le premier ajustement au repos, le studio projette à chaque pose un échantillon de la coiffure sur les triangles du vêtement déformé, dans le repère du dos. Trois clés de contact répartissent le déplacement vers l’arrière. À zéro, seule la correction au repos reste active. L’animation exportée contient les poids des trois clés. Dans Blender, le groupe Geometry Nodes **Tail dynamics** suit le milieu des rubans déformés, y compris les déplacements dus aux os. Garder l’objet masqué **Fibres** dans la scène.

Ce calcul approximatif ne traite ni les contacts entre mèches, ni tous les angles de projection, ni les mouvements d’une simulation de tissu ajoutée dans Blender. Pour une pose modifiée après export, ajuster les clés ContactUpper, ContactMiddle et ContactLower sur Hair et Fibres. Le solveur du studio ne se relance pas dans Blender.

![Vue arrière de la tresse](docs/rear.png)

Le test `node tools/contact.js` échantillonne un sommet sur sept de la partie mobile de la coiffure et lance des rayons contre les triangles de la veste. Les colonnes indiquent la coupe, les deux commandes de tête, puis le nombre de points en pénétration et la profondeur maximale signée en millimètres, avant et après correction. Une profondeur négative indique un espace libre.

## Anatomie, chevelure et surfaces

Les 18 réglages anatomiques supplémentaires couvrent notamment l’écartement des yeux, les tempes, le nez, le menton, la largeur du bassin et les longueurs des segments des bras et des jambes. Dans **Body**, les mesures au repos proviennent des centres articulaires du squelette. Elles ne représentent ni la circonférence du corps ni les dimensions extérieures du vêtement.

Le réglage de taille applique les déformations des membres puis répartit la mise à l’échelle entre le corps et la tête autour du cou. Les mesures sont indicatives. Les curseurs extrêmes combinés peuvent dépasser les proportions naturelles.

**Look → Hair** conserve la coiffure de base et ajoute des mèches effilées. Les guides suivent les directions de la texture et se rattachent aux triangles du modèle. Régler la densité à zéro pour un modèle léger. Le GLB embarque les rubans pondérés. Le convertisseur Blender garde ces rubans masqués et crée sept courbes de rendu par guide dans Groom. Les courbes sont attachées à la tête. Pour les cheveux longs, les pointes peuvent traverser les épaules dans certaines poses.

Avec la coupe **Swept**, le curseur **Hairline** ajoute des mèches fines à la jonction du front et des cheveux. Le calcul utilise les surfaces déformées de la peau et de la coiffure et tient compte des zones transparentes. La densité dépend également de **Strand density**. À zéro, le maillage des mèches d’origine reste inchangé. Pour retrouver ces mèches dans Blender, utiliser le convertisseur du dépôt. Les dernières courbes de Groom correspondent à la bordure, avec un rayon réduit.

**Look → Complexion** contrôle la brillance, le relief des pores, la coloration des joues, les taches de rousseur et l’ombre de barbe. Le réglage **Skin detail** propose des cartes de normales et de rugosité en 2K ou 4K. En 4K, les deux cartes ajoutent environ 16 Mo à télécharger. La résolution des textures de couleur reste inchangée. La cornée transparente a une géométrie distincte de l’iris. Dans Blender, le convertisseur ajoute le matériau de cornée, la diffusion sous la surface et deux niveaux de subdivision au rendu. La vue de travail conserve la résolution du maillage de base.

Télécharger [le profil naturel](public/natural.json) puis le charger avec le bouton dossier. Voici [le rendu de ce profil à 0 % de stylisation](public/natural.png). Les taches de rousseur et l’ombre de barbe font partie de la texture de couleur exportée. Pour régénérer les deux masques, lancer `python tools/complexion.py` avec NumPy, Pillow et SciPy après avoir préparé les maillages. Le [comparateur interactif](public/compare.html) est disponible à l’adresse `/compare.html` du studio.

**Pose → Muscle tension** règle l’effort volontaire. **Muscle response** règle l’amplitude des déformations. Le calcul à 120 Hz dans Rust modélise le délai de contraction et de relâchement, le raccourcissement et la variation du rayon à volume cylindrique constant. Chaque côté possède six zones, biceps, triceps, avant-bras, quadriceps, ischio-jambiers et mollet. Le système est une approximation par clés de forme localisées. Il ne résout pas la mécanique interne des fibres et des tendons.

### Mains et épaules

Avec `/?preset=flex&view=hand`, la caméra suit la main gauche. Faire glisser le curseur de temps entre 0 et 2 secondes pour passer de la détente à la contraction. Dans **Pose → Hands**, **Finger curl** ferme les doigts, **Finger spread** règle leur écartement à l’ouverture et **Thumb opposition** avance ou retarde le pouce. **Knuckle relief** module le relief des articulations et des tendons extenseurs. La prise suit une trajectoire prédéfinie dans le repère de la paume. Elle ne s’adapte pas à la surface d’un objet tenu.

**Pose → Upper body → Clavicle lift** répartit la levée du bras entre la clavicule et l’épaule en conservant la direction demandée. Essayer **Wave** pour le voir sur le bras droit. La réponse du deltoïde s’applique à la peau et au vêtement. La commande **Muscle response** règle son intensité.

Le test `node tools/hand.js` contrôle les trajectoires articulaires et le relief sur cinq profils. Les distances sont mesurées entre les axes des phalanges. Elles ne constituent pas une détection de collisions entre les surfaces de la peau. Dans le fichier Blender issu du clip **Biceps curl**, activer la caméra **Hand detail** pour suivre le majeur gauche. La caméra **Upper body** reste la vue par défaut.

### Flexion des bras

Ouvrir `/?preset=flex` pour voir [Silas](public/flex.json) en pleine contraction, puis appuyer sur lecture. Pour un autre personnage, choisir **Pose → Clip → Biceps curl**. Le bouton biceps recadre le haut du corps. Le clip de quatre secondes suit le plan épaule-coude-poignet de chaque bras et ferme progressivement les doigts. Le raccourcissement est estimé entre l’épaule et un point situé à 18 % de la longueur de l’avant-bras.

**Joint volume** règle les corrections de volume du coude et du genou. Pour isoler leur effet, régler **Muscle response** à zéro et faire varier **Elbow bend** ou la flexion du genou. Les corrections sont étalonnées sur la peau à la création du personnage. **Body → Skin glide** module aussi le glissement tangentiel près du pli interne. Le test `node tools/volume.js` mesure un volume local sur les triangles voisins, refermés vers le pivot. Il vérifie les deux côtés des cinq profils avec une tolérance de 1 %. Cette mesure ne garantit ni le volume de chaque muscle ni l’absence d’intersections.

Pour exporter la flexion, garder **Include animation** coché et laisser la séquence de douze secondes décochée. Après conversion avec `tools/blender.py`, la scène s’ouvre à l’image 48 avec une caméra dédiée. Vérifier la boucle du profil de démonstration avec `blender -b Flex.blend --python-exit-code 1 -P tools/validate_flex.py`.

Les clips contiennent les poids animés sur la peau et la tenue. Dans Blender, modifier ces courbes pour une nouvelle animation. Une modification manuelle des os dans Blender ne relance pas le calcul Rust.

## Animation et Blender

**Export** crée un GLB avec UV, textures intégrées, squelette de 163 os, quatre influences au maximum par sommet et 12 clés de forme faciales. La géométrie incorpore les proportions choisies. Dans Blender, passer par **Fichier → Importer → glTF 2.0**, puis activer l’aperçu des matériaux. Le GLB peut aussi servir dans un moteur compatible glTF.

| Choix d’export | Résultat |
| --- | --- |
| Animation désactivée | Squelette au repos avec clés de forme éditables |
| Include animation | Boucle de quatre secondes selon le mouvement choisi dans Pose |
| Idle, Wave and Walk | Séquence de douze secondes avec repos, salut et marche sur place |

Le mode Walk utilise la longueur des jambes sculptées pour calculer les angles des hanches et des genoux. Il prend la main sur les réglages manuels des jambes. Les animations comprennent les clignements et les 12 déformations musculaires. Un ressort amorti entraîne le bas des vestes compatibles.

### Fichier de travail Blender

Pour ajouter les commandes IK, les caméras, le matériau de peau avec diffusion sous la surface et l’éclairage, lancer le convertisseur avec Blender 4.3 en arrière-plan. Adapter les noms des fichiers à l’export.

```sh
blender -b --python-exit-code 1 -P tools/blender.py -- Silas.glb Silas.blend
```

- **Visage.** Modifier les clés de forme du maillage Skin. Les pilotes de Blender synchronisent les cils et les sourcils. Si une courbe d’animation pilote déjà la valeur, modifier ou supprimer les clés correspondantes.
- **Cinématique inverse.** Réactiver les superpositions de la vue 3D via le bouton des deux cercles en haut de la vue. En mode Pose, sélectionner un os lowerarm02 ou lowerleg02 et monter l’influence de la contrainte Forma IK. Déplacer ensuite la cible IK_wrist ou IK_foot du même côté en mode Objet. L’influence initiale est nulle pour préserver les mouvements importés.
- **Veste.** Sur les tenues avec une clé Hem, le modificateur Jacket simulation est désactivé au départ. Pour essayer la simulation physique, mettre Hem en sourdine, activer le modificateur dans la vue et au rendu puis lire depuis l’image 1. Le groupe Jacket pins limite le mouvement à la région de l’ourlet. Vérifier les intersections avant de précalculer la simulation.
- **Caméras.** Le fichier de douze secondes comporte trois repères à 24 images par seconde. La caméra passe du portrait au corps entier à l’image 96. La marche démarre à l’image 192.

## Architecture et contrôle qualité

- Rust et Bevy ECS composent les couches de déformation dans le module WASM. Le navigateur recalcule les positions articulaires et ajuste les accessoires.
- Three.js gère la vue 3D et l’export glTF. Le moteur tente WebGPU avec repli WebGL 2. La validation locale a utilisé WebGL 2.
- Les limites actuelles incluent des intersections possibles aux réglages extrêmes, la base des cheveux en cartes texturées et la simulation de tissu limitée à la veste. La peau reste une approximation temps réel.

Avec le serveur de développement actif et Chromium dans `/usr/bin/chromium`, lancer les tests suivants sous Linux. Les scripts écrivent leurs résultats dans /tmp. La variable URL permet de changer de serveur.

```sh
cargo test --locked
node tools/geometry.js
node tools/guides.js
node tools/contact.js
node tools/test.js
node tools/perform.js
blender -b --python-exit-code 1 -P tools/blender.py -- /tmp/Showcase.glb /tmp/Showcase.blend
blender -b /tmp/Showcase.blend --python-exit-code 1 -P tools/validate_scene.py
blender -b --python-exit-code 1 -P tools/blender.py -- /tmp/Walk.glb /tmp/Walk.blend
```

Pour visualiser directement le GLB de démonstration, le script suivant le recharge avec GLTFLoader et génère 216 images. Le MP4 utilise la lumière du lecteur Three.js. Le fichier Blender dispose de son propre éclairage.

```sh
node tools/reel.js /tmp/Showcase.glb /tmp/frames
ffmpeg -framerate 18 -i /tmp/frames/%03d.jpg -c:v libx264 -pix_fmt yuv420p -crf 17 -movflags +faststart Quentamo.mp4
```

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

Après la génération du maillage, installer SciPy puis exécuter `python tools/detail.py CHEMIN_MAKEHUMAN/makehuman/data` pour reconstruire les déplacements du visage, l’occlusion.

Pour reproduire les ressources de détail, après pack.py et detail.py, lancer les commandes suivantes à la racine du projet. Les fichiers générés sont inclus dans public.

```sh
python tools/anatomy.py CHEMIN_MAKEHUMAN/makehuman/data
python tools/groom.py
python tools/surfaces.py
python tools/surfaces.py --portrait
```

### Sculpture des paupières

Ouvrir **Eyes** dans le studio avec `?preset=portrait&view=eyes`. Sous **Face → Eyelids**, régler la voûte supérieure, la courbe inférieure et la position du sommet de la voûte. Passer à **Act** pour tester chaque clignement. La caméra suit le milieu des yeux pendant la lecture. Chaque paupière est échantillonnée sur neuf repères du maillage MakeHuman. La correction suit un arc local, sans solveur de collision avec la cornée. Les cils héritent de la sculpture et les morphs de fermeture la compensent dans le GLB. Les anciens JSON utilisent les valeurs neutres. Vérifier les cinq personnages avec `node tools/eyelids.js`.

Avec `?preset=eyes`, Silas utilise des iris gris et des paupières remodelées. Deux reflets de studio sont calculés dans la vue 3D à partir de la normale de la cornée et du rayon de vue. Les textures du GLB restent indépendantes de la caméra. Blender utilise son propre éclairage et son matériau de Fresnel. Pour tester la sélection de WebGL 2 sur Chromium avec SwiftShader, lancer `SOFTWARE_GPU=1 URL='http://127.0.0.1:5173/?preset=eyes' node tools/portrait.js Eyes` après le démarrage de Vite.

### Bouche et articulation

Ouvrir `?preset=mouth` pour voir le sourire de Silas ou ajouter `&view=mouth` à un portrait. La caméra **Mouth** suit le milieu des deux lèvres. Dans **Act → Mouth**, **Upper lip · AU10** relève la lèvre supérieure. Le sourire et l’ouverture de la mâchoire contribuent aussi à ce mouvement. **Lip press** atténue le relèvement.

Le morph d’ouverture compense la rotation de la mandibule déjà présente dans la cible source. Pour animer dans Blender, garder ensemble la rotation de l’os `jaw` et la clé `jawOpen` du clip. La clé `upperLipRaise` contient le résultat du couplage échantillonné. L’atténuation de la lumière sur la langue et les arcades est inscrite dans les couleurs des sommets. Elle reste fixe pendant l’animation.

- `node tools/mouth.js` vérifie les cinq personnages au repos et sur onze ouvertures, dont le dégagement central devant les incisives. Ce test ne couvre pas toutes les collisions latérales.
- Après le démarrage de Vite, `URL='http://127.0.0.1:5173/?preset=mouth' EXPORT=1 node tools/mouth-preview.js Mouth` produit trois captures et `/tmp/Mouth.glb`.
- Convertir avec `blender -b --python-exit-code 1 -P tools/blender.py -- /tmp/Mouth.glb /tmp/Mouth.blend`, puis contrôler avec `blender -b /tmp/Mouth.blend --python-exit-code 1 -P tools/validate_mouth.py`.

### Rides d’expression

Ouvrir `?preset=expression`, sélectionner **Eyes** puis **Act → Brow & nose → Expression lines**. Comparer 0 et 94 sans changer la pose. Le front répond aux sourcils levés, les pattes-d’oie au plissement des yeux et aux joues, les sillons nasogéniens au sourire et aux deux commissures. L’âge module l’intensité. Les contrôles **Left corner** et **Right corner** permettent de tester un sourire asymétrique.

Le studio associe quatre déformations à une carte de hauteur locale de 1024 × 1024 pixels. Dans le repère UV de la tête hm08, les canaux rouge, vert et bleu décrivent respectivement le front, les pattes-d’oie et les sillons du sourire. Le shader utilise les pentes pour modifier les normales et assombrit les creux. Les cartes de normales et de rugosité 2K et 4K sont lues comme données linéaires.

Le GLB standard transporte les formes et leurs pistes d’animation. Pour retrouver aussi le relief fin dans Blender, lancer le convertisseur depuis une copie du dépôt contenant `public/expression-height.png`. Il combine le relief des pores et celui des expressions dans le matériau de peau, relie quatre pilotes aux clés de forme et incorpore l’image au fichier Blender. Le fichier .blend obtenu est autonome.

Pour reproduire les contrôles avec le serveur Vite lancé sur le port 5173, depuis la racine du dépôt, exécuter les commandes suivantes.

```sh
python3 tools/wrinkles.py
node tools/expressions.js
EXPORT=1 node tools/expression-preview.js Expression
blender -b -t 4 --python-exit-code 1 -P tools/blender.py -- /tmp/Expression.glb /tmp/Expression.blend
blender -b /tmp/Expression.blend -t 4 --python-exit-code 1 -P tools/validate_expression.py -P tools/validate_scene.py
```

### Peau et contre-jour

Ouvrir `?preset=backlight`, puis **Look → Complexion**. **Skin diffusion** adoucit les transitions de lumière, **Thin skin transmission** règle le contre-jour des oreilles et des doigts et **Blood tint** module les teintes des lèvres, des paupières, du nez, des joues, des oreilles et des doigts. L’icône du soleil change l’éclairage. Les anciens personnages JSON prennent les valeurs par défaut de ces trois réglages.

Le maillage de référence sert à repérer les zones. Sur chaque oreille et chaque doigt sculpté, des rayons partent des sommets vers la face opposée pour estimer l’épaisseur locale. Les poids des phalanges permettent de tester chaque doigt séparément au repos. Le studio utilise une approximation directionnelle en temps réel. Le GLB embarque la teinte dans les couleurs des sommets et les trois champs dans l’attribut personnalisé `_DERMIS`. Un lecteur glTF standard peut ignorer cet attribut. Le convertisseur Blender module le poids et la distance de diffusion du Principled BSDF en mode Random Walk. Les anciens GLB conservent leur réglage uniforme.

Pour vérifier les cinq personnages, lancer `node tools/dermis.js`. Avec Vite sur le port 5173, `EXPORT=1 node tools/skin-preview.js Skin` capture les réglages désactivés, activés et sous lumière froide, puis exporte le personnage animé. Convertir et vérifier avec les commandes suivantes.

```sh
blender -b -t 4 --python-exit-code 1 -P tools/blender.py -- /tmp/Skin.glb /tmp/Skin.blend
blender -b /tmp/Skin.blend -t 4 --python-exit-code 1 -P tools/validate_skin.py -P tools/validate_scene.py
```

Pour la coupe courte plaquée `short04`, le réglage de la ligne des cheveux agit aussi sur les tempes et les favoris. Deux projections latérales repèrent la limite entre la peau et la coiffure après sculpture. Les nouvelles mèches suivent le crâne et sont converties en courbes dans Blender. Le test `node tools/guides.js` contrôle les deux côtés sur les cinq morphologies.

### Barbe, moustache et reflets

Ouvrir `?preset=beard`. Dans **Look → Facial hair**, régler séparément la densité de la barbe et de la moustache, puis leur longueur et leur couleur communes. **Beard shadow** ajoute une pigmentation de rasage. **Hair → Fibre sheen** modifie le reflet des cheveux et de la barbe. Les anciens personnages JSON gardent leurs réglages de rasage et démarrent sans nouveaux poils.

Les follicules sont échantillonnés une fois sur les triangles du visage hm08. Chaque guide suit les poids du squelette et les cibles d’expression de son triangle. La clé `jawOpen` corrige l’écart entre le déplacement du guide et celui de son point d’attache. Les poils courts restent solidaires de la peau, sans simulation de collisions entre les pointes et les lèvres. Dans le studio et le GLB, les guides utilisent des rubans effilés et des tangentes transversales. Le reflet directionnel du GLB dépend de la prise en charge de `KHR_materials_anisotropy` dans le lecteur.

Le convertisseur crée les courbes **Beard groom** et garde le maillage **Beard** masqué comme support animé. Le modificateur **Facial dynamics** applique les déplacements des guides aux courbes. Éditer les expressions sur **Skin**. Les clés de la barbe suivent les valeurs par pilotes. Les poils utilisent une couleur de matériau et des variations de couleur par sommet dans le GLB, sans texture externe.

Les commandes ci-dessous vérifient les cinq morphologies, capturent trois expressions et exportent la dernière pose souriante avec le clip de douze secondes. Lancer Vite sur le port 5173 pour les captures.

```sh
node tools/guides.js
node tools/beard.js
EXPORT=1 node tools/beard-preview.js Beard
blender -b -t 4 --python-exit-code 1 -P tools/blender.py -- /tmp/Beard.glb /tmp/Beard.blend
blender -b /tmp/Beard.blend -t 4 --python-exit-code 1 -P tools/validate_skin.py -P tools/validate_scene.py -P tools/validate_beard.py
```

### Maillage fin pour les gros plans

Ouvrir `/?preset=cinema&view=hand` ou choisir **Look → Complexion → Skin mesh → Fine · 4×**. Utiliser **Pin reference** avant de changer de mode pour comparer les contours au même instant. **Skin detail** règle séparément la résolution des textures. Le profil [Cinema](public/cinema.json) combine le maillage fin et les cartes de normales et de rugosité 4K. Les profils existants restent en mode Standard.

Chaque triangle visible de la peau donne quatre triangles. Les nouveaux points suivent les tangentes de la surface au repos. Les sommets d’origine restent en place, notamment ceux des paupières et des lèvres. Les déformations ont chacune un champ de normales calculé sur le maillage fin. Les 42 clés de peau du profil Cinema couvrent le visage et le corps. Le nombre de triangles dépend des vêtements, qui masquent une partie du corps. Ce réglage augmente la mémoire vidéo et le temps de reconstruction.

Les GLB fins utilisent les accesseurs creux de glTF 2.0 pour les déformations localisées. Les textures et les courbes d’animation conservent leurs données. Le convertisseur Blender garde une subdivision supplémentaire au rendu sur cette peau. Pour un lecteur qui ne gère pas les accesseurs creux, choisir Standard.

Pour vérifier les coutures et les normales puis convertir la démonstration depuis un studio local sur le port 5173, lancer les commandes suivantes.

```sh
node tools/refine.js
URL='http://127.0.0.1:5173/?preset=cinema&view=hand' EXPORT=1 node tools/flex-preview.js Cinema
node tools/load-fine.js /tmp/Cinema.glb
blender -b -t 4 --python-exit-code 1 -P tools/blender.py -- /tmp/Cinema.glb /tmp/Cinema.blend
blender -b /tmp/Cinema.blend -t 4 --python-exit-code 1 -P tools/validate_refine.py -P tools/validate_flex.py -P tools/validate_skin.py
```

Le test `node tools/sparse.js chemin/vers/source.glb` prend un GLB dense issu de l’exporteur Three.js avant compression et vérifie la restitution de chaque valeur ainsi que les images embarquées.

### Implantation de la coupe Swept

Ouvrir `/?preset=swept` pour voir [le profil Swept](public/swept.json) ou `/hairline.html` pour utiliser le [comparateur](public/hairline.html). Dans **Look → Hair**, le bouton **Inspect hairline** cadre la ligne frontale. Utiliser **Portrait** pour revenir au visage entier. La vue rapprochée est disponible pour toutes les coiffures.

Sur la coupe Swept, **Hairline** règle la densité des guides de transition. **Hairline softness** étend la zone de transition et ajoute des cheveux courts et fins. Chaque follicule conserve sa trajectoire lorsque seule la densité augmente. La projection utilise la peau sculptée et la couverture de la coiffure au repos. Les racines suivent ensuite l’os de tête. Ce procédé ne simule pas les collisions entre les cheveux et le front pendant les expressions.

Le convertisseur Blender crée sept brins par guide de cuir chevelu. La largeur de chaque guide détermine le rayon des cheveux de transition et leur écartement est limité à la racine. Le matériau des courbes fait varier la teinte selon le brin et la distance à la racine. La caméra **Hairline detail** est disponible en complément des caméras de la séquence.

Pour reproduire les contrôles avec le serveur local sur le port 5173, utiliser les commandes suivantes.

```sh
node tools/hairline.js
node tools/guides.js
URL='http://127.0.0.1:5173/?preset=swept' EXPORT=1 node tools/portrait.js Swept
blender -b -t 4 --python-exit-code 1 -P tools/blender.py -- /tmp/Swept.glb /tmp/Swept.blend
blender -b /tmp/Swept.blend -t 3 --python-exit-code 1 -P tools/validate_hairline.py -P tools/validate_skin.py -P tools/validate_scene.py
```
