# Sauvegarde et restauration

EQUILIBRE DRIVE a deux types de données qui doivent être sauvegardées **ensemble** et de
façon cohérente : la base de données (métadonnées — utilisateurs, dossiers, fichiers,
permissions, partages...) et le stockage de fichiers sur disque (le contenu binaire réel).
Sauvegarder l'un sans l'autre laisse l'application dans un état incohérent après
restauration (des entrées en base sans fichier correspondant, ou l'inverse).

## Ce qui doit être sauvegardé

| Élément | Emplacement | Contenu |
|---|---|---|
| Base de données | la base MySQL/MariaDB configurée dans `DATABASE_URL` | toutes les métadonnées, y compris les permissions et le journal d'audit |
| Stockage de fichiers | `STORAGE_ROOT` (voir `.env`) | le contenu binaire de chaque version de chaque fichier, sous des noms internes aléatoires |
| `.env` | `backend/.env` | secrets de session/CSRF, identifiants SMTP et base — **à sauvegarder séparément et de façon chiffrée**, jamais dans la même archive que le reste si elle doit être partagée |

`STORAGE_TMP` (fichiers en cours d'upload non encore validés) n'a **pas** besoin d'être
sauvegardé : il est purgé/recréé automatiquement et ne contient rien de définitif.

## Sauvegarde automatique côté o2switch

o2switch effectue ses propres sauvegardes de compte (cPanel → **Backup**), qui couvrent à
la fois les fichiers et les bases MySQL du compte — c'est la protection de premier niveau,
suffisante pour la plupart des incidents (erreur humaine, panne matérielle). Vérifier dans
cPanel → **Backup Wizard** la fréquence et la rétention proposées par l'offre souscrite.

## Sauvegarde applicative (recommandée en complément)

Pour une restauration fine (ex. revenir juste avant une erreur de manipulation), une
sauvegarde applicative régulière, programmée via cPanel → **Cron Jobs** :

```cron
# Tous les jours à 3h : dump SQL + archive du stockage, conservés 14 jours.
0 3 * * * /home/<utilisateur_cpanel>/equilibredrive/scripts/backup.sh
```

Exemple de script `scripts/backup.sh` (à créer sur le serveur, hors du dépôt Git puisqu'il
contient des identifiants) :

```bash
#!/bin/bash
set -euo pipefail

DATE=$(date +%Y%m%d-%H%M%S)
BACKUP_DIR="/home/<utilisateur_cpanel>/backups/equilibre-drive"
STORAGE_ROOT="/home/<utilisateur_cpanel>/private/equilibre-drive/storage"
RETENTION_DAYS=14

mkdir -p "$BACKUP_DIR"

# 1. Dump de la base (utilise les identifiants de ~/.my.cnf ou passés en argument)
mysqldump --single-transaction -u <utilisateur_mysql> -p'<mot_de_passe>' <nom_base> \
  | gzip > "$BACKUP_DIR/db-$DATE.sql.gz"

# 2. Archive du stockage de fichiers
tar -czf "$BACKUP_DIR/storage-$DATE.tar.gz" -C "$(dirname "$STORAGE_ROOT")" "$(basename "$STORAGE_ROOT")"

# 3. Purge des sauvegardes trop anciennes
find "$BACKUP_DIR" -type f -mtime +"$RETENTION_DAYS" -delete
```

`--single-transaction` garantit un dump cohérent de MySQL/MariaDB sans verrouiller les
tables pendant toute la durée du dump (important : la plateforme reste utilisable pendant
la sauvegarde).

Ne jamais committer ce script avec des identifiants en clair dans le dépôt Git — le garder
uniquement sur le serveur, ou utiliser un fichier `~/.my.cnf` (permissions `600`) pour que
`mysqldump` lise les identifiants sans qu'ils apparaissent dans le script ni dans
l'historique des process (`ps aux`).

## Restauration

1. **Base de données** :
   ```bash
   gunzip -c db-20260115-030000.sql.gz | mysql -u <utilisateur_mysql> -p <nom_base>
   ```
2. **Stockage de fichiers** :
   ```bash
   tar -xzf storage-20260115-030000.tar.gz -C /home/<utilisateur_cpanel>/private/equilibre-drive/
   ```
3. Toujours restaurer les **deux** à partir du **même horodatage** de sauvegarde — une
   base restaurée avec un stockage d'une autre date produira des fichiers manquants ou
   orphelins.
4. Redémarrer l'application Node depuis cPanel → **Setup Node.js App** → **Restart**
   après restauration.

## Test de restauration

Une sauvegarde qui n'a jamais été restaurée pour de vrai n'est pas une garantie. Il est
recommandé de tester la procédure de restauration au moins une fois (sur un sous-domaine
ou une base de test séparée) avant d'en dépendre en situation réelle.
