@echo off
setlocal
cd /d "%~dp0"
java --add-modules jdk.httpserver src\main\java\com\aletheia\AletheiaServer.java
if errorlevel 1 (
  echo.
  echo Aletheia needs Java 17 or newer. Install a JDK and try again.
  pause
)
