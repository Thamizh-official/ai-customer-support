@echo off
title AI Customer Support [Port 5003]
color 0B
cd /d "%~dp0"
set "PORT=5003"
set "PATH=%~dp0..\PortableTools\python;E:\PortableTools\python;D:\PortableTools\python;F:\PortableTools\python;%~dp0..\resume_screening_system\backend\portable_python;%PATH%"
start "" cmd /c "ping 127.0.0.1 -n 4 >nul && start "" http://127.0.0.1:5003"
python.exe app.py
pause