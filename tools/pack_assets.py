#!/usr/bin/env python3
"""Pack the split car GLBs into the game's embedded assets (stdlib only).

Usage (from anywhere):
  python3 pack_assets.py --project /path/to/Eormula-1 --rb22 models/RB22_split.glb [--sf26 models/SF26_split.glb] [--dry-run]

For each GLB it
  1. zlib-compresses it (what DecompressionStream('deflate') expects) into
       RB22 -> assets/npc_car_glb_deflate_b64.bin      SF26 -> assets/ferrari_car_glb_deflate_b64.bin
  2. updates the expected byte size in the inline table in silverstone-race.mjs ("Incomplete resource" check)
  3. updates "bytes" and "sha256" for that asset in assets/manifest.json
Backups are written next to each changed file as *.bak (only the first time).
NOTE: SF26_split.glb has local-space wheel / steering vertices. loadFerrariCar() ignores node transforms,
so only pack it after loadFerrariCar() has been changed to bake node transforms like the RB22 loader does.
"""
import argparse, hashlib, json, os, re, shutil, sys, zlib
TARGETS={'rb22':'assets/npc_car_glb_deflate_b64.bin','sf26':'assets/ferrari_car_glb_deflate_b64.bin'}
def backup(p):
    if not os.path.exists(p+'.bak'): shutil.copy2(p,p+'.bak')
def main():
    ap=argparse.ArgumentParser(); ap.add_argument('--project',required=True); ap.add_argument('--rb22'); ap.add_argument('--sf26'); ap.add_argument('--dry-run',action='store_true'); a=ap.parse_args()
    root=a.project; mjs=os.path.join(root,'silverstone-race.mjs'); man=os.path.join(root,'assets','manifest.json')
    for p in (mjs,man): 
        if not os.path.exists(p): sys.exit('missing '+p)
    mjs_text=open(mjs,encoding='utf8').read(); man_text=open(man,encoding='utf8').read(); jobs=[]
    for key,glb in (('rb22',a.rb22),('sf26',a.sf26)):
        if not glb: continue
        raw=open(glb,'rb').read()
        if raw[:4]!=b'glTF': sys.exit(glb+' is not a GLB')
        packed=zlib.compress(raw,9); assert zlib.decompress(packed)==raw
        rel=TARGETS[key]; jobs.append((rel,packed,len(packed),hashlib.sha256(packed).hexdigest()))
    if not jobs: sys.exit('nothing to do: pass --rb22 and/or --sf26')
    for rel,packed,size,sha in jobs:
        pat_mjs=re.compile(r'("%s"\s*:\s*)\d+'%re.escape(rel)); pat_man=re.compile(r'("path":\s*"%s",\s*"bytes":\s*)\d+(,\s*"sha256":\s*")[0-9a-f]{64}'%re.escape(rel))
        if len(pat_mjs.findall(mjs_text))!=1: sys.exit('expected exactly one size entry for %s in silverstone-race.mjs'%rel)
        if len(pat_man.findall(man_text))!=1: sys.exit('expected exactly one manifest entry for %s'%rel)
        mjs_text=pat_mjs.sub(lambda m:m.group(1)+str(size),mjs_text); man_text=pat_man.sub(lambda m:m.group(1)+str(size)+m.group(2)+sha,man_text)
        print('%-45s %10d bytes  sha256 %s'%(rel,size,sha[:16]+'...'))
    if a.dry_run: print('dry run: nothing written'); return
    for rel,packed,size,sha in jobs:
        p=os.path.join(root,rel)
        if os.path.islink(p): sys.exit('refusing to write through a symlink: '+p)
        backup(p); open(p,'wb').write(packed)
    backup(mjs); open(mjs,'w',encoding='utf8').write(mjs_text); backup(man); open(man,'w',encoding='utf8').write(man_text); json.loads(man_text)
    print('done. Reload the game; the resource check and manifest now match the new files.')
if __name__=='__main__': main()
