: ; # This is a polyglot script - it runs as both batch and bash
: ; exec bash "$0" "$@"
: ; exit
@echo off

REM Vibe Inspector polyglot hook runner
REM Windows: finds Git Bash and runs the hook
REM Unix: the exec bash above already handled it

set "HOOK_NAME=%~1"
if "%HOOK_NAME%"=="" (
    echo Usage: run-hook.cmd ^<hook-name^>
    exit /b 1
)

set "SCRIPT_DIR=%~dp0"
set "HOOK_SCRIPT=%SCRIPT_DIR%%HOOK_NAME%"

REM Try Git Bash
where git >nul 2>&1
if %ERRORLEVEL%==0 (
    for /f "delims=" %%i in ('where git') do set "GIT_PATH=%%i"
    for %%i in ("%GIT_PATH%") do set "GIT_DIR=%%~dpi"
    set "BASH_PATH=%GIT_DIR%..\bin\bash.exe"
    if exist "%BASH_PATH%" (
        "%BASH_PATH%" "%HOOK_SCRIPT%"
        exit /b %ERRORLEVEL%
    )
)

REM Try WSL bash
where bash >nul 2>&1
if %ERRORLEVEL%==0 (
    bash "%HOOK_SCRIPT%"
    exit /b %ERRORLEVEL%
)

echo [Inspector] Cannot find bash. Install Git for Windows or WSL.
exit /b 1
