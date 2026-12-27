"""Architectural fit-out for the eight fixed KR podcast sets. Coordinates in metres, Y up."""
import bpy,bmesh,math,random,json
from math import sin,cos,pi,sqrt
from mathutils import Vector
from .engine import material,inspect_studio
P=pi*2
def construct(country):
 active=inspect_studio()['active']
 if not active or active['country']!=country or active['character']:raise ValueError('Expected empty presenter stage')
 from .engine import clear_country_studio
 clear_country_studio()
 rng=random.Random(137)
 palette={
 'Walnut':('67361f',.03,.46),'Wenge':('291917',.03,.54),'Oak':('b97945',0,.52),'Black':('101927',.42,.24),
 'Brass':('e6ab57',.72,.24),'Copper':('b16133',.62,.35),'Steel':('7189a1',.67,.24),'Sandstone':('cb904d',.05,.72),
 'Ivory':('edddbb',.06,.46),'Lapis':('18415b',.15,.37),'Azure':('166a81',.22,.31),'Malachite':('0f6658',.15,.25),
 'Jade':('207756',0,.49),'Leaf':('4a965f',.02,.47),'Forest':('104139',.03,.54),'Rose':('8a2942',.05,.47),
 'Coral':('c23928',.16,.33),'Ochre':('f4a91d',.33,.33),'Slate':('21374e',.16,.46),'SlateLight':('38566b',.17,.52),
 'Plaster':('cd623b',0,.81),'Clay':('974332',0,.72),'Peacock':('093545',.15,.29),'Violet':('511535',.05,.36),
 'Pearl':('fff2da',0,.35),'Lamp':('ffb24c',.06,.24,2.4),'Glow':('ffd78e',.09,.37,1.12),'Ice':('84ebe5',.13,.37,1.3),
 'Vermilion':('e0391e',.09,.44,.53),'Velvet':('251327',0,.72),'Ink':('142134',.2,.46)}
 batches={}
 def append(k,points,faces,edge=0,smooth=False):
  vs,fs=batches.setdefault((k,edge,smooth),([],[]));start=len(vs)
  vs.extend((x,-z,y) for x,y,z in points)
  fs.extend(tuple(start+j for j in f) for f in faces)
 def box(k,x,y,z,w,h,d,r=.006,angle=0):
  a,b=cos(angle),sin(angle)
  pts=[(x+u*a-v*b,y+u*b+v*a,z+t) for t in (-d/2,d/2) for u,v in ((-w/2,-h/2),(w/2,-h/2),(w/2,h/2),(-w/2,h/2))]
  append(k,pts,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],min(r,.35*min(w,h,d)))
 def line(k,a,b,z,w=.012,d=.02):
  x,y=a;u,v=b
  box(k,(x+u)/2,(y+v)/2,z,math.hypot(u-x,v-y),w,d,min(.003,w*.22),math.atan2(v-y,u-x))
 def rail(k,pts,z,w=.018,d=.025):
  # Extruded continuous moulding with mitred joints.
  vs=[];fs=[]
  for j,(x,y) in enumerate(pts):
   v=Vector(pts[min(j+1,len(pts)-1)])-Vector(pts[max(0,j-1)]);v.normalize()
   vs.extend([(x-v.y*t*w/2,y+v.x*t*w/2,z+u*d/2) for t,u in [(-1,-1),(1,-1),(1,1),(-1,1)]])
   if j:
    a=4*j
    for i in range(4):fs.append((a-4+i,a-4+(i+1)%4,a+(i+1)%4,a+i))
  n=len(vs);fs.extend([(3,2,1,0),(n-4,n-3,n-2,n-1)])
  append(k,vs,fs,min(.003,w*.23,d*.23))
 def arc(k,x,y,z,r,w=.016,d=.02,start=0,end=P):
  rail(k,[(x+r*cos(start+(end-start)*i/112),y+r*sin(start+(end-start)*i/112)) for i in range(113)],z,w,d)
 def lathe(k,x,y,z,profile,n=48,front=False):
  vs=[];fs=[]
  for j,(h,r) in enumerate(profile):
   for i in range(n):
    a=P*i/n
    vs.append((x+r*cos(a),y+r*sin(a),z+h) if front else (x+r*cos(a),y+h,z+r*sin(a)))
    if j:
     a=j*n+i;b=j*n+(i+1)%n;fs.append((a-n,b-n,b,a))
  count=len(vs);fs.extend([tuple(reversed(range(n))),tuple(range(count-n,count))])
  append(k,vs,fs,0,True)
 def disc(k,x,y,z,r,d=.034):
  lathe(k,x,y,z,[(-d/2,r*.985),(-d*.34,r),(d*.32,r),(d/2,r*.986)],20 if r<.06 else 96,True)
 def post(k,x,z,y,h,r,n=48):
  lathe(k,x,y,z,[(0,r*.98),(.003,r),(h-.003,r),(h,r*.98)],n)
 def lantern(x,y,z,r,kind='Lamp',rib=True):
  post('Brass',x,z,y+r*1.35,4,.008,10)
  lathe(kind,x,y,z,[(r*t,r*sqrt(1-(t/1.49)**2)) for t in [i*.1 for i in range(-14,15)]],40)
  for t in [-1,1]:
   post('Black',x,z,y+t*1.4*r-.017,.034,.46*r)
   post('Brass',x,z,y+t*1.4*r-.004,.008,.47*r)
  if rib:
   for j in range(-7,8):
    t=j*.17
    post('Copper',x,z,y+t*r,.0035,r*sqrt(1-(t/1.49)**2)+.002,32)
  else:
   for j in range(8):
    a=P*j/8
    post('Brass',x+r*.95*cos(a),z+r*.95*sin(a),y-r,2*r,.006,8)
   lathe('Brass',x,y,z,[(-1.85*r,.005),(-1.4*r,.45*r)],24)
 def slats(k,x,y,z,n,step,h,width):
  for j in range(n):box(k,x+(j-(n-1)/2)*step,y,z,width,h,.09,.005)
 def sides(k,x,w,z):
  for t in [-1,1]:box(k,x*t,2.45,z,w,5,.12,.014)
 def arch(k,x,y,z,r,width,lobes=0,rise=1):
  a=[(x+r,0)]
  for i in range(161):
   u=pi*i/160;rad=r*(1+.066*abs(sin(lobes*u)))
   a.append((x+rad*cos(u),y+rad*sin(u)*rise))
  rail(k,a+[(x-r,0)],z,width,max(.024,width*.65))
 def leaf(k,x,y,z,ang,length,width,bend=0):
  vs=[];fs=[]
  for j in range(13):
   t=j/12;h=t*length;ww=width*(.008+sin(t*pi)**.74)
   for u in (-1,0,1):
    b=u*ww+bend*t*t
    vs.append((x+h*cos(ang)-b*sin(ang),y+h*sin(ang)+b*cos(ang),z+.12*length*sin(t*pi)-abs(u)*ww*.35))
   m=j*3
   if m:fs.extend([(m-3,m-2,m+1,m),(m-2,m-1,m+2,m+1)])
  append(k,vs,fs,0,True)
 def palm(x,y,z,ang,size):
  def pt(t):
   return x+size*t*cos(ang),y+size*(t*sin(ang)+.19*sin(t*pi))
  for j in range(20):
   t=j/20;a=pt(t);b=pt(t+.05)
   line('Leaf',a,b,z,.009,.009)
   for side in (-1,1):
    v=ang+side*(1.12-.75*t)+.32*cos(pi*t)
    leaf(rng.choice(['Jade','Leaf','Forest']),*a,z,v,size*(.055+.29*sin(pi*t)**.63),size*.029,-.10*size*cos(v))
 # Shared stage base, with layered acoustic skirting.
 for y,h,mat in [(.09,.18,'Wenge'),(.187,.012,'Brass'),(.235,.08,'Black')]:
  box(mat,0,y,-2.16,13,h,.15,.005)
 if country=='japan':
  for s in [-1,1]:
   slats('Walnut',s*3.48,2.28,-2.05,29,.083,4.6,.059)
   for x in [.68,1.96,2.16,4.8]:
    box('Wenge',s*x,2.28,-2.18,.065,4.6,.15)
    box('Oak',s*(x+.021),2.28,-2.1,.009,4.6,.012,.002)
   for x in [.84,1.82,2.07]:
    box('Walnut',s*x,2.28,-2.24,.021,4.6,.04)
   for y in [.49,.63,2.6,2.71,2.82]:
    box('Walnut',s*1.34,y,-2.2,1.27,.022,.054)
   lantern(s*1.88,1.63 if s<0 else 1.32,-1.62,.121,'Glow')
  for y in [.44,.94,2.76,3.83]:
   box('Wenge',0,y,-2.16,10,.052,.11)
   box('Oak',0,y+.021,-2.096,10,.007,.012,.002)
  disc('Vermilion',1.22,2.08,-2.29,.34)
  for r in [.354,.381,.46]:arc('Brass',1.22,2.08,-2.28,r,.005,.01)
  for j in range(5):
   x=-1.52+j*.104;h=1.3+rng.random()*.96
   line('Wenge',(x,0),(x+.19,h),-2.27,.016,.018)
   for k in range(7):
    t=.5+k*.076
    for a in [-1,1]:leaf('Forest',x+.19*t,h*t,-2.26,1.45+a*rng.uniform(.73,1.64),rng.uniform(.10,.24),.023)
 elif country=='germany':
  for s in [-1,1]:
   slats('Black',s*2.88,2.35,-2.13,30,.09,4.7,.063)
   box('Steel',s*1.59,2.1,-2.02,.04,4.2,.042)
  box('Coral',-1.10,1.49,-2.21,.66,2.17,.11,.036)
  for j in range(17):box('Copper',-1.396+j*.037,1.49,-2.14,.012,2.07,.012,.003)
  box('Ink',.93,1.03,-2.05,1.01,1.21,.13,.024)
  for j in range(9):arc('Brass',.93,1.05,-1.97,.14+j*.043,.008,.01,0,pi)
  disc('Ochre',1.01,2.04,-1.96,.355,.11)
  for r in [.37,.407,.434]:arc('Brass',1.01,2.04,-1.91,r,.008,.012)
  for j in range(6):box('Ivory',-.965,2.12-j*.053,-2.05,1.14,.014,.025)
  for j in range(12):disc('Black',-1.23+(j%3)*.127,.71+(j//3)*.13,-2.10,.032)
 elif country=='egypt':
  disc('Glow',0,2.48,-2.2,.315)
  for r in [.33,.357,.45,.488]:arc('Brass',0,2.48,-2.14,r,.016)
  for t in [-1,1]:
   x=t*1.64
   post('Sandstone',x,-1.98,0,2.57,.196,72)
   for j in range(24):
    a=j*P/24;post('Sandstone',x+.19*cos(a),-1.98+.19*sin(a),.25,2.05,.019,10)
   lathe('Sandstone',x,0,-1.98,[(2.24,.21),(2.32,.224),(2.45,.31),(2.56,.34),(2.59,.34)],64)
   for j,y in enumerate([.21,.28,.32,2.22,2.27,2.33,2.48,2.56]):
    post(['Brass','Lapis','Copper'][j%3],x,-1.98,y,.029,.215 if y<2.33 else (.24 if y<2.4 else .346))
   for j in range(19):
    u=.29+j*.055
    line('Lapis' if j%2 else 'Brass',(t*u,2.52+.096*cos(u*3)),(t*(u+.092),2.31+.084*cos(u*3)+.11*u),-2.11,.048,.045)
   for k in range(11):
    y=.47+.174*k
    line('Brass',(t*.889,y),(t*.96,y+.054),-2.27)
    line('Brass',(t*.96,y+.054),(t*1.032,y),-2.27)
    disc('Lapis',t*.96,y,-2.26,.027)
  for j,y in enumerate([2.62,2.68,2.81]):box(['Brass','Lapis','Sandstone'][j],0,y,-1.99,10,[.045,.082,.16][j],.34)
 elif country=='brazil':
  for t in [-1,1]:
   slats('Oak',t*2.66,2.2,-2.18,26,.091,4.4,.064)
   if t<0:
    for j in range(4):arch('Oak' if j%2==0 else 'Brass',0,1.22,-2.18,1.25+j*.055,.043)
   for j in range(6):
    palm(t*(1.86+.12*rng.random()),.51,-1.75+j*.041,pi/2+t*(j*.225-.66),1.02+rng.random()*.79)
   lantern(t*1.39,2.18-.18*(t+1),-1.18,.13,'Glow')
   x=t*1.92
   lathe('Clay',x,0,-1.6,[(0,.19),(.17,.24),(.48,.31),(.49,.32),(.54,.32)],48)
   post('Brass',x,-1.60,.49,.024,.33)

 elif country in ['india','morocco']:
  india=country=='india'
  for t in [-1,1]:
   x=t*1.76
   post('Violet' if india else 'Peacock',x,-1.89,0,2.52,.128)
   for j in range(12):
    a=j*P/12
    post('Copper' if india else 'Azure',x+.128*cos(a),-1.89+.128*sin(a),.28,1.98,.013,10)
   for y in [.18,.29,2.26,2.39]:
    lathe('Brass',x,y,-1.89,[(-.033,.132),(-.024,.174),(.016,.174),(.036,.131)],40)
   for j in range(3):
    lantern(t*(1.12+.208*j),2.02-.27*j+.12*t,-1.77,.102-j*.013,'Lamp' if india else 'Glow',False)
   for j in range(5):
    x=t*(2.13+.25*j)
    box('Violet' if india else 'Malachite',x,1.45,-2.14,.236,2.89,.16,.01)
    for k in range(10):
     y=k*.25+.28
     box('Brass',x,y,-2.036,.15,.15,.018,.004,pi/4)
     box('Rose' if india else 'Azure',x,y,-2.018,.12,.12,.017,.004,pi/4)
     disc('Brass',x,y,-2.005,.014)
  for j,(r,width,k) in enumerate([(1.56,.14,'Velvet' if india else 'Peacock'),(1.48,.034,'Brass'),(1.431,.065,'Rose' if india else 'Azure'),(1.38,.023,'Brass'),(1.33,.038,'Copper')]):
   arch(k,0,1.36,-2.15+j*.033,r,width,11 if india else 0,.88 if india else 1)
  for j in range(33):
   a=pi*(j+.5)/33
   x,y=1.27*cos(a),1.36+1.27*sin(a)*(.88 if india else 1)
   box('Brass',x,y,-1.98,.054,.054,.018,.004,a+pi/4)
   disc('Rose' if india else 'Azure',x,y,-1.965,.017)
  if not india:
   for j in range(23):
    for k in range(3):
     x=(j-11)*.19;y=.326+k*.192
     box('Azure' if (j+k)%2 else 'Peacock',x,y,-1.94,.188,.19,.04)
     for a in [0,pi/4]:box('Brass',x,y,-1.914,.103,.103,.01,.002,a)
     disc('Malachite',x,y,-1.899,.046)
 elif country=='norway':
  for t in [-1,1]:
   for i in range(19):
    x=t*(1.17+.12*i);h=1.18+abs(sin(i*.28))*.92+rng.random()*.32
    z=-2.21+rng.random()*.15
    box('SlateLight' if i%3==0 else 'Slate',x,h*.5,z,.115,h,.155,.018)
    box('Steel',x,h,z,.112,.017,.148,.004)
    if i%3==1:box('Ice',x-.03*t,h*.47,z+.079,.007,h*.88,.008,.001)
   for j in range(5):
    x=t*(1.52+.25*j)
    y=2.44+.21*sin(j*2.7+t)
    post('Steel',x,-1.74,y,2,.006,8)
    post('Black',x,-1.74,y-.18,.26,.043,24)
    post('Glow',x,-1.74,y-.31,.13,.033,24)
    post('Brass',x,-1.74,y-.185,.022,.045,24)
  for j in range(4):box('Steel',0,.3+j*.057,-2.16,7,.009,.014,.002)
 elif country=='mexico':
  for j in range(-2,3):
   x=j*1.88
   arch('Clay',x,1.61,-2.15,.85,.176)
   arch('Plaster',x,1.61,-2.03,.82,.125)
   arch('Sandstone',x,1.61,-1.96,.76,.024)
   for a in range(15):
    t=(a+.5)*pi/15
    box('Clay',x+.897*cos(t),1.61+.897*sin(t),-2.05,.081,.132,.07,.009,t)
  for j in range(-20,21):
   x=j*.171
   for k in range(3):
    y=.32+k*.171
    box('Ivory',x,y,-1.96,.169,.169,.051,.005)
    box('Azure' if (j+k)%2 else 'Lapis',x,y,-1.925,.111,.111,.018,.004,pi/4)
    disc('Ochre',x,y,-1.91,.026)
  for t in [-1,1]:
   x=t*1.59
   lathe('Clay',x,0,-1.39,[(.01,.14),(.32,.23),(.43,.23),(.49,.19),(.5,.2)],48)
   for j in range(18):
    leaf('Jade' if j%2 else 'Forest',x,.46,-1.34+.012*j,pi*(.12+j*.044),.32+rng.random()*.49,.067)
   lantern(t*1.24,2.05,-1.6,.126,'Lamp',False)
 # Shared turned fixtures replace the block lights and lantern placeholders.
 for t in [-1,1]:
  k='Ice' if country=='norway' else 'Glow'
  for j in range(2):
   box(k,t*(2.42+.045*j),1.78,-1.46,.014,3.54,.018,.003)
  box('Brass',t*2.445,1.78,-1.49,.104,3.56,.024)
 mats={}
 for (name,edge,smooth),(vs,fs) in batches.items():
  if name not in mats:
   color,metal,rough,*emission=palette[name]
   rgb=tuple((int(color[j:j+2],16)/255)**2.2 for j in (0,2,4))+(1,)
   m=material(name,rgb,metal,rough)
   if emission:
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Emission Color'].default_value=rgb;bs.inputs['Emission Strength'].default_value=emission[0]
   mats[name]=m
  mesh=bpy.data.meshes.new(name)
  mesh.from_pydata(vs,[],fs)
  bm=bmesh.new();bm.from_mesh(mesh)
  bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
  if edge:
   bmesh.ops.bevel(bm,geom=[e for e in bm.edges if e.is_manifold and e.calc_face_angle()>.38],offset=edge,segments=2 if edge<=.004 else 3,affect='EDGES',clamp_overlap=True)
  for f in bm.faces:f.smooth=True
  for e in bm.edges:
   if e.is_manifold and e.calc_face_angle()>.74:e.smooth=False
  bm.to_mesh(mesh);bm.free();mesh.update()
  obj=bpy.data.objects.new('Craft_'+name,mesh);bpy.context.scene.collection.objects.link(obj)
  mesh.materials.append(mats[name]);obj['kr_country_studio']=True
 return inspect_studio()

