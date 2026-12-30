import assert from 'node:assert/strict';
import test from 'node:test';
import {createSceneTarget, requestedSamples, supportedSamples} from '../src/hdr.mjs';
import {daylight} from '../src/daylight.mjs';

test('MSAA follows resolution and requires matching float and depth sample counts', () => {
  assert.deepEqual([.5,.75,1].map(requestedSamples),[0,2,4]);
  const hw=[4,2];
  assert.deepEqual([0,2,4].map(n=>supportedSamples(n,hw,hw)),[0,2,4]);
  assert.equal(supportedSamples(2,[4],[4]),4);
  assert.equal(supportedSamples(4,[4,2],[2]),2);
  assert.equal(supportedSamples(4,[4],[2]),0);
  assert.equal(supportedSamples(4,[],[4]),0);
});

test('WebGL 1 and missing float targets leave rendering on the default framebuffer', () => {
  for(const webgl2 of [false,true]){
    const gl={
      getExtension(name){
        assert.ok(webgl2);
        assert.equal(name,'EXT_color_buffer_float');
        return null;
      }
    };
    const scene=createSceneTarget({gl,webgl2});
    scene.begin(true,1);
    scene.present(.6);
    assert.equal(scene.available,false);
    assert.equal(scene.active,false);
    assert.equal(scene.samples,0);
    const albedo={};
    assert.equal(scene.albedo(albedo),albedo);
    assert.deepEqual(scene.variants(albedo),[albedo]);
  }
});

test('Fixed daylight and exposure cover all weather and time presets', () => {
  const luminance=([r,g,b])=>.2126*r+.7152*g+.0722*b;
  for(const weather of ['sunny','cloudy','light','medium','heavy']){
    for(const time of [0,1,2]){
      const light=daylight(weather,time);
      assert.deepEqual(daylight(weather,time),light);
      assert.ok(Object.values(light).flat().every(x=>Number.isFinite(x)&&x>0));
      const ratio=luminance(light.sun)/luminance(light.sky);
      if(weather==='sunny')assert.ok(ratio>=4 && ratio<=6,ratio);
      if(weather==='cloudy')assert.ok(Math.abs(ratio-1)<.12,ratio);
    }
  }
});
