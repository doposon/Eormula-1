"""Capture local reflections from the game's textured Marina Bay geometry.
Run in the repo root with Python Playwright, numpy and Chromium installed.
Output stores world X/Z per probe, followed by six RGBA faces per location.
"""
import base64
import os
import struct
import threading
import zlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
from playwright.sync_api import sync_playwright

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

# Only the offline baker gets these hooks. Capture albedo without the sky or cars.
install = """
window.bakeSingapore = async () => {
 await loadImportedCircuit('singapore');
 const size=128, target=gl.createFramebuffer(), tex=gl.createTexture(), depth=gl.createRenderbuffer();
 gl.activeTexture(gl.TEXTURE0);
 gl.bindTexture(gl.TEXTURE_2D,tex);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
 gl.bindFramebuffer(gl.FRAMEBUFFER,target);
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
 gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
 gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,size,size);
 gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Probe FBO');
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);
 const tris=venueContacts.singapore.kerb.triangles;
 window.bakeCube=([x,z])=>{
  const eye=[x,(venueContactAt('singapore','road',x,z)??venueContactAt('singapore','kerb',x,z))+1,z];
  gl.bindFramebuffer(gl.FRAMEBUFFER,target);gl.viewport(0,0,size,size);
  gl.colorMask(true,true,true,true);gl.disable(gl.STENCIL_TEST);gl.enable(gl.DEPTH_TEST);
  gl.useProgram(importedProg);gl.uniform1i(gl.getUniformLocation(importedProg,'uHDR'),0);
  const faces=[];
  for(const [i,dir] of [[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]].entries()){
   gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
   const center=eye.map((v,k)=>v+dir[k]),up=i===2?[0,0,1]:i===3?[0,0,-1]:[0,-1,0];
   renderImportedCircuit('singapore',multiply(perspective(Math.PI/2,1,.12,2400),lookAt(eye,center,up)));
   const bytes=new Uint8Array(size*size*4);
   gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
   faces.push(btoa(String.fromCharCode(...bytes)));
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER,null);
  if(gl.getError())throw Error('Cube readback failed');
  return faces;
 };
 return tris.map(({a,b,c})=>[(a[0]+b[0]+c[0])/3,(a[1]+b[1]+c[1])/3]);
};
"""
if __name__ == '__main__':
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                             args=['--enable-unsafe-swiftshader','--use-angle=swiftshader'])
        page=b.new_page(viewport={'width':640,'height':400})
        source=Path('silverstone-race.mjs').read_text()
        marker="function chooseCircuit(name){"
        page.route('**/silverstone-race.mjs*',lambda r:r.fulfill(
            body=source.replace(marker,install+marker).replace('sceneTarget.albedo(d.tex)','d.tex'),
            content_type='application/javascript'))
        page.goto(f'http://127.0.0.1:{server.server_port}/index.html',wait_until='domcontentloaded')
        page.wait_for_function('typeof bakeSingapore==="function"',timeout=180000)
        points=np.asarray(page.evaluate('bakeSingapore()'))
        probes=[points[np.argmin(np.sum((points-[-600,300])**2,axis=1))]]
        nearest=np.full(len(points),np.inf)
        while len(probes)<24:
            nearest=np.minimum(nearest,np.sum((points-probes[-1])**2,axis=1))
            probes.append(points[np.argmax(nearest)])
        data=bytearray(struct.pack('<I',len(probes))+np.asarray(probes,'<f4').tobytes())
        for point in probes:
            for face in page.evaluate('point=>bakeCube(point)',point.tolist()):
                data.extend(base64.b64decode(face))
        b.close()
    Path('assets/singapore-probes.bin').write_bytes(zlib.compress(data,9))
