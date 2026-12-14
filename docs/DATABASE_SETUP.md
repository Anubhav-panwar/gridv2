# Database setup

An isolated `grid_db` was created at 127.0.0.1:3306, the existing initial migration was applied, and the seed was run. Migration status reports the schema is current; one local administrator and initial master data were created. Other existing databases were not changed. The local backend `.env` contains the development administrator email and generated password. WAMP MySQL was started directly with its existing configuration because this account could not start its Windows service. To repeat setup on another machine, inspect existing databases and users first. The initial migration uses `utf8mb4_unicode_ci`. Only if `grid_db` is absent and intended for this development project:

```powershell
& 'C:\wamp64\bin\mysql\mysql8.4.7\bin\mysql.exe' -h 127.0.0.1 -P 3306 -u root -e "CREATE DATABASE IF NOT EXISTS grid_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
cd D:\GGV2\backendnew
npx prisma migrate status
npm run db:migrate
```

Review migration status and SQL before deployment to any existing database; never use reset or `db push`. The seed creates an organisation and defaults if the supplied admin email is absent, so run it only after verifying an isolated development database and explicitly configuring development-only `ADMIN_EMAIL` and a strong `ADMIN_PASSWORD` in the ignored backend `.env`: `npm run db:seed`. It does not reset the password of an existing matching user. Do not point it at real customer data without reviewing its effects. No development account was created or verified here.
