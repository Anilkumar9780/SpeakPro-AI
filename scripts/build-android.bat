@echo off
setlocal
cd /d "%~dp0..\apps\mobile"

echo ====================================================
echo   FlexSpeak AI - Android Build Script
echo ====================================================

where java >nul 2>nul
if %errorlevel% neq 0 (
    echo [INFO] JDK 17 not found in PATH. For local Gradle APK builds, install JDK 17 + Android Studio SDK.
    echo [INFO] You can also build via EAS Cloud: npx eas build --platform android --profile preview-apk
)

echo [STEP] Installing mobile dependencies...
call npm.cmd install

echo [STEP] Running TypeScript check...
call npm.cmd run typecheck

if "%1"=="aab" (
    echo [STEP] Starting Android AAB production build...
    call npx eas build --platform android --profile production
) else (
    echo [STEP] Starting Android APK build...
    call npx eas build --platform android --profile preview-apk --local
)
