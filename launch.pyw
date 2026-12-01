import os
import sys
import time
import socket
import webbrowser
import subprocess

PROJECT_DIR = os.path.dirname(os.path.abspath(__file__))
PYTHON_EXE = sys.executable

def is_port_open(port=5003):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.5)
        return s.connect_ex(('127.0.0.1', port)) == 0

def main():
    if not is_port_open(5003):
        # Launch app.py as completely detached independent background process
        CREATE_NO_WINDOW = 0x08000000
        DETACHED_PROCESS = 0x00000008
        creation_flags = CREATE_NO_WINDOW | DETACHED_PROCESS

        subprocess.Popen(
            [PYTHON_EXE, "app.py"],
            cwd=PROJECT_DIR,
            creationflags=creation_flags,
            close_fds=True
        )

        # Wait until server binds to port 5003 (max 10 seconds)
        for _ in range(20):
            time.sleep(0.5)
            if is_port_open(5003):
                break

    # Open UI in browser
    webbrowser.open("http://127.0.0.1:5003")

if __name__ == "__main__":
    main()
