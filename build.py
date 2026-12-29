"""Build the Windows x64 desktop folder from project sources and local dependencies."""
import sys,shutil,subprocess,struct,json,base64,zipfile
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
for file in ['main.cjs','bridge.cjs','character-save.cjs','medallion-save.cjs','film-save.cjs','project-ipc.cjs','project-store.cjs','voice.py','package.json']:shutil.copy2(src/file,app/file)
for f in (root/'characters/Articulated').glob('*.glb'):
 out=dest/'resources/characters/Articulated'/f.name
 out.parent.mkdir(parents=True,exist_ok=True)
 shutil.copy2(f,out)
assert len(list(out.parent.glob('*.glb')))==14
runtime=app/'runtime'
shutil.copytree(root/'vendor/runtime',runtime)
shutil.copytree(root/'vendor/python311',runtime/'Lib/site-packages',ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
pcm=base64.b64encode(bytes(32000)).decode('ascii')
messages=[dict(id=1,reset=True),dict(id=1,pcm=pcm),dict(id=1,end=True)]
result=subprocess.run([runtime/'python.exe','-I','-B','-u','voice.py'],input=''.join(json.dumps(msg)+chr(10) for msg in messages),text=True,cwd=app,capture_output=True,timeout=90)
events=[json.loads(line) for line in result.stdout.splitlines()]
if result.returncode or not any(e.get('ready') for e in events) or not any('speech' in e and 'laugh' in e for e in events) or not any(e.get('final') for e in events):
 raise SystemExit(result.stderr+result.stdout)
print('Embedded speech engine ready.',flush=True)
sets=app/'web/studios'
countries='germany japan egypt brazil india norway mexico morocco'.split()
for country in countries:
 for suffix in ['-craft.glb','.webp']+['-'+g+'.glb' for g in ('science_fiction','fantasy','neutral','historical','contemporary')]:
  if not (sets/(country+suffix)).is_file():raise SystemExit('Missing studio: '+country+suffix)
for n in ['crypt','ofrenda']:
 assert (sets/(n+'.png')).is_file()
for n in ['Veyra.glb','Phoenix.glb','Varek.glb','hand_landmarker.task','pose_landmarker_lite.task','face_landmarker.task','hand-ik.js','memorial-stages.js']:
 assert (app/'web'/n).is_file(),n
for n in ['Kim_Vocal_2.onnx','vocal-dml/onnxruntime','vocal-runtime/onnxruntime']:
 assert (app/'models'/n).exists(),n
shutil.copy2(src/'WAV-Hinweise.txt',dest)
for name in ['archive','crypt','ofrenda']+countries:
 if not (sets/('thumb-'+name+'.webp')).is_file():raise SystemExit('Missing thumbnail: '+name)
shutil.copy2(src/'Studio-Hinweise.txt',dest)
shutil.copy2(root/'LIESMICH.txt',dest)
shutil.copy2(root/'LICENSE',dest/'KRYTH-LICENSE.txt')
for name in ['creator/editor.js','creator/editor.css','creator/model.js','creator/head.js','creator/body.js','creator/hair.js','creator/accessories.js','creator/wind.js','studios/saloon.glb','studios/walkueren.glb','Western.glb'.lower(),'Seraph_Onyx.glb']:
 assert (app/'web'/name).is_file(),name
archive=dest.parent/'KRYTH-Windows-x64-Standalone.zip'
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=2) as z:
 for f in sorted(dest.rglob('*')):
  if f.is_file() and f.suffix!='.pyc' and 'profile' not in f.relative_to(dest).parts:
   z.write(f,f.relative_to(dest.parent))
print('Build OK:',archive)
