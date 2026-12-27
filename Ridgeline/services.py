"""Optional integrations. No unrestricted host shell."""
import re,os,shutil,subprocess,sys,ctypes,urllib.request,html.parser,time,tempfile
from pathlib import Path

def hardware():
    info={}
    if sys.platform=="win32":
        class Memory(ctypes.Structure):
            _fields_=[("length",ctypes.c_uint32),("load",ctypes.c_uint32)]+[(k,ctypes.c_uint64) for k in "total free page freepage virt freevirt extended".split()]
        m=Memory();m.length=ctypes.sizeof(m)
        if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m)):info.update(ram=m.total,free=m.free)
    elif Path('/proc/meminfo').is_file():
        mem=Path('/proc/meminfo').read_text()
        for key,label in [('ram','MemTotal'),('free','MemAvailable')]:
            n=re.search(label+r':\s+(\d+)',mem)
            if n:info[key]=int(n[1])*1024
    if shutil.which('nvidia-smi'):
        try:
            r=subprocess.run(['nvidia-smi','--query-gpu=name,memory.total,memory.free','--format=csv,noheader,nounits'],capture_output=True,text=True,timeout=4)
            name,total,free=r.stdout.splitlines()[0].split(',')
            info.update(gpu=name,vram=int(total)*2**20,available=int(free)*2**20)
        except (OSError,IndexError,ValueError,subprocess.SubprocessError):pass
    return info

class Catalog(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.names=set()
    def handle_starttag(self,tag,attrs):
        href=dict(attrs).get('href','') or ''
        if tag=='a' and re.fullmatch(r'(?:https://ollama.com)?/library/[a-zA-Z0-9_.-]+',href) and 'cloud' not in href:
            self.names.add(href.split('/')[-1]+':latest')

def catalog():
    req=urllib.request.Request('https://ollama.com/library',headers={'User-Agent':'Ridgeline catalog reader/1.0'})
    with urllib.request.urlopen(req,timeout=12) as r:
        parser=Catalog()
        parser.feed(r.read(6000000).decode(errors="ignore"))
    if not parser.names:raise ValueError('Catalog format unavailable. Use Add by tag.')
    return sorted(parser.names)

def git(p,action):
    if not (p/'.git').is_dir():raise ValueError('This folder has no Git repository.')
    env={k:v for k,v in os.environ.items() if not k.startswith("GIT_")}
    # Keep hooks and external diff drivers out of these status-only reads.
    cmd={'status':['status','--short'],'log':['log','--oneline','-15'],'diff':['diff','--no-ext-diff','--no-textconv','--stat']}
    out=subprocess.run(['git','-c','core.fsmonitor=false','-c','core.hooksPath=/dev/null',*cmd[action]],cwd=p,env=env,timeout=12,capture_output=True)
    return (out.stdout+out.stderr).decode(errors='replace')[:12000] or "No output."

def sandbox(files,command):
    if not shutil.which('docker'):raise ValueError('Install and start Docker Desktop first.')
    if not command.strip() or len(command)>1000:raise ValueError('Enter a command up to 1000 characters.')
    with tempfile.TemporaryDirectory() as tmp,tempfile.TemporaryFile() as output:
        for k,v in files.items():
            f=Path(tmp)/k
            f.parent.mkdir(parents=True,exist_ok=True);f.write_bytes(v)
        os.chmod(tmp,0o755)
        cmd=['docker','run','--pull=never','--rm','--network=none','--read-only','--cap-drop=ALL',
             '--security-opt=no-new-privileges','--memory=512m','--cpus=1','--pids-limit=64',
             '--user=65534:65534','--tmpfs','/tmp:rw,size=64m','--mount',f'type=bind,source={tmp},target=/work,readonly',
             '-w','/work','python:3.12-slim','timeout','60','sh','-c',command]
        r=subprocess.run(cmd,stdout=output,stderr=subprocess.STDOUT,stdin=subprocess.DEVNULL,timeout=85)
        output.seek(max(0,output.tell()-12000))
        return f"Exit {r.returncode}\n"+output.read(12000).decode(errors="replace")
