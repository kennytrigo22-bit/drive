# Feuille de route — ÉQUILIBRE DRIVE

Développement par phases, chacune réellement fonctionnelle avant de passer à la suivante.

| Phase | Contenu | Statut |
|---|---|---|
| 1 | Architecture, contraintes o2switch, schéma de base de données | ✅ Fait |
| 2 | Fondations (monorepo, Prisma, config, variables d'environnement) | ✅ Fait |
| 3 | Authentification OTP, sessions, rôles | ✅ Backend fait — frontend login connecté |
| 4 | Gestion documentaire (dossiers, fichiers, import, stockage privé) | ⏳ À venir |
| 5 | Partage (permissions, liens, invitations, dossiers protégés) | ⏳ À venir |
| 6 | Prévisualisation (PDF, Word, Excel, PowerPoint, médias) | ⏳ À venir |
| 7 | Administration (utilisateurs, stockage, journalisation, paramètres) | ⏳ À venir |
| 8 | Design et finitions (dashboard, animations, responsive) | ⏳ À venir |
| 9 | Sécurité et tests | ⏳ À venir |
| 10 | Déploiement o2switch | ⏳ À venir |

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

## Prochaine étape immédiate (phase 4)

Dossiers et fichiers : CRUD dossiers/sous-dossiers, import fichiers/dossiers avec
glisser-déposer, stockage sur disque hors répertoire public avec noms internes aléatoires,
endpoint de téléchargement/streaming protégé par vérification des droits côté serveur.
