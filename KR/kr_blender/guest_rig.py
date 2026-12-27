"""Fixed head-only rig for the fourteen local studio guests."""
from pathlib import Path
import bpy,bmesh,json,numpy as np
from .engine import import_asset,inspect_asset,normalize_asset,quality_audit,active
ROOT=Path(__file__).resolve().parents[2]
DATA=json.loads(Path(__file__).with_name('guest-landmarks.json').read_text(encoding='utf8'))
def smooth(x,a,b):
 t=np.clip((x-a)/(b-a),0,1)
 return t*t*(3-2*t)
def build(i):
 name,file,top,neck,depth,front,ax,ay,bx,by,ex,ey,mx,my,mw=DATA[i]
 source=ROOT/'characters'/(file+'.glb')
 assert source.resolve().parent==ROOT/'characters'
 dest=ROOT/'characters'/'Articulated';dest.mkdir(exist_ok=True)
 bpy.ops.wm.read_factory_settings(use_empty=True)
 info=import_asset({'path':str(source)})
 obj=info['objects'][0]['name']
 before=inspect_asset({'object':obj})
 normalize_asset({'object':obj,'center':False})
 o=bpy.data.objects[obj];o.name='GuestSurface'
 mesh=o.data
 if before['quality']['degenerate_faces'] or before['quality']['nonmanifold_edges_excluding_boundary']:
  bm=bmesh.new();bm.from_mesh(mesh)
  bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_area()<1e-10],context='FACES')
  bmesh.ops.split_edges(bm,edges=[e for e in bm.edges if len(e.link_faces)>2])
  bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
  bm.to_mesh(mesh);bm.free();mesh.update()
 from .oral import aperture,anatomy
 cfg=json.loads((ROOT/'Studio/web/oral.json').read_text())[file]
 edges=aperture(mesh,cfg,i)
 n=len(mesh.vertices);p=np.empty(n*3,np.float32);mesh.vertices.foreach_get('co',p)
 x,z,y=(p.reshape(-1,3)*250).T
 z=-z;y=300-y;x=x+150
 span=neck-top
 blend=smooth(z,front*.65,max(front+10,front*1.35))
 start=(neck-span*.3)*(1-blend)+min(neck-7,my+mw*.5)*blend
 h=1-smooth(y,start,neck)
 if file.endswith('3541'):h[(y>224)&(abs(x-150)<53)]=0
 if file.endswith('3034'):h=(1-smooth(np.hypot(x-150,(y-155)*1.5),48,91))*smooth(z,12,36)
 if file.endswith('3417'):h*=1-smooth(abs(x-130),19,30)
 if file.endswith('3706'):h*=1-smooth(x,191,199)
 if file.endswith('3403'):h[(y>125)&(z>65)]=0
 if file.endswith('4056'):h[(x>212)&(y>210)]=0
 face=smooth(z,front-6,front+6)
 def surface(a,b,r):
  zz=z[((x-a)**2+(y-b)**2)<r*r]
  return float(np.percentile(zz,98)) if len(zz) else front+8
 rig=bpy.data.armatures.new('FaceRig');arm=bpy.data.objects.new('FaceRig',rig)
 bpy.context.scene.collection.objects.link(arm);arm.show_in_front=True;rig.display_type='STICK'
 active(arm);bpy.ops.object.mode_set(mode='EDIT')
 bones=[];values=[]
 def bone(label,parent,a,b,d,length,w):
  j=rig.edit_bones.new(label);j.head=((a-150)/250,-d/250,(300-b)/250)
  j.tail=j.head.copy();j.tail.z+=length/250
  if parent:j.parent=rig.edit_bones[parent]
  bones.append(label);values.append(w)
 bone('Fixed',None,150,300,0,20,1-h)
 bone('Head','Fixed',(ax+bx)/2,(ay+by+my)/3,depth+front*.65,span*.36,h)
 def region(a,b,rx,ry):
  return (1-smooth(np.hypot((x-a)/rx,(y-b)/ry),.72,1.44))*face
 cfg=json.loads((ROOT/'Studio/web/oral.json').read_text())[file]
 ax,ay,bx,by,ex,ey=cfg['eyes']
 mx,my,mw=cfg['mouth']
 mid,outer,slope=cfg['curve']
 eyeMask=np.zeros_like(x)
 for side,a,b in [('R',ax,ay),('L',bx,by)]:
  d=surface(a,b,ex*.65)
  ux=(x-a)/ex;uy=(y-b)/ey
  dist=np.hypot(ux,uy)
  eye=(1-smooth(dist,1.02,1.49))*face
  if i==2:
   eye*=smooth(abs(x-mx),mw*.92,mw*1.52)+(1-smooth(abs(x-mx),mw*.92,mw*1.52))*(1-smooth(y,my-19,my-10))
  if i==12:
   du=np.clip((x-mx)/mw,-1,1)
   eye*=1-smooth(y,my+4*mid*du**2+(outer-4*mid)*du**4+slope*du-8,my+4*mid*du**2+(outer-4*mid)*du**4+slope*du-3)
  if i==13:eye*=smooth(y,83+(x-145)*.278,87+(x-145)*.278)
  if i==10:eye=region(a,b,ex*1.2,ey*1.22)
  if i==3:eye*=1-smooth(uy,.67,1.26)
  if i==7:
   eye*=1-smooth(uy,1.04,1.42)
   eye*=smooth(abs(x-mx),7,13)
  if i==11:eye=(1-smooth(dist,1.19,1.65))*face
  eyeMask=np.maximum(eyeMask,eye)
  upper=1-smooth(uy,-.22,.22)
  bone('Eye_'+side,'Head',a,b,d-ex*.46,ex*.5,eye*.025)
  bone('LidUpper_'+side,'Eye_'+side,a,b,d,ey*.72,eye*upper*.975)
  bone('LidLower_'+side,'Eye_'+side,a,b,d,ey*.44,eye*(1-upper)*.975)
  bone('Brow_'+side,'Head',a,b-ey*1.4,d-3,ey*.65,region(a,b-ey*1.45,ex*1.12,ey*.55)*.76*(1-eye))
  cheek=region(a,b+ey*1.54,ex*1.25,ey*.84)*.66*(1-eye)
  if i==2:cheek*=smooth(abs(x-mx),mw*.88,mw*1.74)
  bone('Cheek_'+side,'Head',a,b+ey*1.38,d-3,ey*.58,cheek)
 d=cfg['surface']
 dx=(x-mx)/mw;u=np.minimum(abs(dx),1)
 seam=my+mid*4*u*u+(outer-4*mid)*u**4+slope*np.clip(dx,-1,1)
 delta=y-seam
 split=cfg['split']
 zone=smooth(z,d-cfg['drop']-mw*.91,d-cfg['drop']-mw*.3)*(1-smooth(abs(dx),.91,1.59))
 if i==13:zone*=1-smooth(z,55,64)
 local=zone*(1-smooth(abs(delta),split,split+mw*.55))
 # Compress painted smiles into a relaxed resting line. Keep the nose and eyes stationary.
 if i==2:local*=1-smooth(abs(delta),split+1,split+mw*.5)
 trim=np.minimum(abs(delta),split*np.sqrt(np.maximum(0,1-u*u)))*(1-cfg['rest'])*np.sign(delta)*local
 pos=p.reshape(-1,3).copy();pos[:,2]+=trim/250
 mesh.vertices.foreach_set('co',pos.ravel());mesh.update()
 lower=smooth(delta,-split*.56,split*.56)
 near=local*(1-smooth(abs(dx),.56,1.08))
 corners=smooth(abs(dx),.52,.98)*local
 jawzone=zone*(1-eyeMask)*(1-smooth(y,neck-6,neck))
 if i==12:jawzone*=1-smooth(y,208,215)
 jaw=jawzone*lower*(1-near)*(1-.66*corners)
 h=np.maximum(h,local)
 for k in range(2,len(values)):values[k]*=1-local*(1-eyeMask)
 near*=1-eyeMask
 corners*=1-eyeMask
 bone('Jaw','Head',mx,my-mw*.23,d-cfg['setback'],mw,jaw)
 bone('LipUpper','Head',mx,my,d,mw*.33,near*(1-lower))
 bone('LipLower','Jaw',mx,my,d,mw*.32,near*lower)
 for side,sign in [('R',-1),('L',1)]:
  bone('Corner_'+side,'Head',mx+sign*mw*.86,my,d,mw*.34,corners*(dx*sign>0))
 bone('Nose','Head',mx,my-.88*mw,d,mw*.32,region(mx,my-.88*mw,.51*mw,.41*mw)*.47*(1-local)*(1-eyeMask))
 for label,parent,dep in [('UpperTeeth','Head',.26),('LowerTeeth','Jaw',.28),('TongueRoot','Jaw',.56),('TongueTip','TongueRoot',.32)]:
  bone(label,parent,mx,my,d-mw*dep,mw*.14,np.zeros_like(x))
 # The raised wrist lies in front of the jaw. Pin it after all facial masks.
 if i==13:h[(x>175)&(y>=146)&(z>0)]=0
 values[0]=1-h
 bpy.ops.object.mode_set(mode='OBJECT')
 weights=np.array(values,dtype=np.float32)
 total=weights[2:].sum(axis=0)
 weights[2:]*=h/np.maximum(total,1)
 weights[1]=h*np.maximum(0,1-total)
 # Keep the fixed influence exact, then select the dominant facial controls.
 idx=np.argpartition(weights[1:],-3,axis=0)[-3:]+1
 chosen=np.take_along_axis(weights,idx,axis=0)
 chosen*=h/np.maximum(chosen.sum(axis=0),1e-9)
 weights[1:]=0;np.put_along_axis(weights,idx,chosen,axis=0)
 assert np.max(abs(weights.sum(axis=0)-1))<.0001
 counts={}
 for k,w in zip(bones,weights):
  group=o.vertex_groups.new(name=k)
  bins=np.rint(w*512).astype(np.int32)
  indices=np.flatnonzero(bins)
  counts[k]=len(indices)
  if len(indices):
   order=indices[np.argsort(bins[indices])]
   for ids in np.split(order,np.where(np.diff(bins[order]))[0]+1):group.add(ids.tolist(),int(bins[ids[0]])/512,'REPLACE')
 active(o);bpy.ops.object.vertex_group_normalize_all(lock_active=False)
 mod=o.modifiers.new('FaceRig','ARMATURE');mod.object=arm;o.parent=arm
 bpy.context.view_layer.update()
 anatomy(arm,cfg,i,counts,o,edges)
 bpy.context.view_layer.update()
 audit=quality_audit({'profile':'desktop'})
 report=dict(id=i,name=name,bones=counts,audit=audit,source=before['quality'])
 (dest/(file+'.json')).write_text(json.dumps(report,indent=2,ensure_ascii=False),encoding='utf8')
 assert all(q['quality']['weighted_vertices']==q['quality']['total_vertices'] for q in audit['objects'])
 assert all(counts.values()),str(counts)
 bpy.context.preferences.filepaths.save_version=0
 bpy.ops.wm.save_as_mainfile(filepath=str(dest/(file+'.blend')),copy=True,check_existing=False)
 bpy.ops.export_scene.gltf(filepath=str(dest/(file+'.glb')),export_format='GLB',export_animations=False,export_skins=True,export_yup=True,export_image_format='AUTO')
 return dict(name=name,issues=audit['issues'],vertices=n,bones=len(bones))
def run(a):
 if not a['project'].startswith('GuestFaces_'):raise ValueError('Use an isolated GuestFaces project')
 return [build(i) for i in a['indices']]


