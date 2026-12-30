// All race and lab passes use the same single-output shader sources. Translate
// the interface only, after weather and material code have been composed.
export function glsl300(source, fragment) {
  if (/^\s*#version\s+300\s+es\b/.test(source)) return source;
  const output = fragment ? 'out highp vec4 fragColor;\n' : '';
  const body = source
    .replace(/\battribute\b/g, 'in')
    .replace(/\bvarying\b/g, fragment ? 'in' : 'out')
    .replace(/\btexture(?:2D|Cube)LodEXT\b/g, 'textureLod')
    .replace(/\btexture(?:2D|Cube)\b/g, 'texture')
    .replace(/\bgl_FragColor\b/g, 'fragColor');
  return '#version 300 es\n' + output + body;
}

export function createRaceRenderer(canvas, forceWebGL1 = false) {
  const attributes = {antialias:true, alpha:true, stencil:true};
  const core = !forceWebGL1 && canvas.getContext('webgl2', attributes);
  const gl = core || canvas.getContext('webgl', attributes) || canvas.getContext('experimental-webgl', attributes);
  if (!gl) return {gl:null};

  // These extensions are core in WebGL 2, where getExtension can return null.
  const webgl2 = !!core;
  const supported = name => webgl2 || !!gl.getExtension(name);
  const uintIndices = supported('OES_element_index_uint');
  const derivatives = supported('OES_standard_derivatives');
  const textureLod = supported('EXT_shader_texture_lod');

  function shader(type, source) {
    const handle = gl.createShader(type);
    const fragment = type === gl.FRAGMENT_SHADER;
    gl.shaderSource(handle, webgl2 ? glsl300(source, fragment) : source);
    gl.compileShader(handle);
    if (!gl.getShaderParameter(handle, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(handle);
      gl.deleteShader(handle);
      throw Error(`WebGL ${webgl2 ? 2 : 1} ${fragment ? 'fragment' : 'vertex'} shader: ${log}`);
    }
    return handle;
  }
  return {gl, webgl2, uintIndices, derivatives, textureLod, shader};
}
