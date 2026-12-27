"""Prepare the project-local Blender adapter, leaving the installed MCP untouched."""
from pathlib import Path
import os,shutil
root=Path(__file__).resolve().parent
src=Path(os.environ.get("KR_BLENDER_STUDIO","H:/KR-Blender-Studio")).resolve()
if root==src:raise SystemExit("Choose the installed KR Blender Studio directory")
engine=(src/"kr_blender/engine.py").read_text(encoding="utf-8-sig")
schema=(src/"kr_blender/schema.py").read_text(encoding="utf-8-sig")
marker='    elif tool=="inspect_studio": return inspect_studio()'
if engine.count(marker)!=1 or "studio_country=" not in schema or "finish_country" in schema:
 raise SystemExit("Expected KR Blender Studio 1.3.0")
for name in ["runtime.json","worker.py","mcp_server.py","kr_blender/__init__.py","kr_blender/ui.py"]:
 shutil.copy2(src/name,root/name)
(root/"kr_blender/schema.py").write_text(schema+'\nadd("finish_country","Fit detailed architectural elements to an empty country stage.",{"country":studio_country},["country"],True)\n',encoding="utf8")
(root/"kr_blender/engine.py").write_text(engine.replace(marker,'''    elif tool=="finish_country":
        from .interiors import construct
        return construct(a["country"])
'''+marker),encoding="utf8")
