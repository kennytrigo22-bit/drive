# Déploiement sur o2switch (hébergement mutualisé)

Ce guide suppose un hébergement o2switch avec accès cPanel et le module **« Setup Node.js
App »** (Phusion Passenger). Aucune étape ne nécessite un accès root, Docker, ou un
processus permanent en dehors de ce que Passenger démarre lui-même.

## Modèle retenu : un seul processus Node

ÉQUILIBRE DRIVE tourne comme **une seule application Node** sur o2switch : le backend
Express sert à la fois l'API (`/api/*`) et les fichiers statiques du frontend buildé
(tout le reste, avec un retour sur `index.html` pour les routes côté client comme
`/s/:token`, la page de partage public). Ce choix évite de dépendre d'un `.htaccess` ou
d'une configuration Apache séparée pour le fallback SPA — tout est géré par Express via
la variable `FRONTEND_DIST_PATH` (voir `backend/src/app.ts`).

```
Visiteur ──▶ Apache (TLS, domaine) ──▶ Passenger ──▶ Node (backend/dist/server.js)
                                                        ├── /api/*     → routes API
                                                        ├── /assets/*  → fichiers statiques du frontend
                                                        └── le reste   → index.html (SPA)
```

## 1. Base de données MySQL/MariaDB

1. Dans cPanel → **Bases de données MySQL**, créer une base (ex. `user_equilibredrive`)
   et un utilisateur dédié avec tous les privilèges sur cette base.
2. Noter l'hôte (généralement `localhost`), le nom de la base, l'utilisateur et le mot
   de passe — ils formeront `DATABASE_URL` :
   ```
   DATABASE_URL="mysql://user_equilibredrive:MOT_DE_PASSE@localhost:3306/user_equilibredrive"
   ```
3. o2switch utilise généralement MariaDB récent, compatible avec le schéma Prisma du
   projet sans adaptation.

## 2. Compte SMTP pour les codes OTP

1. Dans cPanel → **Comptes e-mail**, créer une adresse dédiée, par exemple
   `drive@equilibregroupe.com`.
2. Les identifiants SMTP sortants o2switch habituels :
   ```
   SMTP_HOST=mail.equilibregroupe.com   # ou le serveur indiqué par cPanel
   SMTP_PORT=465
   SMTP_SECURE=true
   SMTP_USER=drive@equilibregroupe.com
   SMTP_PASSWORD=<mot de passe de la boîte>
   SMTP_FROM_NAME=ÉQUILIBRE DRIVE
   SMTP_FROM_EMAIL=drive@equilibregroupe.com
   ```
3. Vérifier dans cPanel → **Suivi du courrier** que les e-mails sortants ne sont pas
   bloqués par un filtre anti-spam local, et que le domaine a des enregistrements SPF/DKIM
   corrects (cPanel les génère automatiquement dans la plupart des cas) pour éviter que
   les codes OTP n'arrivent en spam chez les destinataires externes.

## 3. Stockage privé des fichiers

Les fichiers ne doivent **jamais** être placés dans `public_html` ou un répertoire servi
directement par Apache. Créer, hors de tout répertoire public, par exemple :

```
/home/<utilisateur_cpanel>/private/equilibre-drive/storage
/home/<utilisateur_cpanel>/private/equilibre-drive/storage-tmp
```

Ces chemins alimentent `STORAGE_ROOT` et `STORAGE_TMP` dans `.env`. Le dossier `storage-tmp`
reçoit les fichiers en cours d'upload avant validation — il peut être vidé sans risque en
cas de problème (voir § Maintenance).

## 4. Dépôt du code

1. Récupérer le code sur le serveur — soit via `git clone` si Git est disponible en SSH sur
   l'offre choisie, soit en important une archive via le gestionnaire de fichiers cPanel.
   Emplacement conseillé, hors de `public_html` :
   ```
   /home/<utilisateur_cpanel>/equilibredrive/
   ├── backend/
   ├── frontend/
   └── docs/
   ```
2. Le dossier n'a pas besoin d'être dans `public_html` : Passenger sert l'application
   depuis n'importe quel chemin déclaré dans l'interface « Setup Node.js App ».

## 5. Création de l'application Node (cPanel)

Dans cPanel → **Setup Node.js App** → **Create Application** :

| Champ | Valeur |
|---|---|
| Node.js version | 20.x ou 22.x LTS (la plus récente proposée) |
| Application mode | Production |
| Application root | `equilibredrive/backend` |
| Application URL | le domaine ou sous-domaine de l'application |
| Application startup file | `dist/server.js` |

Après création, cPanel affiche une commande du type
`source /home/.../nodevenv/.../bin/activate && cd /home/.../backend` — à utiliser pour
les commandes npm ci-dessous (bouton **« Enter to the virtual environment »** dans
l'interface, ou copier la commande dans un terminal SSH si disponible).

## 6. Variables d'environnement (`.env`)

Dans `backend/`, copier `.env.example` vers `.env` et renseigner les valeurs réelles :

```powershell
cp .env.example .env
```

Points spécifiques à la production :

```
NODE_ENV=production
APP_BASE_URL=https://drive.equilibregroupe.com
DATABASE_URL="mysql://user_equilibredrive:...@localhost:3306/user_equilibredrive"
SESSION_COOKIE_SECRET=<généré avec: openssl rand -hex 32>
CSRF_SECRET=<généré avec: openssl rand -hex 32>
STORAGE_ROOT=/home/<utilisateur_cpanel>/private/equilibre-drive/storage
STORAGE_TMP=/home/<utilisateur_cpanel>/private/equilibre-drive/storage-tmp
FRONTEND_DIST_PATH=/home/<utilisateur_cpanel>/equilibredrive/frontend/dist
```

> **Attention** : `FRONTEND_DIST_PATH` doit pointer sur le dossier `frontend/dist`
> (le **build**), jamais sur `frontend` seul. Une erreur ici fait servir le code
> source du frontend tel quel (`frontend/index.html`, qui référence
> `/src/main.tsx`) au lieu du build compilé — symptômes observés : écran blanc,
> erreur CSP "Executing inline script violates..." dans la console, et erreur
> "Failed to load module script... MIME type application/octet-stream" (le
> fichier `.tsx` brut n'a pas de type MIME JavaScript reconnu).

`.env` ne doit **jamais** être commité ni placé dans un répertoire public — il reste à la
racine de `backend/`, lu automatiquement au démarrage.

## 7. Installation des dépendances et build

Dans l'environnement virtuel Node fourni par cPanel (bouton de l'interface « Setup Node.js
App », qui propose aussi un **« Run NPM Install »** équivalent aux commandes ci-dessous) :

```powershell
# Backend
cd equilibredrive/backend
npm install --include=dev   # voir note ci-dessous : obligatoire pour compiler
npx prisma generate
npx prisma migrate deploy   # applique les migrations existantes (voir note ci-dessous)
npm run build               # compile TypeScript → backend/dist
npm run bootstrap:admin:prod   # promeut BOOTSTRAP_ADMIN_EMAIL en administrateur

# Frontend
cd ../frontend
npm install
npm run build                # génère frontend/dist, servi par le backend
```

> **Note sur `npm install --include=dev`** : `.env` fixe `NODE_ENV=production`, et
> `npm install` en tient compte en ignorant les `devDependencies` par défaut — ce
> qui inclut `typescript` et `tsc-alias`, nécessaires pour `npm run build`. Sans
> `--include=dev`, `npm run build` échoue avec `tsc : commande introuvable` et
> `dist/` reste incomplet (`bootstrap:admin:prod` échoue alors avec
> `Cannot find module '.../dist/scripts/bootstrapAdmin.js'`). Si vous utilisez le
> bouton **« Run NPM Install »** de l'interface cPanel plutôt que cette commande en
> terminal, le même problème peut se reproduire — vérifiez toujours que
> `npm run build` se termine sans erreur avant de continuer.

> **Note sur les migrations** : sur un hébergement mutualisé, l'utilisateur MySQL
> n'a jamais le droit `CREATE DATABASE`, qui est nécessaire à la "shadow database"
> que `prisma migrate dev` crée pour calculer les changements. Cette commande
> échoue donc systématiquement ici avec l'erreur `P3014`/`P1010`
> ("was denied access"). Procédure de remplacement, qui ne touche jamais de base
> temporaire (**à faire une seule fois, pour la toute première mise en service**,
> depuis l'environnement virtuel Node qui a accès à `DATABASE_URL`) :
> ```powershell
> mkdir -p prisma/migrations/<horodatage>_init
> npx prisma migrate diff --from-empty --to-schema-datamodel prisma/schema.prisma --script > prisma/migrations/<horodatage>_init/migration.sql
> npx prisma db execute --file prisma/migrations/<horodatage>_init/migration.sql --schema prisma/schema.prisma
> npx prisma migrate resolve --applied <horodatage>_init
> ```
> (remplacer `<horodatage>` par ex. `20261208000000`). Le fichier de migration
> généré doit ensuite être commité dans le dépôt. Les mises à jour suivantes, une
> fois le schéma modifié, répètent le même principe (`migrate diff` puis
> `db execute` puis `migrate resolve --applied`) plutôt que `migrate dev` — ou
> `migrate deploy` si la migration a déjà été appliquée ailleurs (ex. en local
> avec une base de test) et qu'il ne reste qu'à rejouer un fichier déjà généré.

Redémarrer l'application depuis l'interface cPanel (bouton **Restart**) après chaque
build pour que Passenger recharge le nouveau code.

## 8. HTTPS

1. Dans cPanel → **SSL/TLS Status**, activer **AutoSSL** (Let's Encrypt gratuit, fourni
   par o2switch) pour le domaine de l'application.
2. Une fois le certificat actif, forcer la redirection HTTP → HTTPS (option cPanel
   « Force HTTPS Redirect », ou règle `.htaccess` équivalente sur le domaine).
3. `NODE_ENV=production` active déjà côté backend l'en-tête HSTS et le flag `Secure` sur
   les cookies de session/CSRF — ils ne seront acceptés par le navigateur qu'en HTTPS.

## 9. Tâches planifiées (cPanel Cron Jobs)

Aucune tâche de fond permanente n'est requise pour le fonctionnement courant. Deux tâches
d'entretien légères, optionnelles, peuvent être ajoutées dans cPanel → **Cron Jobs** :

```cron
# Purge définitive des éléments en corbeille depuis plus de 30 jours (si un script dédié
# est ajouté ultérieurement) — exemple de fréquence, pas de script fourni à ce stade.
0 3 * * *  cd /home/<utilisateur_cpanel>/equilibredrive/backend && node dist/scripts/purgeTrash.js

# Rien n'est strictement nécessaire pour les liens/OTP expirés : ils sont filtrés par date
# à la lecture (jamais servis une fois expirés), une tâche de nettoyage ne fait que
# libérer de l'espace en base, elle n'est pas requise pour la sécurité.
```

## 10. Vérification post-déploiement

1. `https://drive.equilibregroupe.com/api/health` doit répondre `{"status":"ok"}`.
2. La page de connexion doit s'afficher à la racine du domaine.
3. Se connecter avec l'adresse définie dans `BOOTSTRAP_ADMIN_EMAIL` : un code doit arriver
   par e-mail dans les secondes suivantes.
4. Une fois connecté, vérifier l'accès à **Administration** (visible uniquement pour un
   compte admin).
5. Tester un partage par lien public (`/s/:token`) dans une fenêtre de navigation privée,
   pour confirmer que le fallback SPA fonctionne sans session active.

## Dépannage courant

| Symptôme | Cause probable |
|---|---|
| Page blanche à la racine | `FRONTEND_DIST_PATH` absent/incorrect, ou `frontend/npm run build` non exécuté |
| `/api/health` répond mais pas la page d'accueil | même cause que ci-dessus — le backend sert l'API mais ne trouve pas `index.html` |
| 500 au démarrage | vérifier `.env` complet (toutes les variables de `.env.example` sont requises, voir `backend/src/config/env.ts`) |
| Codes OTP jamais reçus | identifiants SMTP incorrects, ou e-mail classé en spam — vérifier cPanel → Suivi du courrier |
| 403 `CSRF_INVALID` en boucle | cookies bloqués par un bloqueur de tiers, ou domaine d'`APP_BASE_URL` différent du domaine réellement visité |

Voir aussi [SAUVEGARDE.md](SAUVEGARDE.md) pour la procédure de sauvegarde et de
restauration, et [ARCHITECTURE.md](ARCHITECTURE.md) pour le détail des choix techniques.
