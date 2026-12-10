@echo off
title thistakOS - Liberar Atualizacao para Original
cd /d "%~dp0"
set /p MSG="Descreva a atualizacao (ou aperte Enter para automatico): "
if "%MSG%"=="" (
  npm run release
) else (
  npm run release -- "%MSG%"
)
pause
