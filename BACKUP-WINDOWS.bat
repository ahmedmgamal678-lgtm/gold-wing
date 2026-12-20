@echo off
setlocal
cd /d "%~dp0"
if not exist backups mkdir backups
for /f %%i in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set STAMP=%%i
docker compose exec -T postgres pg_dump -U goldwing -d goldwing -Fc > "backups\goldwing-%STAMP%.dump"
if errorlevel 1 (
  echo Backup failed. Make sure the GOLD WING database container is running.
  pause
  exit /b 1
)
echo Backup created: backups\goldwing-%STAMP%.dump
pause
