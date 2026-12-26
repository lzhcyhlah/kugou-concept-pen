"""打包目录为 zip，强制使用正斜杠（Linux 兼容）。用法: python make_zip.py <src> <out.zip>"""
import os
import sys
import zipfile

src, out = sys.argv[1], sys.argv[2]
if os.path.exists(out):
    os.remove(out)

SKIP = {".git", "docs"}

count = 0
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for root, dirs, files in os.walk(src):
        rel_root = os.path.relpath(root, src)
        if rel_root == ".":
            rel_root = ""
        parts = rel_root.split(os.sep) if rel_root else []
        if parts and parts[0] in SKIP:
            dirs[:] = []
            continue
        dirs[:] = [d for d in dirs if d not in SKIP]
        for f in files:
            full = os.path.join(root, f)
            arc = "/".join(parts + [f])
            try:
                z.write(full, arc)
                count += 1
            except OSError:
                pass

print("entries:", count)
print("size MB:", round(os.path.getsize(out) / 1048576, 2))
with zipfile.ZipFile(out) as z:
    names = z.namelist()
    print("has util/runtime.js:", "util/runtime.js" in names)
    print("node_modules entries:", sum(1 for n in names if n.startswith("node_modules/")))
    print("sample:", names[:3])
