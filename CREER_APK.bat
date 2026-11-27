@echo off
setlocal
cd /d "%~dp0"
echo =================================================
echo     FOCUS GUARDIAN - COMPILATION ANDROID APK
echo =================================================
where node >nul 2>&1 || (echo Node.js LTS est requis. & pause & exit /b 1)
where npm >nul 2>&1 || (echo npm introuvable. & pause & exit /b 1)
if not exist android (
  echo [1/4] Installation des dependances...
  call npm install || goto erreur
  echo [2/4] Creation du projet Android...
  call npx cap add android || goto erreur
) else (
  echo Android deja initialise. Mise a jour des dependances...
  call npm install || goto erreur
)
echo [3/4] Synchronisation du contenu mobile...
call npx cap sync android || goto erreur
if not exist android\gradlew.bat (echo Gradle Wrapper introuvable dans android. & goto erreur)
echo [4/4] Compilation APK debug...
cd android
call gradlew.bat assembleDebug || goto erreur
cd ..
if exist android\app\build\outputs\apk\debug\app-debug.apk (
  echo.
  echo APK compile avec succes !
  echo Emplacement : android\app\build\outputs\apk\debug\app-debug.apk
  explorer android\app\build\outputs\apk\debug
  goto fin
)
echo Compilation terminee mais APK introuvable.
goto erreur
:erreur
echo.
echo ECHEC : Consulte les messages ci-dessus. Android Studio / SDK / JDK peuvent manquer.
pause
exit /b 1
:fin
pause
