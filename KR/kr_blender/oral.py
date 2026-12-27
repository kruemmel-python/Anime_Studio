"""Build the oral cavity and articulated dentition from the measured guest landmarks."""
import bpy,bmesh,math
from math import sin,cos,pi,sqrt
def aperture(mesh,c,i):
 a,b,w=c['mouth'];m,o,s=c['curve'];r=c['split'];d=c['surface']
 bm=bmesh.new();bm.from_mesh(mesh)
 orig=bm.verts.layers.float_vector.new('OriginalPosition')
 nearby=[]
 for v in bm.verts:
  x,z,y=v.co;u=(x*250+150-a)/w
  if abs(u)>1.65 or abs(300-y*250-b)>max(w*1.6,12):continue
  t=min(abs(u),1)
  h=(300-y*250-b-4*m*t*t-(o-4*m)*t**4-s*u)/r
  depth=-z*250
  dist=max(u*u+h*h,(d-c['drop']-depth)/(.84*w),(depth-d)/(.51*w))
  if dist<12:nearby.append((v,dist))
 # Bisect in a scalar field so UVs interpolate all the way to the curved rim.
 ring={f for v,k in nearby if k<1 for f in v.link_faces}
 assert ring,'Empty aperture'
 verts={v for f in ring for v in f.verts}
 for v in verts:v[orig]=v.co.copy();v.co.z=4
 for v,k in nearby:
  if v in verts:v.co.z=k-1
 edges={e for f in ring for e in f.edges}
 result=bmesh.ops.bisect_plane(bm,geom=list(verts|edges|ring),dist=1e-6,plane_co=(0,0,0),plane_no=(0,0,1))
 cut=[v for v in verts if v.co.z<-.00001]
 for v in verts|{e for e in result['geom_cut'] if isinstance(e,bmesh.types.BMVert)}:v.co=v[orig]
 bmesh.ops.delete(bm,geom=cut,context='VERTS')
 bm.verts.layers.float_vector.remove(orig)
 bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_area()<1e-10],context='FACES')
 bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
 bm.verts.index_update()
 pairs=[tuple(v.index for v in e.verts) for e in result['geom_cut'] if isinstance(e,bmesh.types.BMEdge) and e.is_valid and e.is_boundary]
 bm.normal_update();bm.to_mesh(mesh);bm.free();mesh.update()
 return pairs

def anatomy(arm,c,i,counts,skin,pairs):
 a,b,w=c['mouth'];m,o,s=c['curve'];d=c['surface'];drop=c['drop'];travel=c['travel']
 style=c['teeth'];bone=style=='bone'
 def line(u):return b+4*m*u*u+(o-4*m)*u**4+s*u
 def add(name,color,shapes,rough=.58):
  vs=[];fs=[];groups={}
  for point,n,k in shapes:
   start=len(vs)
   for j in range(k+1):
    for l in range(n if 0<j<k else 1):
     x,y,z,weights=point(j*pi/k,l*2*pi/n)
     for label,weight in weights.items():
      if weight>0:groups.setdefault(label,[]).append((len(vs),weight))
     vs.append(((x-150)/250,-z/250,(300-y)/250))
   for j in range(k):
    for l in range(n):
     v=start+1+(j-1)*n;u=(l+1)%n
     if j==0:fs.append((start,start+1+l,start+1+u))
     elif j==k-1:fs.append((v+l,v+n,v+u))
     else:fs.append((v+l,v+n+l,v+n+u,v+u))
  if name=='OralCavity' and i not in (4,6,9):
   rim={}
   for edge in pairs:
    for idx in edge:
     if idx in rim:continue
     v=skin.data.vertices[idx];x,z,y=v.co
     u=(x*250+150-a)/w
     rim[idx]=len(vs)
     for layer in range(3):
      if layer==0:pt=v.co[:]
      elif layer==1:pt=(x,-(d-w*.52-drop*u*u)/250,y+(y-(300-line(u))/250)*.7)
      else:pt=((a-150+u*w*.75)/250,-(d-w*.77-drop*u*u)/250,y)
      for g in v.groups:
       if g.weight:groups.setdefault(skin.vertex_groups[g.group].name,[]).append((len(vs),g.weight))
      vs.append(pt)
    l,r=[rim[j] for j in edge]
    for k in range(2):fs.append((l+k,r+k,r+k+1,l+k+1))
  mesh=bpy.data.meshes.new(name);mesh.from_pydata(vs,[],fs);mesh.update()
  bm=bmesh.new();bm.from_mesh(mesh);bmesh.ops.delete(bm,geom=[f for f in bm.faces if f.calc_area()<1e-10],context="FACES");bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces));bm.to_mesh(mesh);bm.free()
  uv=mesh.uv_layers.new()
  for loop in mesh.loops:
   x,y,z=mesh.vertices[loop.vertex_index].co;uv.data[loop.index].uv=(x+.5,z*.8)
  for f in mesh.polygons:f.use_smooth=True
  ob=bpy.data.objects.new(name,mesh);bpy.context.scene.collection.objects.link(ob)
  mat=bpy.data.materials.new(name);mat.diffuse_color=(*color,1);mat.roughness=rough
  mat.use_nodes=True
  bs=mat.node_tree.nodes.get('Principled BSDF')
  bs.inputs['Base Color'].default_value=(*color,1)
  bs.inputs['Roughness'].default_value=rough
  bs.inputs['Specular IOR Level'].default_value=.08
  mesh.materials.append(mat)
  for label,items in groups.items():
   group=ob.vertex_groups.new(name=label)
   for idx,weight in items:group.add([idx],weight,'REPLACE')
   if not counts[label]:counts[label]=len(items)
  mod=ob.modifiers.new('FaceRig','ARMATURE');mod.object=arm;ob.parent=arm
 def throat(t,p):
  u=1.09*sin(t)*cos(p);v=sin(t)*sin(p)
  j=.5+.5*max(-1,min(1,v*2.7))
  return a+w*u,line(max(-1,min(1,u)))+travel*.39*v,d-drop*u*u-w*(.85-.19*cos(t)),{'Head':1-j,'Jaw':j}
 add('OralCavity',(.032,.002,.005),[(throat,48,20)],.95)
 def tooth(u,sign,idx):
  fang=style=='fang' and abs(u)>.5
  half=(.092 if sign<0 else .082)*w
  size=travel*(.21 if fang else .127 if sign<0 else .09)
  if bone:size*=1.1+.23*sin(idx*17)
  def point(t,p):
   h=cos(t);rho=sin(t)**(.91 if fang else .48)
   def box(q):return math.copysign(abs(q)**.65,q)
   x=half*box(cos(p))*rho*(1+.61*h if fang else 1)
   return a+w*u+x,line(u)+sign*size*(h-.17)+s*x/w,d-w*(.355+.065*box(sin(p))*rho)-drop*u*u,{('UpperTeeth' if sign<0 else 'LowerTeeth'):1}
  return point
 for sign,label in [(-1,'Maxilla'),(1,'Mandible')]:
  teeth=[(tooth((k-3.5)*.177,sign,k),12,10) for k in range(8) if not (bone and k==(2 if sign<0 else 5))]
  add(label,(.39,.30,.19) if bone else (.57,.48,.37),teeth)
 def tongue(t,p):
  u=sin(t)*cos(p);v=sin(t)*sin(p);f=(1+cos(t))*.5
  tip=f*f*(3-2*f)
  return a+w*.48*u,b+travel*(.14+.145*v+.028*math.exp(-45*u*u))+s*u*.48,d-w*(.57-.23*cos(t)),{'TongueRoot':1-tip,'TongueTip':tip}
 add('Tongue',(.16,.019,.041) if bone else (.53,.067,.098),[(tongue,36,22)],.43)


