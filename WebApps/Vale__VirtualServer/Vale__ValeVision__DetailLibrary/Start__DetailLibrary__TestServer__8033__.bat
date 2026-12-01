@echo off
REM =============================================================================
REM VALEVISION DETAIL LIBRARY - TESTING SERVER STARTER (PORT 8033)
REM =============================================================================
REM
REM FILE       : Start__DetailLibrary__TestServer__8033__.bat
REM AUTHOR     : Adam Noble - Noble Architecture
REM PURPOSE    : Start the ValeVision Detail Library testing server on sandbox
REM              data with fake users and open http://localhost:8033/detail-library/
REM CREATED    : 01-Dec-2026
REM
REM =============================================================================

setlocal
cd /d "%~dp0"
title ValeVision Detail Library - Testing Server
python DetailLibrary__TestServer__LocalServer__.py %*
set "Na__LauncherExitCode=%ERRORLEVEL%"
if "%Na__LauncherExitCode%"=="0" (
    timeout /t 3 >nul
) else (
    echo.
    echo [WARNING] The Detail Library testing server stopped with code %Na__LauncherExitCode%.
    pause
)
endlocal & exit /b %Na__LauncherExitCode%
