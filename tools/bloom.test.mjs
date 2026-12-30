import assert from 'node:assert/strict';
import test from 'node:test';
import {bloomLevels, createBloom} from '../src/bloom.mjs';

const scene = {width:1279, height:721, texture:{}};

// Track the pass graph and live WebGL objects without emulating shader arithmetic.
function context() {
  const textures = new Set(), framebuffers = new Set(), draws = [];
  let texture, framebuffer, viewport, inverseSize;
  return {
    textures, framebuffers, draws, blending:false,
    RGBA16F:0x881A, FRAMEBUFFER_COMPLETE:0x8CD5, BLEND:0x0BE2,
    createTexture() { const t = {}; textures.add(t); return t; },
    createFramebuffer() { const f = {}; framebuffers.add(f); return f; },
    deleteTexture(t) { assert.ok(textures.delete(t)); },
    deleteFramebuffer(f) { assert.ok(framebuffers.delete(f)); },
    bindTexture(target, t) { texture = t; },
    bindFramebuffer(target, f) { framebuffer = f; },
    texStorage2D(target, levels, format, w, h) {
      assert.equal(format, this.RGBA16F);
      texture.size = [w,h];
    },
    framebufferTexture2D(target, attachment, type, t) { framebuffer.output = t; },
    checkFramebufferStatus() { return this.FRAMEBUFFER_COMPLETE; },
    viewport(x,y,w,h) { viewport = [w,h]; },
    uniform2f(location,x,y) { inverseSize = [x,y]; },
    enable(cap) { if (cap === this.BLEND) this.blending = true; },
    disable(cap) { if (cap === this.BLEND) this.blending = false; },
    drawArrays() {
      const {output} = framebuffer;
      assert.ok(framebuffers.has(framebuffer) && textures.has(output));
      assert.notEqual(texture, output, 'cannot sample the active render attachment');
      assert.deepEqual(viewport, output.size);
      assert.deepEqual(inverseSize, output.size.map(n => 1/n));
      draws.push({source:texture, output, blend:this.blending});
    },
    getUniformLocation() {}, texParameteri() {}, uniform1f() {}, useProgram() {}, blendFunc() {}
  };
}

test('Low skips bloom, Mid and High downsample and blend back to the finest level', () => {
  assert.deepEqual([.5,.75,1].map(bloomLevels), [0,3,4]);
  const sizes = [[640,361],[320,181],[160,91],[80,46]];
  for (const count of [3,4]) {
    const gl = context();
    const result = createBloom(gl, () => ({})).render(scene, count);
    const levels = gl.draws.slice(0,count).map(d => d.output);
    assert.deepEqual(levels.map(t => t.size), sizes.slice(-count));
    assert.equal(gl.draws.length, 2*count-1);
    let previous = scene.texture;
    for (const [i,draw] of gl.draws.entries()) {
      assert.equal(draw.source, previous);
      assert.equal(draw.blend, i >= count);
      assert.equal(draw.output, levels[i < count ? i : 2*count-2-i]);
      previous = draw.output;
    }
    assert.equal(result, levels[0]);
    assert.equal(gl.blending, false);
  }
});

test('reuses targets between frames and frees them on quality, size and enable changes', () => {
  const gl = context();
  const bloom = createBloom(gl, () => ({}));
  const high = bloom.render(scene, 4);
  assert.equal(bloom.render(scene, 4), high);
  const mid = bloom.render(scene, 3);
  assert.ok(!gl.textures.has(high));
  const small = bloom.render({...scene,width:1,height:1}, 3);
  assert.ok(!gl.textures.has(mid));
  assert.deepEqual(small.size, [1,1]);
  assert.equal(gl.textures.size, 3);
  assert.equal(gl.framebuffers.size, 3);
  bloom.release();
  bloom.release();
  assert.equal(gl.textures.size + gl.framebuffers.size, 0);
  assert.ok(bloom.render(scene, 4));
});

test('an incomplete pyramid releases partial allocations and skips further attempts', t => {
  const gl = context();
  const warn = t.mock.method(console, 'warn', () => {});
  let checks = 0;
  gl.checkFramebufferStatus = () => ++checks === 2 ? 0 : gl.FRAMEBUFFER_COMPLETE;
  const bloom = createBloom(gl, () => ({}));
  assert.equal(bloom.render(scene, 4), null);
  assert.equal(bloom.render(scene, 4), null);
  assert.equal(checks, 2);
  assert.equal(warn.mock.callCount(), 1);
  assert.equal(gl.draws.length, 0);
  assert.equal(gl.textures.size + gl.framebuffers.size, 0);
});

test('shader failure frees linked bloom programs without blocking HDR output', t => {
  const gl = context(), deleted = [];
  gl.deleteProgram = handle => deleted.push(handle);
  t.mock.method(console, 'warn', () => {});
  let linked = 0;
  const bloom = createBloom(gl, () => {
    if (linked === 2) throw Error('shader compilation failed');
    return ++linked;
  });
  assert.equal(bloom.render(scene, 4), null);
  assert.deepEqual(deleted, [1,2]);
  assert.equal(gl.draws.length, 0);
});
