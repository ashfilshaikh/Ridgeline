"""Workspace utilities adapted from qwen_team.py."""
import re, os, shutil, subprocess, tempfile, json, sys
from pathlib import Path
SKIP = {"node_modules","venv","dist","build","target","__pycache__","vendor","coverage"}
EXT = set(".py .js .jsx .ts .tsx .css .html .md .json .toml .sql .go .rs .java .cpp .c .h .txt .vue .svelte".split())


# A fixed schema keeps source text out of the filename field.
SCHEMA = {
    "type":"object", "additionalProperties":False, "required":["files"],
    "properties":{"files":{"type":"array","minItems":1,"maxItems":6,
        "items":{"type":"object","additionalProperties":False,
                 "required":["path","content"],"properties":{
                     "path":{"type":"string","pattern":"^[A-Za-z0-9_@ /.-]+$"},
                     "content":{"type":"string"}}}}}
}
FORMAT = (' Return ONLY {"files":[{"path":"app.py","content":"complete file text"}]}. '
          'Use real relative filenames. Put all source in content. Escape JSON quotes and '
          'newlines. No markdown fences, absolute paths, placeholders or explanation.')


def unique(pairs):
    result = {}
    for key,value in pairs:
        if key in result:
            raise ValueError("Repeated JSON key. Use distinct fields.")
        result[key] = value
    return result


def parse_files(text):
    if not isinstance(text,str) or not text.strip():
        raise ValueError("Empty response. Return the files array.")
    text = text.strip()
    if text.startswith("```json\n") and text.endswith("```"):
        text = text[8:-3].strip()
    try:
        obj = json.loads(text,object_pairs_hook=unique)
    except (json.JSONDecodeError,RecursionError):
        raise ValueError("Invalid JSON. Escape embedded quotes and newlines.") from None
    if not isinstance(obj,dict) or set(obj)!={"files"}:
        raise ValueError("Expected only the files field.")
    rows = obj["files"]
    if not isinstance(rows,list) or not 1<=len(rows)<=6:
        raise ValueError("Use a files array of 1 to 6 path/content objects.")
    changes = {}
    for row in rows:
        if not isinstance(row,dict) or set(row)!={"path","content"}:
            raise ValueError("Each file needs exactly path and content.")
        name,code = row["path"],row["content"]
        if not allowed(name):
            raise ValueError("Invalid path. Put only a relative filename in path, code in content.")
        if name in changes:
            raise ValueError("Duplicate path. Combine edits to each file.")
        if not isinstance(code,str) or not code.strip() or "\0" in code:
            raise ValueError("Content must be nonempty text.")
        if code.strip().startswith("```") and code.strip().endswith("```") and not name.endswith(".md"):
            raise ValueError("Remove Markdown fences from source code.")
        try:
            code.encode()
        except UnicodeEncodeError:
            raise ValueError("Invalid Unicode in source.") from None
        changes[name] = code
    return changes


def allowed(name):
    if not isinstance(name,str) or len(name)>180 or not re.fullmatch(r"[A-Za-z0-9_./@ -]+",name):
        return False
    for part in name.split("/"):
        base = part.lower().split(".")[0].strip()
        if (not base or part.endswith((" ",".")) or base in SKIP or base in ("desktop","autorun") and part.lower().endswith((".ini",".inf")) or
            re.fullmatch(r"con|prn|aux|nul|com[0-9]|lpt[0-9]",base) or
            re.search("secret|credential|password|private_key",part,re.I)):
            return False
    return Path(name).suffix.lower() in EXT


def linked(p):
    return p.is_symlink() or bool(getattr(p.lstat(),"st_file_attributes",0) & 1024)


def scan(root):
    files = {}
    size = 0
    def on_error(exc):
        raise exc
    for folder, dirs, names in os.walk(root,onerror=on_error):
        d = Path(folder)
        dirs[:] = [n for n in dirs if not n.startswith(".") and n.lower() not in SKIP
                   and not linked(d/n)]
        for n in names:
            p = d/n
            key = p.relative_to(root).as_posix()
            if not allowed(key) or linked(p) or p.stat().st_nlink>1 or p.resolve()==Path(__file__).resolve() or not p.is_file() or p.stat().st_size>200000:
                continue
            try:
                raw = p.read_bytes()
                raw.decode("utf8")
            except UnicodeError:
                continue
            if b"\0" in raw:
                continue
            size += len(raw)
            if size>12000000 or len(files)>=2000:
                raise ValueError("Select a smaller project subfolder.")
            files[key] = raw
    return files


def select(files, task, budget, focus, max_files=6):
    words = set(re.findall(r"\w{3,}", task.lower()))
    def score(k):
        return sum(4*(w in k.lower()) + (w in files[k][:3000].decode(errors="ignore").lower())
                   for w in words)
    keys = sorted(files,key=score,reverse=True)
    result = {}
    for k in list(focus)+keys:
        if k in result:
            continue
        if k not in files or len(files[k])>budget:
            if k in focus:
                raise ValueError("File missing or too large for prompt: "+k)
            continue
        result[k] = files[k].decode()
        budget -= len(files[k])
        if len(result)>=max_files:
            break
    return result, keys[:30]


def validate(root, changes, visible):
    if not 1<=len(changes)<=6:
        raise ValueError("Expected 1 to 6 file changes.")
    names = {k.casefold() for k in changes}
    if len(names)!=len(changes):
        raise ValueError("Duplicate paths ignoring case.")
    for k,v in changes.items():
        if not allowed(k) or not isinstance(v,str) or not v.strip() or "\0" in v or len(v.encode())>200000:
            raise ValueError("Invalid filename or content.")
        path = root/k
        for parent in Path(k).parents:
            if parent.as_posix().casefold() in names:
                raise ValueError("A file cannot also be a folder.")
        p = root
        for part in k.split("/"):
            p = p/part
            if os.path.lexists(p):
                if linked(p) or (p!=path and not p.is_dir()):
                    raise ValueError("Linked or invalid destination.")
        if not path.resolve().is_relative_to(root) or path.resolve()==Path(__file__).resolve():
            raise ValueError("Protected destination.")
        if k in visible:
            if not path.is_file() or path.stat().st_nlink>1 or path.read_bytes()!=visible[k].encode():
                raise RuntimeError(f"{k} changed on disk. Restart this task to reload it.")
        elif os.path.lexists(path):
            raise ValueError("Cannot overwrite an unseen file. Use --focus "+k)


def put(path,raw,new):
    path.parent.mkdir(parents=True,exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent,delete=False) as f:
        temp = Path(f.name)
        try:
            f.write(raw)
            f.flush()
            os.fsync(f.fileno())
        except BaseException:
            f.close()
            temp.unlink(missing_ok=True)
            raise
    try:
        if new:
            if os.name=="nt":
                os.rename(temp,path)
            else:
                os.link(temp,path)
        else:
            shutil.copymode(path,temp)
            os.replace(temp,path)
    finally:
        temp.unlink(missing_ok=True)


def commit(root,changes,visible):
    validate(root,changes,visible)
    backup = None
    if any(k in visible for k in changes):
        backup = Path(tempfile.mkdtemp(prefix="duo-backup-",dir=root.parent.parent/"backups"))
        print("Backup folder:",backup,flush=True)
    for k in changes:
        if k in visible:
            put(backup/k,visible[k].encode(),True)
    if backup:
        put(backup/".created","\n".join(k for k in changes if k not in visible).encode(),True)
    written = []
    try:
        for k,v in changes.items():
            validate(root,{k:v},visible)
            put(root/k,v.encode(),k not in visible)
            written.append(k)
    except BaseException as exc:
        failed = []
        for k in reversed(written):
            path = root/k
            try:
                validate(root,{k:changes[k]},changes)
                if k in visible:
                    put(path,visible[k].encode(),False)
                else:
                    path.unlink()
            except (RuntimeError,OSError,ValueError):
                failed.append(k)
        status = f"Manual recovery needed for {failed}" if failed else "Prior writes rolled back"
        raise RuntimeError(f"Save interrupted ({exc}). {status}. Backup: {backup}") from exc
    print("Applied:",list(changes))


def test(a, files, changes):
    for key,code in changes.items():
        if key.lower().endswith(".py"):
            try:
                compile(code,key,"exec")
            except (SyntaxError,RecursionError) as e:
                return False, str(e)
    for key,code in changes.items():
        if key.lower().endswith((".js",".mjs")) and shutil.which("node"):
            proc=subprocess.run(["node","--input-type=module","--check","-"],input=code.encode(),capture_output=True,timeout=15)
            if proc.returncode:return False,key+": "+proc.stderr.decode(errors="replace")[:800]
    if not a.test:
        return True, "Source checks passed (Python and, with Node, JavaScript syntax). No execution tests run."
    with tempfile.TemporaryDirectory() as folder:
        if a.test=="docker" and os.name!="nt":
            os.chmod(folder,0o755)
        for k,b in {**files,**{k:v.encode() for k,v in changes.items()}}.items():
            p = Path(folder)/k
            p.parent.mkdir(parents=True,exist_ok=True)
            p.write_bytes(b)
            if a.test=="docker" and os.name!="nt":
                os.chmod(p,0o644)
        cmd = ["python","-B","-m","unittest","discover","-v"]
        if a.test=="docker":
            cmd = ["docker","run","--pull=never","--rm","--network=none","--read-only","--cap-drop=ALL",
                   "--security-opt=no-new-privileges","--memory=512m","--cpus=1",
                   "--pids-limit=64","--user=65534:65534","--tmpfs","/tmp:rw,size=32m",
                   "--mount",f"type=bind,source={folder},target=/work,readonly",
                   "-w","/work","python:3.12-slim","timeout","60"]+cmd
        else:
            cmd[0] = sys.executable
        print("Test command:",subprocess.list2cmdline(cmd))
        if a.test!="docker":
            raise ValueError("Docker required")
        with tempfile.TemporaryFile() as output:
            try:
                run = subprocess.run(cmd,cwd=folder,stdin=subprocess.DEVNULL,
                                     stdout=output,stderr=subprocess.STDOUT,timeout=120)
            except subprocess.TimeoutExpired:
                return False,"Test timeout after 120 seconds."
            output.seek(max(0,output.tell()-4000))
            log = output.read(4000).decode(errors="replace")
        if a.test=="docker" and run.returncode in (125,126,127):
            raise RuntimeError("Docker failed to start tests. Check Docker Desktop and python:3.12-slim. "+safe(log[-450:]))
        if run.returncode:
            return False, f"Test exit code {run.returncode}\n"+log[-1800:]
        if not re.search(r"(?m)^Ran [1-9]\d* tests? in ",log):
            return False,"No unittest cases confirmed. Add a root-level test_*.py with test methods.\n"+log[-900:]
        return True,log[-1800:]



