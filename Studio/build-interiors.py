"""Regenerate the studio-only assets with the installed KR Blender Studio MCP."""
import os,sys,subprocess,json,shutil,uuid
from pathlib import Path
out=Path(__file__).parent/'web/studios'
out.mkdir(exist_ok=True)
root=out.parents[2]/'KR-Studios'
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
for country in (sys.argv[1:] or presets):
 target=out/(country+'-craft.glb')
 if target.exists() and not sys.argv[1:]:continue
 project='KrythCraft_'+country+'_'+uuid.uuid4().hex[:8]
 call('new_scene')
 call('create_country_studio',country=country,genre='neutral',scale=1)
 call('finish_country',country=country)
 check=call('inspect_studio')
 assert check['active']['country']==country and len(check['objects'])>5
 path=Path(call('export_asset',format='glb')['export'])
 shutil.copyfile(path,target)
 print(country,len(check['objects']),target.stat().st_size,project,flush=True)
process.stdin.close()
process.wait()
