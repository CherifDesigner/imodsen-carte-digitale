# Carte de visite numérique — Khalil BAKHSOUN

## À quoi sert ce projet ?

Cette page web remplace une carte de visite papier. Elle présente les coordonnées de **Khalil BAKHSOUN**, Président-Directeur Général d’**IMODSEN** (Imagerie Moderne du Sénégal), et permet à un visiteur d’enregistrer sa fiche dans son répertoire, de l’appeler, de lui écrire ou de préparer son itinéraire.

Le parcours est simple : le visiteur scanne un QR code imprimé sur une carte, un badge ou un document ; la page s’ouvre dans son navigateur ; il peut enregistrer le contact en un geste. Aucune application à installer, aucun compte à créer.

La page s’ouvre en français par défaut. Un sélecteur permet de passer en anglais.

## Ce que contient la page

- le portrait, le nom, la fonction et l’entreprise ;
- un bouton **Enregistrer le contact** qui télécharge une fiche vCard (`.vcf`) ;
- le téléphone, l’e-mail et le site web ;
- l’adresse, avec un lien vers l’itinéraire Google Maps ;
- les pages Facebook, Instagram et LinkedIn d’IMODSEN ;
- les mêmes informations en français et en anglais.

La page est autonome : son affichage ne dépend d’aucun service externe.

## Arborescence des fichiers

```text
carte-visite-digitale/
├─ assets/
│  ├─ source/
│  │  ├─ photo.png
│  │  └─ logo.png
│  └─ build/             (images optimisées, générées)
├─ data/
│  ├─ site.json
│  └─ people/
│     └─ khalil-bakhsoun.json
├─ deploy/
│  ├─ _headers
│  └─ _redirects
├─ scripts/
│  └─ ...                (programmes de génération)
├─ src/
│  ├─ page.html
│  ├─ styles.css
│  └─ app.js
├─ dist/
│  └─ ...                (site généré, prêt à déployer)
├─ package.json
└─ README.md
```

| Élément | Rôle |
| --- | --- |
| `data/site.json` | Réglages généraux : adresse publique, couleurs, métadonnées SEO, textes d’interface et libellés des boutons. |
| `data/people/khalil-bakhsoun.json` | Informations personnelles, coordonnées, adresse, réseaux sociaux et note de la vCard. |
| `assets/source/photo.png` | Portrait affiché sur la page et utilisé dans la vCard. |
| `assets/source/logo.png` | Logo d’IMODSEN. |
| `assets/build/` | Versions optimisées des images, produites par `npm run build`. Ne pas modifier. |
| `src/` | Gabarit HTML, styles et script de la page. À réserver aux interventions techniques. |
| `deploy/` | Fichiers de configuration Netlify (`_headers`, `_redirects`). |
| `scripts/` | Programmes qui assemblent la page, le QR code et la vCard. À ne pas modifier sans compétence technique. |
| `dist/` | Résultat produit par `npm run build`. Ce dossier est remplacé à chaque génération : ne le modifiez jamais à la main. |

## Modifier les informations

Les informations se trouvent dans deux fichiers JSON. Ouvrez-les avec un éditeur de texte simple : **Notepad++**, **Visual Studio Code** ou **Sublime Text**. Évitez Word, WordPad et les traitements de texte, qui ajoutent une mise en forme invisible et remplacent les guillemets droits par des guillemets typographiques.

### La fiche de la personne

Fichier : `data/people/khalil-bakhsoun.json`

- `name`, `firstName`, `lastName` : nom complet et sa décomposition.
- `title` et `titleShort` : intitulé affiché et intitulé de repli, en français (`fr`) et en anglais (`en`).
- `tagline` : nom complet de l’entreprise dans chaque langue.
- `phone.e164` : numéro au format international, sans espace ni ponctuation (`+221772128332`).
- `phone.display` : numéro tel qu’il doit apparaître à l’écran (`+221 77 212 83 32`).
- `email`, `website`, `websiteDisplay` : adresse e-mail, URL complète et nom de domaine affiché.
- `address.short` : adresse courte bilingue ; `address.full` : adresse postale complète.
- `mapsUrl` : lien d’itinéraire Google Maps.
- `socials` : URL complètes des pages Facebook, Instagram et LinkedIn.
- `note` : courte note bilingue inscrite dans la vCard.

Si vous changez le numéro de téléphone, modifiez **les deux lignes** `e164` et `display`, en conservant le même numéro.

### Ajouter la carte d’un collègue

Le modèle est prévu pour plusieurs personnes. Chaque fiche produit sa propre page, sa propre vCard et son propre QR code.

1. Copiez `data/people/khalil-bakhsoun.json` vers `data/people/prenom-nom.json`.
2. Dans la copie, changez au minimum `slug` (minuscules, sans accent, avec des tirets), `name`, `firstName`, `lastName`, la fonction, le téléphone, l’e-mail et les réseaux sociaux.
3. Déposez le portrait dans `assets/source/` et indiquez son nom dans le champ `photo` (par exemple `"photo-prenom-nom.jpg"`). Pour une bannière photo, ajoutez aussi son nom dans `banner`.
4. Lancez `npm run build`. La page est créée dans `dist/<slug>/` et le QR code dans `dist/qr/qr-<slug>.png`.
5. Pour que la racine du site mène à cette personne, remplacez `defaultSlug` dans `data/site.json` par son `slug`, puis relancez le build.

Le logo et les couleurs restent communs à l’entreprise. Les fichiers `_headers`, `_redirects`, la page 404 et l’image de partage s’adaptent automatiquement à la fiche par défaut.

### Les réglages du site

Fichier : `data/site.json`

- `baseUrl` : adresse publique du site, sans barre oblique finale (`https://ceo-imodsen.netlify.app`).
- `brand` : nom, raison sociale, site web et nom du fichier logo.
- `theme` : couleurs de la page. Modifiez-les uniquement si la charte graphique change.
- `seo.fr` et `seo.en` : titre et description affichés dans les moteurs de recherche et lors du partage du lien. Le titre doit rester court (60 caractères maximum) et la description concise (155 caractères maximum).
- `ui.fr` et `ui.en` : libellés des boutons et textes d’accessibilité. Les deux langues doivent conserver exactement les mêmes clés.

### Règles JSON à respecter

Un fichier JSON est une liste de champs entre guillemets. Une erreur de ponctuation empêche la génération du site.

- Laissez chaque texte entre guillemets doubles : `"nom": "Khalil BAKHSOUN"`.
- Séparez les champs par une virgule, mais **ne mettez pas de virgule après le dernier champ** d’un bloc.
- Pour inclure un guillemet double dans un texte, écrivez-le précédé d’une barre oblique : `\"`.
- Les accents sont autorisés. Enregistrez toujours le fichier en **UTF-8**.
- Ne renommez pas les clés et ne supprimez pas de bloc.
- Après une modification, vérifiez le fichier avec un validateur JSON (par exemple `jsonlint.com`) ou lancez `npm run build` : une erreur de syntaxe y sera signalée.

Exemple de bloc valide :

```json
"phone": {
  "e164": "+221772128332",
  "display": "+221 77 212 83 32"
}
```

### Changer les images

Remplacez les fichiers référencés dans `data/people/khalil-bakhsoun.json` (`photo`, `banner`) ou `assets/source/logo.png`. Utilisez un portrait récent, une photo de bannière horizontale et, de préférence, un logo sur fond transparent. Relancez ensuite `npm run build`.

## Générer le site sur votre ordinateur

Prérequis : Node.js en version LTS (20 ou plus récent), à installer depuis [nodejs.org](https://nodejs.org/) si nécessaire.

Les scripts de génération sont déjà fournis avec le projet : aucune programmation n’est nécessaire.

Ouvrez un terminal dans le dossier du projet, puis lancez :

```text
npm install
npm run build
npm run preview
```

- `npm install` télécharge les outils nécessaires. Cette commande n’est à lancer qu’une fois, ou après une mise à jour du projet.
- `npm run build` reconstruit le dossier `dist/`, la vCard et les QR codes.
- `npm run preview` ouvre un aperçu local à l’adresse indiquée dans le terminal (souvent `http://localhost:...`). Appuyez sur `Ctrl+C` pour arrêter l’aperçu.

L’aperçu local n’est pas la version en ligne : il sert uniquement à vérifier les textes, les liens et l’affichage avant de déployer.

## Mettre en ligne sur Netlify

1. Lancez `npm run build` pour obtenir un dossier `dist/` à jour.
2. Ouvrez [app.netlify.com/drop](https://app.netlify.com/drop) et connectez-vous à votre compte Netlify.
3. Faites glisser **le dossier `dist`** — et non le dossier parent — dans la zone de dépôt.
4. Dans les réglages du site, essayez de choisir le sous-domaine `ceo-imodsen`, en minuscules. Il doit être disponible dans Netlify : l’adresse prévue est `https://ceo-imodsen.netlify.app/`, avec la carte à `https://ceo-imodsen.netlify.app/khalil-bakhsoun/`.
5. Si ce sous-domaine n’est pas disponible, choisissez-en un autre, remplacez `baseUrl` dans `data/site.json` par la nouvelle adresse, puis relancez `npm run build` et déposez de nouveau le dossier `dist`.
6. Vérifiez la page sur un ordinateur et sur un téléphone, puis testez le bouton d’enregistrement du contact et le QR code.

Le site est statique : il n’y a ni serveur à maintenir ni base de données. Pour publier une mise à jour, lancez `npm run build`, ouvrez le site dans Netlify, puis déposez le nouveau dossier `dist` dans l’onglet **Deploys**.

### Domaine personnalisé

Un domaine comme `carte.imodsen.com` peut être ajouté dans **Domain management** sur Netlify. Dans ce cas, mettez aussi à jour `baseUrl` dans `data/site.json`, relancez `npm run build`, redéployez et régénérez les QR codes. Les anciens QR codes continueront de pointer vers l’ancienne adresse.

## QR code

`npm run build` génère les QR codes dans `dist/qr/`. Ils pointent vers l’adresse indiquée dans `baseUrl`, jamais vers l’aperçu local.

## Carte de visite imprimable

Lancez `npm run card:print` pour générer dans `print/` le recto-verso de Khalil en PNG 300 dpi et SVG, un PDF de deux pages prêt à transmettre à l’imprimeur, ainsi qu’un aperçu côte à côte. Le PDF inclut un fond perdu de 3 mm autour du format fini 85 × 55 mm. Le QR du verso est le même QR validé que celui du site et renvoie vers la carte digitale.

Si l’adresse publique change :

1. modifiez `baseUrl` dans `data/site.json` ;
2. lancez `npm run build` ;
3. remplacez les QR codes déjà imprimés par les nouveaux fichiers de `dist/qr/` ;
4. scannez le nouveau QR code avec un téléphone avant de le faire imprimer.

Prévoyez une marge blanche autour du QR code et une taille suffisante pour un scan fiable.

## Confidentialité

- Aucun outil de mesure d’audience, aucun cookie publicitaire et aucun traceur ne sont intégrés.
- Le chargement de la page n’envoie aucune requête vers un service tiers : styles, polices, scripts et images sont servis depuis le site.
- La fiche vCard reprend uniquement les informations publiées sur la page ; son téléchargement ne transmet aucune donnée à un service tiers.
- Le numéro et l’adresse e-mail sont publiés volontairement pour un usage professionnel. Comme toute information publique, ils peuvent être relevés par des robots et susciter du démarchage.
- Les liens vers Facebook, Instagram, LinkedIn, Google Maps et le site d’IMODSEN ne sont sollicités qu’au clic ; ces sites appliquent ensuite leurs propres règles de confidentialité.
- Comme tout hébergeur, Netlify peut conserver des journaux techniques (adresse IP, date de visite). Consultez sa politique de confidentialité pour plus de détails.

## Dépannage

| Problème | Solution |
| --- | --- |
| Une ancienne version de la page s’affiche | Forcez le rechargement (`Ctrl+F5` sur Windows, `Cmd+Shift+R` sur Mac), essayez une fenêtre de navigation privée ou videz le cache du navigateur. |
| Une modification n’apparaît pas en ligne | Vérifiez que `npm run build` s’est terminé sans erreur, redéployez le dossier `dist`, attendez une minute, puis forcez le rechargement. |
| La fiche ne s’enregistre pas sur iPhone | Le fichier `.vcf` est généralement téléchargé dans l’app Fichiers, dossier Téléchargements. Touchez-le, puis choisissez d’ajouter le contact. Selon la version d’iOS, une fenêtre peut proposer directement l’ajout. |
| La fiche ne s’enregistre pas sur Android | Ouvrez la notification de téléchargement, puis le fichier avec Contacts ou Google Contacts. Autorisez l’import si le téléphone le demande. |
| Le bouton d’appel ne fait rien sur ordinateur | Le lien `tel:` nécessite un téléphone ou une application d’appel configurée. Testez sur mobile. |
| Le bouton e-mail n’ouvre pas de message | Il ouvre l’application de messagerie par défaut. Vérifiez qu’une application est bien configurée. |
| Le build échoue | La cause est souvent une virgule en trop, un guillemet manquant ou un accent enregistré dans un mauvais encodage. Validez le JSON et lisez la ligne indiquée dans le terminal. |
| Les accents s’affichent mal | Réenregistrez les fichiers JSON en UTF-8, sans passer par un traitement de texte. |

## À ne pas modifier

- `dist/` : dossier généré, remplacé à chaque build.
- `node_modules/` : outils téléchargés par `npm install`.
- `package-lock.json` : verrouillage des versions des outils.
- `src/` et `scripts/` : sauf intervention technique maîtrisée.
- `assets/build/` : images générées, remplacées à chaque build.

## Mise à jour rapide

1. Modifiez les informations dans `data/people/khalil-bakhsoun.json` ou `data/site.json`.
2. Lancez `npm run build`.
3. Faites glisser le nouveau dossier `dist` dans l’onglet **Deploys** du site, et non sur la page Drop.
4. Testez la page et le contact sur un téléphone.

Si l’adresse publique ne change pas, les QR codes déjà imprimés restent valables.
