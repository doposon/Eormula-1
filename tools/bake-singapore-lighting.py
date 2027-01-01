"""Run in the release root. Bake three projected height maps from the Singapore GLB, in game metres."""
import ctypes, io, json, struct, subprocess, tempfile, zlib
from pathlib import Path
import numpy as np
from PIL import Image

blob=zlib.decompress(Path('assets/singapore_original_glb_b64.bin').read_bytes())
length=struct.unpack_from('<I',blob,12)[0]
doc=json.loads(blob[20:20+length])
data=memoryview(blob)[28+length:]
def read(index):
    a=doc['accessors'][index]
    view=doc['bufferViews'][a['bufferView']]
    dtype=np.dtype({5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[a['componentType']])
    cols={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]
    return np.ndarray((a['count'],cols),dtype,data,view.get('byteOffset',0)+a.get('byteOffset',0),
                      (view.get('byteStride',cols*dtype.itemsize),dtype.itemsize))

suns=[(-.30,.92,-.25),(-.52,.72,-.39),(-.70,.35,-.43)]
maps=[np.zeros((2048,2048),np.uint8) for _ in suns]
# Ground, painted lines and transparent glazing do not form opaque structures.
skip={29,178,180,182,183,184,185,186}
casters=0
with tempfile.TemporaryDirectory() as temp:
    library=Path(temp)/'raster.so'
    subprocess.run(['c++','-O3','-shared','-fPIC',str(Path(__file__).with_suffix('.cpp')),'-o',str(library)],check=True)
    raster=ctypes.CDLL(str(library)).raster
    ptr=ctypes.c_void_p
    raster.argtypes=[ptr,ptr,ctypes.c_int,ctypes.c_double,ctypes.c_double,ptr,ctypes.c_int,ctypes.c_int]
    raster.restype=None
    for mesh in doc['meshes']:
        for prim in mesh['primitives']:
            if prim['material'] in skip or prim.get('mode',4)!=4: continue
            attr=prim['attributes']
            positions=read(attr['POSITION'])*2.1
            coords=read(attr['TEXCOORD_0']) if 'TEXCOORD_0' in attr else np.zeros((len(positions),2))
            tris=np.ascontiguousarray(np.column_stack((positions,coords))[read(prim['indices']).ravel()],dtype=np.float32)
            pbr=doc['materials'][prim['material']]['pbrMetallicRoughness']
            alpha=None
            if 'baseColorTexture' in pbr and 'TEXCOORD_0' in attr:
                tex=doc['textures'][pbr['baseColorTexture']['index']]
                view=doc['bufferViews'][doc['images'][tex['source']]['bufferView']]
                start=view.get('byteOffset',0)
                image=Image.open(io.BytesIO(data[start:start+view['byteLength']])).convert('RGBA').getchannel('A')
                if image.getextrema()[1]<100: continue
                if image.getextrema()[0]<100:
                    alpha=np.ascontiguousarray(image)
            for sun,out in zip(suns,maps):
                raster(out.ctypes.data,tris.ctypes.data,len(tris)//3,sun[0]/sun[1],sun[2]/sun[1],
                       alpha.ctypes.data if alpha is not None else None,*(alpha.shape[::-1] if alpha is not None else (0,0)))
            casters+=1
for i,out in enumerate(maps):
    Path(f'assets/singapore-sun-{i}.bin').write_bytes(zlib.compress(out,9))
    print(i,casters,int(np.count_nonzero(out)),flush=True)
