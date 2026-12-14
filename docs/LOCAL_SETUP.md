# Windows local setup

Use Node 22.22.2 or newer within the range in `backendnew/package.json`. Run from PowerShell:

```powershell
cd D:\GGV2\backendnew
npm ci
npm run db:generate
cd D:\GGV2\Mobile
npm ci
```

Start WAMP MySQL through Wampserver, or in an administrator PowerShell:

```powershell
Start-Service wampmysqld64
Get-Service wampmysqld64
& 'C:\wamp64\bin\mysql\mysql8.4.7\bin\mysql.exe' -h 127.0.0.1 -P 3306 -u root -e 'SELECT VERSION(); SHOW DATABASES;'
```

If Windows denies service control and no MySQL process is already running, this workspace was started using the installed WAMP configuration directly (the Windows service still reports stopped):

```powershell
Start-Process 'C:\wamp64\bin\mysql\mysql8.4.7\bin\mysqld.exe' -ArgumentList '--defaults-file=C:\wamp64\bin\mysql\mysql8.4.7\my.ini' -WindowStyle Hidden
```

If root has a password, add `-p` and enter it interactively, then update the ignored backend `.env` `DATABASE_URL` using URL-encoded credentials. Follow DATABASE_SETUP.md before creating or migrating a database. Start the backend with `cd D:\GGV2\backendnew; npm run dev`. Start mobile in another terminal with `cd D:\GGV2\Mobile; npx expo start --go --lan --port 8082`; add `--clear` to clear Metro cache. Port 8082 was used here because 8081 already had another Metro process. The local administrator email and generated password are in the ignored `backendnew/.env`.

For a physical Android phone, use Expo Go compatible with the installed Expo SDK, connect it to the same Wi-Fi, set `EXPO_PUBLIC_API_URL` in `Mobile/.env` to the computer's reachable Wi-Fi IP and port 4000, restart Expo, and scan its QR. This machine reported `10.126.178.162`; addresses can change. Android emulator can use `10.0.2.2`. Check `ipconfig`, `Test-NetConnection <computer-ip> -Port 4000`, backend startup output, Wi-Fi isolation, VPNs, and Windows firewall inbound rules if requests fail. The backend is configured to listen on all interfaces for local device access; use only a trusted development network. Web origins must be included in `CORS_ORIGINS`.
