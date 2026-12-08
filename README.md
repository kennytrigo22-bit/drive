# EQUILIBRE DRIVE

Plateforme privée de stockage, gestion et partage documentaire d'EQUILIBRE Groupe SAS.

> **État du projet** : les 10 phases du cahier des charges sont posées (voir
> [docs/ROADMAP.md](docs/ROADMAP.md)) — architecture, authentification OTP, gestion de
> fichiers, partage, prévisualisation, administration, design, tests/sécurité et
> déploiement o2switch. Le déploiement réel reste à exécuter dès l'accès à l'hébergement
> disponible (voir [docs/DEPLOIEMENT_O2SWITCH.md](docs/DEPLOIEMENT_O2SWITCH.md)).

## Structure du dépôt

```
backend/     API Node.js/Express/TypeScript + Prisma (MySQL/MariaDB)
frontend/    Application React/TypeScript/Vite/Tailwind
assets/      Logos et éléments graphiques EQUILIBRE
docs/        Documentation technique, architecture, déploiement
```

## Démarrage local

### Prérequis
- Node.js 20 ou 22 LTS
- MySQL ou MariaDB (local ou distant)
- Un compte SMTP pour l'envoi des codes OTP (voir `backend/.env.example`)

### Backend

```powershell
cd backend
cp .env.example .env   # puis renseigner DATABASE_URL, SMTP_*, secrets
npm install
npm run prisma:migrate:dev
npm run bootstrap:admin   # promeut BOOTSTRAP_ADMIN_EMAIL en administrateur
npm run dev
```

### Frontend

```powershell
cd frontend
npm install
npm run dev
```

L'application est ensuite disponible sur `http://localhost:5173` (le frontend proxy les
appels `/api` vers le backend sur le port 3001).

## Authentification

Aucun mot de passe : la connexion se fait par code à usage unique envoyé par e-mail.
- Les adresses `@equilibregroupe.com` sont auto-provisionnées comme collaborateurs internes.
- Les adresses externes ne peuvent demander un code qu'après avoir reçu une invitation de
  partage sur cette même adresse.

Voir [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) pour le détail des choix techniques,
[docs/DEPLOIEMENT_O2SWITCH.md](docs/DEPLOIEMENT_O2SWITCH.md) pour le déploiement en
production et [docs/SAUVEGARDE.md](docs/SAUVEGARDE.md) pour la sauvegarde/restauration.

## Licence

Propriété exclusive d'EQUILIBRE Groupe SAS — usage interne uniquement.
