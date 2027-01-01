// Relative linear radiance. Columns within a preset are midday, afternoon
// and evening. Exposure never depends on the camera or framebuffer contents.
const presets = {
  sunny:  {sun:[1.86,1.73,1.53], sky:[.44,.41,.36], exposure:[.70,.78,1.04], cover:0},
  cloudy: {sun:[.56,.51,.43],    sky:[.55,.51,.42], exposure:[.94,1.02,1.23], cover:.76},
  light:  {sun:[.32,.28,.22],    sky:[.50,.46,.38], exposure:[1.00,1.08,1.20], cover:.87},
  medium: {sun:[.14,.12,.09],    sky:[.42,.39,.34], exposure:[1.10,1.14,1.26], cover:.95},
  heavy:  {sun:[.04,.035,.03],   sky:[.34,.32,.27], exposure:[1.08,1.12,1.20], cover:1}
};
const tint = (a,b,t,gain) => a.map((x,i) => (x+(b[i]-x)*t)*gain);
export function daylight(weather,time,softSun=false) {
  const {sun,sky,exposure,cover}=presets[weather];
  const intensity=sky[time];
  return {
    exposure:softSun&&weather==='sunny'?[.41,.45,.63][time]:exposure[time],
    sun:tint([[1.06,1,.91],[1.10,1,.84],[1.42,.86,.47]][time],[1,.99,.97],cover,sun[time]),
    sky:tint([.84,.99,1.24],[.96,1,1.06],cover,intensity),
    horizon:tint(time===2?[3.1,1.20,.54]:[1.55,2.32,3.25],[1.11,1.14,1.18],cover,intensity),
    zenith:tint(time===2?[.28,.41,1.06]:[.05,.47,1.38],[.26,.29,.34],cover,intensity)
  };
}

export function bindDaylight(gl,programs) {
  const uniforms=programs.map(program=>{
    const loc=name=>gl.getUniformLocation(program,name);
    return {program,enabled:loc('uHDR'),sun:loc('uSunRGB'),sky:loc('uSkyRGB'),
            horizon:loc('uHorizon'),zenith:loc('uZenith'),direction:loc('uSunDirection')};
  });
  let key,light;
  return (enabled,weather,time,direction,softSun)=>{
    const next=enabled ? weather+time+softSun : 'off';
    if(key===next)return light;
    key=next;
    light=daylight(weather,time,softSun);
    for(const u of uniforms){
      gl.useProgram(u.program);
      gl.uniform1i(u.enabled,+enabled);
      if(!enabled)continue;
      gl.uniform3fv(u.sun,light.sun);
      gl.uniform3fv(u.sky,light.sky);
      gl.uniform3fv(u.horizon,light.horizon);
      gl.uniform3fv(u.zenith,light.zenith);
      gl.uniform3fv(u.direction,direction);
    }
    gl.useProgram(programs[0]);
    return light;
  };
}

export const hdrGLSL=`
uniform bool uHDR;
uniform highp vec3 uSunRGB, uSkyRGB, uHorizon, uZenith, uSunDirection;
vec3 decodeSRGB(vec3 c){
 return mix(c/12.92,pow((max(c,vec3(0.))+.055)/1.055,vec3(2.4)),step(vec3(.04045),c));
}
vec3 hdrSky(vec3 ray){
 float height=pow(smoothstep(-.025,.64,ray.y),.48);
 float sun=max(0.,dot(ray,uSunDirection));
 return mix(uHorizon,uZenith,height)+uSunRGB*(.10*pow(sun,9.)+.42*pow(sun,65.));
}`;
