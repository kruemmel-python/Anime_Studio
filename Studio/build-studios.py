"""Regenerate the studio-only assets with the installed KR Blender Studio MCP."""
import os,sys,subprocess,json,shutil,uuid
from pathlib import Path
out=Path(__file__).parent/'web/studios'
out.mkdir(exist_ok=True)
root=Path(os.environ.get('KR_BLENDER_STUDIO','H:/KR-Blender-Studio'))
process=subprocess.Popen([sys.executable,'-B',str(root/'mcp_server.py')],stdin=-1,stdout=-1)
def rpc(method,**params):
 process.stdin.write((json.dumps(dict(jsonrpc="2.0",id=1,method=method,params=params))+'\n').encode());process.stdin.flush()
 r=json.loads(process.stdout.readline())
 if 'error' in r:raise RuntimeError(r['error'])
 return r['result']
print(rpc('initialize',protocolVersion='2025-06-18'),flush=True)
process.stdin.write(b'{"jsonrpc":"2.0","method":"notifications/initialized"}\n')
def call(n,**opts):
 r=rpc('tools/call',name=n,arguments=dict(project=project,**opts))
 if r.get('isError'):raise RuntimeError(r['content'][0]['text'])
 return json.loads(r['content'][0]['text'])['result']
project='PodcastSets_'+uuid.uuid4().hex[:12]
call('new_scene')
presets=call('list_studio_presets')
print(presets,flush=True)
for genre in ['science_fiction','fantasy','neutral','historical','contemporary']:
 for country in presets:
  target=out/(country+'-'+genre+'.glb')
  if target.exists():continue
  project='PodcastSet_'+uuid.uuid4().hex[:12]
  call('new_scene')
  # The presenter lives in the runtime scene. Empty KR scenes have the same 2 m reference height.
  model=call('create_country_studio',country=country,genre=genre,scale=1)
  check=call('inspect_studio')
  assert check['active']['country']==country and check['active']['genre']==genre
  assert set(check['objects'])==set(model['objects']) and model['scale']==2
  path=Path(call('export_asset',format='glb')['export'])
  assert path.read_bytes()[:4]==b'glTF'
  shutil.copyfile(path,target)
  print(target.name,len(check['objects']),flush=True)
process.stdin.close()
process.wait()
