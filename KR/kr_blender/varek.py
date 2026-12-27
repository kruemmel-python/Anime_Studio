from .engine import *
from math import *
V=Vector
def run(t,a,out):
 if t=='reel':return reel(out)
 if t=='set':
  bpy.ops.object.select_all(action='DESELECT')
  o=get('Lumin-Khar');o.select_set(True);bpy.context.view_layer.objects.active=o
  path=out/'Archiv.glb'
  bpy.ops.export_scene.gltf(filepath=str(path),use_selection=True,export_animations=False,export_format='GLB')
  return dict(path=str(path),size=path.stat().st_size)
 if t=='round':return round_vowels()
 return globals()['refine' if t=='finish' else t](**{k:v for k,v in a.items() if k!='project'})
def mat(n,c,metal=0,r=.4,light=0,trans=0,weave=0):
 m=bpy.data.materials.new(n); m.use_nodes=True; m.diffuse_color=(*c,1)
 nt=m.node_tree; p=nt.nodes.get('Principled BSDF'); i=p.inputs
 i['Base Color'].default_value=(*c,1); i['Metallic'].default_value=metal;i['Roughness'].default_value=r
 i['Emission Color'].default_value=(*c,1);i['Emission Strength'].default_value=light
 i['Transmission Weight'].default_value=trans
 if weave:
  tex=nt.nodes.new('ShaderNodeTexNoise');tex.location=(-600,0);tex.inputs['Scale'].default_value=weave
  b=nt.nodes.new('ShaderNodeBump');b.location=(-300,0);b.inputs['Distance'].default_value=.00065;b.inputs['Strength'].default_value=.42
  nt.links.new(tex.outputs['Fac'],b.inputs['Height']);nt.links.new(b.outputs[0],i['Normal'])
 return m
def start():
 global verts,faces,slots,weights,mats
 verts=[];faces=[];slots=[];weights={};mats=[]
def shell(m,b,rows,smooth=True):
 n=len(rows[0]); k=len(verts)
 if m not in mats:mats.append(m)
 for j,row in enumerate(rows):
  w=b[j] if isinstance(b,list) else b
  weights.setdefault(w,[]).extend(range(len(verts),len(verts)+n))
  verts.extend([V(x)*.001 for x in row])
  if j:
   for h in range(n):
    l=k+(j-1)*n;u=l+h;v=l+(h+1)%n;faces.append((u,v,v+n,u+n));slots.append((mats.index(m),smooth))
 faces.extend([tuple(reversed(range(k,k+n))),tuple(range(len(verts)-n,len(verts)))]);slots.extend([(mats.index(m),False)]*2)
def loft(m,b,rs,n=32,s=True):
 shell(m,b,[[(x+rx*cos(t*tau/n),y+ry*sin(t*tau/n),z) for t in range(n)] for x,y,z,rx,ry in rs],s)
def tube(m,b,ps,r,n=8,s=True,axis=None):
 ps=list(map(V,ps));rows=[]
 for j,p in enumerate(ps):
  d=(ps[min(j+1,len(ps)-1)]-ps[max(j-1,0)]).normalized()
  if not j:u=V(axis) if axis else (V((1,0,0)) if abs(d.x)<.9 else V((0,1,0)))
  v=d.cross(u).normalized();u=v.cross(d).normalized()
  a=r[j] if isinstance(r,list) else r
  x,y=a if isinstance(a,tuple) else (a,a)
  rows.append([p+u*(x*cos(t*tau/n))+v*(y*sin(t*tau/n)) for t in range(n)])
 shell(m,b,rows,s)
def finish(n):
 o=mesh(n,verts,faces)
 for m in mats:o.data.materials.append(m)
 for f,(i,s) in zip(o.data.polygons,slots):f.material_index=i;f.use_smooth=s
 for b,ids in weights.items():
  if b:o.vertex_groups.new(name=b).add(ids,1,'REPLACE')
 return inspect_asset({'object':n})
def sculpt():
 start()
 skin=mat('Basalt',(.135,.219,.29),.14,.36,0,.14,175)
 pale=mat('Opal',(.5,.71,.74),.32,.24,0,.18)
 dark=mat('Graphit',(.008,.015,.029),.36,.3)
 silk=mat('Indigo',(.023,.037,.103),.17,.54,0,0,440)
 edge=mat('Kette',(.055,.122,.205),.52,.34)
 gold=mat('Elektrum',(.72,.36,.094),.78,.27)
 nal=mat('Nal',(.055,.36,.72),.2,.26,2)
 gem=mat('Lumin',(.03,.76,.88),.35,.2,1.3)
 honey=[mat('Retina'+str(i),(1,.31+i*.09,.018+i*.016),.48,.24,.55+i*.28) for i in range(4)]
 H='head';P='pelvis';S='spine'
 loft(skin,S,[(0,10,1500,124,80),(0,15,1620,96,77),(0,15,1710,57,63),(0,0,1830,69,67)])
 loft(skin,H,[(0,-66,1762,17,28),(0,-58,1778,46,57),(0,-34,1810,68,96),(0,-12,1860,101,129),(0,6,1915,122,151),(0,35,1985,126,161),(0,69,2042,101,139),(0,104,2086,60,91),(0,126,2100,21,36)])
 for z,w in [(1813,29),(1822,40),(1831,43)]:
  tube(dark,H,[(-w,-124,z+4),(0,-135,z),(w,-124,z+4)],[1,2.4,1])
 for k in range(-2,3):
  x=k*17;tube(edge if k else pale,H,[(x*.3,-143,1901),(x,-130+abs(k)*3,1984),(x,-73,2046),(x,46,2090),(x*.4,153,2097)],[1,6,8,7,1])
 loft(silk,[P]*4+[S]*5,[(0,0,947,166,121),(0,0,961,167,122),(0,0,1110,150,106),(0,0,1210,125,94),(0,0,1310,119,84),(0,0,1440,146,101),(0,0,1545,192,109),(0,7,1601,201,96),(0,9,1644,95,80)])
 for z,x,y,m in [(959,170,125,gold),(1190,135,102,dark),(1211,133,101,gold),(1645,99,86,edge),(1668,92,81,gold)]:
  loft(m,P if z<1300 else S,[(0,0,z-7,x,y),(0,0,z+ (21 if m==dark or m==edge else 2),x,y)])
 for sign,c in [(1,'.L'),(-1,'.R')]:
  def pt(x,y,z):return (x*sign,y,z)
  def line(m,b,ps,r,n=8,s=True):tube(m,b,[pt(*p) for p in ps],r,n,s)
  def form(m,b,rs,n=24):loft(m,b,[(sign*x,y,z,a,d) for x,y,z,a,d in rs],n)
  F='plicae'+c
  for i in range(7):
   z=1840+i*22
   path=[pt(87,-19,z),pt(131,33,z+4),pt(147+4*i,99,z+14),pt(141+6*i,183+i*9,z+25+i*9)]
   tube(pale if i%2==0 else skin,F,path,[(6,8),(9,18),(6,16),(1,1)],12,axis=(1,0,0))
   tube(nal if i in (0,4) else pale,F,[p+V((sign*7,0,0)) for p in map(V,path)],[1,2.6,2,1])
  def eye(u,v,d):
   return pt(68+.83*u+.56*d,-122+.56*u-.83*d,1915+.39*u+v)
  for m,w,h,dep in [(gold,61,34,0),(dark,59,32,3)]:
   shell(m,H,[[eye(w*q*cos(j*tau/32),h*q*sin(j*tau/32),d) for j in range(32)] for q,d in [( .72,-26),(1,dep),(.93,dep+6),(.22,dep+12)]])
  for i in range(-5,6):
   for j in range(-3,4):
    u=i*9.3;v=(j+i%2*.5)*10.7;t=(u/54)**2+(v/29)**2
    if t>.91:continue
    shell(honey[(i*3+j*5)%4],H,[[eye(u+q*cos(k*tau/6),v+q*sin(k*tau/6),d-6*t) for k in range(6)] for q,d in [(5.65,7),(5.65,18),(3.9,20)]],False)
  line(skin,H,[(8,-141,1922),(41,-142,1942),(91,-112,1960),(122,-62,1986),(131,15,2016)],[4,12,16,13,2],14)
  for i in range(3):
   line(nal if i!=1 else pale,H,[(24+i*10,-117,1789+i*10),(60+i*7,-110,1848+i*8),(95+i*5,-85,1877+i*6),(119,-33,1892+i*9),(123,16,1913+i*8)],[.8,2.3,3,2,1])
  line(nal,S,[(57,0,1802),(57,-21,1734),(74,-43,1661)],3)
  for i in range(6):
   z=1322+i*38;x=118+i*9
   line(pale if i%2==0 else skin,S,[(x-51,-69,z-8),(x,-44,z),(x+18,-5,z+18),(x+10,52,z+41),(x-34,82,z+57)],[3,12,15,12,2],12)
  for i in range(6):
   line(gold if i==0 else edge,S,[(40+i*18,-80,1626-i*5),(78+i*17,-101+i*6,1563),(27+i*13,-110+i*4,1441),(8+i*9,-94+i*2,1398)],[2,4,3,1])
  line(gold,P,[(11,-103,1210),(44,-113,1107),(111,-96,948)],[3,4,2])
  A='upper_arm'+c;B='forearm'+c;D='hand'+c
  form(skin,A,[(252,0,1262,35,37),(252,0,1302,48,53),(230,0,1460,58,65),(211,0,1551,69,74),(199,0,1599,49,53),(195,0,1614,20,30)])
  form(silk,A,[(234,0,1438,63,72),(215,0,1542,76,82),(195,0,1607,68,63),(183,0,1625,34,41)])
  form(gold,A,[(234,0,1436,64,73),(233,0,1445,65,74)])
  form(skin,B,[(301,-84,1003,29,30),(291,-65,1090,36,39),(271,-24,1211,52,54),(254,0,1290,44,47),(252,0,1317,25,26)])
  for i in range(2):
   line(nal,B,[(302+i*14,-113+i*6,1007),(286+i*20,-106+i*5,1100),(275+i*24,-78+i*8,1211),(262+i*12,-42,1284)],[1,3,3,1])
  form(skin,D,[(314,-114,902,26,38),(314,-108,935,32,50),(301,-86,1017,28,30)])
  for i in range(4):
   x=312 if i else 296;y=-148+31*i;z=916 if i else 963;l=[117,153,166,144][i];f='digit'+str(i)+c
   path=[(x,y,z),(x+9,y+(i-2)*10,z-l*.39),(x,y+(i-2)*15,z-l*.78),(x-12,y+(i-2)*15,z-l)]
   line(skin,f,path,[14,13,10,6],12)
   for j in range(3):
    a,d,h=path[-1];line(pale,f,[(a+j*2,d,h+j*4+3),(a+j*2-1,d,h+j*4+5)],7+j*.45)
  T='thigh'+c;K='shin'+c;O='foot'+c
  form(silk,T,[(113,-46,575,48,55),(112,-44,646,61,66),(102,-16,913,81,91),(90,0,1095,73,80)])
  form(edge,K,[(116,0,99,39,42),(116,0,216,42,45),(115,-8,414,60,69),(113,-37,532,53,60),(113,-46,611,53,59),(113,-46,642,33,38)])
  form(dark,O,[(116,-63,3,64,132),(116,-63,31,67,133),(116,-53,57,61,116),(116,-9,109,48,62),(116,0,154,42,45)])
  line(gold,K,[(113,-106,604),(114,-103,528),(116,-78,419),(116,-45,184)],[2,5,3,1])
  line(nal,K,[(145,-89,592),(148,-84,515),(145,-69,410),(133,-43,170)],[1,3,2,1])
  if sign==1:
   form(dark,B,[(291,-70,1050,43,47),(281,-44,1150,52,57)])
   line(gold,B,[(306,-127,1062),(306,-117,1114),(294,-99,1158)],[4,24,4],6,False)
   line(gem,B,[(307,-140,1077),(307,-135,1113),(298,-114,1154)],[1,14,1],6,False)
 tube(gold,S,[(0,-108,1413),(0,-122,1533),(0,-95,1614)],[2,38,3],6,False)
 tube(gem,S,[(0,-130,1462),(0,-151,1533),(0,-127,1598)],[1,21,1],6,False)
 return finish('Varek')
def studio(a):
 sc=bpy.context.scene
 front=a.get('view')=='front';close=a.get('view')=='three_quarter'
 center=V((0,0,1.05 if front else 1.71 if close else 1.12))
 scene_setup({'target':center,'background':(.009,.021,.048,1)})
 cam=sc.camera;cam.location=center+V((.33 if front else 2.85,-5,.34 if front else .47));aim(cam,center);cam.data.ortho_scale=2.35 if front else .98 if close else 2.42
 for n,pos,col,w,size in [('Key',(2,-3,3.8),(1,.82,.67),315,2),('Fill',(-2,-2,2),(.42,.63,1),155,2),('Rim',(-1,1,2.7),(.28,.83,1),244,1.2)]:
  l=get('KR_'+n);l.location=pos;aim(l,(0,0,1.5));l.data.energy=w;l.data.color=col;l.data.size=size
 if a.get('view')=='face':
  cam.location=(.2,-4,1.9);aim(cam,(0,0,1.91));cam.data.ortho_scale=.53
 if a.get('view')=='profile':
  cam.location=(4,-.45,1.92);aim(cam,(0,.02,1.91));cam.data.ortho_scale=.55
 if a.get('view') in ('mouth','lipprofile'):
  center=get('Krythar').pose.bones['head'].matrix @ get('Krythar').data.bones['head'].matrix_local.inverted() @ V((0,-.116,1.816))
  cam.location=center+V((4,-.23,0) if a['view']=='lipprofile' else (.57,-4,0));aim(cam,center);cam.data.ortho_scale=.208
 if a.get('view')=='nose':
  center=get('Krythar').pose.bones['head'].matrix @ get('Krythar').data.bones['head'].matrix_local.inverted() @ V((0,-.139,1.854))
  cam.location=center+V((.65,-4,0));aim(cam,center);cam.data.ortho_scale=.145
 sc.view_settings.view_transform='AgX'
 return {'camera':cam.name}
def show():return studio({'view':'front'})
def bind():
 o=get('Varek')
 bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(o.data);bm.free()
 for v in o.data.vertices:
  x,y,z=v.co
  if 1.65<z<1.81 and abs(x)>.05 and y<-.014 and o.vertex_groups[v.groups[0].group].name=='spine' and abs(x)<.082:
   if 1.728<z<1.74:v.co.x*=.86
   if 1.655<z<1.668:v.co.x*=.82
 bs=[]
 def bone(n,p,q,parent=None):
  bs.append(dict(name=n,head=V(p)*.001,tail=V(q)*.001,**({'parent':parent} if parent else {})))
 bone('pelvis',(0,0,1100),(0,0,1210))
 bone('spine',(0,0,1210),(0,0,1660),'pelvis')
 bone('head',(0,0,1740),(0,0,1980),'spine')
 bone('Nal',(0,0,2160),(0,100,2160))
 for s,c in [(1,'.L'),(-1,'.R')]:
  def limb(n,p,q,r=None):bone(n+c,(s*p[0],*p[1:]),(s*q[0],*q[1:]),r)
  limb('plicae',(97,0,1920),(155,180,1950),'head')
  limb('upper_arm',(207,0,1550),(252,0,1290),'spine')
  limb('forearm',(252,0,1290),(301,-84,1010),'upper_arm'+c)
  limb('hand',(301,-84,1010),(313,-110,916),'forearm'+c)
  for i in range(4):limb('digit'+str(i),(312 if i else 296,-148+i*31,916 if i else 963),(300,-148+i*31,806),'hand'+c)
  limb('thigh',(100,0,1100),(113,-46,603),'pelvis')
  limb('shin',(113,-46,603),(116,0,110),'thigh'+c)
  limb('foot',(116,0,110),(116,-157,54),'shin'+c)
  limb('plant',(116,0,110),(116,100,110))
 rig=armature('Krythar',bs);rig.show_in_front=False;rig.data.display_type='STICK'
 o.parent=rig;o.modifiers.new('Krythar','ARMATURE').object=rig
 p=bpy.data.materials['Nal'].node_tree.nodes.get('Principled BSDF')
 for j,expr in enumerate(['0.038+0.96*b+0.44*c','0.19+0.65*b-0.155*c-0.09*d','0.43-0.42*b+0.56*c+0.57*d','1.25+3.4*x']):
  f=p.inputs['Emission Color'].driver_add('default_value',j) if j<3 else p.inputs['Emission Strength'].driver_add('default_value')
  dr=f.driver;v=dr.variables.new();v.name='x';v.type='TRANSFORMS';t=v.targets[0];t.id=rig;t.bone_target='Nal';t.transform_type='LOC_X';t.transform_space='LOCAL_SPACE'
  dr.expression=expr.replace('b','max(0,1-abs(x*3-1))').replace('+0.44*c','+0.44*max(0,1-abs(x*3-2))').replace('*c','*max(0,1-abs(x*3-2))').replace('*d','*max(0,3*x-2)')
 return inspect_asset({'object':rig.name})
def motion(kind):
 from mathutils import Matrix,Euler
 r=get('Krythar');sc=bpy.context.scene
 for c in ('.L','.R'):
  ik=r.pose.bones['shin'+c].constraints['KR Foot IK']
  if ik.target!=r:
   marker=ik.target;ik.target=r;ik.subtarget='plant'+c
   marker.hide_viewport=True;marker.hide_render=True
  r.data.bones['foot'+c].use_inherit_rotation=False
 name='Varek_'+kind
 if bpy.data.actions.get(name):bpy.data.actions.remove(bpy.data.actions[name],do_unlink=True)
 loop=kind in ('Idle','Walk','Run');root=kind in ('Run','Jump','Turn')
 act=new_action(r,name,kind.lower(),loop,root)
 dur=dict(Idle=72,Walk=32,Run=18,Jump=36,Turn=28,Emote=48,Investigate=72)[kind]
 def pose(n,angles=(0,0,0),pos=(0,0,0)):
  b=r.pose.bones[n];base=b.bone.matrix_local.to_3x3()
  rot=Euler(tuple(radians(v) for v in angles)).to_matrix()
  b.rotation_mode='XYZ';b.rotation_euler=(base.transposed()@rot@base).to_euler('XYZ');b.location=base.transposed()@V(pos)
  for path in ('rotation_euler','location'):b.keyframe_insert(data_path=path,frame=f)
 for j in range(dur+1):
  f=j+1;t=j/dur;ph=tau*t;wave=sin(ph);pulse=sin(pi*t)**2
  run=kind=='Run';walk=kind=='Walk';scan=kind=='Investigate';warn=kind=='Emote';jump=kind=='Jump';turn=kind=='Turn'
  g=min(1,pulse*1.6);air=max(0,1-((j-18)/10)**2) if jump else 0
  z=.39*air;advance=1.8*t if run else .68*max(0,min(1,(j-8)/20)) if jump else 0
  key_root(r,f,[0,-advance,z],[0,0,90*(t-sin(ph)/tau) if turn else 0])
  bob=(-.074-.049*cos(2*ph)) if run else (-.034-.014*cos(2*ph)) if walk else -.123*(exp(-((j-7)/3)**2)+exp(-((j-29)/3)**2)) if jump else -.012*pulse
  pose('pelvis',pos=(.013*wave,0,bob))
  pose('spine',(14 if run else 3+g*(11 if scan else 6 if jump else -3 if warn else 0)+pulse,1.3*wave,(9 if run else 5 if walk else 1)*cos(ph)+12*pulse*turn))
  pose('head',(-6 if run else 3+g*(24 if scan else -5 if warn else 0),-4*g*scan,(-7*wave+17*g) if scan else 23*pulse if turn else -3*wave))
  level=(.42+.2*pulse if run else .66*g if jump else g if warn else t if turn else .018+.061*pulse)
  pose('Nal',pos=(level,0,0))
  for s,c in [(1,'.L'),(-1,'.R')]:
   a=(t+(0 if s==1 else .5))%1;stride=cos(a*tau)
   y=h=0
   if walk or run:
    contact=.34 if run else .5;length=.306 if run else .234
    u=max(0,(a-contact)/(1-contact))
    y=length*(2*a/contact-1) if a<=contact else length*cos(pi*u)
    h=(.32 if run else .126)*sin(pi*u)**2
   if jump:h=air*(.19+.07*s);y=.18*s*air
   if turn:h=.076*max(0,s*wave)**2
   dx=0; twist=0
   if turn:
    q=min(1,max(0,2*t-(0 if s==1 else 1)))
    twist=90*(q-sin(tau*q)/tau-t+sin(ph)/tau)
    dx=.116*s*(cos(radians(twist))-1);y=.116*s*sin(radians(twist))
   pose('foot'+c,(0,0,twist))
   pose('plant'+c,pos=(dx,y,h))
   swing=(-39 if run else -19 if walk else -2)*stride # front leg, opposite arm
   swing=-swing
   bend=-42 if run else -10
   if scan and s==1:swing=-38*g;bend=-10-75*g
   if warn and s==-1:swing=-82*g;bend=-10-9*g
   if jump:swing=-52*air+22*(-bob/.123)
   pose('upper_arm'+c,(swing,-s*(4+6*run+8*warn*g),0))
   pose('forearm'+c,(bend,0,(-29*g if scan and s==1 else 0)))
   pose('hand'+c,(-6*g,0,s*(19+8*wave)))
   for i in range(4):pose('digit'+str(i)+c,(2*(i-2),s*(5+16*run+g*(8 if scan else -5)),0))
   pose('plicae'+c,(wave*4+10*g,0,-s*(3*pulse+12*g*(scan or warn))))
 for l in act.layers:
  for st in l.strips:
   for bag in st.channelbags:
    for curve in bag.fcurves:
     for kp in curve.keyframe_points:kp.interpolation='LINEAR'
 res=finalize_action(r,act,1,dur+1,loop)
 sc.frame_set(1)
 return res
def scanpose():
 r=get('Krythar');r.animation_data.action=bpy.data.actions['Varek_Investigate'];bpy.context.scene.frame_set(37)
 return {'frame':37,'action':r.animation_data.action.name}
def archive():
 o=get('Varek')
 for v in o.data.vertices:
  x,y,z=v.co;b=o.vertex_groups[v.groups[0].group].name
  if b.startswith('hand') and z<.96:
   v.co.y=(y+.11)*1.24-.11
   if z<.91:v.co.z-=.015
  if b.startswith('digit') and .905<z<.925:v.co.z+=.017
  if b=='pelvis' and z<1.17:
   if z<.98:v.co.x*=1.24;v.co.y*=1.21
   elif z<1.13:v.co.x*=1.18;v.co.y*=1.12
  if b.startswith('thigh') and z>1:
   v.co.x=(x-copysign(.09,x))*.78+copysign(.09,x);v.co.y*=.82
 start()
 slate=mat('Archivstein',(.012,.024,.05),.47,.38)
 deep=mat('Nacht',(.004,.01,.025),.24,.5)
 aqua=mat('Speicher',(.019,.087,.142),.51,.27,0,.12)
 glow=mat('Register',(.036,.4,.59),.34,.3,1.3)
 brass=mat('Orbit',(.37,.2,.068),.75,.34,.15)
 loft(slate,None,[(0,0,-80,4600,4600),(0,0,-4,4600,4600)],64)
 for k in range(3):
  radius=545+k*49
  loft(brass if k!=1 else glow,None,[(0,0,-5,radius+6,radius+6),(0,0,-1,radius,radius)],96)
  loft(slate,None,[(0,0,-4,radius-6,radius-6),(0,0,0,radius-5,radius-5)],96)
 for i in range(-14,15):
  x=255*i
  loft(deep,None,[(x,2150,0,183,300),(x,2150,3400,183,300)],6,False)
  for j in range(9):
   z=j*370+10
   loft(aqua if (i+j)%4==0 else slate,None,[(x,1830,z,123,136),(x,1830,z+318,123,136),(x,1830,z+350,94,92)],6,False)
   for k in range(1+(j+i*3)%4):
    tube(glow if (i+j)%5==0 else brass,None,[(x-40+k*18,1709,z+126),(x-40+k*18,1709,z+156+((i+k)%4)*12)],3,5)
 for s in (-1,1):
  for i in range(4):
   x=s*(778+147*i);y=450+120*i;h=[1420,1920,2530,2110][i]
   loft(aqua,None,[(x,y,0,93,128),(x,y,h-225,93,128),(x+s*14,y,h,8,11)],6,False)
   tube(glow,None,[(x,y-112,42),(x,y-112,h-226),(x+s*14,y-10,h)],[2,4,1],6)
 for i in range(3):
  rad=604+i*27
  tube(brass if i!=1 else glow,None,[(rad*cos(j*tau/120),1250,1620+rad*sin(j*tau/120)) for j in range(119) ],5 if i!=1 else 2,8)
 return finish('Lumin-Khar')


def contacts():
 r=get('Krythar');sc=bpy.context.scene;report={}
 for track in r.animation_data.nla_tracks:track.mute=True
 for a in bpy.data.actions:
  if not a.get('kr_kind'):continue
  r.animation_data.action=a
  prev={};errors=[];samples=[];levels=[]
  for j in range(int(a.frame_range[1])):
   sc.frame_set(j+1)
   levels.append(list(bpy.data.materials['Nal'].node_tree.nodes.get('Principled BSDF').inputs['Emission Color'].default_value)[:3])
   for c in ('.L','.R'):
    p=r.matrix_world@r.pose.bones['foot'+c].head
    q=r.matrix_world@r.pose.bones['plant'+c].head
    errors.append((p-q).length)
    if abs(q.z-.11)<.0001:
     if a.name=='Varek_Walk':p.y-=j*.468/16
     if c in prev:samples.append((p-prev[c]).length)
     prev[c]=p
    else:prev.pop(c,None)
  report[a.name]=dict(ik_mm=round(1000*max(errors),3),slip_mm=round(1000*max(samples,default=0),3),colors=[levels[i] for i in [0,len(levels)//2,-1]])
 return report
def refine():
 r=get('Krythar');sc=bpy.context.scene
 nt=bpy.data.materials['Nal'].node_tree
 for c in nt.animation_data.drivers:
  if 'Emission Color' in c.data_path:c.driver.expression=c.driver.expression.replace('x*3','max(0,(x-.08)/.92)*3').replace('3*x','3*max(0,(x-.08)/.92)')
  else:c.driver.expression='1.45+3.4*x+min(1.0,x*12)'
 for n in ('Archivstein','Nacht','Speicher'):
  b=bpy.data.materials[n].node_tree.nodes.get('Principled BSDF').inputs
  b['Base Color'].default_value=(*[v*.38 for v in b['Base Color'].default_value[:3]],1)
  b['Roughness'].default_value=.57
 o=get('Lumin-Khar')
 for v in o.data.vertices:
  x,y,z=v.co
  if z==0 and .5<hypot(x,y)<.7:v.co.z=(hypot(x,y)-.54)*.023
 track=r.animation_data.nla_tracks[-1]
 first,second=track.strips
 act=second.action;track.strips.remove(second)
 other=r.animation_data.nla_tracks.new(prev=track);other.name='Walk • 8f'
 s=other.strips.new(act.name,65,act);s.blend_in=8;s.extrapolation='NOTHING'
 first.extrapolation='HOLD_FORWARD'
 r.animation_data.action=None;r.animation_data.use_nla=True
 sc.frame_start=1;sc.frame_end=97;sc.frame_set(1)
 for frame,label in [(1,'Varek_Idle'),(65,'Blend'),(73,'Varek_Walk')]:sc.timeline_markers.new(label,frame=frame)
 studio({'view':'front'})
 return dict(tracks=[t.name for t in r.animation_data.nla_tracks],blend=[65,73],frames=[1,97])
def glb(p):
 import struct
 for ad in (get('Krythar').animation_data,get('Mimik').data.shape_keys.animation_data):
  for tr in list(ad.nla_tracks):
   if tr.name.startswith('Atmung • '):ad.nla_tracks.remove(tr)
 r=get('Krythar');sc=bpy.context.scene
 for tr in r.animation_data.nla_tracks:tr.mute=True
 r.animation_data.action=bpy.data.actions['Varek_Idle'];sc.frame_set(1)
 bpy.ops.object.select_all(action='DESELECT')
 for o in (r,get('Varek'),get('Mimik')):o.select_set(True)
 bpy.context.view_layer.objects.active=r
 bpy.ops.export_scene.gltf(filepath=str(p),export_format='GLB',use_selection=True,export_animation_mode='ACTIONS',export_force_sampling=True,export_anim_single_armature=True)
 data=p.read_bytes();u=lambda i:struct.unpack_from('<I',data,i)[0]
 n=u(12);doc=json.loads(data[20:20+n]);buf=bytearray(data[28+n:])
 mid=next(i for i,m in enumerate(doc['materials']) if m['name']=='Nal')
 def acc(vals,size):
  offset=len(buf);buf.extend(struct.pack('<%df'%len(vals),*vals))
  doc['bufferViews'].append(dict(buffer=0,byteOffset=offset,byteLength=len(buf)-offset))
  obj=dict(bufferView=len(doc['bufferViews'])-1,componentType=5126,count=len(vals)//size,type='SCALAR' if size==1 else 'VEC3')
  if size==1:obj.update(min=[min(vals)],max=[max(vals)])
  doc['accessors'].append(obj);return len(doc['accessors'])-1
 clips={}
 for a in doc.get('animations',[]):
  name=a['name'];act=bpy.data.actions.get(name)
  if not act or not act.get('kr_kind'):continue
  r.animation_data.action=act;rgb=[];strength=[];frames=int(act.frame_range[1])
  for f in range(1,frames+1):
   sc.frame_set(f);pins=bpy.data.materials['Nal'].node_tree.nodes.get('Principled BSDF').inputs
   rgb.extend(pins['Emission Color'].default_value[:3]);strength.append(pins['Emission Strength'].default_value)
  ti=acc([i/24 for i in range(frames)],1)
  for target,values,size in [('emissiveFactor',rgb,3),('extensions/KHR_materials_emissive_strength/emissiveStrength',strength,1)]:
   a['samplers'].append(dict(input=ti,output=acc(values,size),interpolation='LINEAR'))
   a['channels'].append(dict(sampler=len(a['samplers'])-1,target=dict(path='pointer',extensions={'KHR_animation_pointer':dict(pointer='/materials/%d/'%mid+target)})))
  clips[name]=len(a['channels'])
 faceclip=next((x for x in doc['animations'] if x['name']=='Varek_LaughFace'),None)
 if faceclip:
  body=next(x for x in doc['animations'] if x['name']=='Varek_Laugh')
  for ch in faceclip['channels']:
   if ch['target']['path']=='weights':
    ch['sampler']+=len(body['samplers']);body['channels'].append(ch)
  body['samplers'].extend(faceclip['samplers']);doc['animations'].remove(faceclip)
 breath=next((x for x in doc['animations'] if x['name']=='Varek_Breath'),None)
 if breath:
  idle=next(x for x in doc['animations'] if x['name']=='Varek_Idle')
  for ch in breath['channels']:
   if ch['target']['path']=='weights':
    sampler=breath['samplers'][ch['sampler']]
    channels=next(m for m in doc['meshes'] if m['name']=='Mimik')['extras']['targetNames']
    curve=facial_curves(bpy.data.actions['Varek_Breath'])['nasalFlare']
    count=doc['accessors'][sampler['input']]['count']
    assert count==73
    sampler['output']=acc([curve.evaluate(t+1) if n=='nasalFlare' else 0 for t in range(count) for n in channels],1)
    ch['sampler']+=len(idle['samplers']);idle['channels'].append(ch)
  idle['samplers'].extend(breath['samplers']);doc['animations'].remove(breath)
 doc['materials'][mid].setdefault('extensions',{})['KHR_materials_emissive_strength']={'emissiveStrength':1.7}
 doc['materials'][mid]['emissiveFactor']=[.038,.19,.43]
 doc['extensionsUsed']=sorted(set(doc.get('extensionsUsed',[])+['KHR_animation_pointer','KHR_materials_emissive_strength']))
 doc['buffers'][0]['byteLength']=len(buf)
 js=json.dumps(doc,separators=(',',':')).encode();js+=b' '*(-len(js)%4)
 p.write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(buf)+len(js),len(js),b'JSON')+js+struct.pack('<I4s',len(buf),b'BIN\0')+buf)
 return dict(export=str(p),bytes=p.stat().st_size,clips=clips,names=[a['name'] for a in doc.get('animations',[])],skins=len(doc.get('skins',[])))

def palette():
 nt=bpy.data.materials['Nal'].node_tree;p=nt.nodes.get('Principled BSDF')
 path=p.inputs['Emission Color'].path_from_id('default_value')
 a='max(0,1-abs(3*max(0,(x-.08)/.92)-1))';b='max(0,1-abs(3*max(0,(x-.08)/.92)-2))';d='max(0,3*(x-.08)/.92-2)'
 expressions=[f'.038+.96*{a}+.44*{b}',f'.19+.65*{a}-.155*{b}-.09*{d}',f'.43-.42*{a}+.56*{b}+.57*{d}']
 count=0
 for c in nt.animation_data.drivers:
  if c.data_path==path:
   c.driver.expression=expressions[c.array_index];count+=1
 assert count==3
 bpy.context.scene.frame_set(1)
 return {'channels':count,'color':list(p.inputs['Emission Color'].default_value)}


def face():
 o=get('Varek');r=get('Krythar');start()
 group=o.vertex_groups['head'].index
 ix={v.index:i for i,v in enumerate(v for v in o.data.vertices if v.groups[0].group==group)}
 verts.extend(o.data.vertices[i].co.copy() for i in ix);weights['head']=list(range(len(ix)))
 tags={}
 for f in o.data.polygons:
  if f.vertices[0] not in ix:continue
  m=o.data.materials[f.material_index]
  if m not in mats:mats.append(m)
  ids=tuple(ix[i] for i in f.vertices)
  for i in ids:tags[i]=m.name
  faces.append(ids);slots.append((mats.index(m),f.use_smooth))
 bm=bmesh.new();bm.from_mesh(o.data);bmesh.ops.delete(bm,geom=[v for v in bm.verts if v.index in ix],context='VERTS');bm.to_mesh(o.data);bm.free()
 for i,p in enumerate(verts):
  if tags[i]=='Graphit' and p.z<1.85:p.y+=.028
 skin=bpy.data.materials['Basalt'];dark=bpy.data.materials['Graphit']
 lip=mat('Sprechsaum',(.065,.115,.171),.23,.38)
 mouth=len(verts)
 for material,w,h,dep in [(lip,45,6,0),(dark,42,2.1,2)]:
  shell(material,'head',[[(w*q*cos(a*tau/48),-138+d+12*(q*cos(a*tau/48))**2-dep,1817+h*q*sin(a*tau/48)+4*(q*cos(a*tau/48))**2) for a in range(48)] for q,d in [(.96,12),(1,1),(.89,0),(.1,-.6)]])
 nose=len(verts)
 for s in (-1,1):
  for x in (8,16):
   tube(dark,'head',[(s*(x-3),-142,1866),(s*x,-142,1854),(s*(x+3),-139,1843)],[.6,2.2,.7])
 lid=len(verts)
 for s in (-1,1):
  def pt(u,v,d):return (s*(68+.83*u+.56*d),-122+.56*u-.83*d,1915+.39*u+v)
  shell(skin,'head',[[pt(58*q*cos(j*tau/40),32*q*sin(j*tau/40),d) for j in range(40)] for q,d in [(.94,0),(1,6),(.88,8),(.24,9)]])
 obj=finish('Mimik');f=get('Mimik');f.parent=r;f.modifiers.new('Krythar','ARMATURE').object=r
 bm=bmesh.new();bm.from_mesh(f.data);bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(f.data);bm.free()
 return morphs()
def morphs():
 f=get('Mimik');tags={};mouth=3072;nose=3456;lid=3552
 for poly in f.data.polygons:
  for i in poly.vertices:tags[i]=f.data.materials[poly.material_index].name
 if f.data.shape_keys:
  for key in list(f.data.shape_keys.key_blocks)[1:]:key.value=0
  f.shape_key_clear()
 f.shape_key_add(name='Basis',from_mix=False)
 shapes={'jawOpen':(1,0,0),'AA':(.92,.04,0),'E':(.44,.22,0),'I':(.23,.27,0),'O':(.77,-.32,7),'U':(.36,-.48,10),'MBP':(-.11,-.04,3),'FV':(.16,.05,1),'L':(.51,.06,0),'SZ':(.11,.18,0),'TD':(.32,.08,0),'KG':(.62,-.06,0)}
 for n in list(shapes)+['blink.L','blink.R','squint.L','squint.R','nasalFlare','browRaise','cheekLift','gazeLR','gazeUD']:
  key=f.shape_key_add(name=n,from_mix=False);key.value=0
  if n.startswith('gaze'):key.slider_min=-1
  for i,v in enumerate(key.data):
   p=v.co;x,y,z=p*1000;s=1 if x>0 else -1
   if n in shapes:
    a,w,d=shapes[n]
    if mouth<=i<nose:
     u=x/45;h=z-1817-4*u*u
     p.x*=1+w;p.y+=.001*(12*u*u*((1+w)**2-1)-d)
     p.z+=.001*a*(-12+12*max(-1,min(1,h/1.82)))
    elif i<mouth and z<1840:
     p.z-=.026*a*min(1,(1840-z)/44)
   if n=='nasalFlare' and nose<=i<lid:p.x*=1.38;p.y-=.001
   if n=='cheekLift' and i<mouth and 1830<z<1890 and abs(x)>50:p.z+=.005
   if n=='browRaise' and i<mouth and tags[i]=='Basalt' and y<-46 and 1919<z<1990:p.z+=.008
   if n.startswith('gaze') and i<mouth and tags[i].startswith('Retina'):
    if n=='gazeLR':p.x+=.003;p.y+=s*.002
    else:p.z+=.003
   if i>=lid and n.endswith('.L' if s>0 else '.R'):
    if n.startswith('blink'):p.x+=.56*s*.017;p.y-=.83*.017
    else:
     p.x+=.56*s*.014;p.y-=.83*.014;p.z+=.029
 return dict(morphs=[k.name for k in f.data.shape_keys.key_blocks],vertices=len(f.data.vertices))
def probe():
 res={}
 for n in ('Varek','Mimik'):
  o=get(n);m=o.data
  res[n]=[list(o.dimensions),[list(m.vertices[i].co) for i in [0,32,64,100,-1,-320,-450]],[(g.name,sum(1 for v in m.vertices if v.groups and v.groups[0].group==g.index)) for g in o.vertex_groups][:6]]
  if n=='Mimik':res['keys']=[(k.name,k.value) for k in m.shape_keys.key_blocks]
 return res

def speak(wav=None,cues=None):
 import wave,array
 sc=bpy.context.scene;keys=get('Mimik').data.shape_keys;keys.animation_data_create()
 amps=[];rate=24;keys.animation_data.use_nla=False
 if wav:
  path=Path(wav)
  if not path.is_absolute() or path.suffix.lower()!='.wav' or not path.is_file():raise ValueError('Absolute WAV path required')
  with wave.open(str(path),'rb') as w:
   if w.getsampwidth()!=2 or w.getnchannels()>2 or w.getnframes()>600*w.getframerate():raise ValueError('16-bit mono/stereo PCM, max 600 seconds')
   while True:
    data=array.array('h',w.readframes(round(w.getframerate()/rate)))
    if not data:break
    amps.append(sqrt(sum(x*x for x in data)/len(data)))
  peak=max(120,max(amps));amps=[max(0,min(1,(a-90)/peak))**.62 for a in amps]
  ed=sc.sequence_editor_create()
  for st in list(ed.strips):
   if st.name=='Varek_Sprache':ed.strips.remove(st)
  ed.strips.new_sound('Varek_Sprache',str(path),1,1)
  sc.render.use_sequencer=False
 demo=not wav and not cues
 if demo:cues=[dict(start=(i*6+3)/24,end=(i*6+9)/24,shape=n) for i,n in enumerate('MBP AA L I SZ O FV E TD U KG AA'.split())]
 end=max([len(amps)+2,2]+[ceil(c['end']*24)+3 for c in cues or []])
 a=bpy.data.actions.new('Varek_SpeechDemo' if demo else 'Varek_Speech');a.use_fake_user=True;keys.animation_data.action=a
 for j in range(end):
  vals={};t=j/24
  if cues:
   for c in cues:
    if c['start']<=t<c['end'] and c['shape']!='Rest':
     vals[c['shape']]=min(1,(t-c['start'])*17+.38,(c['end']-t)*17);break
  elif j<len(amps):vals['jawOpen']=.74*amps[j]+.26*amps[max(0,j-1)]
  blink=max(0,1-abs(j%87-28)/2)
  vals.update({'blink.L':blink,'blink.R':blink,'nasalFlare':.46*sin(pi*j/24)**2,'gazeLR':.48*sin(j*.1),'gazeUD':.36*sin(j*.15),'browRaise':.44*sin(pi*j/39)**2,'cheekLift':.27*sin(pi*j/31)**2})
  for k in list(keys.key_blocks)[1:]:
   k.value=vals.get(k.name,0) if j not in (0,end-1) else 0;k.keyframe_insert(data_path='value',frame=j+1)
 for l in a.layers:
  for st in l.strips:
   for bag in st.channelbags:
    for c in bag.fcurves:
     for kp in c.keyframe_points:kp.interpolation='LINEAR'
 if cues:blend_phonemes(a)
 nasal_curve(a)
 sc.frame_end=max(sc.frame_end,end);sc.frame_set(1)
 return {'action':a.name,'frames':end,'wav':wav,'cues':len(cues or []),'channels':len(keys.key_blocks)-1}
def joints():
 f=get("Mimik");m=mat("Oral",(.009,.004,.014),0,.87)
 f.data.materials.append(m)
 for poly in f.data.polygons:
  if 3264<=poly.vertices[0]<3456:poly.material_index=len(f.data.materials)-1
 for k in ("blink.L","blink.R"):
  b=f.data.shape_keys.key_blocks[k]
  for i in range(3552,3872):
   p=b.data[i].co;s=1 if p.x>0 else -1
   if (s==1)==k.endswith(".L"):
    p.x+=s*.003;p.y-=.005;p.z+=.002
 r=get('Krythar');o=get('Varek');sc=bpy.context.scene
 active(r);bpy.ops.object.mode_set(mode='EDIT');eb=r.data.edit_bones
 specs=[('forearm','upper_arm','elbow',.066),('shin','thigh','knee',.077),('hand','forearm','wrist',.048)]
 for c in ('.L','.R'):
  for distal,prox,joint,radius in specs:
   b=eb[distal+c];a=eb.new(joint+c);a.head=b.head.copy();a.tail=b.head.lerp(b.tail,.32);a.roll=b.roll;a.parent=eb[prox+c]
   if joint=='wrist':b.parent=a
 bpy.ops.object.mode_set(mode='OBJECT')
 tally={}
 for c in ('.L','.R'):
  for distal,prox,joint,radius in specs:
   n=joint+c;pb=r.pose.bones[n];group=o.vertex_groups.new(name=n);tally[n]=0
   if joint!='wrist':
    co=pb.constraints.new('COPY_ROTATION');co.target=r;co.subtarget=distal+c;co.owner_space='LOCAL';co.target_space='LOCAL';co.influence=.5
   for v in o.data.vertices:
    src=o.vertex_groups[v.groups[0].group]
    if src.name not in (distal+c,prox+c):continue
    u=abs(v.co.z-pb.bone.head_local.z)/radius
    if u>=1:continue
    f=.81*(1-u*u*(3-2*u))
    src.add([v.index],1-f,'REPLACE');group.add([v.index],f,'REPLACE');tally[n]+=1
 for tr in r.animation_data.nla_tracks:tr.mute=True
 for a in list(bpy.data.actions):
  if not a.get('kr_kind'):continue
  r.animation_data.action=a;dur=int(a.frame_range[1])-1
  for j in range(dur+1):
   t=j/dur;ph=t*tau;g=sin(pi*t)**2
   for s,c in [(1,'.L'),(-1,'.R')]:
    k=a['kr_kind'];amp={'walk':9,'run':15,'idle':3}.get(k,5)
    flex=s*amp*sin(ph-.65)+g*(-18 if k=='investigate' and s==1 else 20 if k=='emote' and s==-1 else 2)
    key_bone(r,'wrist'+c,j+1,(flex,s*amp*.54*cos(ph),s*(5+4*sin(ph))))
 r.animation_data.action=bpy.data.actions['Varek_Investigate'];sc.frame_set(37)
 saved=save_pose({'armature':r.name,'pose':'Varek_ResonanceScan'})
 r.animation_data.action=None
 for tr in r.animation_data.nla_tracks:tr.mute=False
 sc.frame_set(1);return dict(weights=tally,pose=saved,bones=len(r.data.bones))

def hem():
 o=get('Varek')
 for v in o.data.vertices:
  x,y,z=v.co
  if o.vertex_groups[v.groups[0].group].name!='pelvis' or z>=1.13:continue
  t=max(0,(1.11-z)/.163)
  v.co.z+=.072*t;v.co.y*=1+.09*t
  w=.78*t*min(1,abs(x)/.07)
  if w>0:
   o.vertex_groups['pelvis'].add([v.index],1-w,'REPLACE')
   o.vertex_groups['thigh'+('.L' if x>0 else '.R')].add([v.index],w,'REPLACE')
 return inspect_asset({'object':'Varek'})
def audio_test():
 import array,wave,tempfile
 with tempfile.TemporaryDirectory() as tmp:
  p=Path(tmp)/'test.wav'
  with wave.open(str(p),'wb') as w:
   w.setparams((1,2,24000,0,'NONE','NONE'))
   w.writeframes(array.array('h',(int(8000*sin(j*.07)) if 6000<j<18000 else 0 for j in range(24000))).tobytes())
  result=speak(str(p));data=[]
  for j in (2,12,24):
   bpy.context.scene.frame_set(j);data.append(get('Mimik').data.shape_keys.key_blocks['jawOpen'].value)
  return dict(samples=data,passed=data[0]==data[2]==0 and data[1]>.8)
def laugh():
 from mathutils import Euler
 sc=bpy.context.scene;r=get('Krythar');f=get('Mimik');keys=f.data.shape_keys
 smile=f.shape_key_add(name='smile',from_mix=False);smile.value=0
 for i in range(3072,3456):
  p=smile.data[i].co;u=p.x/.045
  p.x*=1.24;p.z+=.015*u*u+.002;p.y+=.004*u*u
 fa=bpy.data.actions.new('Varek_LaughFace');fa.use_fake_user=True
 ad=keys.animation_data;ad.action=fa
 a=new_action(r,'Varek_Laugh','laugh');r.animation_data.use_nla=False
 for j in range(65):
  t=j/64;env=sin(pi*t)**2;h=sum(w*exp(-((j-p)/3.45)**2) for p,w in [(16,.81),(28,1),(39,.7)])
  if j in (0,64):h=env=0
  breath=sin(t*tau);g=min(1,env*1.6)
  def pose(n,xyz,loc=(0,0,0)):
   b=r.pose.bones[n].bone.matrix_local.to_3x3();q=(b.transposed()@Euler(tuple(radians(x) for x in xyz)).to_matrix()@b).to_euler()
   key_bone(r,n,j+1,[degrees(x) for x in q],b.transposed()@V(loc))
  key_root(r,j+1,[0,0,0],[0,0,0])
  pose('pelvis',(0,0,0),(.016*breath,0,-.013*g-.036*h))
  pose('spine',(3-8*g+14*h,3*breath,4*env))
  pose('head',(3-13*g-5*h,6*g,-6*breath))
  pose('Nal',(0,0,0),(.022+.052*h,0,0))
  for s,c in [(1,'.L'),(-1,'.R')]:
   pose('plant'+c,(0,0,0));pose('foot'+c,(0,0,0))
   pose('upper_arm'+c,(-14*g-9*h,-s*(4+9*g+4*h),s*3*g),(0,0,.017*h))
   pose('forearm'+c,(-10-36*g-13*h,0,-s*19*g))
   pose('wrist'+c,(9*h-6*g,0,s*7*g));pose('hand'+c,(6*h,0,s*19))
   for i in range(4):pose('digit'+str(i)+c,(2*(i-2),s*(5+12*h),0))
   pose('plicae'+c,(11*h,0,-s*9*g))
  values={'smile':g,'jawOpen':.15*g+.69*h,'blink.L':.96*h,'blink.R':.96*h,'nasalFlare':.75*h,'cheekLift':.72*g,'browRaise':.4*g}
  for k in list(keys.key_blocks)[1:]:
   k.value=values.get(k.name,0);k.keyframe_insert(data_path='value',frame=j+1)
 finalize_action(r,a,1,65,False)
 r.animation_data.action=None;r.animation_data.use_nla=True;ad.action=None;ad.use_nla=True
 for data,action,start in [(r.animation_data,a,105),(ad,bpy.data.actions['Varek_SpeechDemo'],1),(ad,fa,105)]:
  tr=data.nla_tracks.new();tr.name=action.name;strip=tr.strips.new(action.name,start,action);strip.extrapolation='NOTHING'
 sc.frame_end=169;sc.timeline_markers.new('Varek_Laugh',frame=105)
 states=json.loads(r[STATE_KEY]);states['laugh']=a.name;r[STATE_KEY]=json.dumps(states)
 sc.frame_set(133);peak=keys.key_blocks['jawOpen'].value;sc.frame_set(1)
 return dict(action=a.name,face=fa.name,peak=peak,frames=[105,169],states=states)

def membrane():
 f=get('Mimik');keys=f.data.shape_keys;seen=set()
 for poly in f.data.polygons:
  if not f.data.materials[poly.material_index].name.startswith('Retina'):continue
  for i in poly.vertices:
   if i in seen:continue
   seen.add(i);s=1 if f.data.vertices[i].co.x>0 else -1
   p=keys.key_blocks['blink.L' if s>0 else 'blink.R'].data[i].co
   p.x-=s*.011;p.y+=.018
 return {'retract':len(seen)}
def eye_fold():
 f=get('Mimik');keys=f.data.shape_keys;bs=keys.key_blocks
 assert len(f.data.vertices)==3872
 tags={i:f.data.materials[p.material_index].name for p in f.data.polygons for i in p.vertices}
 count=0
 for i,v in enumerate(bs[0].data):
  x,y,z=v.co*1000;s=1 if x>0 else -1
  retina=tags[i].startswith('Retina')
  if not (i>=3552 or retina or (tags[i] in ('Graphit','Elektrum') and z>1850 and i<3072)):continue
  count+=1
  u=(.83*(abs(x)-68)+.56*(y+122))/1.0025
  mid=1915+.39*u
  for side in ('.L','.R'):
   for name,k in [('blink',1),('squint',.48)]:
    p=bs[name+side].data[i];p.co=v.co
    if (s==1)!=(side=='.L'):continue
    shift=11 if retina else 9 if i>=3552 else 4
    p.co.x-=s*.56*shift*k*.001;p.co.y+=.83*shift*k*.001
    p.co.z+=k*.001*(.92*(mid-z)+4*(1-min(1,(u/60)**2)))
 a=bpy.data.actions['Varek_LaughFace']
 changed=[]
 for layer in a.layers:
  for strip in layer.strips:
   for bag in strip.channelbags:
    for c in bag.fcurves:
     if 'blink.' in c.data_path:
      for p in c.keyframe_points:
       p.co.y=.36*max(0,(sum(w*exp(-((p.co.x-1-t)/3.45)**2) for t,w in [(16,.81),(28,1),(39,.7)]))) if 1<p.co.x<65 else 0
      c.update();changed.append(c.data_path)
 assert len(changed)==2
 sc=bpy.context.scene;sc.frame_set(133);peak=bs['blink.L'].value;sc.frame_set(1)
 return dict(vertices=count,curves=changed,peak=peak)


def compound():
 import numpy as np
 f=get('Mimik');me=f.data;sc=bpy.context.scene;sc.frame_set(1)
 keys=me.shape_keys.key_blocks
 bm=bmesh.new();bm.from_mesh(me);bm.verts.ensure_lookup_table()
 old={i for i in range(288)}|set(range(3552,3872))
 for poly in me.polygons:
  tag=me.materials[poly.material_index].name
  if tag.startswith('Retina') or (tag in ('Graphit','Elektrum') and poly.center.z>1.85 and poly.vertices[0]<3072):old.update(poly.vertices)
 assert len(old)==2740 and len(me.vertices)==3872
 bmesh.ops.delete(bm,geom=[bm.verts[i] for i in old],context='VERTS')
 # Packed albedo, continuous smooth surface without bump or displacement
 w,h=1024,512
 Y,X=np.mgrid[0:h,0:w];x=X/46.;y=Y/46.
 best=np.full_like(x,10.);rgb=np.zeros((h,w,4),dtype=np.float32)
 for odd in [0,1]:
  i=np.round((x-1.5*odd)/3);j=np.round(y/sqrt(3)-.5*odd)
  u=x-3*i-1.5*odd;v=y-sqrt(3)*(j+.5*odd)
  dist=np.maximum(np.abs(v),.8660254*np.abs(u)+.5*np.abs(v))
  mask=dist<best;best=np.minimum(best,dist)
  a=.72+.15*np.sin(71*i+43*j+odd*6)+.08*np.cos(j*2.7)+.09*v-.04*u
  a*=.28+.72*np.clip((.868-dist)*14,0,1)
  for k,t in enumerate((a,.44*a**1.3,.043*a**2)):rgb[:,:,k][mask]=t[mask]
 rgb[:,:,3]=1
 im=bpy.data.images.new('Waben • Bernstein',width=w,height=h);im.colorspace_settings.name='sRGB'
 rgb[:,:,:3]=np.power(np.clip(rgb[:,:,:3],0,1),1/2.2)
 im.pixels.foreach_set(rgb.ravel());im.update();im.pack()
 m=mat('Facettenretina',(.85,.38,.04),.35,.27,.68)
 nt=m.node_tree;p=nt.nodes.get('Principled BSDF');tex=nt.nodes.new('ShaderNodeTexImage');tex.image=im;tex.location=(-370,120)
 for pin in ('Base Color','Emission Color'):nt.links.new(tex.outputs['Color'],p.inputs[pin])
 me.materials.append(m);gold=len(me.materials)-1
 skin=me.materials.find('Basalt');rim=me.materials.find('Graphit')
 uv=bm.loops.layers.uv.active;vg=bm.verts.layers.deform.verify()
 layers={k.name:bm.verts.layers.shape.get(k.name) for k in keys}
 assert all(layers.values()),str(layers)
 profile=[(1762,17,28,-66),(1778,46,57,-58),(1810,68,96,-34),(1860,101,129,-12),(1915,122,151,6),(1985,126,161,35),(2042,101,139,69),(2086,60,91,104),(2100,21,36,126)]
 def point(t,z):
  a,b=next((a,b) for a,b in zip(profile,profile[1:]) if z<=b[0]+1e-5)
  rx,ry,cy=[a[k]+(b[k]-a[k])*(z-a[0])/(b[0]-a[0]) for k in (1,2,3)]
  return V((rx*sin(t),cy-ry*cos(t),z))*.001
 columns=[];coords={};N=128
 for i in range(N):
  t=(i-N//2)*tau/N;s=1 if t>=0 else -1
  u=(abs(i-N//2)-12.5)/10.5
  c=1913+22*max(-1,min(1,u));d=29*max(.0003,1-u*u)**.64 if abs(u)<=1 else .6
  def rows(close):
   l=c-d*(1-.955*close)+3*close;h=c+d*(1-.955*close)+3*close
   return [1762,1778,1810,1840]+[1840+(l-1840)*k/5 for k in range(1,6)]+[l+(h-l)*k/12 for k in range(1,13)]+[h+(1985-h)*k/5 for k in range(1,6)]+[2042,2086,2100]
  col=[]
  for j,(z,zc) in enumerate(zip(rows(0),rows(1))):
   pos=point(t,z);v=bm.verts.new(pos);col.append(v);v[vg][f.vertex_groups['head'].index]=1
   coords[v]=(t,z,c,u)
   for n,ly in layers.items():
    p=pos.copy()
    if n.startswith(('blink','squint')) and n.endswith('.L' if s==1 else '.R') and abs(u)<1.1:
     p=point(t,zc if n.startswith('blink') else .55*z+.45*zc)
    elif n in ('jawOpen','AA','E','I','O','U','MBP','FV','L','SZ','TD','KG') and z<1840:
     p.z+=-.026*dict(jawOpen=1,AA=.92,E=.44,I=.23,O=.77,U=.36,MBP=-.11,FV=.16,L=.51,SZ=.11,TD=.32,KG=.62)[n]*min(1,(1840-z)/44)
    elif n.startswith('gaze') and abs(u)<1 and 5<j<24:
     amt=(1-u*u)*sin(pi*(j-5)/19)
     p=point(t+.016*amt if n=='gazeLR' else t,z+1.6*amt if n=='gazeUD' else z)
    v[ly]=p
  columns.append(col)
 def patch(vs,idx):
  face=bm.faces.new(vs);face.material_index=idx;face.smooth=True
  for loop in face.loops:
   t,z,c,u=coords[loop.vert]
   loop[uv].uv=(.5+.47*u,.5+(z-c)/65) if idx==gold else (.5+t/tau,(z-1760)/345)
 for i,a in enumerate(columns):
  b=columns[(i+1)%N];mid=abs(i+.5-N//2)
  for j in range(len(a)-1):
   idx=skin
   if 2<mid<23 and 8<=j<20:idx=gold if j not in (8,19) else rim
   patch([a[j],b[j],b[j+1],a[j+1]],idx)
 for k in (0,-1):
  ring=[col[k] for col in columns]
  if k==0:ring.reverse()
  for i in range(1,N-1):patch([ring[0],ring[i],ring[i+1]],skin)
 bm.to_mesh(me);bm.free();me.update()
 return dict(skull=N*len(columns[0]),removed=len(old),faces=sum(p.material_index==gold for p in me.polygons),keys=len(keys),quality=quality(f))

def retina():
 import numpy as np
 f=get('Mimik');me=f.data
 m=bpy.data.materials['Facettenretina'];p=m.node_tree.nodes.get('Principled BSDF')
 p.inputs['Roughness'].default_value=.38;p.inputs['Metallic'].default_value=.18
 im=next(n.image for n in m.node_tree.nodes if n.type=='TEX_IMAGE')
 w,h=im.size
 a=np.empty(w*h*4,dtype=np.float32);im.pixels.foreach_get(a);a=a.reshape(h,w,4)
 Y,X=np.mgrid[0:h,0:w];x=X/46.;y=Y/46.;best=np.full_like(x,10.)
 for odd in [0,1]:
  u=x-3*np.round((x-1.5*odd)/3)-1.5*odd;v=y-sqrt(3)*(np.round(y/sqrt(3)-odd*.5)+odd*.5)
  best=np.minimum(best,np.maximum(np.abs(v),.8660254*np.abs(u)+.5*np.abs(v)))
 a[:,:,:3]*=(.41+.59*np.clip((.855-best)*12,0,1))[:,:,None]
 im.pixels.foreach_set(a.ravel());im.update();im.pack()
 bm=bmesh.new();bm.from_mesh(me);idx=me.materials.find('Facettenretina')
 edges=[e for e in bm.edges if sum(g.material_index==idx for g in e.link_faces)==1]
 shared=sum(len(e.link_faces)==2 for e in edges);bm.free()
 assert len(edges)==shared and shared>0
 return dict(shared=shared,packed=bool(im.packed_file),shapes=len(me.shape_keys.key_blocks)-1)

def oral():
 f=get('Mimik');me=f.data;sc=bpy.context.scene;sc.frame_set(1)
 bm=bmesh.new();bm.from_mesh(me);bm.verts.ensure_lookup_table()
 assert len(bm.verts)==4844
 lookup={}
 for v in bm.verts:
  x,y,z=v.co*1000
  for j,(h,rx,ry,cy) in enumerate([(1762,17,28,-66),(1778,46,57,-58),(1810,68,96,-34),(1840,87.8,115.8,-20.8)]):
   if abs(z-h)<.001 and abs((x/rx)**2+((y-cy)/ry)**2-1)<.0002:
    lookup[(round(atan2(x/rx,(cy-y)/ry)*128/tau)+64)%128-64,j]=v
 assert len(lookup)==512,len(lookup)
 def skull(i,j):return lookup[i,j]
 assert abs(skull(0,2).co.y+.13)<.0001, str(skull(0,2).co)
 n=23;half=2*n+2
 outer=[skull(i,1) for i in range(-n,n+1)]+[skull(n,2)]+[skull(i,3) for i in range(n,-n-1,-1)]+[skull(-n,2)]
 remove={skull(i,2) for i in range(-n+1,n)}
 for poly in me.polygons:
  tag=me.materials[poly.material_index].name
  if tag in ('Sprechsaum','Oral') or (tag=='Graphit' and poly.center.z<1.838):remove.update(bm.verts[i] for i in poly.vertices)
 assert len(remove)>=429,len(remove)
 skin=me.materials.find('Basalt');lip=me.materials.find('Sprechsaum');inside=me.materials.find('Oral')
 assert min(skin,lip,inside)>=0
 # Coarse lower jaw motion follows a hinge below the plicae.
 controls={'jawOpen':(1,0),'AA':(.92,.03),'E':(.39,.17),'I':(.20,.20),'O':(.72,-.38),'U':(.36,-.54),'MBP':(-.042,0),'FV':(.12,.06),'L':(.47,.04),'SZ':(.095,.12),'TD':(.27,.1),'KG':(.58,-.06)}
 layers={k.name:bm.verts.layers.shape[k.name] for k in me.shape_keys.key_blocks}
 for i in range(-64,64):
  for j in range(4):
   v=skull(i,j);x,y,z=v.co*1000
   for name,(a,w) in controls.items():
    k=max(0,a)*max(0,min(1,(1840-z)/48))*max(.14,min(1,(35-y)/112))
    v[layers[name]]=v.co+V((0,.007*k,-.025*k))
   if j==3:
    v[layers['smile']]=v.co+V((0,-.001,.004))*exp(-((abs(x)-54)/19)**2)
 bmesh.ops.delete(bm,geom=list(remove),context='VERTS')
 deform=bm.verts.layers.deform.verify();uv=bm.loops.layers.uv.active
 uvmap={v:V((.5+v.co.x*2.7,(v.co.z-1.76)*2.6)) for v in outer}
 def patch(vs,material):
  poly=bm.faces.new(vs);poly.material_index=material;poly.smooth=True
  for loop in poly.loops:loop[uv].uv=uvmap[loop.vert]
 def xy(t,z):
  if z<1810:rx,ry,cy=68+.6875*(z-1810),96+1.21875*(z-1810),-34+.75*(z-1810)
  else:rx,ry,cy=68+.66*(z-1810),96+.66*(z-1810),-34+.44*(z-1810)
  return V((rx*sin(t),cy-ry*cos(t),z))
 def oralpoint(i,r,name):
  side=1 if i>half-1 else -1
  u=1-abs(i-(half-1))/(n+1)
  t=u*.59;g=max(0,1-u*u)**.66
  a,w=controls.get(name,(0,0));sm=name=='smile';lift=name=='cheekLift'
  upper=side>0
  dz=(1.04+max(-.04,a)*(3.6 if upper else 22))*side*g
  if name=='MBP':dz=side*.09*g
  if name=='FV' and not upper:dz=-.9*g
  z0=1816+2.6*u*u
  t1=t*(1+w+.14*sm)
  z=z0+dz-4.1*max(0,a)*u*u+sm*(1+10*u*u)+lift*1.3*u*u
  # The skin, lip seam and cavity share their edge loops.
  if r<=1:
   anchor=outer[i];base=anchor.co*1000;posed=anchor[layers[name]]*1000
   angle=atan2(base.x/(46 if base.z<1800 else 68 if base.z<1820 else 87.8),(( -58 if base.z<1800 else -34 if base.z<1820 else -20.8)-base.y)/(57 if base.z<1800 else 96 if base.z<1820 else 115.8))
   p=xy(angle*(1-r)+t1*r,base.z*(1-r)+(z0+side*1.04*g)*r)
   p+=(posed-base)*(1-r);p.z+=r*(z-z0-side*1.04*g)
   p.y+=r*r*(max(0,a)*(0 if upper else 5)*g+1.2*sm*u*u)+.8*r**12
  else:
   dep=r-1
   p=oralpoint(i,1,name)*1000
   p.x*=1-.24*dep;p.y+=dep*24;p.z+=dep*(.38*(1816-z)-6*max(a,0))
  return p*.001
 last=outer
 for r,idx in [(.22,skin),(.46,skin),(.68,skin),(.84,skin),(.925,skin),(1,lip),(1.095,inside),(1.34,inside),(2,inside)]:
  row=[]
  for i in range(len(outer)):
   p=oralpoint(i,r,'Basis');v=bm.verts.new(p);v[deform][f.vertex_groups['head'].index]=1
   for name,ly in layers.items():v[ly]=oralpoint(i,r,name) if name in controls or name in ('smile','cheekLift') else p
   row.append(v);uvmap[v]=uvmap[outer[i]].lerp(V((.5,.146)),r*.39)
  for i in range(len(row)):patch([last[i-1],last[i],row[i],row[i-1]],idx)
  last=row
 for i in range(-1,half-1):
  vs=[last[i],last[i+1],last[2*half-3-i],last[(2*half-2-i)%(2*half)]]
  patch(list(dict.fromkeys(vs)),inside)
 bm.to_mesh(me);bm.free();me.update()
 return quality(f)


def facial_curves(a):
 return {c.data_path.split('"')[1]:c for l in a.layers for st in l.strips for bag in st.channelbags for c in bag.fcurves}
def blend_phonemes(a):
 curves=facial_curves(a)
 for name in 'AA E I O U MBP FV L SZ TD KG'.split():
  c=curves[name];points=c.keyframe_points
  vals=[p.co.y for p in points]
  for j,p in enumerate(points):
   if 0<j<len(vals)-1:
    p.co.y=.24*vals[j-1]+.46*vals[j]+.30*vals[j+1]
    p.interpolation='BEZIER';p.handle_left_type=p.handle_right_type='AUTO_CLAMPED'
  c.update()
def articulate():
 f=get('Mimik');keys=f.data.shape_keys.key_blocks
 bm=bmesh.new();bm.from_mesh(f.data)
 inner=f.data.materials.find('Oral');lip=f.data.materials.find('Sprechsaum')
 bound=[e for e in bm.edges if {p.material_index for p in e.link_faces}=={inner,lip}]
 assert len(bound)==96
 ring={v for e in bound for v in e.verts}
 seen=set();rows=[]
 for j in range(6):
  rows.append([v.index for v in ring]);seen.update(ring)
  ring={e.other_vert(v) for v in ring for e in v.link_edges if all(p.material_index!=inner for p in e.link_faces)}-seen
 oralids={v.index for p in bm.faces if p.material_index==inner for v in p.verts}
 bm.free()
 influence={i:w for row,w in zip(rows,[1,.93,.8,.54,.27,.11]) for i in row}
 influence.update({i:1 for i in oralids})
 for i,w in influence.items():
  x,y,z=keys[0].data[i].co*1000
  u=min(1,abs(x)/40)
  for n,squeeze,spread in [('O',.32,1),('U',.34,.66),('AA',.13,.14),('jawOpen',.08,.14)]:
   p=keys[n].data[i].co
   p.x*=1-squeeze*w
   dz=p.z-z*.001
   p.z+=w*spread*(.004*max(0,1-u*u)-.007*u*u)
   p.y-=.0015*w*spread*u*u
  p=keys['smile'].data[i].co
  p.x-=.004*w*u*(1 if x>0 else -1);p.z+=.002*w*u*u
  p=keys['FV'].data[i].co
  if z<1816+2.6*u*u:p.y+=.002*w;p.z+=.001*w
 blend_phonemes(bpy.data.actions['Varek_SpeechDemo'])
 cr=facial_curves(bpy.data.actions['Varek_LaughFace'])
 for n,offset in [('smile',2),('cheekLift',1)]:
  pts=cr[n].keyframe_points
  values=[p.co.y for p in pts]
  for j,p in enumerate(pts):
   p.co.y=values[min(len(pts)-1,j+offset)] if j else 0
  cr[n].update()
 sc=bpy.context.scene
 gaps={}
 for j in (1,7,13,25,37,61,121,133,144):
  sc.frame_set(j)
  zs=[sum((k.data[i].co.z-keys[0].data[i].co.z)*k.value for k in list(keys)[1:])+keys[0].data[i].co.z for i in rows[0] if abs(keys[0].data[i].co.x)<.001]
  gaps[j]=round(1000*(max(zs)-min(zs)),2)
 sc.frame_set(1)
 return dict(opening_mm=gaps,shared_edges=96)
def reel(out):
 import subprocess
 sc=bpy.context.scene;studio({'view':'face'});render_settings(400)
 sc.render.use_persistent_data=True;sc.cycles.samples=2;cam=sc.camera
 target=get('Krythar').pose.bones['head']
 frames=list(range(177,249))+list(range(1,79))+list(range(105,170))
 for j,t in enumerate(frames):
  sc.frame_set(t)
  center=target.matrix@target.bone.matrix_local.inverted()@V((0,-.125,1.85) if t>=177 else (0,-.045,1.918))
  cam.location=center+V((.5 if t<79 or t>=177 else 1.65,-4,.04));aim(cam,center);cam.data.ortho_scale=.152 if t>=177 else .49
  sc.render.filepath=str(out/('m%03d.png'%j));bpy.ops.render.render(write_still=True)
 p=out/'Mimik.mp4'
 subprocess.run([r'C:\ffmpeg\bin\ffmpeg.exe','-loglevel','error','-framerate','24','-i',str(out/'m%03d.png'),'-c:v','libx264','-pix_fmt','yuv420p','-crf','16','-movflags','+faststart',str(p)],check=True)
 return dict(path=str(p),frames=len(frames),size=p.stat().st_size)
def round_vowels():
 f=get('Mimik');keys=f.data.shape_keys.key_blocks
 for n,amp in [('O',1),('U',.6)]:
  for i,v in enumerate(keys[n].data):
   x,y,z=keys[0].data[i].co*1000
   if 1790<z<1838 and y<-85 and abs(x)<55 and abs(v.co.x-x*.001)>.000001:
    v.co.z+=amp*.005*(min(1,(x/39)**2)-.82)*max(0,1-((z-1817)/22)**2)
   elif abs(x)<.01 and y<-85 and 1790<z<1838:
    v.co.z-=amp*.0041*max(0,1-((z-1817)/22)**2)
 return {'vowels':['O','U']}

def oral_check():
 f=get('Mimik');bm=bmesh.new();bm.from_mesh(f.data)
 inner=f.data.materials.find('Oral');lip=f.data.materials.find('Sprechsaum')
 bound=[e for e in bm.edges if {p.material_index for p in e.link_faces}=={inner,lip}]
 ids=sorted({v.index for e in bound for v in e.verts if abs(v.co.x)<.001})
 flips=sum(not e.is_contiguous for e in bm.edges)
 bm.free()
 assert len(ids)==2
 sc=bpy.context.scene
 result={'seam':len(bound),'winding_errors':flips}
 for name,first,last in [('SpeechDemo',1,78),('Laugh',105,169)]:
  gaps=[]
  for t in range(first,last+1):
   sc.frame_set(t)
   ob=f.evaluated_get(bpy.context.evaluated_depsgraph_get())
   x,y=[ob.data.vertices[i].co.copy() for i in ids]
   gaps.append(round(1000*(x-y).length,3))
  result[name]=dict(mm=gaps,peaks=[i+first for i in range(1,len(gaps)-1) if gaps[i]>gaps[i-1] and gaps[i]>=gaps[i+1] and gaps[i]>10])
 return result

def nasal_curve(a):
 curves=facial_curves(a);c=curves['nasalFlare']
 env=[sum(curves[n].evaluate(pt.co.x)*amp for n,amp in zip('jawOpen AA E I O U FV L SZ TD KG'.split(),[1,1,.48,.21,.76,.41,.13,.5,.13,.31,.66]) if n in curves) for pt in c.keyframe_points]
 for i,pt in enumerate(c.keyframe_points):
  strength=sum(env[max(0,min(i+j,len(env)-1))]*w for j,w in [(-2,.13),(-1,.23),(0,.32),(1,.21),(2,.11)])
  pt.co.y=.055+.32*sin(pi*i/72)**2+.29*strength
  pt.interpolation='BEZIER';pt.handle_left_type=pt.handle_right_type='AUTO_CLAMPED'
 c.update()
def nose():
 sc=bpy.context.scene;sc.frame_set(1);f=get('Mimik');me=f.data;keys=me.shape_keys
 assert len(me.vertices)==5207
 bm=bmesh.new();bm.from_mesh(me);bm.verts.ensure_lookup_table()
 old={v for p in bm.faces if me.materials[p.material_index].name=='Graphit' for v in p.verts if 1.84<v.co.z<1.871 and abs(v.co.x)<.024 and v.co.y<-.134}
 assert len(old)==96,len(old)
 grid={}
 for v in bm.verts:
  if v in old:continue
  x,y,z=v.co*1000
  if y> -125 or z<1839.99 or z>1872:continue
  rx=87.8+.66*(z-1840) if z<1860 else 101+21*(z-1860)/55
  if abs(x)>rx:continue
  i=round(asin(x/rx)*128/tau)
  if abs(i)>4 or abs(rx*sin(i*tau/128)-x)>.002:continue
  u=(abs(i)-12.5)/10.5;c=1913+22*max(-1,u);d=29*max(.0003,1-u*u)**.64 if abs(u)<=1 else .6
  j=round((z-1840)*5/(c-d-1840))
  if 0<=j<=3 and abs(z-1840-(c-d-1840)*j/5)<.002:grid[i,j]=v
 assert len(grid)==36,str(grid.keys())
 holes=[]
 for i in (-3,-1,1,3):
  holes.append([grid[i+x,j] for x,j in [(-1,0),(0,0),(1,0),(1,1),(1,2),(1,3),(0,3),(-1,3),(-1,2),(-1,1)]])
  old.update([grid[i,1],grid[i,2]])
 bmesh.ops.delete(bm,geom=list(old),context='VERTS')
 skin=me.materials.find('Basalt');dark=me.materials.find('Graphit')
 cavity=mat('Atemkanal',(.006,.011,.021),.04,.8)
 me.materials.append(cavity);deep=len(me.materials)-1
 layers={k.name:bm.verts.layers.shape[k.name] for k in keys.key_blocks}
 uv=bm.loops.layers.uv.active;vg=bm.verts.layers.deform.verify()
 def patch(vs,m):
  poly=bm.faces.new(vs);poly.material_index=m;poly.smooth=True
  for l in poly.loops:
   x,y,z=l.vert.co;l[uv].uv=(.5+7*x,(z-1.837)*20+(y+.14)*2)
 edges=[]
 for i,border in zip((-3,-1,1,3),holes):
  s=1 if i>0 else -1
  prev=border
  for mix,width,height,depth,flare,m in [(.65,2.4,10.6,.12,.43,skin),(1,1.68,9.9,.36,.91,skin),(1,1.44,9.4,1.35,.86,dark),(1,1.22,8.7,3.8,.53,deep),(1,.82,7,7,.21,deep)]:
   row=[]
   for j,anchor in enumerate(border):
    angle=(j-1)*tau/10
    q=sin(angle);h=-cos(angle)
    z=(1853 if abs(i)==3 else 1855)+h*height
    x=i*4.68-s*h*1.68+q*width
    y=-12-.44*(1860-z)-(129-.66*(1860-z))*sqrt(1-(x/(101-.66*(1860-z)))**2)+depth
    co=anchor.co.lerp(V((x,y,z))*.001,mix)
    v=bm.verts.new(co);v[vg][f.vertex_groups['head'].index]=1
    for name,l in layers.items():
     v[l]=co+(anchor[l]-anchor.co)*(1-mix)
     if name=='nasalFlare':v[l]+=V((q*flare+s*.1*flare,.12*flare,h*.52*flare))*.001
    row.append(v)
   for j in range(10):patch([prev[j-1],prev[j],row[j],row[j-1]],m)
   if depth==.36:edges.extend(row)
   prev=row
  patch(prev,deep)
 assert all(v.is_manifold for v in edges)
 bm.to_mesh(me);bm.free();me.update()
 nasal_curve(bpy.data.actions['Varek_SpeechDemo'])
 for pt in facial_curves(bpy.data.actions['Varek_LaughFace'])['nasalFlare'].keyframe_points:pt.co.y*=.68
 ad=keys.animation_data
 a=bpy.data.actions.new('Varek_Breath');a.use_fake_user=True;ad.action=a
 k=keys.key_blocks['nasalFlare']
 for j in range(73):
  k.value=.055+.41*sin(pi*j/72)**2;k.keyframe_insert(data_path='value',frame=j+1)
 ad.action=None
 tr=ad.nla_tracks.new();tr.name='Atmung';strip=tr.strips.new(a.name,79,a);strip.extrapolation='NOTHING';strip.frame_end=104
 sc.frame_set(1)
 return dict(removed=96,shared=len(edges),quality=quality(f))

def breathing():
 sc=bpy.context.scene;r=get('Krythar');keys=get('Mimik').data.shape_keys
 for ad,n in [(r.animation_data,'Varek_Idle'),(keys.animation_data,'Varek_Breath')]:
  tr=ad.nla_tracks.new();tr.name='Atmung • '+n
  strip=tr.strips.new(n,177,bpy.data.actions[n]);strip.extrapolation='NOTHING'
 sc.frame_end=249;sc.timeline_markers.new('Atmung',frame=177)
 samples={}
 for t in (1,13,37,133,177,195,213,231,249):
  sc.frame_set(t)
  samples[t]=[round(keys.key_blocks[k].value,4) for k in ('nasalFlare','AA','jawOpen','smile')]
 sc.frame_set(1)
 return samples



