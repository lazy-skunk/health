## Docker Compose

```bash
docker compose build --no-cache
docker compose up --detach
docker compose stop
docker compose down --rmi all --volumes
```

## Database

```bash
npx vp run db:migrate:local
npx vp run db:seed:local
npx wrangler d1 export DB --local --output=.wrangler/backup.sql
npx wrangler d1 execute DB --local --file=.wrangler/backup.sql
```

## Git

```bash
git remote -v
git remote set-url origin https://USERNAME@github.com/USERNAME/REPOSITORY.git
```

## Pre-commit

```bash
npx vp hooks status
git config --unset core.hooksPath
npx vp hooks enable
```
