# Feuille de route — ÉQUILIBRE DRIVE

Développement par phases, chacune réellement fonctionnelle avant de passer à la suivante.

| Phase | Contenu | Statut |
|---|---|---|
| 1 | Architecture, contraintes o2switch, schéma de base de données | ✅ Fait |
| 2 | Fondations (monorepo, Prisma, config, variables d'environnement) | ✅ Fait |
| 3 | Authentification OTP, sessions, rôles | ✅ Backend fait — frontend login connecté |
| 4 | Gestion documentaire (dossiers, fichiers, import, stockage privé) | ✅ Backend fait |
| 5 | Partage (permissions, liens, invitations, dossiers protégés) | ✅ Backend fait |
| 6 | Prévisualisation (PDF, Word, Excel, PowerPoint, médias) | ✅ Fait |
| 7 | Administration (utilisateurs, stockage, journalisation, paramètres) | ✅ Fait |
| 8 | Design et finitions (dashboard, animations, responsive) | ✅ Fait (polish visuel, dialogues natifs remplacés, dark mode) |
| 9 | Sécurité et tests | ✅ Fait (84 tests automatisés, revue de sécurité, 2 corrections) |
| 10 | Déploiement o2switch | ✅ Guides et configuration prêts — exécution réelle en attente d'accès à l'hébergement |

## Détail de ce qui est déjà en place (phases 1-3)

- Schéma Prisma complet (`backend/prisma/schema.prisma`) couvrant les 20 entités demandées :
  utilisateurs, sessions, OTP, rôles/permissions RBAC, dossiers/fichiers avec versions,
  permissions par élément, partages (e-mail, lien, dossier protégé), favoris, notifications,
  journal d'activité, sessions d'upload, paramètres système.
- Authentification OTP complète côté backend : demande de code, vérification, limitation des
  tentatives, expiration, hashage Argon2id, sessions HttpOnly/Secure/SameSite avec plafond
  absolu de 72h, protection CSRF (double-submit cookie), révocation de sessions.
- Provisioning automatique des comptes internes (domaine `@equilibregroupe.com`) et règle
  d'éligibilité des externes (invitation de partage préalable requise).
- Script d'installation sécurisé (`npm run bootstrap:admin`) pour créer le premier
  administrateur sans identifiant codé en dur.
- Page de connexion React fonctionnelle (saisie e-mail → code OTP → session) avec le début de
  l'identité visuelle ÉQUILIBRE DRIVE.
- En-têtes de sécurité (Helmet/CSP), CORS restreint, rate limiting global et dédié aux routes
  d'authentification, compression HTTP.

## Ce qui est en place (phases 4-5)

- Dossiers/fichiers : CRUD complet, sous-dossiers, favoris, corbeille/restauration,
  suppression définitive, fil d'Ariane, déplacement avec détection des cycles,
  copie, versionnage des fichiers, upload simple/multiple/dossier complet avec
  reconstruction de l'arborescence, détection des conflits de noms, quota par
  utilisateur, téléchargement en streaming avec support Range.
- Permissions par élément avec héritage contrôlé (jamais de propagation accidentelle
  à un sous-dossier non explicitement inclus).
- Partage par e-mail (création de compte destinataire, notification, révocation),
  liens publics (jeton aléatoire, expiration, mot de passe, désactivation du
  téléchargement, révocation), dossiers protégés par mot de passe (Argon2id,
  verrouillage après 5 tentatives), le tout appliqué en plus des permissions,
  jamais à leur place.

### Limite connue à lever en phase 8/9
La navigation dans un lien public ne descend actuellement que dans le dossier
directement ciblé par le lien (pas encore dans ses sous-dossiers) — à étendre
avec la navigation imbriquée côté frontend.

## Ce qui est en place (phase 6) + interface Drive de test

- Prévisualisation PDF (pdf.js), Word (mammoth.js), Excel/CSV (SheetJS), PowerPoint
  (extraction du texte des diapositives via JSZip — pas de rendu graphique fidèle,
  conformément au choix de la phase 1), images (zoom), vidéo/audio (lecteur natif
  avec streaming Range côté backend).
- Chargement à la demande (code splitting) des bibliothèques lourdes de rendu.
- Interface Drive minimale (navigation, création de dossier, import avec
  progression, favoris, corbeille, téléchargement, ouverture de la prévisualisation)
  ajoutée en avance sur la phase 8 pour pouvoir tester les phases 4 à 6 de bout en
  bout. Le design définitif (identité visuelle complète, animations Framer Motion,
  responsive mobile, états vides/squelettes soignés) reste à faire en phase 8.

### Limites connues à lever plus tard
- La navigation dans un lien public ne descend pas encore dans les sous-dossiers.
- La prévisualisation PowerPoint n'affiche que le texte extrait, pas la mise en
  page réelle des diapositives (contrainte o2switch, décidée en phase 1).
- ~~Pas encore d'interface pour le partage~~ → fait (voir phase 7bis ci-dessous).

## Ce qui est en place (phase 7)

- Paramètres système (durée OTP, durée de session, taille max d'upload, domaine
  interne) stockés en base et réellement appliqués par les services concernés —
  pas une simple vitrine. Un administrateur qui change la durée de session dans
  l'écran Paramètres voit cette durée utilisée dès la connexion suivante.
- Gestion des utilisateurs, vue stockage/partages/liens/dossiers protégés avec
  révocation admin, journal d'audit paginé.
- Interface d'administration (onglets) accessible depuis la barre latérale pour
  les comptes administrateurs.

### Limite connue
Les tables `Role`/`Permission`/`RolePermission` existent dans le schéma pour une
RBAC fine future, mais ne sont pas encore utilisées : le contrôle admin repose
pour l'instant uniquement sur le booléen `User.isAdmin`, ce qui correspond au
besoin actuel (section 12 du cahier des charges ne demande que deux niveaux).

## Interface de partage (frontend, en avance sur la phase 8)

- Fenêtre « Partager » (Personnes / Lien / Protection), vues « Partagés avec
  moi » / « Partagés par moi », page publique `/s/:token` sans connexion.
- À prévoir en phase 10 (déploiement) : le serveur doit répondre à `/s/:token`
  avec `index.html` (SPA fallback) — un rewrite Apache/.htaccess ou une route
  catch-all côté Express, selon la configuration finale o2switch.

## Ce qui est en place (phase 8)

- Mode sombre complet (préférence système ou choix explicite, persistée,
  sans flash au chargement grâce à un script bloquant dans `index.html`),
  bascule accessible depuis la barre latérale.
- Remplacement de tous les dialogues natifs du navigateur (`alert`,
  `confirm`, `prompt`) par des composants cohérents avec l'identité
  visuelle : `ToastProvider` (notifications succès/erreur/info),
  `ConfirmProvider` (confirmation avec variante destructrice pour les
  suppressions), `PromptProvider` (saisie de texte, utilisé pour
  créer/renommer et pour l'invitation d'un utilisateur interne depuis
  l'administration).
- Menu contextuel (clic droit) générique sur les dossiers et fichiers,
  état de chargement avec squelettes (`SkeletonGrid`), état vide illustré.
- Glisser-déposer de fichiers/dossiers avec zone de dépôt visuelle,
  import de dossier complet (`webkitdirectory`).
- Animations Framer Motion (apparition en cascade des cartes, tiroir
  latéral sur mobile, transitions des modales) respectant
  `prefers-reduced-motion` par défaut du navigateur.
- Barre latérale responsive : fixe sur desktop, tiroir coulissant sur
  mobile.
- Découpage du code (lazy loading) des visionneuses lourdes, confirmé par
  `vite build` (bundle principal ~390 Ko, visionneuses chargées à la
  demande).

### Limite connue en phase 8, levée depuis (voir « Finitions UI » en fin de
### document)
Les vues dédiées « Récents » et « Favoris » dans la barre latérale n'étaient
pas encore branchées sur des écrans séparés (les favoris existaient côté
backend et dans le modèle de données, mais l'UI ne proposait pas encore de
vue filtrée dédiée) ; idem pour une page « Corbeille » autonome plutôt
qu'une action ponctuelle. La sélection multiple (Ctrl/Cmd, Maj) et les
actions groupées n'étaient pas encore implémentées.

## Ce qui est en place (phase 9)

- 84 tests automatisés backend (`cd backend && npm test`), couvrant :
  primitives cryptographiques (jetons, hachage Argon2id/SHA-256, comparaison
  à temps constant), jetons signés HMAC (déverrouillage de dossier, accès
  aux liens publics — y compris expiration et falsification de signature),
  validation de fichier (extensions bloquées/autorisées, signature binaire
  réelle vs extension déclarée, conteneurs ZIP des formats Office),
  résolution des permissions effectives (héritage contrôlé, priorité du
  propriétaire et d'un grant direct, non-propagation d'un grant non
  héritable), verrouillage des dossiers protégés après 5 tentatives, cache
  des paramètres système (TTL, invalidation), éligibilité au domaine
  interne, et échappement HTML des e-mails de notification.
- Revue de sécurité ciblée du backend : IDOR sur les routes fichiers/
  dossiers/administration (tous vérifiés via `requireFolderAccess`/
  `requireFileAccess`/`requireAdmin`), traversée de chemin dans le stockage
  (clés aléatoires + double vérification de chemin résolu), CSRF
  (double-submit cookie sur toutes les routes mutantes), limitation de
  débit (OTP, déverrouillage de lien public), en-têtes de sécurité
  (CSP/Helmet) couvrant aussi les réponses de fichiers servis en ligne.
- Deux failles corrigées à l'issue de la revue :
  1. **Injection HTML dans les e-mails de partage** — le nom de
     fichier/dossier, le nom affiché de l'expéditeur et le message libre
     d'un partage étaient insérés tels quels dans le corps HTML de l'e-mail
     de notification (`backend/src/services/mail.service.ts`). Un nom de
     fichier comme `<img src=x onerror=...>` pouvait injecter du contenu
     (lien de phishing, pixel de suivi) dans un e-mail par ailleurs
     légitime. Corrigé par l'échappement systématique de ces valeurs.
  2. **Paramètre admin non restreint** — `PUT /api/admin/settings`
     acceptait n'importe quelle chaîne comme clé de paramètre système
     (`backend/src/controllers/admin.controller.ts`), sans la limiter aux
     clés réellement utilisées par l'application. Corrigé en validant la
     clé contre la liste connue (`SETTING_KEYS`).

### Limites connues, non bloquantes
- Les tests couvrent la logique pure (permissions, crypto, tokens,
  validation) avec Prisma simulé ; aucun test d'intégration bout-en-bout
  contre une vraie base MySQL/MariaDB n'a été écrit (nécessiterait un
  environnement de base de données dédié aux tests).
- Le frontend n'a pas encore de suite de tests automatisés (non demandé au
  cahier des charges pour cette phase, qui ciblait le backend).
- Un test manuel de pénétration complet (fuzzing, scan automatisé) reste à
  faire en conditions réelles avant la mise en production.

## Ce qui est en place (phase 10)

- **Modèle de déploiement mono-processus** : le backend Express sert désormais
  aussi les fichiers statiques du frontend buildé et répond avec `index.html`
  pour toute route côté client (dont `/s/:token`, la page de partage public),
  via la nouvelle variable `FRONTEND_DIST_PATH` (`backend/src/app.ts`,
  `backend/src/config/env.ts`). Résout la limite notée en phase 8/1 sans
  dépendre d'un rewrite Apache/.htaccess, conformément à la contrainte
  « pas d'accès root » de l'hébergement mutualisé. Vérifié par un test de
  démarrage réel (`node dist/server.js` avec `FRONTEND_DIST_PATH` pointant
  vers `frontend/dist`) : `/` et `/s/:token` répondent 200 avec le HTML de
  l'application, `/api/...` inconnu reste un 404 JSON, les fichiers statiques
  sont servis correctement.
- **[docs/DEPLOIEMENT_O2SWITCH.md](DEPLOIEMENT_O2SWITCH.md)** : guide complet
  pas à pas — création de la base MySQL/MariaDB, compte SMTP, emplacement du
  stockage privé hors `public_html`, configuration de l'application dans
  « Setup Node.js App » (cPanel/Phusion Passenger), variables d'environnement
  de production, installation/build/migrations, activation HTTPS (AutoSSL),
  vérifications post-déploiement et tableau de dépannage courant.
- **[docs/SAUVEGARDE.md](SAUVEGARDE.md)** : procédure de sauvegarde (base +
  stockage de fichiers, qui doivent être sauvegardés ensemble et restaurés au
  même horodatage), script d'exemple `mysqldump`/`tar` planifiable en Cron
  cPanel, et procédure de restauration.
- Script d'amorçage administrateur rendu utilisable en production sans `tsx`
  (`npm run bootstrap:admin:prod` → `node dist/scripts/bootstrapAdmin.js`,
  compilé par le build standard).

### Limite connue, à lever dès l'accès à l'hébergement
Aucune migration Prisma n'a encore été générée (`backend/prisma/migrations/`
est vide), faute d'accès à une base de données réelle pendant le
développement. La première mise en production doit commencer par
`npx prisma migrate dev --name init` contre la base o2switch réelle ; c'est
documenté dans le guide de déploiement. Le déploiement effectif (DNS,
création des comptes cPanel réels, première exécution) reste à faire dès
que l'accès à l'hébergement est disponible — jusqu'ici l'utilisateur a
indiqué ne pas encore l'avoir.

## Finitions UI (vues dédiées et sélection multiple)

Les limites notées aux phases 8/9 ci-dessus sont levées :

- **Vues dédiées** « Récents », « Favoris » et « Corbeille » dans la barre
  latérale, chacune avec son propre écran filtré (au lieu du simple bascule
  de favori ou de l'action ponctuelle de corbeille d'avant) :
  - `GET /api/library/favorites` et `GET /api/library/recent` (nouveaux
    `backend/src/controllers/library.controller.ts` /
    `backend/src/routes/library.routes.ts`). Les favoris et les entrées
    récentes (dérivées du journal d'activité — upload, téléchargement,
    renommage, déplacement, dédoublonnées par fichier) revérifient l'accès
    effectif de l'utilisateur au moment de l'affichage (et non au moment où
    le favori/l'activité a été créé), pour ne jamais révéler le nom d'un
    élément dont l'accès a depuis été révoqué.
  - La Corbeille dispose désormais d'une suppression définitive pour les
    dossiers (`purgeFolder`/`purgeFolderContents` dans
    `backend/src/services/folder.service.ts`, route
    `DELETE /folders/:folderId/purge`) : lacune comblée, les fichiers avaient
    déjà cette capacité mais pas les dossiers.
  - Côté UI, la vue Corbeille est en lecture quasi complète : pas de
    double-clic pour ouvrir/prévisualiser, pas de partage/favori/
    téléchargement, menu contextuel réduit à « Restaurer » et « Supprimer
    définitivement ».
- **Sélection multiple** : clic simple (remplace la sélection), Ctrl/Cmd-clic
  (ajoute/retire un élément), Maj-clic (sélectionne la plage visuelle entre
  l'ancre et l'élément cliqué), avec une barre d'actions groupées contextuelle
  (télécharger, retirer des favoris, supprimer, ou restaurer/supprimer
  définitivement dans la Corbeille).
- Vérifié par `tsc -b`/`tsc --noEmit` (frontend et backend) et `vite build`
  sans erreur. **Non vérifié dans un navigateur réel** : aucune base
  MySQL/MariaDB n'est disponible dans cet environnement de développement
  pour faire tourner l'application complète (authentification OTP incluse)
  et cliquer sur les nouveaux écrans — à tester manuellement dès qu'une base
  de données de développement est disponible.
