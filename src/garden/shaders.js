/* Shaders GLSL ES 3.0 (WebGL2) del jardín. */

/** Corazón 3D (caras + pared lateral) con reflejo cromado rosa y revelado de letras por tiempo. */
export const SCENE_VS = `#version 300 es
layout(location=0) in vec3 aPos; layout(location=1) in vec2 aN; layout(location=2) in vec2 aUV;
uniform float uSign,uCos,uSin; uniform int uMode; out vec2 vUV; out vec3 vN;
void main(){
  float X=aPos.x-540., Y=aPos.y-480., Zz=aPos.z*uSign;
  float sx=X*uCos+Zz*uSin, dp=-X*uSin+Zz*uCos;
  gl_Position=vec4(sx/540., -Y/480., -dp/700., 1.);
  vec3 n=vec3(aN, sqrt(max(0.,1.-dot(aN,aN)))*uSign);
  if(uMode==1){ vUV=aUV; vN=normalize(vec3(aN*.55,.83)); }
  else { vUV=vec2(uSign>0.?aPos.x/1080.:1.-aPos.x/1080., aPos.y/960.); vN=vec3(n.x*uCos+n.z*uSin, n.y, -n.x*uSin+n.z*uCos); }
}`;

export const SCENE_FS = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uSheet; uniform float uT; uniform int uMode; in vec2 vUV; in vec3 vN; out vec4 o;
vec3 chrome(vec3 n){
  vec3 r=vec3(2.*n.z*n.x, 2.*n.z*n.y, 2.*n.z*n.z-1.);
  float up=-r.y;
  vec3 sky=vec3(255.,240.,248.)/255., hor=vec3(78.,36.,70.)/255., flo=vec3(246.,168.,210.)/255.;
  vec3 c=mix(hor,sky,smoothstep(.03,.4,up));
  c=mix(c,flo,smoothstep(.03,.45,-up));
  float st=exp(-pow((r.x-.5)/.085,2.));
  c+=st*.85*vec3(1.,.95,.98);
  c+=pow(1.-abs(n.z),3.)*.55*vec3(1.,.86,.94);
  return c;
}
void main(){
  vec4 tx=texture(uSheet,vUV);
  if(tx.b<.5) discard;
  float rv=textureLod(uSheet,vUV,0.).g*3.;
  float vis=uT>=3.?1.:smoothstep(rv-.01,rv+.01,uT);
  vec3 c=chrome(normalize(vN));
  if(uMode==1) c*=.8;
  o=vec4(min(c,1.)*tx.r*vis,1.);
}`;

/** Triángulo a pantalla completa para los pases de post-proceso. */
export const FULLSCREEN_VS = `#version 300 es
out vec2 vUV; void main(){ vec2 p=vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2)); vUV=p; gl_Position=vec4(p*2.-1.,0.,1.); }`;

/** Estela: mezcla el frame anterior atenuado con la escena nueva. */
export const ACCUM_FS = `#version 300 es
precision highp float; uniform sampler2D uPrev,uScene; uniform float uDecay; in vec2 vUV; out vec4 o;
void main(){ o=vec4(max(texture(uPrev,vUV).rgb*uDecay, texture(uScene,vUV).rgb),1.); }`;

/** Desenfoque gaussiano separable (13 muestras). */
export const BLUR_FS = `#version 300 es
precision highp float; uniform sampler2D uTex; uniform vec2 uDir; in vec2 vUV; out vec4 o;
void main(){ vec3 c=vec3(0.); float ws=0.; for(int i=-6;i<=6;i++){ float w=exp(-float(i*i)/12.5); c+=texture(uTex,vUV+uDir*float(i)).rgb*w; ws+=w; } o=vec4(c/ws,1.); }`;

/** Composición final: escena + brillo fino + brillo ancho. */
export const COMPOSITE_FS = `#version 300 es
precision highp float; uniform sampler2D uA,uF,uW; uniform float uGF,uGW; in vec2 vUV; out vec4 o;
void main(){ o=vec4(texture(uA,vUV).rgb+uGF*texture(uF,vUV).rgb+uGW*texture(uW,vUV).rgb,1.); }`;

/** Sprite de cada rosa: rectángulo con inclinación (se mece al pasar el dedo). */
export const QUAD_VS = `#version 300 es
uniform vec4 uR; out vec2 vUV; void main(){ vec2 p=vec2(float(gl_VertexID&1), float(gl_VertexID>>1)); vUV=p; gl_Position=vec4(mix(uR.xy,uR.zw,p),0.,1.); }`;

export const QUAD_FS = `#version 300 es
precision highp float; uniform sampler2D uTex; uniform float uDim,uLean,uA; in vec2 vUV; out vec4 o; void main(){ float w=clamp((uA-vUV.y)/uA,0.,1.); vec2 uv=vec2(vUV.x-uLean*w*w,vUV.y); o=texture(uTex,uv)*vec4(vec3(uDim),1.)*step(0.,uv.x)*step(uv.x,1.); }`;
