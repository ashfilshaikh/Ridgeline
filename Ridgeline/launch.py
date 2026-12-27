"""Start one local Ollama service if needed and open Ridgeline on Windows."""
import os
from pathlib import Path
import shutil
import socket
import subprocess
import sys
import time

def listening():
    try:
        with socket.create_connection(("127.0.0.1",11434),timeout=0.5):
            return True
    except OSError:
        return False

def main():
    if sys.version_info<(3,10):
        sys.exit("Use Python 3.10 or newer.")
    if not listening():
        path=shutil.which('ollama')
        if not path:
            candidate=Path(os.getenv("LOCALAPPDATA","."))/"Programs"/"Ollama"/"ollama.exe"
            if candidate.is_file():path=str(candidate)
        if path:
            print("Starting local Ollama...",flush=True)
            env=dict(os.environ,OLLAMA_HOST="127.0.0.1:11434")
            for k,v in {"OLLAMA_NUM_PARALLEL":"1","OLLAMA_MAX_LOADED_MODELS":"2","OLLAMA_KEEP_ALIVE":"24h","OLLAMA_FLASH_ATTENTION":"1","OLLAMA_KV_CACHE_TYPE":"q8_0"}.items():
                env.setdefault(k,v)
            try:
                proc=subprocess.Popen([path,"serve"],env=env)
                for _ in range(40):
                    if listening() or proc.poll() is not None:break
                    time.sleep(.25)
            except OSError as e:print(e)
        if not listening():print("Ollama unavailable. Opening in offline workspace mode.")
    import runpy
    runpy.run_path(str(Path(__file__).with_name("server.py")),run_name="__main__")

if __name__=="__main__":main()
