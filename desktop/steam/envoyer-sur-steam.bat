@echo off
rem Envoie le build sur Steam (SteamPipe). A lancer depuis ce dossier.
rem Prerequis : steamcmd installe (dossier SDK Steamworks : tools\ContentBuilder\builder\steamcmd.exe)
rem et les dossiers LyonArcade-win / LyonArcade-linux places dans ..\builds\
set /p STEAMUSER=Compte Steamworks (identifiant) :
if "%STEAMCMD%"=="" set STEAMCMD=steamcmd.exe
"%STEAMCMD%" +login %STEAMUSER% +run_app_build "%~dp0app_build.vdf" +quit
pause
