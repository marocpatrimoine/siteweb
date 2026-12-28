# Maroc Patrimoine — site web

Site vitrine de **Maroc Patrimoine** : recherche de biens en déshérence, démarches juridiques et administratives, déblocage de successions au Maroc.

🌐 **En ligne : https://marocpatrimoine.com**

## Contenu du site

Une seule page (`index.html`), en français :

1. **Accueil** — « Récupérez vos biens hérités au Maroc »
2. **Démarches juridiques et administratives** — expropriation, sommes consignées, biens indivis, biens spoliés, blocages administratifs, mise à jour de propriétés
3. **Biens en déshérence** — Pourquoi agir ? / Notre solution / Pour qui ?
4. **Honoraires** — uniquement en cas de succès (% du résultat récupéré)
5. **FAQ** — questions fréquentes
6. **Contact** — formulaire confidentiel

## Structure

```
index.html          Page unique (HTML + petit script en bas de page)
src/input.css       Source Tailwind
css/style.css       CSS compilé — généré, ne pas modifier à la main
worker/index.js     Relais du formulaire (Cloudflare Worker), non publié sur le site
tailwind.config.js  Couleurs, polices, arrondis du thème
assets/             hero.webp / hero.jpg (en-tête), og-image.jpg (partage réseaux sociaux)
robots.txt          Autorise l'indexation, pointe vers le sitemap
sitemap.xml         Plan du site pour Google
CNAME               Domaine personnalisé (marocpatrimoine.com) — ne pas supprimer
```

## Modifier le site

Prérequis : [Node.js](https://nodejs.org) installé.

```bash
npm install        # une seule fois
# ... modifier index.html ...
npm run build      # recompile css/style.css (OBLIGATOIRE après toute modification de classes)
git add -A && git commit -m "Description du changement" && git push
```

`npm run watch` recompile automatiquement pendant que vous travaillez.

La publication est automatique : chaque `git push` sur `main` met le site à jour via **GitHub Pages** en 1 à 2 minutes.

## Formulaire de contact

Trajet d'une demande : formulaire → **Cloudflare Worker** (`worker/index.js`) → **[Resend](https://resend.com)** → boîte mail. Pas de base de données. Anti-spam : Cloudflare Turnstile + champ piège `_honey`.

Mise en service (tableau de bord Cloudflare) :

1. **Turnstile** : créer un widget pour `marocpatrimoine.com`. Mettre la clé de site (publique) dans `data-sitekey` (`index.html`).
2. **Workers** : créer un Worker et y coller le contenu de `worker/index.js`.
3. Dans les réglages du Worker, ajouter 3 variables de type **Secret** : `RESEND_API_KEY`, `TURNSTILE_SECRET`, `LEAD_TO` (adresse de réception).
4. Mettre l'URL du Worker dans l'attribut `action` du formulaire (`index.html`).

Ne jamais écrire ces secrets dans le dépôt. Expéditeur : `leads@send.marocpatrimoine.com` (domaine vérifié dans Resend, DNS chez Heberjahiz). Le Worker ne se met pas à jour avec `git push` : recoller le fichier dans Cloudflare après modification.

## Hébergement

- **GitHub Pages**, branche `main`, dossier racine
- Domaine `marocpatrimoine.com` (DNS : enregistrements A vers GitHub, `www` en alias)
- **HTTPS forcé**, certificat Let's Encrypt renouvelé automatiquement par GitHub
- Seul le compte GitHub `marocpatrimoine` a les droits d'écriture et d'administration
