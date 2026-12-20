@echo off
setlocal
cd /d "%~dp0"
where docker >nul 2>nul
if errorlevel 1 (
  echo Docker Desktop is required. Install and open Docker Desktop first.
  pause
  exit /b 1
)
if not exist .env (
  copy .env.example .env >nul
  echo Created .env from .env.example.
  echo Edit .env now: set POSTGRES_PASSWORD, SESSION_SECRET, ADMIN_EMAIL and ADMIN_PASSWORD_HASH.
  echo Then run START-WINDOWS.bat again.
  notepad .env
  pause
  exit /b 1
)
echo Building and starting GOLD WING services...
docker compose up --build -d
if errorlevel 1 goto failed
 echo Waiting for the app and database...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ok=$false; for($i=0;$i -lt 40;$i++){ try {$r=Invoke-RestMethod 'http://localhost:3000/api/health' -TimeoutSec 2; if($r.ok -and $r.postgres -and $r.redis){$ok=$true;break}} catch {}; Start-Sleep -Seconds 2 }; if(-not $ok){exit 1}"
if errorlevel 1 (
  echo Services did not become healthy. Check: docker compose logs app postgres redis
  pause
  exit /b 1
)
docker compose exec -T app npm run db:init
if errorlevel 1 goto failed
echo GOLD WING is running at http://localhost:3000
start http://localhost:3000
pause
exit /b 0
:failed
echo Startup failed. Check Docker Desktop and run: docker compose logs
pause
exit /b 1
