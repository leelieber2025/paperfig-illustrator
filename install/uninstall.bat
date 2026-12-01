@echo off
REM Thin wrapper - canonical uninstaller is ..\uninstall.bat
cd /d "%~dp0.."
call "%~dp0..\uninstall.bat" %*
exit /b %ERRORLEVEL%
