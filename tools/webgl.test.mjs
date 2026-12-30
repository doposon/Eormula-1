import assert from 'node:assert/strict';
import test from 'node:test';
import {createRaceRenderer, glsl300} from '../src/webgl.mjs';

function context(version, extensions = []) {
  const requests = [];
  const gl = {
    getExtension(name) {
      assert.equal(version, 1, 'WebGL 2 must use the core capabilities');
      return extensions.includes(name) ? {} : null;
    }
  };
  const canvas = {
    getContext(name, attributes) {
      requests.push(name);
      assert.deepEqual(attributes, {alpha:true, stencil:true, antialias:true});
      return name === (version === 2 ? 'webgl2' : 'webgl') ? gl : null;
    }
  };
  return {canvas, requests, gl};
}

test('WebGL 2 supports 32-bit indices, derivatives and explicit LOD without extensions', () => {
  const {canvas, requests, gl} = context(2);
  const renderer = createRaceRenderer(canvas);
  assert.deepEqual(requests, ['webgl2']);
  assert.equal(renderer.gl, gl);
  assert.ok(renderer.webgl2 && renderer.uintIndices && renderer.derivatives && renderer.textureLod);
});

test('WebGL 1 fallback probes extensions independently and can be selected explicitly', () => {
  const {canvas, requests} = context(1, ['OES_element_index_uint', 'EXT_shader_texture_lod']);
  const renderer = createRaceRenderer(canvas);
  assert.deepEqual(requests, ['webgl2', 'webgl']);
  assert.ok(!renderer.webgl2 && renderer.uintIndices && !renderer.derivatives && renderer.textureLod);
  const legacy = context(1, ['OES_standard_derivatives']);
  const forced = createRaceRenderer(legacy.canvas, true);
  assert.deepEqual(legacy.requests, ['webgl']);
  assert.ok(!forced.webgl2 && !forced.uintIndices && forced.derivatives && !forced.textureLod);
  assert.equal(createRaceRenderer({getContext: () => null}).gl, null);
});

test('GLSL ES 3.00 preserves the shader math, including depth in the alpha channel', () => {
  const vertex = glsl300('attribute vec3 pos; varying vec2 uv;', false);
  assert.equal(vertex, '#version 300 es\nin vec3 pos; out vec2 uv;');
  const fragment = glsl300(`varying vec2 uv;
void shade(inout vec3 light) {
  light += textureCubeLodEXT(env, dir, lod).rgb + texture2DLodEXT(tex, uv, lod).rgb;
  gl_FragColor = vec4(texture2D(tex, uv).rgb * light + textureCube(env, dir).rgb, depth);
}`, true);
  assert.equal(fragment, `#version 300 es
out highp vec4 fragColor;
in vec2 uv;
void shade(inout vec3 light) {
  light += textureLod(env, dir, lod).rgb + textureLod(tex, uv, lod).rgb;
  fragColor = vec4(texture(tex, uv).rgb * light + texture(env, dir).rgb, depth);
}`);
  assert.equal(glsl300(fragment, true), fragment);
});
