"""Bake Silverstone's static surroundings with the game's own WebGL renderer.

Run from the Lab root with Python Playwright and Chromium. Set CHROMIUM if
needed. The car shader supplies sky colour and sun at runtime. Alpha 0 here
means open sky. readPixels is already in WebGL cube face order.
"""
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
import base64, os, threading, zlib
from playwright.sync_api import sync_playwright

# Positions in metres from the timing line. Shorter spacing at the pits
# and grandstands, where reflections change rapidly.
locations = [0,145,315,520,790,1060,1420,1800,2070,2340,2690,3110,3510,
             3870,4230,4580,4990,5330,5540,5650,5740]
install = """
  window.bakeFace = (() => {
    const size=128, fb=gl.createFramebuffer(), depth=gl.createRenderbuffer();
    const tex=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D,tex);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,size,size,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0);
    gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
    gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,size,size);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
    if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Probe FBO');
    gl.bindFramebuffer(gl.FRAMEBUFFER,null);
    return ([distance,side])=>{
      const pose=circuit.poseAt(distance);
      const eye=[pose.x,roadAt(pose.x,pose.z)+.95,pose.z];
      const dirs=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
      const up=side===2?[0,0,1]:side===3?[0,0,-1]:[0,-1,0];
      const center=eye.map((v,i)=>v+dirs[side][i]);
      gl.bindFramebuffer(gl.FRAMEBUFFER,fb);
      gl.viewport(0,0,size,size);
      gl.clearColor(0,0,0,0);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.disable(gl.STENCIL_TEST);
      gl.enable(gl.DEPTH_TEST);
      renderOriginalSilverstone(multiply(perspective(Math.PI/2,1,.1,550),lookAt(eye,center,up)));
      const bytes=new Uint8Array(size*size*4);
      gl.readPixels(0,0,size,size,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      if(gl.getError())throw Error('Cube render failed');
      return btoa(String.fromCharCode(...bytes));
    };
  })();
"""
class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

if __name__ == '__main__':
    server=ThreadingHTTPServer(('127.0.0.1',0),Handler)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    import struct
    result=bytearray(struct.pack('<I',len(locations))+struct.pack('<%df'%len(locations),*locations))
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM','/usr/bin/chromium'),
                                   args=['--use-angle=swiftshader','--enable-unsafe-swiftshader'])
        page=browser.new_page(viewport={'width':800,'height':600})
        page.on('pageerror', lambda e: print(e))
        src=Path('silverstone-race.mjs').read_text()
        marker='return installLab(gl,canvas,lensRain,'
        assert src.count(marker)==1
        page.route('**/silverstone-race.mjs*',lambda r:r.fulfill(
            body=src.replace(marker,install+marker),content_type='application/javascript'))
        # Static geometry capture never samples a car reflection. Bootstrap
        # the renderer with two blank cubes so the output can be absent.
        empty=zlib.compress(struct.pack('<Iff',2,0.,300.)+bytes(2*6*128*128*4))
        page.route('**/assets/lab-track-probes.bin',lambda r:r.fulfill(
            body=empty,content_type='application/octet-stream'))
        page.goto(f'http://127.0.0.1:{server.server_port}/graphics-lab.html',wait_until='domcontentloaded')
        page.wait_for_function('window.graphicsLab?.metrics',timeout=180000)
        page.evaluate("graphicsLab.configure({field:false,weather:'sunny',sun:1})")
        for pos in locations:
            for face in range(6):
                data=base64.b64decode(page.frames[1].evaluate('a=>window.bakeFace(a)',[pos,face]))
                assert len(data)==128*128*4
                result.extend(data)
            print(pos,flush=True)
        browser.close()
    Path('assets/lab-track-probes.bin').write_bytes(zlib.compress(result,9))
