// The surface atlas describes the paint finish. Bare laminates and tyres
// reflect light even where that channel is zero. Leave its AO channel intact.
export const part={other:0,tread:1,sidewall:2,carbon:3,merged:4};
export function carPart(batch){
 const name=(batch.materialName||batch.name||'').toLowerCase();
 if(name.includes('tread'))return part.tread;
 if(/sidewall|tyre_sides/.test(name))return part.sidewall;
 if(name.includes('carbon'))return part.carbon;
 if(!batch.materialName && !batch.group && name.endsWith('body'))return part.merged;
 return part.other;
}

export const partInterface=`
uniform highp int uPart;
varying highp vec4 vPart;
`;

// Use the undeformed model coordinates. Striations stay on the wheel axis
// through steer, spin and suspension travel. No extra texture or draw pass.
export const partVertex=`
 vPart=vec4(aCarPos,abs(aCarNormal.z));
 if(uPart==${part.tread})vPart.z=dot(aCarPos-uWheelCenter,uWheelAxis);
`;

export const partFragment=`
uniform bool uPartSky;
// x = roughness, y = specular scale, z = rubber weight, w = coverage.
vec4 partFinish(vec3 color){
 if(uPart==0)return vec4(0.);
 vec3 weights=vec3(uPart==${part.tread},uPart==${part.sidewall},uPart==${part.carbon});
 vec3 p=vPart.xyz;
 if(uPart==${part.merged}){
  // Six single-mesh cars share a normalized chassis. Exclude wheel hubs
  // and restrict inferred carbon to dark, neutral aerodynamic surfaces.
  vec2 axle=p.x<0.?vec2(-1.263,-.181):vec2(1.697,-.195);
  float r=distance(p.xy,axle);
  float wheel=smoothstep(.425,.47,abs(p.z))*(1.-smoothstep(.310,.326,r));
  float rubber=wheel*smoothstep(.20,.222,r);
  float tread=smoothstep(.26,.29,r)*(1.-smoothstep(.39,.78,vPart.w));
  float peak=max(color.r,max(color.g,color.b));
  float chroma=peak-min(color.r,min(color.g,color.b));
  float neutral=(1.-smoothstep(.115,.26,peak))*(1.-smoothstep(.025,.085,chroma));
  float aero=max(smoothstep(.8,1.12,abs(p.x)),max(1.-smoothstep(-.39,-.32,p.y),
                 smoothstep(.12,.19,p.y)*smoothstep(.07,.14,abs(p.z))));
  weights=vec3(rubber*tread,rubber*(1.-tread),neutral*aero*(1.-wheel));
 }
 float coverage=dot(weights,vec3(1.));
 weights/=max(.0001,coverage);
 float rough=dot(weights,vec3(.555,.66,.395));
 float level=dot(weights,vec3(.82,.40,.77));
 #if __VERSION__ >= 300
 // Filter the two fibre directions and the circumferential rubber grain
 // before they become subpixel. Only modulate the finish, never the livery.
 vec2 uv=vec2(p.x+p.y,p.z-.72*p.y);
 vec3 phase=vec3(uv.x+uv.y,uv.x-uv.y,p.z)*vec3(118.,118.,142.);
 vec3 visible=1.-smoothstep(vec3(.12),vec3(.49),fwidth(phase));
 vec3 grain=sin(6.2831853*phase)*visible;
 float weave=grain.x*grain.y;
 float detail=.15*weights.z*weave+.10*weights.x*grain.z;
 level*=1.+detail;
 rough-=.12*detail;
 #endif
 return vec4(rough,level,weights.x+weights.y,coverage);
}
// A rough surface gathers light across a wider part of the sky than a
// single probe ray. Reduce the blue cast without flattening the sun lobe.
vec3 partEnvironment(vec3 env,vec4 finish){
 float luminance=dot(env,vec3(.2126,.7152,.0722));
 return mix(env,vec3(luminance),finish.w*mix(.54,.78,finish.z));
}
`;
