import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';
import {inflateSync} from 'node:zlib';
import {prepareOpenSkyLighting} from '../lab-lighting.mjs';

const read = name => readFileSync(new URL('../' + name, import.meta.url));

test('Spa and Singapore use their own authored road and kerb materials', () => {
  const game = read('silverstone-race.mjs').toString();
  const declaration = game.slice(game.indexOf('const importedLighting='), game.indexOf('let importedTracks='));
  const profiles = runInNewContext(declaration + '\nimportedLighting');
  for (const [venue, profile] of Object.entries(profiles)) {
    const glb = inflateSync(read(`assets/${venue}_original_glb_b64.bin`));
    const doc = JSON.parse(glb.toString('utf8',20,20+glb.readUInt32LE(12)));
    const used = new Set(doc.meshes.flatMap(mesh=>mesh.primitives.map(primitive=>primitive.material)));
    for (const material of [...profile.tarmac,...profile.kerb,...(profile.roadPaint??[])]) {
      assert.ok(used.has(material),`${venue} references unknown material ${material}`);
    }
    if (venue==='spa') {
      for (const id of profile.tarmac) assert.match(doc.materials[id].name,/^asph|^road-ext/);
      for (const id of profile.kerb) assert.match(doc.materials[id].name,/^kerb|^curb/i);
    }
  }
  assert.equal(profiles.spa.scale,1);
  assert.equal(profiles.singapore.scale,2.1);
});

test('Open sky lighting binds complete textures and never samples Silverstone’s baked sun map', () => {
  const calls=[];
  const gl={
    TEXTURE0:100,TEXTURE_2D:1,TEXTURE_CUBE_MAP:2,TEXTURE_CUBE_MAP_POSITIVE_X:10,
    RGBA:3,UNSIGNED_BYTE:4,TEXTURE_MIN_FILTER:5,LINEAR:6,LINEAR_MIPMAP_LINEAR:7,
    createTexture:()=>({}),getUniformLocation:(_,name)=>name,
  };
  for(const method of ['activeTexture','bindTexture','texImage2D','generateMipmap','texParameteri','useProgram',
    'uniform1i','uniform1f','uniform2f','uniform3f','uniform3fv'])gl[method]=(...args)=>calls.push([method,...args]);
  const bind=prepareOpenSkyLighting(gl,['road','car']);
  assert.equal(calls.filter(([op,target])=>op==='texImage2D'&&target>=10&&target<=15).length,6);
  calls.length=0;
  bind({lighting:true,reflections:true,sun:2},[0,1,0],[0,3,8]);
  assert.deepEqual(calls.filter(([op,name])=>op==='uniform3f'&&name==='uLighting'),[
    ['uniform3f','uLighting',1,0,1],['uniform3f','uLighting',1,0,1],
  ]);
  assert.ok(calls.some(call=>call[0]==='uniform1i'&&call[1]==='uGrain'&&call[2]===3));
  calls.length=0;
  bind({lighting:false,reflections:false,sun:1},[0,1,0],[0,3,8]);
  assert.ok(calls.some(call=>call[1]==='uLighting'&&call.slice(2).every(value=>value===0)));
});
