# Architecture technique — ÉQUILIBRE DRIVE

## Contraintes d'hébergement (o2switch, mutualisé)

- Pas de Docker, pas d'accès root, pas de processus permanent garanti hors de ce que
  Phusion Passenger gère lui-même (il démarre/arrête l'app Node selon le trafic).
- Pas de LibreOffice ni ONLYOFFICE auto-hébergés disponibles → la prévisualisation
  Word/Excel/PowerPoint est faite **côté client en JavaScript** (mammoth.js, SheetJS,
  un lecteur PPTX JS), choix retenu avec l'utilisateur : moins fidèle qu'un rendu serveur
  mais zéro dépendance lourde, 100% compatible avec le mutualisé, aucun coût externe.
- Le frontend est buildé en fichiers statiques (Vite) et servi soit directement par
  Express, soit par le répertoire public Apache de cPanel — à trancher en phase 10
  selon la configuration réelle de l'hébergement.
- Les tâches longues (ex. traitement de gros imports) ne doivent pas dépendre d'un
  worker permanent : elles sont déclenchées à la requête et bornées en temps, avec un
  cron cPanel en appoint si nécessaire (ex. purge de la corbeille, nettoyage des liens
  expirés).

## Stack retenue

- **Backend** : Node.js + Express + TypeScript, architecture modulaire
  (`routes/ → controllers/ → services/ → repositories via Prisma`), compatible
  démarrage Passenger (`app.listen(process.env.PORT)`).
- **Base de données** : MySQL/MariaDB via Prisma ORM + migrations versionnées.
- **Stockage fichiers** : disque local, hors de tout répertoire servi publiquement
  par Apache/Nginx. Chaque fichier a un nom interne aléatoire (`storageKey`, UUID) —
  jamais le nom d'origine, pour empêcher tout accès direct par URL. Architecture pensée
  pour basculer plus tard vers un stockage compatible S3 (le service de stockage est
  isolé derrière une interface dédiée).
- **Frontend** : React + TypeScript + Vite + Tailwind + Framer Motion.
- **Authentification** : sans mot de passe, OTP e-mail uniquement (voir README).

## Pourquoi pas de WebSockets obligatoires

Toutes les fonctionnalités critiques (upload, navigation, partage) fonctionnent en HTTP
classique. Le polling léger (ex. progression d'un traitement) est utilisé uniquement là
où c'est nécessaire, jamais comme dépendance obligatoire au fonctionnement de l'app.

## Sécurité — principes appliqués dès les fondations

- Aucun secret dans le code : tout passe par les variables d'environnement
  (`backend/.env`, jamais committé).
- Mots de passe de dossiers et codes OTP hashés avec Argon2id ; jetons de session et de
  lien de partage identifiés par hash SHA-256 d'un secret aléatoire de 256 bits — le
  secret brut n'existe que dans le cookie/l'URL du destinataire, jamais en base.
- Chaque opération sensible revalide les permissions côté serveur (jamais une confiance
  dans ce que montre le frontend).
- CSRF via cookie à double soumission ; cookies de session `HttpOnly`, `Secure` (en
  production), `SameSite=Lax`.

Le détail des entités de base de données est dans `backend/prisma/schema.prisma`, qui
sert de référence unique (source of truth) pour les relations et contraintes.
