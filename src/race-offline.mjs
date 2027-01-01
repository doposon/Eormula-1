// Loaded only on request. Reuse the game's verified car/track payloads;
// additional files are the resources normally loaded on entering a session.
const extras = [
  'silverstone-gp.json?v=gp22', 'main-menu.png', 'grass/ground003_1k.png?v=seamless-height',
  'lab-surface.bin?w17b=1', 'lab-lod.bin?w17b=1', 'lab-track-probes.bin',
  'lab-casters.bin?v=shadow-fit', 'lab-mirror-colors.bin?v=shadow-fit',
  'singapore-probes.bin', 'singapore-sun-0.bin', 'singapore-sun-1.bin', 'singapore-sun-2.bin',
  'sun-0.bin', 'sun-1.bin', 'sun-2.bin',
  ...['mesh.json','uv.bin','indices.bin','poses.bin','suit.jpg'].map(file=>'rb22-driver/'+file+'?v=6')
];

async function checked(url) {
  const response=await fetch(url);
  if(!response.ok)throw Error(url+' ('+response.status+')');
  return response;
}

// Keep ES module scopes, including lazy rendering passes. Resolve relative
// imports before turning sources into blobs, which have no directory.
async function modules(entry) {
  const sources=new Map();
  async function visit(url) {
    if(sources.has(url))return;
    const code=await (await checked(url)).text();
    const dependencies={};
    for(const match of code.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*)(['"])(\.\.?\/[^'"]+\.m?js(?:\?[^'"]*)?)\1/g)){
      const path=match[2], child=new URL(path,url);
      if(child.href===import.meta.url)continue; // No export button in the saved game.
      dependencies[path]=child.href;
    }
    sources.set(url,{code,dependencies});
    await Promise.all(Object.values(dependencies).map(visit));
  }
  await visit(entry);
  return Object.fromEntries(sources);
}

// Runs inside the downloaded HTML. Decode one script at a time while parsing,
// then discard its text instead of retaining a 400+ MB string in the DOM.
function openArchive() {
  const files=new Map(),images=new Map();
  return {
    add(path,type) {
      const script=document.currentScript, block=script.previousElementSibling;
      const text=block.textContent;
      const bytes=Uint8Array.fromBase64 ? Uint8Array.fromBase64(text) :
        Uint8Array.from(atob(text),ch=>ch.charCodeAt(0));
      if(!files.has(path))files.set(path,[]);
      files.get(path).push(new Blob([bytes],{type}));
      block.remove();
      script.remove();
    },
    image(path) {
      if(!images.has(path))images.set(path,URL.createObjectURL(new Blob(files.get(path),{type:'image/png'})));
      return images.get(path);
    },
    async fetch(input) {
      const base=new URL('.',document.baseURI);
      const url=new URL(input,base);
      const path=url.pathname.slice(base.pathname.length);
      const pieces=files.get(path);
      if(!pieces)throw Error('Missing offline resource: '+path);
      return new Response(new Blob(pieces,{type:pieces[0].type}));
    },
    async run(entry,sources) {
      const urls=new Map();
      function resolve(key) {
        if(urls.has(key))return urls.get(key);
        const {code,dependencies}=sources[key];
        let source=code.replaceAll('import.meta.url','document.baseURI');
        for(const [specifier,child] of Object.entries(dependencies)){
          source=source.replaceAll(specifier,resolve(child));
        }
        // Only module-local resource requests are handled by the archive.
        const url=URL.createObjectURL(new Blob(['const fetch=globalThis.raceArchive.fetch;\n',source],{type:'text/javascript'}));
        urls.set(key,url);
        return url;
      }
      document.getElementById('menuArtwork').src=this.image('assets/main-menu.png');
      await import(resolve(entry));
    }
  };
}

function encode(blob) {
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onload=()=>resolve(reader.result.split(',')[1]);
    reader.onerror=()=>reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export async function saveGame(assets,photos,entry,progress) {
  progress(0);
  const root=new URL('.',entry);
  let html=await (await checked(new URL('index.html',root))).text();
  const marker='<script type="module" src="./'+entry.slice(root.href.length)+'"></script>';
  if(!html.includes(marker))throw Error('Game version changed. Reload before saving.');
  for(const [link,path] of html.matchAll(/<link rel="stylesheet" href="([^"]+)">/g)){
    const css=await (await checked(new URL(path,root))).text();
    html=html.replace(link,()=>'<style>'+css+'</style>');
  }
  html=html.replace('<head>','<head><link rel="icon" href="data:,">')
    .replace('src="assets/main-menu.png"','')
    .replace('url("assets/loading/studio.png?v=media14")','none')
    .replace('<div id="story" class="loading-story" data-no-i18n></div>',
      '<div id="story" class="loading-story" data-no-i18n>LOADING OFFLINE…</div>');
  const [head,tail]=html.split(marker);
  const parts=[head,'<script>globalThis.raceArchive=('+openArchive.toString()+')();</script>'];
  const graph=await modules(entry);
  const paths=[...Object.keys(assets),...photos.map(path=>path+'?v=media14'),...extras.map(path=>'assets/'+path)];
  let done=0;
  for(const request of paths) {
    const path=request.split('?')[0];
    const data=assets[path]??await (await checked(new URL(request,root))).blob();
    // Base64 blocks must end on a three-byte boundary before concatenation.
    const encoded=typeof data==='string';
    const size=encoded?data.length:data.size;
    const step=(encoded?4:3)*1024*1024;
    if(!size)throw Error('Empty resource: '+path);
    for(let offset=0;offset<size;offset+=step) {
      const piece=data.slice(offset,offset+step);
      const text=encoded?piece:await encode(piece);
      parts.push(new Blob(['<script type="application/octet-stream">',text,'</script>',
        '<script>raceArchive.add(',JSON.stringify(path),',',JSON.stringify(data.type||'application/octet-stream'),')</script>']));
    }
    progress(Math.floor(99*++done/paths.length));
  }
  parts.push('<script>raceArchive.run(',JSON.stringify(entry),',',JSON.stringify(graph).replaceAll('<','\\u003c'),
    ').catch(error=>{document.getElementById("story").textContent=error.message;console.error(error)});</script>',tail);
  const url=URL.createObjectURL(new Blob(parts,{type:'text/html;charset=utf-8'}));
  const link=document.createElement('a');
  link.href=url;
  link.download='Formula-Racing-Offline.html';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),120000);
  progress(100);
}
