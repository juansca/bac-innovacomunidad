@echo off
setlocal
cd /d "%~dp0"
title Observatorio de Seguridad Alimentaria y Nutricional
set "NODE_EXE=node"
where node >nul 2>nul
if errorlevel 1 (
  for /f "delims=" %%P in ('powershell.exe -NoProfile -Command "(Get-AppxPackage 'OpenAI.CodexPrimaryRuntime*' | Sort-Object Version -Descending | Select-Object -First 1).InstallLocation"') do set "NODE_EXE=%%P\dependencies\node\bin\node.exe"
)
"%NODE_EXE%" scripts\open-observatory.mjs
if errorlevel 1 pause
