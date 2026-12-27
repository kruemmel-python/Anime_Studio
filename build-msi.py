"""Build the per-user Windows x64 MSI after running build.py. Requires WiX 4."""
from pathlib import Path
import os,json,subprocess,uuid,xml.etree.ElementTree as ET
root=Path(__file__).resolve().parent
os.chdir(root)
dist=Path('dist')
source=dist/'KRYTH'
version=json.loads(Path('Studio/package.json').read_text())['version']
if not (source/'KRYTH.exe').is_file() or not (source/'LIESMICH.txt').exists():
 raise SystemExit('Run Build.cmd first.')
namespace=uuid.UUID('93ded726-641b-46c8-a2ff-56e3ba8ccaf3')
def uid(label):return uuid.uuid5(namespace,str(label).lower())
def ident(prefix,path):return prefix+uid(path).hex
def add(parent,node,**attrs):return ET.SubElement(parent,node,attrs)
xml=ET.Element('Wix',xmlns='http://wixtoolset.org/schemas/v4/wxs')
pkg=add(xml,'Package',Name='KRYTH Podcast-Studio',Manufacturer='kruemmel-python',Language='1031',Version=version,UpgradeCode=str(namespace),Scope='perUser',InstallerVersion='500',Compressed='yes')
add(pkg,'MajorUpgrade',DowngradeErrorMessage='Es ist bereits eine neuere Version von KRYTH installiert.')
add(pkg,'MediaTemplate',EmbedCab='yes',CompressionLevel='low',MaximumUncompressedMediaSize='1600')
add(pkg,'Icon',Id='KrythIcon',SourceFile=str(source/'KRYTH.exe'))
add(pkg,'Property',Id='ARPPRODUCTICON',Value='KrythIcon')
feature=add(pkg,'Feature',Id='Studio',Title='KRYTH',Level='1')
local=add(pkg,'StandardDirectory',Id='LocalAppDataFolder')
base=add(add(local,'Directory',Id='LocalPrograms',Name='Programs'),'Directory',Id='INSTALLFOLDER',Name='KRYTH')
def component(parent,rel):
 cid=ident('C',rel)
 c=add(parent,'Component',Id=cid,Guid=str(uid('cmp/'+str(rel))))
 add(feature,'ComponentRef',Id=cid)
 add(c,'RegistryValue',Root='HKCU',Key=r'Software\KRYTH\Installer',Name=cid,Type='integer',Value='1',KeyPath='yes')
 return c
def visit(folder,parent):
 rel=folder.relative_to(source)
 c=component(parent,rel)
 add(c,'RemoveFolder',Id=ident('R',rel),On='uninstall')
 for file in sorted(folder.iterdir()):
  if file.name in ('profile','__pycache__') or file.suffix in ('.pyc','.log'):continue
  if file.is_dir():
   visit(file,add(parent,'Directory',Name=file.name,Id=ident('D',file.relative_to(source))))
  else:
   add(c,'File',Id=ident('F',file.relative_to(source)),Source=str(file))
visit(source,base)
for id in ['ProgramMenuFolder','DesktopFolder']:
 c=component(add(pkg,'StandardDirectory',Id=id),'link/'+id)
 add(c,'Shortcut',Id='Link'+id,Name='KRYTH Podcast-Studio',Target='[INSTALLFOLDER]KRYTH.exe',WorkingDirectory='INSTALLFOLDER',Icon='KrythIcon')
wxs=dist/'Kryth.wxs'
ET.ElementTree(xml).write(wxs,encoding='utf-8',xml_declaration=True)
subprocess.run([os.environ.get('WIX_EXE','wix'),'build','-arch','x64','-intermediateFolder',str(dist/'obj'),str(wxs),'-out',str(dist/'KRYTH-Windows-11-x64.msi')],check=True)
