"""给 amr(zip) 的 manifest.json 注入 props.addDesktop，使应用显示在桌面。"""
import json
import os
import shutil
import sys
import zipfile

src = sys.argv[1]
dst = sys.argv[2]
tmp = dst + "_tmp"

if os.path.exists(tmp):
    shutil.rmtree(tmp)
os.makedirs(tmp)

with zipfile.ZipFile(src) as z:
    names = z.namelist()
    z.extractall(tmp)

mpath = os.path.join(tmp, "manifest.json")
with open(mpath, encoding="utf-8") as f:
    man = json.load(f)

man["props"] = {
    "supportUnInstall": True,
    "addDesktop": {
        "coco_platform": True,
        "almond_platform": True,
        "x3s_platform": True,
        "apollo_platform": True,
        "hermes_platform": True,
        "hermes_plus_platform": True,
        "y06_platform": True,
        "y05_platform": True,
        "y09p_platform": True,
        "y07_platform": True,
        "y08_platform": True,
        "y03_platform": True,
    },
}

with open(mpath, "w", encoding="utf-8") as f:
    json.dump(man, f, ensure_ascii=False, indent=2)

if os.path.exists(dst):
    os.remove(dst)

with zipfile.ZipFile(dst, "w", zipfile.ZIP_DEFLATED) as z:
    for root, _dirs, files in os.walk(tmp):
        for fn in files:
            full = os.path.join(root, fn)
            arc = os.path.relpath(full, tmp).replace(os.sep, "/")
            z.write(full, arc)

print("patched manifest:", json.dumps({k: man.get(k) for k in ("appName", "icon", "props")}, ensure_ascii=False)[:200])
print("out size:", os.path.getsize(dst))
with zipfile.ZipFile(dst) as z:
    print("entries:", z.namelist())
