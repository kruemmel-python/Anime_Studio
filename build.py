"""Build the Windows x64 desktop folder from project sources and local dependencies."""
import sys,shutil,subprocess,struct,json,venv,compileall
from pathlib import Path
if sys.version_info[:2]!=(3,11) or struct.calcsize('P')!=8 or sys.platform!='win32':
 raise SystemExit('Python 3.11 x64 for Windows required')
root=Path(__file__).resolve().parent
src=root/'Studio'
dest=root/'dist'/'KRYTH'
if dest.exists():raise SystemExit('dist/KRYTH exists. Rename it before rebuilding to preserve user data.')
app=dest/'resources/app'
mods=src/'node_modules'
shutil.copytree(mods/'electron/dist',dest,ignore=shutil.ignore_patterns('default_app.asar'))
(dest/'electron.exe').rename(dest/'KRYTH.exe')
for name in ['@fontsource','@mediapipe','three','lucide','webm-muxer']:
 shutil.copytree(mods/name,app/'node_modules'/name)
for folder in ['web','models']:shutil.copytree(src/folder,app/folder)
for file in ['main.cjs','bridge.cjs','voice.py','package.json']:shutil.copy2(src/file,app/file)
for f in (root/'characters/Articulated').glob('*.glb'):
 out=dest/'resources/characters/Articulated'/f.name
 out.parent.mkdir(parents=True,exist_ok=True)
 shutil.copy2(f,out)
assert len(list(out.parent.glob('*.glb')))==14
venv.EnvBuilder(with_pip=False).create(str(app/'env'))
shutil.copytree(root/'vendor/python311',app/'env/Lib/site-packages',dirs_exist_ok=True)
if not compileall.compile_file(str(app/'voice.py'),quiet=1):raise SystemExit('Python compile failed')
result=subprocess.run([app/'env/Scripts/python.exe','-I','voice.py'],input='{"id":1,"reset":true}\n{"id":1,"end":true}\n',text=True,cwd=app,capture_output=True,timeout=90,check=False)
if result.returncode or not any(json.loads(line).get('ready') for line in result.stdout.splitlines()):
 raise SystemExit(result.stderr or result.stdout)
print('Speech engine ready. Build OK:',dest/'KRYTH.exe')
