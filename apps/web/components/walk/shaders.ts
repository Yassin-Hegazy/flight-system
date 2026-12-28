// The look of the walk. The live brush painter (strokes seeded on the surface, coloured from the lit
// frame, stopped at edges, over a flat ground coat) is adapted from src/painting/hall.ts in the
// author's own repository cinematic-3d-portfolio-experience at 3641ff8, as are brushes.png and
// canvas.png.

const NOISE = `
float hash(float n){return fract(sin(n*127.1)*43758.5453);}
float hash2(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
float hash3(vec3 q){return fract(sin(dot(q,vec3(127.1,311.7,74.7)))*43758.5453);}
float noise(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x),f.y);}
float noise3(vec3 q){vec3 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);
  return mix(mix(mix(hash3(i),hash3(i+vec3(1,0,0)),f.x),mix(hash3(i+vec3(0,1,0)),hash3(i+vec3(1,1,0)),f.x),f.y),
    mix(mix(hash3(i+vec3(0,0,1)),hash3(i+vec3(1,0,1)),f.x),mix(hash3(i+vec3(0,1,1)),hash3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm3(vec3 q){return noise3(q)*.52+noise3(q*2.07+7.)*.27+noise3(q*4.3+3.)*.14+noise3(q*8.9)*.07;}
`;

/** The sky from any direction, at any hour: night, day and sunset are weights that add up to one. */
const SKY = `
uniform vec3 hours,sunAt;
uniform float time;
// Only the hours that show are worked out: this is the longest sum of the whole picture.
vec3 sky(vec3 d){
  float up=clamp(d.y,-.05,1.);vec3 c=vec3(0.);
  if(hours.x>0.){
    float n=fbm3(d*vec3(3.4,6.,3.4)+vec3(time*.006,0.,0.)),m=fbm3(d*9.+4.);
    vec3 night=mix(vec3(.20,.34,.60),vec3(.050,.125,.36),smoothstep(0.,.32,up));
    night=mix(night,vec3(.022,.045,.17),smoothstep(.25,.85,up));
    night=mix(night,vec3(.62,.50,.55),.55*exp(-max(up,0.)*16.));
    float band=dot(d,normalize(vec3(.62,-.55,.42)))+(n-.5)*.24;
    night+=vec3(.20,.20,.42)*exp(-band*band*26.)*(.25+1.1*m)+vec3(.20,.13,.20)*exp(-band*band*160.)*m;
    c+=night*hours.x;
  }
  if(hours.y>0.){
    vec3 day=mix(vec3(.86,.95,.99),vec3(.47,.76,.95),smoothstep(.0,.22,up));
    day=mix(day,vec3(.20,.53,.87),smoothstep(.15,.7,up));
    float heap=fbm3(vec3(d.xz/(d.y+.32)*1.5+time*.004,2.)),cloud=smoothstep(.51,.60,heap)*smoothstep(-.02,.10,up);
    float lit=clamp((heap-fbm3(vec3((d.xz+sunAt.xz*.10)/(d.y+.36)*1.5+time*.004,2.)))*5.+.62,0.,1.);
    day=mix(day,mix(vec3(.72,.81,.95),vec3(1.,.99,.96),lit),cloud*.94);
    c+=day*hours.y;
  }
  if(hours.z>0.){
    float s=max(dot(d,sunAt),0.);
    vec3 dusk=mix(vec3(1.,.80,.47),vec3(.96,.55,.42),smoothstep(.0,.16,up));
    dusk=mix(dusk,vec3(.70,.42,.62),smoothstep(.12,.34,up));
    dusk=mix(dusk,vec3(.25,.27,.56),smoothstep(.28,.75,up));
    float streak=smoothstep(.46,.72,fbm3(vec3(d.x*3.,d.y*17.,d.z*3.)+vec3(time*.005,0.,0.)))*smoothstep(.0,.06,up);
    dusk=mix(dusk,mix(vec3(.52,.32,.55),vec3(1.,.52,.34),clamp(.15+s*s*1.2,0.,1.)),streak*.72);
    dusk+=vec3(.9,.42,.14)*(pow(s,9.)*.16+pow(s,90.)*.45);
    dusk=mix(dusk,vec3(1.,.95,.74),smoothstep(.9915,.9992,s)*.95);
    c+=dusk*hours.z;
  }
  return c;
}
`;

/** Four bones to a point, in the pose worked out for this frame. */
const BODY = `
uniform highp sampler2D poses;
mat4 bone(float b){int x=int(b+.5)*3;
  return transpose(mat4(texelFetch(poses,ivec2(x,0),0),texelFetch(poses,ivec2(x+1,0),0),texelFetch(poses,ivec2(x+2,0),0),vec4(0,0,0,1)));}
mat4 posed(vec4 j,vec4 w){return bone(j.x)*w.x+bone(j.y)*w.y+bone(j.z)*w.z+bone(j.w)*w.w;}
`;

const HEAD = `precision highp float;
precision highp int;
uniform mat4 modelMatrix,viewMatrix,projectionMatrix;
uniform vec3 cameraPosition;
`;

/**
 * One shader for everything solid: bodies have bones and handwriting has marks, and `bones` and
 * `ink` say so. With a shader for each kind, Windows would build the same long program three times.
 */
export const solidVertex = `${HEAD}
in vec3 position,position2; in vec4 tint,tint2,joint,weight,mark;
uniform float grow,bones;
${BODY}
out vec3 at,seat; out vec4 paintwork,made;
void main(){
  vec4 p=vec4(position,1.); paintwork=tint;
  if(bones>.5){p=posed(joint,weight)*vec4(mix(position,position2,grow),1.); paintwork=mix(tint,tint2,grow);}
  seat=position; made=mark;
  vec4 w=modelMatrix*p; at=w.xyz;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

export const solidFragment = `${HEAD}
in vec3 at,seat; in vec4 paintwork,made;
uniform float bones,ink,written,veil,warm,aloft,id,paint,tall,lamps,fade,land;
uniform vec3 sunLight,shade,haze,lightAt;
uniform vec4 lampAt[6];
uniform vec4 treads[6]; // both shoes and the cane: from heel to toe, and how broad
uniform mat4 nearSun,farSun;
uniform highp sampler2D nearShade,farShade;
layout(location=0) out vec4 colour;
layout(location=1) out vec4 info;
${NOISE}${SKY}
// How much light is left under a shoe: little where it stands, more as it lifts.
float underfoot(){
  float left=1.;
  for(int i=0;i<3;i++){
    vec3 a=treads[2*i].xyz,b=treads[2*i+1].xyz-a;
    vec3 q=a+b*clamp(dot(at-a,b)/max(dot(b,b),1e-6),0.,1.)-at;
    float up=max(q.y,0.),r=treads[2*i].w,soft=r+up*.8,near=length(q.xz);
    left*=1.-.72*exp(-near*near/(soft*soft))*r/(r+up*2.2)*step(-.12,q.y);
  }
  return left;
}
float seen(highp sampler2D map,mat4 to,float bias){
  vec3 q=(to*vec4(at,1.)).xyz*.5+.5;
  if(any(lessThan(q.xy,vec2(.002)))||any(greaterThan(q.xy,vec2(.998))))return 1.;
  float s=0.;
  for(int i=0;i<4;i++){vec2 o=(vec2(i%2,i/2)-.5)*1.6/2048.;s+=step(q.z-bias,textureLod(map,q.xy+o,0.).r);}
  return s*.25;
}
void main(){
  if(fade<1.){
    // The coat goes on from the hat down.
    float worn=noise3(bones>.5?seat*vec3(11.,5.,11.):at*vec3(9.,5.,9.));
    if((bones>.5?(1.-seat.y/1.85)*.86+worn*.14:worn*.7+hash3(floor(at*60.))*.3)>fade)discard;
  }
  vec3 n=normalize(cross(dFdx(at),dFdy(at))),away=at-cameraPosition;
  float far=length(away);vec3 d=away/far;
  if(dot(n,d)>0.)n=-n;
  vec3 c=paintwork.rgb;
  float wet=0.;
  if(ink>.5){
    // Handwriting: when the brush was here, how far across it, how far along, how far from an end.
    if(made.x>written)discard;
    float hair=noise(vec2(made.y*5.5+3.,made.z*1.7)),thin=noise(vec2(made.y*15.,made.z*3.1));
    float dry=(1.-smoothstep(.0,.20,made.w))*.52;
    if(hair*.45+thin*.55<dry*smoothstep(.2,.9,abs(made.y)+.25))discard;
    c*=.80+.30*hair+.14*thin;
    wet=1.-smoothstep(0.,.022,written-made.x);
  }
  float grain=fbm3(at*(land>.5?.30:.55)),river=0.;
  vec3 toward=d;
  if(land>.5){
    // Grass, dry on the crown of the hill, deep in the hollows. A river crosses the far plain.
    float worn=noise(at.xz*.09)*.6+noise(at.xz*.6)*.4;
    c=mix(vec3(.27,.41,.21),vec3(.52,.55,.28),worn);
    c=mix(c,vec3(.37,.49,.28),smoothstep(.45,.75,noise(at.xz*.035+9.)));
    float bank=abs(at.z+178.+14.*sin(at.x*.021)+6.*sin(at.x*.05));
    river=1.-smoothstep(15.,17.,bank);
    c=mix(c,vec3(.80,.72,.52),(1.-smoothstep(16.,24.,bank))*.8);
    if(river>0.){vec3 r=reflect(d,normalize(vec3((noise(at.xz*.3+time*.3)-.5)*.16,1.,(noise(at.xz*.3+5.)-.5)*.16)));toward=vec3(r.x,abs(r.y),r.z);}
  }
  // The sky in the river, or behind a drawing: worked out in one place, as it is most of this shader.
  vec3 air=vec3(0.);
  if(river>0.||paint<1.)air=sky(toward);
  if(land>.5){
    c=mix(c,air*1.02,river);
    if(river>.5&&veil<.01){colour=vec4(mix(c,haze,1.-exp(-max(far-60.,0.)/420.)),1.);info=vec4(n*.5+.5,id);return;}
    n=normalize(mix(n,vec3(0.,1.,0.),.25));
  }
  c*=.80+.40*grain;
  float sun=dot(n,lightAt),lightness=smoothstep(-.12,.75,sun);
  float open=min(seen(nearShade,nearSun,.0016),seen(farShade,farSun,.0022));
  lightness*=mix(1.,open,.92*(1.-aloft));
  vec3 lit=c*(shade*(.72+.40*n.y)+sunLight*lightness);
  if(lamps>0.)for(int i=0;i<6;i++){vec3 l=lampAt[i].xyz-at;float r=dot(l,l);lit+=c*vec3(1.,.66,.30)*lamps*lampAt[i].w*(.30+.70*max(dot(n,l/sqrt(r)),0.))*20./(4.+r);}
  lit+=c*aloft*hours.y*vec3(.48,.46,.42); // full daylight on the places while they hang in the sky
  lit+=c*aloft*hours.x*vec3(.62,.60,.70); // and at night they are seen as one sees them in a dream
  if(land<.5)lit+=c*vec3(1.02,.66,.38)*hours.z*hours.z*smoothstep(.05,.85,dot(n,normalize(sunAt+vec3(.35,.25,0.)))); // the low sun on his face
  if(bones<.5&&n.y>.5&&far<40.)lit*=underfoot();
  lit+=paintwork.rgb*paintwork.a*mix(vec3(.10),vec3(2.0,1.5,.9),lamps);
  float rim=pow(1.-max(dot(n,-d),0.),3.);
  lit+=(sunLight*.22+shade*.30)*rim*c;
  lit=mix(lit,haze,(1.-exp(-max(far-30.,0.)/330.))*.80);
  lit+=(c*.75+vec3(.10,.07,.03))*warm; // the place under the pointer
  lit+=c*wet*.35; // paint that has only just gone on
  // Paint climbs from the foot of a drawing to its top.
  float body=1.;
  if(paint<1.){
    float climb=clamp(seat.y/tall,0.,1.);
    body=smoothstep(-.02,.05,paint*1.35-climb*.8-noise3(seat*.7/max(tall*.05,.6))*.30-.01);
    float rule=abs(fract((gl_FragCoord.x*.8+gl_FragCoord.y)*.11)-.5)*2.;
    air+=mix(vec3(.55,.70,1.),paintwork.rgb,.45)*smoothstep(.45,.9,rule)*(.05+.13*max(sun,0.)+.05*dot(paintwork.rgb,vec3(.33)));
    lit=mix(air,lit,body);
  }
  lit=mix(lit,vec3(.24,.30,.62),veil); // the ground is only blue depth until we are under the clouds
  colour=vec4(lit,body);
  info=vec4(n*.5+.5,id);
}`;

export const depthFragment = `${HEAD}
in vec3 at; uniform float fade;
${NOISE}
out vec4 o;
void main(){if(fade<.5)discard;o=vec4(1.);}`;

export const screenVertex = `${HEAD}
in vec3 position; out vec2 uv;
void main(){uv=position.xy*.5+.5;gl_Position=vec4(position.xy,1.,1.);}`;

export const skyFragment = `${HEAD}
in vec2 uv; uniform mat4 unproject; uniform float twinkle;
layout(location=0) out vec4 colour;
layout(location=1) out vec4 info;
${NOISE}${SKY}
void main(){
  vec4 p=unproject*vec4(uv*2.-1.,1.,1.);vec3 d=normalize(p.xyz/p.w-cameraPosition);
  colour=vec4(sky(d),1.);info=vec4(.5,.5,.5,0.);
}`;

/** The ground coat: flat patches with firm edges (a small Kuwahara filter). */
export const groundFragment = `${HEAD}
in vec2 uv; uniform sampler2D beauty; uniform vec2 px; uniform float reach; out vec4 o;
void main(){
  vec4 raw=texture(beauty,uv);vec3 best=raw.rgb;float least=1e9;
  for(int q=0;q<4;q++){
    vec2 s=vec2(q%2==0?-1.:1.,q<2?-1.:1.)*reach*px;vec3 sum=vec3(0.),square=vec3(0.);
    for(int i=0;i<3;i++)for(int j=0;j<3;j++){vec3 c=textureLod(beauty,uv+s*vec2(i,j)*.5,0.).rgb;sum+=c;square+=c*c;}
    sum/=9.;vec3 v=abs(square/9.-sum*sum);float spread=v.r+v.g+v.b;
    if(spread<least){least=spread;best=sum;}
  }
  o=vec4(best,1.);
}`;

export const strokeVertex = `${HEAD}
in vec2 position; in vec3 seat; in vec4 facing;
#ifdef BONES
in vec3 seat2; in vec4 joint,weight; uniform float grow,fade;
${BODY}
#endif
#ifdef WRITTEN
in vec3 heading; uniform float written; // which way the brush went, and when
#endif
uniform sampler2D beauty; uniform highp sampler2D depthMap;
uniform vec2 size,lens; uniform float dense,broadness,time,share,starry;
out vec2 uv; flat out vec3 colour; flat out vec2 cell; flat out float far,shoe;
${NOISE}
vec4 look(vec2 p){return textureLod(beauty,p/size,0.);}
#ifdef DOME
// Open sky, or a place that is only a drawing on it so far.
bool open(vec2 p){return textureLod(depthMap,p/size,0.).r>.99999||look(p).a<.5;}
#endif
float tone(vec3 c){return dot(c,vec3(.28,.6,.12));}
float distanceAt(vec2 p){return lens.y/(textureLod(depthMap,p/size,0.).r*2.-1.+lens.x);}
vec2 onScreen(vec3 at){vec4 h=projectionMatrix*viewMatrix*vec4(at,1.);return (h.xy/h.w*.5+.5)*size;}
void main(){
  gl_Position=vec4(2.,2.,2.,1.);uv=cell=vec2(0.);colour=vec3(0.);far=shoe=0.;
  float pick=fract(facing.w*255.37+seat.x*3.13+seat.y*7.71+seat.z*1.37),rank=facing.w*.5+.5;
  if(rank>share)return; // first of all: a stroke that is left out costs next to nothing
  #ifdef DOME
  vec3 place=cameraPosition+seat*900.,normal=-seat;
  #else
  vec4 p=vec4(seat,1.);vec3 turned=facing.xyz;
  #ifdef BONES
  mat4 b=posed(joint,weight);p=b*vec4(mix(seat,seat2,grow),1.);turned=mat3(b)*turned;
  #endif
  vec3 place=(modelMatrix*p).xyz,normal=normalize(mat3(modelMatrix)*turned);
  #endif
  #ifdef BONES
  shoe=step(seat.y,.13);
  if(rank>fade*1.02||(fade<1.&&(1.-seat.y/1.85)*.86+.14>fade))return;
  #endif
  #ifdef WRITTEN
  if(heading.z>written)return;
  #endif
  vec3 away=place-cameraPosition;float tilt=-dot(normalize(away),normal);
  if(tilt<.04)return;
  vec4 h=projectionMatrix*viewMatrix*vec4(place,1.);
  if(h.w<.3||any(greaterThan(abs(h.xy),vec2(h.w*1.1))))return;
  vec2 m=(h.xy/h.w*.5+.5)*size;far=h.w;
  float focal=projectionMatrix[1][1]*.5*size.y;
  float w=size.y*broadness*(.65+.7*hash(pick*91.))*(pick<.18?2.1:1.),l=w*mix(4.2,6.4,hash(pick*17.));
  #ifdef DOME
  l*=1.7;
  if(!open(m))return;
  #else
  float need=2.7*focal*focal*tilt/(far*far*w*l),shown=1.-smoothstep(need*.7,need,rank*dense);
  if(shown<=0.)return;
  if(abs(distanceAt(clamp(m,vec2(1.),size-1.))-far)>.06+far*.02)return;
  float grow=clamp(sqrt(need/dense),1.,1.7);w*=grow*shown;l*=grow*shown;
  #endif
  vec4 at=look(m);
  #ifndef DOME
  if(at.a<.5)return;
  #endif
  #ifdef DOME
  // The night turns slowly. By day and at dusk the brush runs level.
  vec3 q=seat*2.3;float e0=.05,a0=noise3(q),swirl=atan(noise3(q+vec3(0.,e0,0.))-a0,noise3(q+vec3(e0,0.,0.))-a0);
  vec2 form=mix(vec2(1.,(pick-.5)*.3),vec2(-sin(swirl),cos(swirl)),starry);form=normalize(form+1e-4);
  #else
  vec3 along=abs(normal.y)>.75?normalize(vec3(1.,0.,.3*(pick-.5))-normal*normal.x):hash(floor(place.x*.25)+floor(place.y*.2)*7.)>.4?vec3(0.,1.,0.):normalize(cross(normal,vec3(0.,1.,0.))+1e-4);
  #ifdef BONES
  along=normalize(vec3(0.,-1.,0.)+normal*normal.y+1e-4);
  #endif
  #ifdef WRITTEN
  along=normalize(mat3(modelMatrix)*vec3(heading.xy,0.));
  #endif
  vec2 form=onScreen(place+along*far*.01)-m;form=length(form)>1e-4?normalize(form):vec2(1.,0.);
  #endif
  #ifdef DOME
  float sure=0.;vec2 edge=vec2(1.,0.); // a stroke of sky never follows the edge of a place
  #else
  float e=max(1.5,w*.8);
  vec2 slope=vec2(tone(look(m+vec2(e,0.)).rgb)-tone(look(m-vec2(e,0.)).rgb),tone(look(m+vec2(0.,e)).rgb)-tone(look(m-vec2(0.,e)).rgb));
  float sure=smoothstep(.05,.16,length(slope));vec2 edge=vec2(-slope.y,slope.x)/(length(slope)+1e-5);
  #endif
  vec2 twice=mix(vec2(form.x*form.x-form.y*form.y,2.*form.x*form.y),vec2(edge.x*edge.x-edge.y*edge.y,2.*edge.x*edge.y),sure);
  float a=.5*atan(twice.y,twice.x)+(hash(pick*5.)-.5)*.34*(1.-.7*sure);vec2 dir=vec2(cos(a),sin(a)),ends=vec2(0.);
  for(int i=0;i<2;i++){
    float s=i==0?-1.:1.;
    #ifdef DOME
    ends[i]=.5*(open(m+dir*s*l*.5)?1.:.4);
    #else
    vec4 half1=look(m+dir*s*l*.25),full=look(m+dir*s*l*.5);
    ends[i]=.5*mix(1.,.5,smoothstep(.06,.15,length(full.rgb-at.rgb)))*mix(1.,.34,smoothstep(.06,.15,length(half1.rgb-at.rgb)));
    if(full.a<.5)ends[i]*=.5;
    float room=.08+far*.02;
    if(abs(distanceAt(m+dir*s*l*.5)-far)>room+l*.5*far/focal)ends[i]*=.55;
    if(abs(distanceAt(m+dir*s*l*.25)-far)>room+l*.25*far/focal)ends[i]*=.45;
    #endif
  }
  #ifdef DOME
  // The colour along its length, as far as that is sky.
  vec2 e1=m+dir*l*ends.y*.5,e2=m-dir*l*ends.x*.5;
  vec3 c=(at.rgb*2.+(open(e1)?look(e1).rgb:at.rgb)+(open(e2)?look(e2).rgb:at.rgb))*.25;
  #else
  vec3 c=(at.rgb*2.+look(m+dir*l*ends.y*.5).rgb+look(m-dir*l*ends.x*.5).rgb)*.25;
  #endif
  #ifdef DOME
  c*=1.+(hash(pick*8.)-.5)*mix(.26,.07,tone(c));
  #else
  c*=1.+(hash(pick*8.)-.5)*mix(.30,.13,tone(c));
  #endif
  c*=1.+(vec3(hash(pick*11.),hash(pick*12.),hash(pick*13.))-.5)*.08;
  colour=c;
  float t=mix(-ends.x,ends.y,position.x),bow=(hash(pick*3.)-.5)*.16*l*(1.-4.*t*t)*(1.-sure);
  vec2 o=m+dir*t*l+vec2(-dir.y,dir.x)*(position.y*w*.5+bow);
  gl_Position=vec4(o/size*2.-1.,0.,1.);
  uv=vec2(position.x,position.y*.5+.5);cell=vec2(floor(hash(pick*21.)*4.),floor(hash(pick*22.)*8.));
}`;

export const strokeFragment = `${HEAD}
in vec2 uv; flat in vec3 colour; flat in vec2 cell; flat in float far,shoe;
uniform sampler2D brushes,beauty,info; uniform float him; uniform highp sampler2D depthMap; uniform vec2 lens;
out vec4 o;
void main(){
  float d=texelFetch(depthMap,ivec2(gl_FragCoord.xy),0).r;
  #ifdef DOME
  if(d<.99999&&texelFetch(beauty,ivec2(gl_FragCoord.xy),0).a>.5)discard;
  #else
  float z=lens.y/(d*2.-1.+lens.x);
  if(z<far*.95-.08||z>far*1.12+.3)discard;
  // The ground is painted round his shoes, never over them, and the shoes not over the ground.
  float who=texelFetch(info,ivec2(gl_FragCoord.xy),0).a;
  #ifdef BONES
  if(shoe>.5&&who<him)discard;
  #else
  if(far<14.&&who>2.5/255.)discard;
  #endif
  #endif
  float v=texture(brushes,(cell+vec2(.01+.98*uv.x,.06+.88*uv.y))/vec2(4.,8.)).r,a=smoothstep(.12,.62,v);
  if(a<.01)discard;
  float ridge=clamp(dFdy(v)*.75-dFdx(v)*.7,-.35,.35);
  o=vec4(colour*(.92+.11*v)*(1.+ridge*.45),a*.92);
}`;

export const cloudVertex = `${HEAD}
in vec2 position; in vec3 heart; in vec4 out4,make;
uniform float time,drift,swept,drop;
uniform vec2 size;
out vec2 uv; flat out vec3 colour; flat out vec2 cell; flat out float far,thin;
${NOISE}
void main(){
  gl_Position=vec4(2.,2.,2.,1.);uv=cell=vec2(0.);colour=vec3(0.);far=thin=0.;
  float pick=make.x,late=make.y,r=out4.w*(1.+.05*sin(time*.45+heart.x*.3+pick*2.));
  vec3 n=out4.xyz,p=heart+vec3(sin(time*.05+heart.z*.1)*2.2+drift,sin(time*.21+heart.x*.2)*.5,0.)+n*r*(.72+.28*pick);
  // Brushed on one by one; under them they only thin out.
  float gone=smoothstep(pick*.3,pick*.3+.7,swept),keep=1.-gone;
  if(keep<=0.)return;
  vec4 v=viewMatrix*vec4(p,1.);far=-v.z;
  if(far<1.5||dot(n,normalize(cameraPosition-p))<-.25)return;
  vec3 nv=mat3(viewMatrix)*n;
  vec2 dir=normalize(vec2(-nv.y,nv.x)*(nv.y<0.?-1.:1.)+vec2(-.22,0.));
  float a=(hash(pick*31.)-.5)*.34;dir=mat2(cos(a),sin(a),-sin(a),cos(a))*dir;
  float l=make.z*out4.w,w=make.w*out4.w,t=position.x-.5;
  vec2 o=dir*t*l+vec2(-dir.y,dir.x)*(position.y*w*.5+(.25-t*t)*l*.42);
  v.xy+=o;
  gl_Position=projectionMatrix*v;
  // Moonlight from the left, a warm glow from beyond the horizon, blue in the hollows.
  float lit=clamp(.5+.5*dot(n,normalize(vec3(-.55,.75,.30)))+(pick-.5)*.09,0.,1.);
  float glow=clamp(dot(n,normalize(vec3(.1,.35,-1.)))+.25,0.,1.);
  vec3 c=mix(vec3(.17,.22,.52),vec3(.37,.43,.77),smoothstep(.12,.55,lit));
  c=mix(c,vec3(.69,.71,.93),smoothstep(.48,.84,lit)*(.6+.4*late));
  c=mix(c,vec3(1.,.95,.90),smoothstep(.80,.99,lit)*late*.9);
  c=mix(c,vec3(1.,.72,.62),glow*.38*smoothstep(.3,.8,lit));
  float away=1.-exp(-max(far-35.,0.)/120.);
  c=mix(c,mix(vec3(.38,.45,.76),vec3(.88,.68,.70),.40+.35*n.y),away*.72);
  c*=1.+(vec3(hash(pick*11.),hash(pick*12.),hash(pick*13.))-.5)*.05;
  colour=c;thin=smoothstep(4.,18.,far)*(1.-smoothstep(.0,.35,drop)*smoothstep(.22,.55,l*projectionMatrix[1][1]*.5/far))*(1.-gone);
  uv=vec2(position.x,position.y*.5+.5);cell=vec2(floor(hash(pick*21.)*4.),floor(hash(pick*22.)*8.));
}`;

export const cloudFragment = `${HEAD}
in vec2 uv; flat in vec3 colour; flat in vec2 cell; flat in float far,thin;
uniform sampler2D brushes; uniform highp sampler2D depthMap; uniform vec2 lens;
out vec4 o;
void main(){
  float d=texelFetch(depthMap,ivec2(gl_FragCoord.xy),0).r;
  if(d<.99999&&lens.y/(d*2.-1.+lens.x)<far)discard;
  float v=texture(brushes,(cell+vec2(.01+.98*uv.x,.06+.88*uv.y))/vec2(4.,8.)).r,a=smoothstep(.10,.55,v)*thin;
  if(a<.01)discard;
  float ridge=clamp(dFdy(v)*.75-dFdx(v)*.7,-.35,.35);
  o=vec4(colour*(.93+.10*v)*(1.+ridge*.4),a*.94);
}`;

export const glowFragment = `${HEAD}
in vec2 uv; uniform sampler2D from; uniform vec2 step1; uniform float first; out vec4 o;
void main(){
  vec3 c=vec3(0.);float n=0.;
  for(int i=-6;i<=6;i++){float w=exp(-float(i*i)*.07);vec3 s=texture(from,uv+step1*float(i)).rgb;if(first>.5)s=max(s-vec3(1.02),0.)*1.6;c+=s*w;n+=w;}
  o=vec4(c/n,1.);
}`;

export const finishFragment = `${HEAD}
in vec2 uv;
uniform sampler2D painted,beauty,info,canvasMap,glow; uniform highp sampler2D depthMap;
uniform vec2 px,lens,size; uniform float thick,mist,drop; uniform mat4 unproject;
out vec4 o;
${NOISE}${SKY}
float at(vec2 p){return min(lens.y/(texture(depthMap,p).r*2.-1.+lens.x),2000.);}
float contour(vec2 p,float r){
  float e=0.;vec4 a=texture(info,p);float z=at(p);
  for(int i=0;i<4;i++){
    vec2 s=(i==0?vec2(1,0):i==1?vec2(0,1):i==2?vec2(.7,.7):vec2(-.7,.7))*px*r;
    vec4 b=texture(info,p+s),c=texture(info,p-s);float zb=at(p+s),zc=at(p-s);
    e=max(e,step(.002,abs(b.a-c.a)));
    e=max(e,smoothstep(.45,.9,length(b.rgb-c.rgb)*2.)*.75);
    e=max(e,smoothstep(.02,.05,abs(zb+zc-2.*z)/z));
  }
  return e;
}
void main(){
  vec4 under=texture(painted,uv);vec3 c=under.rgb;vec4 lit=texture(beauty,uv);
  float bare=clamp(under.a,0.,1.); // where no cloud has been painted over
  vec2 sway=(vec2(noise(uv*size/9.),noise(uv*size/9.+40.))-.5)*px*1.7*thick;
  float id=texture(info,uv).a,line=contour(uv+sway,thick)*bare;
  line=max(line,.6*contour(uv+sway*1.7+px*thick*.7,thick)*bare);
  float z=at(uv),tooth=.62+.5*noise(uv*size*.7);
  float drawn=1.-min(lit.a,min(textureLod(beauty,uv+px*2.*thick,0.).a,textureLod(beauty,uv-px*2.*thick,0.).a));
  c=1.-(1.-c)*(1.-vec3(.80,.89,1.)*line*tooth*drawn*.86);
  c=mix(c,c*vec3(.34,.28,.36),line*(1.-drawn)*step(.003,id)*.50*tooth*(1.-smoothstep(120.,260.,z)));
  // Stars go over the paint, as dabs.
  if(hours.x>.01&&texture(depthMap,uv).r>.99999){
    vec4 p=unproject*vec4(uv*2.-1.,1.,1.);vec3 d=normalize(p.xyz/p.w-cameraPosition);
    for(int k=0;k<2;k++){
      float g=k==0?34.:80.;vec2 q=vec2(atan(d.x,-d.z)*1.1,asin(d.y)*1.25)*g,i=floor(q);
      float h=hash2(i+float(k)*17.);
      if(h>(k==0?.80:.72)){vec2 f=fract(q)-.5-.6*(vec2(hash2(i+3.),hash2(i+5.))-.5);float r=length(f),b=(.65+.35*sin(time*(1.+h*3.)+h*90.));
        c+=mix(vec3(1.,.90,.66),vec3(.80,.90,1.),step(.5,fract(h*37.)))*hours.x*b*(k==0?exp(-r*r*330.)*1.1+exp(-r*r*34.)*.20:exp(-r*r*190.)*.55)*smoothstep(.0,.12,d.y)*bare;}
    }
  }
  c+=texture(glow,uv).rgb*.75;
  if(mist>0.){
    // Inside the cloud: soft banks going up past us, thick and then thin.
    vec2 q=(uv-.5)*vec2(size.x/size.y,1.);
    float slow=fbm3(vec3(q*vec2(1.1,1.7)-vec2(time*.02,drop),time*.04)),fine=fbm3(vec3(q*vec2(2.6,4.2)-vec2(time*.03,drop*1.7),time*.05+9.));
    float bank=slow*.68+fine*.32,m=smoothstep(0.,1.,(bank-.5)*2.6+mist*2.5-.85);
    vec3 fog=mix(vec3(.24,.30,.62),vec3(.60,.63,.90),smoothstep(.34,.66,bank+uv.y*.10));
    fog=mix(fog,vec3(.93,.84,.90),smoothstep(.55,.72,bank)*.45);
    c=mix(c,fog,m);
  }
  float weave=texture(canvasMap,uv*size/(256.*thick)).r;
  c*=1.+(weave-.5)*.11;
  vec2 v=(uv-.5)*vec2(1.05,1.);c*=1.-.32*smoothstep(.20,.62,dot(v,v)*1.5);
  c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,1.10);
  o=vec4(c,1.);
}`;

/** Smooths the steps of a slanting edge: it looks which way the edge runs, and mixes along it. */
export const smoothFragment = `${HEAD}
in vec2 uv; uniform sampler2D drawn; uniform vec2 px; out vec4 o;
float bright(vec3 c){return dot(c,vec3(.3,.59,.11));}
vec3 along(vec2 way,float far){return texture(drawn,uv+way*far).rgb+texture(drawn,uv-way*far).rgb;}
void main(){
  vec3 c=texture(drawn,uv).rgb;
  float a=bright(textureOffset(drawn,uv,ivec2(-1,1)).rgb),b=bright(textureOffset(drawn,uv,ivec2(1,1)).rgb),
    d=bright(textureOffset(drawn,uv,ivec2(-1,-1)).rgb),e=bright(textureOffset(drawn,uv,ivec2(1,-1)).rgb),m=bright(c);
  float low=min(m,min(min(a,b),min(d,e))),high=max(m,max(max(a,b),max(d,e)));
  o=vec4(c,1.);
  // Nothing to smooth, or no edge but a thing of its own, like a star: that keeps its shape.
  if(high-low<max(.04,high*.1)||abs(m-(a+b+d+e)*.25)>(high-low)*.6)return;
  vec2 way=vec2(d+e-a-b,b+e-a-d);
  way=clamp(way/(min(abs(way.x),abs(way.y))+max((a+b+d+e)*.03,.008)),-8.,8.)*px;
  vec3 near=along(way,1./6.)*.5,wide=near*.5+along(way,.5)*.25;
  float l=bright(wide);
  // Too far along, and it has met something else.
  o.rgb=l<low||l>high?near:wide;
}`;
