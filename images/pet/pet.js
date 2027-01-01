(()=>{
const preference=matchMedia('(prefers-reduced-motion: reduce)');
let calm=preference.matches;
/* All pivots are in the supplied figure's original, Y-up coordinates. Children
   receive a parent-relative offset; the same rig feeds both renderers. */
if(!window.THREE||!window.petData)return;
const H=96,S=160,FOOT=20,unit=(9.12-.41)/H;
const root=new THREE.Group(),scene=new THREE.Scene();
scene.add(root);
const bones={},pivots={},parts=[];
function joint(name,parent,x,y,z){
 const point=new THREE.Vector3(x,y,z),group=new THREE.Group();
 pivots[name]=point;
 group.position.copy(point);
 if(parent)group.position.sub(pivots[parent]);
 (bones[parent]||root).add(group);bones[name]=group;
}
joint('hips',null,0,3.91,0);
joint('body','hips',0,4.14,0);
joint('cape','body',-.1,5.96,-.17);
joint('head','body',-.16,6.37,.04);
joint('locks0','head',-1.37,7.22,-.25);
joint('locks1','head',.95,7.71,-.48);
joint('nape','head',-.2,7.48,-.95);
joint('arm0','body',-.89,5.79,0);joint('arm1','body',.60,5.79,0);
joint('fore0','arm0',-1.11,4.57,.02);joint('fore1','arm1',1.18,5.14,.04);
joint('hand0','fore0',-1.15,3.87,.18);joint('hand1','fore1',1.76,5.95,.21);
joint('thigh0','hips',-.23,3.91,.02);joint('thigh1','hips',.38,3.91,-.01);
joint('shin0','thigh0',-.42,2.4,.11);joint('shin1','thigh1',.49,2.4,-.05);
joint('foot0','shin0',-.69,.89,.1);joint('foot1','shin1',.55,.89,-.09);
joint('brow','head',-.94,7.56,1.06);
joint('smile','head',-.38,6.68,1.08);
joint('gaze','head',-.16,6.37,.04);
joint('knife','hand1',2,6.13,.32);
const cam=new THREE.OrthographicCamera(-S*unit/2,S*unit/2,(S-FOOT)*unit,-FOOT*unit,.1,100);
cam.position.z=30;
const canvas=document.createElement('canvas');
let gpu=null;
try{
 const context=canvas.getContext('webgl2',{antialias:true,alpha:true})||canvas.getContext('webgl',{antialias:true,alpha:true});
 if(context){
  gpu=new THREE.WebGLRenderer({canvas,context,alpha:true,antialias:true});
  gpu.setPixelRatio(Math.min(devicePixelRatio,1.75));gpu.setSize(S,S);
 }
}catch(err){gpu=null}
const display=gpu?canvas:document.createElement('canvas');
display.style.cssText='display:block;width:160px;height:160px;pointer-events:none';
const material=new THREE.ShaderMaterial({
 side:THREE.DoubleSide,
 vertexShader:`
 attribute vec4 pigment;
 varying vec4 base;
 varying vec3 n;
 void main(){
  n=normalMatrix*normal;
  base=pigment;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
 fragmentShader:`
 varying vec4 base;
 varying vec3 n;
 void main(){
  vec3 v=normalize(n);
  float diffuse=max(dot(v,vec3(.287,.575,.766)),0.);
  float shine=pow(max(dot(v,vec3(.153,.306,.939)),0.),24.);
  vec3 light=mix(vec3(.50,.59,.56),vec3(.92),.5+.5*v.y)+.36*diffuse;
  gl_FragColor=vec4(base.rgb*light+shine*(.055+.32*base.a),1.);
 }`
});
function unpack(){
 const data=atob(window.petData),bytes=new Uint8Array(data.length);
 for(let i=0;i<data.length;i++)bytes[i]=data.charCodeAt(i);
 let offset=0;
 function read(Type,length){
  const result=new Type(bytes.buffer,offset,length);offset+=result.byteLength;return result
 }
 for(const [name,count,length] of window.petGeometry){
  const packed=read(Int16Array,3*count),norm=read(Int8Array,3*count);
  offset+=count%2;
  const col=read(Uint8Array,4*count),tri=read(Uint16Array,length);
  const p=new Float32Array(3*count),pivot=pivots[name].toArray();
  for(let j=0;j<p.length;j++)p[j]=packed[j]/3000-pivot[j%3];
  const group=bones[name];
  if(gpu){
   const geom=new THREE.BufferGeometry();
   geom.setAttribute('position',new THREE.BufferAttribute(p,3));
   geom.setAttribute('normal',new THREE.BufferAttribute(norm,3,true));
   geom.setAttribute('pigment',new THREE.BufferAttribute(col,4,true));
   geom.setIndex(new THREE.BufferAttribute(tri,1));
   const mesh=new THREE.Mesh(geom,material);mesh.frustumCulled=false;group.add(mesh);
  }else parts.push({group,p,norm,col,tri,screen:new Float32Array(p.length)});
 }
 delete window.petData;delete window.petGeometry;
}
unpack();

// Small orthographic depth buffer when Chrome has disabled hardware graphics.
// Uses the same 3D joints, geometry, lights and timings. No image downloads.
function softwareRenderer(){
 const size=display.width=display.height=240,scale=size/S;
 const ctx=display.getContext('2d'),image=ctx.createImageData(size,size),pixels=image.data;
 const depth=new Float32Array(size*size),k=scale/unit;
 return ()=>{
  scene.updateMatrixWorld();pixels.fill(0);depth.fill(-Infinity);
  for(const {group,p,norm,col,tri,screen:q} of parts){
   if(!group.visible)continue;
   const m=group.matrixWorld.elements;
   for(let i=0;i<p.length;i+=3){
    const x=p[i],y=p[i+1],z=p[i+2];
    q[i]=size/2+k*(x*m[0]+y*m[4]+z*m[8]+m[12]);
    q[i+1]=(S-FOOT)*scale-k*(x*m[1]+y*m[5]+z*m[9]+m[13]);
    q[i+2]=x*m[2]+y*m[6]+z*m[10]+m[14];
   }
   for(let t=0;t<tri.length;t+=3){
    const a=3*tri[t],b=3*tri[t+1],c=3*tri[t+2],ax=q[a],ay=q[a+1];
    const bx=q[b],by=q[b+1],cx=q[c],cy=q[c+1];
    const x0=Math.max(0,Math.ceil(Math.min(ax,bx,cx))),x1=Math.min(size-1,Math.floor(Math.max(ax,bx,cx)));
    if(x0>x1)continue;
    const y0=Math.max(0,Math.ceil(Math.min(ay,by,cy))),y1=Math.min(size-1,Math.floor(Math.max(ay,by,cy)));
    if(y0>y1)continue;
    const dx=bx-ax,dy=by-ay,ex=cx-ax,ey=cy-ay,den=dx*ey-ex*dy;
    if(Math.abs(den)<.00001)continue;
    const j=tri[t]*4;
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
     const u=((x-ax)*ey-(y-ay)*ex)/den,v=((y-ay)*dx-(x-ax)*dy)/den,w=1-u-v;
     if(u<0||v<0||w<0)continue;
     const z=w*q[a+2]+u*q[b+2]+v*q[c+2],idx=y*size+x;
     if(z<depth[idx])continue;depth[idx]=z;
     const nx=w*norm[a]+u*norm[b]+v*norm[c],ny=w*norm[a+1]+u*norm[b+1]+v*norm[c+1],nz=w*norm[a+2]+u*norm[b+2]+v*norm[c+2];
     const X=(nx*m[0]+ny*m[4]+nz*m[8])/127,Y=(nx*m[1]+ny*m[5]+nz*m[9])/127,Z=(nx*m[2]+ny*m[6]+nz*m[10])/127;
     const lit=.72+.2*Y+.36*Math.max(0,.287*X+.575*Y+.766*Z);
     const glint=(14+.32*col[j+3])*Math.pow(Math.max(0,.153*X+.306*Y+.939*Z),24);
     const r=4*idx;pixels[r]=col[j]*lit+glint;pixels[r+1]=col[j+1]*lit+glint;pixels[r+2]=col[j+2]*lit+glint;pixels[r+3]=255;
    }
   }
  }
  ctx.putImageData(image,0,0);
 };
}
const render=gpu?()=>gpu.render(scene,cam):softwareRenderer();
const el=document.createElement('div');
el.style.cssText=`position:fixed;left:0;top:0;width:${S}px;height:${S}px;z-index:2147482000;pointer-events:none`;
el.appendChild(display);
const hit=el.appendChild(document.createElement('button'));
hit.setAttribute('aria-label','Toy pet. Drag to lift, press for an action.');
hit.style.cssText=`position:absolute;left:${S/2-30}px;bottom:${FOOT}px;width:60px;height:${H}px;background:none;border:0;padding:0;border-radius:12px;pointer-events:auto;touch-action:none;cursor:grab`;
const tag=el.appendChild(document.createElement('div'));
tag.style.cssText='position:absolute;left:50%;top:4px;translate:-50%;padding:2px 8px;border-radius:9px;background:#02201a;color:#effaf6;font:600 11px sans-serif;white-space:nowrap;opacity:0;transition:opacity .2s';
const acts=[['Daggers',1800],['Decoy',900],['Blast',1100],['Time slip',1100],['Timeline threads',2600],['Hair flip',1800],
 ['Sigh…',2400],['Oh, the drama!',3800],['Snake!',2600]];
let act=null,t0=0,next=0,tagT,fired=false,pokes=[];
// Motion is driven by elapsed time, not by display refresh rate.
const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
let x=innerWidth-90,y=calm?innerHeight-4:-20,vx=0,vy=0,drag=null,prev=performance.now(),idle=prev;
let wakeUntil=prev+1200,frame=0,alarm=0,hidden=false,grounded=calm,scrollUntil=0;
let bend=0,bendV=0,flight=0,lean=0,leanV=0,nod=0,nodV=0,locks=0,locksV=0,reach=0,reachV=0;
let lastPose='',nextDraw=0;
preference.addEventListener('change',()=>{
 calm=preference.matches;finishBeat();
 if(calm){
  clearArc();act=null;gesture='';afterTrick=false;flight=bend=bendV=lean=leanV=nod=nodV=locks=locksV=reach=reachV=0;
  dots.length=0;bolt=null;dissolve();vx=vy=0;
 }
 resume()
});
// A small transparent layer follows the pet. No page-wide filters or sound.
const spark=el.appendChild(document.createElement('canvas'));
spark.setAttribute('aria-hidden','true');
spark.width=spark.height=S*2;
spark.style.cssText='position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
const ink=spark.getContext('2d');
ink.scale(2,2);
let discharge=null,lastCharge=-1000,thrown=false;
function clearArc(){
 if(discharge)ink.clearRect(0,0,S,S);
 discharge=null;
}
function pulse(kind,power=1){
 const start=performance.now();
 if(calm||hidden||document.hidden||start-lastCharge<380)return;
 lastCharge=start;
 const length=kind==='summon'?1150:kind==='trail'?780:460;
 discharge={kind,start,length,power,seed:Math.random()*100};
 wake(length+100);
}
const tip=new THREE.Vector3();
function electricity(now){
 if(!discharge)return;
 const {kind,start,length,power,seed}=discharge;
 const t=clamp((now-start)/length,0,1);
 if(t>=1||calm){clearArc();return}
 ink.clearRect(0,0,S,S);
 ink.save();
 ink.lineJoin='round';ink.lineCap='round';
 const alpha=power*ease(t*10)*(1-ease((t-.36)/.64));
 const phase=seed+t*12;
 // Keep branch points coherent through the stroke instead of randomizing each frame.
 function arc(ax,ay,bx,by,k,s=1){
  const dx=bx-ax,dy=by-ay,dist=Math.max(1,Math.hypot(dx,dy));
  ink.beginPath();ink.moveTo(ax,ay);
  for(let j=1;j<11;j++){
   const a=j/11,b=Math.sin(a*Math.PI)*s*(5*Math.sin(j*4.53+k+phase)+3*Math.sin(j*7.42-phase*.54));
   const x=ax+dx*a-b*dy/dist,y=ay+dy*a+b*dx/dist;
   ink.lineTo(x,y);
   if(j===4||j===7){
    ink.lineTo(x+dx*.06+4*s,y+dy*.04-3*s);
    ink.lineTo(x+dx*.11+3*s,y+dy*.12-8*s);
    ink.moveTo(x,y);
   }
  }
  ink.lineTo(bx,by);
  ink.globalAlpha=.32*alpha;ink.lineWidth=4*s;ink.strokeStyle='#26eca3';ink.stroke();
  ink.globalAlpha=alpha;ink.lineWidth=1.2*s;ink.strokeStyle='#cafff5';ink.stroke();
 }
 const floor=S-FOOT;
 if(kind==='land'){
  const radius=12+55*(1-(1-t)**3);
  for(const sign of [-1,1])arc(80+sign*6,floor-3,80+sign*radius,floor-5,sign,.72);
 }else if(kind==='trail'){
  for(const sign of [-1,1])arc(80+sign*12,103,80+sign*28,54-30*t,sign,.64);
 }else{
  bones.hand1.getWorldPosition(tip);
  const x0=S/2+tip.x/unit,y0=floor-tip.y/unit;
  const x1=kind==='summon'?88+29*Math.sin(4*t):96;
  const y1=kind==='summon'?12:29;
  arc(x0,y0,x1,y1,2);
  if(kind==='summon')arc(x0,y0,132,48+12*Math.sin(t*6),6,.72);
  const glow=ink.createRadialGradient(x0,y0,0,x0,y0,13);
  glow.addColorStop(0,'#caffff');glow.addColorStop(.3,'#64ffd5ad');glow.addColorStop(1,'#13ff9d00');
  ink.globalAlpha=alpha;ink.fillStyle=glow;ink.fillRect(x0-13,y0-13,26,26);
 }
 ink.restore();
}

function sleep(){
 clearArc();
 cancelAnimationFrame(frame);frame=0;clearTimeout(alarm);alarm=0
}
function wake(duration=700){
 if(hidden||document.hidden)return;
 wakeUntil=Math.max(wakeUntil,performance.now()+duration);
 if(alarm){clearTimeout(alarm);alarm=0}
 if(!frame){nextDraw=0;frame=requestAnimationFrame(tick)}
}
function resume(){
 prev=performance.now();nextDraw=0;idle=prev;wake()
}
addEventListener('resize',()=>{if(grounded)y=innerHeight-4;wake()});
addEventListener('scroll',()=>{scrollUntil=performance.now()+130},{passive:true});
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){sleep();drag=null;vx=vy=0;hit.style.cursor='grab'}
 else resume()
});
function setHidden(h){
 hidden=h;el.style.display=h?'none':'';back.style.display=h?'':'none';
 if(h){finishBeat();over=false;thrown=false;closeQuestion();gesture="";afterTrick=false;sleep();dissolve();dots.length=0;bolt=null;act=null;drag=null;dirty=false;fx.width=fx.height=1}
 else resume()
}
function land(speed){
 grounded=true;vy=0;
 if(speed<90||calm){thrown=false;return}
 // Convert impact speed to flexion, with softer secondary motion above the hips.
 const impulse=Math.min(1,speed/1650);
 bendV=impulse*35;nodV=impulse*6.6;locksV=-impulse*10;reachV=impulse*8;
 leanV+=clamp(vx/500,-1.4,1.4);
 idle=prev;wakeUntil=prev+1050;
 if(thrown&&speed>480)pulse('land',Math.min(.94,.45+speed/3150));
 thrown=false;
 if(speed>620&&act===null){express('adjust',1900);since+=300}
}
function advance(dt,floor,W){
 if(drag){vx*=Math.exp(-dt*6);vy*=Math.exp(-dt*6)}
 else{
  if(calm){y=floor;vx=vy=0;grounded=true}
  if(y<floor-.01)grounded=false;
  if(!grounded){
   // Constant acceleration, with event-time collision at the floor.
   const g=2250;
   y+=vy*dt+.5*g*dt*dt;vy+=g*dt;
   if(y>=floor){y=floor;land(vy)}
  }else{
   y=floor;vx*=Math.exp(-dt*17);if(Math.abs(vx)<1)vx=0;
  }
  x+=vx*dt;
  if(x<31||x>W-31)vx*=-.32;
 }
 x=clamp(x,31,W-31);
 if(drag||vy<0&&y<H){y=clamp(y,H,floor);if(!drag)vy=0}
 if(calm)return;
 const air=drag?.moved||!grounded;
 const lateral=clamp(vx/1100,-1,1),down=clamp(vy/1400,-1,1);
 flight+=((air?1:0)-flight)*(1-Math.exp(-dt*(air?10:16)));
 const prepare=air&&!drag&&vy>0?clamp(1-(floor-y)/Math.max(1,vy*.115),0,1):0;
 bendV+=((prepare*.26-bend)*420-28*bendV)*dt;
 bend=clamp(bend+bendV*dt,-.04,.9);
 leanV+=((lateral*(drag ? .45 : .22)-lean)*105-15*leanV)*dt;lean+=leanV*dt;
 nodV+=((-.15*down+.35*bend-nod)*170-16*nodV)*dt;nod+=nodV*dt;
 locksV+=((-.55*nod-lean*.9+.22*down-locks)*102-11*locksV)*dt;locks+=locksV*dt;
 reachV+=((.46*down+.28*flight-reach)*115-15*reachV)*dt;reach+=reachV*dt;
}
const V=THREE.Vector3,Q=THREE.Quaternion;
const ease=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
let gesture='',since=0,duration=1,walkFrom=0,walkTo=0,watching=false,cycle=0,afterTrick=false;
function express(name,ms=2000){
 if(calm)return;
 gesture=name;since=performance.now();duration=ms;idle=since;
 if(name==='walk'){
  walkFrom=x;walkTo=clamp(x+(x>innerWidth/2?-82:82),48,innerWidth-48);
 }
 wake(ms+80);
}
// Aim both arm segments in torso space, then rotate the wrist relative to the elbow.
function arms(i,upper,lower,f){
 const arm=bones['arm'+i],fore=bones['fore'+i],hand=bones['hand'+i];
 const rot=(rest,goal)=>new Q().setFromUnitVectors(rest.clone().normalize(),new V(...goal).normalize());
 const a=rot(fore.position,upper),l=rot(hand.position,lower);
 arm.quaternion.slerp(a,f);
 fore.quaternion.slerp(a.invert().multiply(l),f);
 hand.quaternion.slerp(new Q(),f);
}
function personality(now){
 const b=bones;
 b.brow.position.y=pivots.brow.y-pivots.head.y;b.brow.rotation.z=0;
 b.smile.rotation.z=0;b.smile.scale.x=1;b.gaze.position.set(0,0,0);
 b.knife.rotation.z=0;b.knife.scale.setScalar(1);
 b.hips.rotation.y=0;
 if(calm||drag?.moved||!grounded)return;
 const t=clamp((now-since)/duration,0,1),f=ease(t*5)*ease((1-t)*5);
 const g=gesture;
 const look=watching?(g==='wave'?ease(t*5):1):0;
 const curious=g==='curious'?f:look;
 const smug=g==='smirk'||g==='innocent'?f:curious*.6;
 b.brow.position.y+=.145*Math.max(curious,smug);b.brow.rotation.z=-.2*curious;
 b.smile.rotation.z=.32*smug;b.smile.scale.x=1+.28*smug;
 b.head.rotation.z+=curious*.19;
 b.head.rotation.y+=curious*(x>innerWidth/2?-.24:.24);
 if(g==='wave'){
  const wave=Math.sin(6*Math.PI*t);
  arms(0,[-1,-.42,.38],[-.26+.52*wave,1,.18],f);
  b.hand0.rotation.z+=.55*wave*f;
  b.smile.scale.x+=.17*f;
  b.head.rotation.z+=.08*f;
 }
 if(g==='bow'){
  const dip=Math.sin(t*Math.PI)**2;
  b.body.rotation.x+=.49*dip;b.head.rotation.x+=.23*dip;
  b.locks0.rotation.x-=.23*dip;b.locks1.rotation.x-=.2*dip;
  arms(0,[-.22,-1,.5],[.82,.65,.48],f);
  arms(1,[.16,-1,-.8],[-1,-.18,-.45],f);
  b.knife.scale.setScalar(1-.999*ease(f*3));
 }
 if(g==='summon'){
  const energy=ease(t*4)*ease((1-t)*3);
  b.body.rotation.z-=.09*energy;b.head.rotation.x-=.33*energy;
  b.head.rotation.y+=.3*energy;
  arms(1,[1,.58,.26],[.05,1,.04],energy);
  b.arm0.rotation.z-=.56*energy;b.cape.rotation.x+=.3*energy;
  b.locks0.rotation.z-=.25*energy;b.locks1.rotation.z+=.25*energy;
  b.knife.scale.setScalar(1-.999*ease(energy*3));
 }
 if(g==='roll'){
  b.gaze.position.set(.09*Math.sin(t*6.28)*f,.105*f,-.018*f);
  b.head.rotation.x-=.14*f;
 }
 if(g==='glance'){
  const side=Math.sin(6.28*t)*f;
  b.head.rotation.y+=side*.55;b.gaze.position.x=.085*side;
 }
 if(g==='innocent'){
  b.head.rotation.x-=.17*f;b.gaze.position.y=.08*f;
  b.head.rotation.z-=.2*f;
 }
 if(g==='cross'||g==='behind'||g==='adjust'||g==='innocent'){
  b.knife.scale.setScalar(1-.999*ease(f*3));
  for(let i=0;i<2;i++){
   const d=i?1:-1;
   if(g==='cross')arms(i,[.15*d,-.85,.62],[-d,.31,i ? .08 : .32],f);
   else if(g==='adjust'){
    const tug=Math.sin(t*Math.PI*4);
    arms(i,[.24*d,-1,.17],[-.56*d,-.35+.45*tug,.55],f);
    b.head.rotation.x+=.095*f;
   }else arms(i,[.03*d,-1,-.82],[-d,-.2,-.54],f);
  }
 }
 if(g==='walk'){
  const phase=t*8*Math.PI, stride=Math.sin(phase)*f,dir=Math.sign(walkTo-walkFrom);
  x=clamp(walkFrom+(walkTo-walkFrom)*(t-Math.sin(2*Math.PI*t)/(2*Math.PI)),36,innerWidth-36);
  b.hips.rotation.y=dir*1.08*f;b.head.rotation.y-=dir*.35*f;
  b.head.rotation.x-=.09*f;b.hips.position.y+=.085*Math.abs(stride);
  for(let i=0;i<2;i++){
   const sign=i?1:-1,lift=Math.max(0,sign*Math.cos(phase))*f;
   b['thigh'+i].rotation.x=-sign*.39*stride-.22*lift;
   b['shin'+i].rotation.x=.57*lift;
   b['foot'+i].rotation.x=sign*.33*stride-.31*lift;
   b['arm'+i].rotation.x+=sign*.28*stride;
  }
 }
 if(act===0){
  const p=clamp((now-t0)/acts[0][1],0,1);
  b.knife.rotation.z=6*Math.PI*ease(p*1.7);
  b.hand1.rotation.z+=.28*Math.sin(6*Math.PI*p);
 }
 if(act===5){
  const p=clamp((now-t0)/acts[5][1],0,1);
  const flip=Math.sin(p*Math.PI*2)*Math.sin(p*Math.PI);
  b.head.rotation.x+=flip*.38;b.locks0.rotation.x-=flip*.64;b.locks1.rotation.x-=flip*.59;b.nape.rotation.x-=flip*.75;
 }
 if(t>=1&&g){
  gesture='';
  if(g==='glance'&&afterTrick){afterTrick=false;play(next);next=(next+1)%6}
 }
}

function pose(now,rx,ry,rz,hop,hx,hy,hz){
 const b=bones,breath=calm?0:Math.sin(now*.0029),sway=calm?0:Math.sin(now*.0041);
 const air=flight,flex=Math.max(0,bend),swing=air*Math.sin(now*.009);
 const angle=rz+lean*air;
 // Match hip drop to two 1.51-unit leg segments so the boots remain planted.
 b.hips.position.y=3.91-3.02*(1-Math.cos(flex));
 b.body.rotation.set(rx+flex*.38+breath*.012,0,lean*.15);
 b.body.position.y=.23+breath*.024;
 b.head.rotation.set(hx+nod-breath*.018,hy+.038*sway,hz-lean*.42);
 b.cape.rotation.set(.21*air+locks*.25,.04*sway,locks*.35+breath*.012);
 b.nape.rotation.set(locks*.86,0,locks*.46);
 b.locks0.rotation.set(locks*.52,0,locks*.78-air*.23+breath*.025);
 b.locks1.rotation.set(locks*.69,0,locks*.86+air*.24+breath*.028);
 const action=act===null?0:Math.sin(Math.PI*clamp((now-t0)/acts[act][1],0,1));
 b.arm0.rotation.set(-flex*.6+air*.18,0,-reach-.19*flex+.044*breath-.48*action);
 b.arm1.rotation.set(-flex*.32,0,reach*.08-flex*.22-.036*breath+.23*action);
 b.fore0.rotation.set(-.3*reach-flex*.46,0,-.18*reach+.13*swing-.22*action);
 b.fore1.rotation.set(-.18*reach,0,-.44*reach-.14*swing+.16*action);
 b.hand0.rotation.set(locks*.42,.18*sway,-.39*reach+.3*locks);
 b.hand1.rotation.set(locks*.54,.08*sway,.23*reach-.33*locks+.16*action);
 for(let i=0;i<2;i++){
  const sign=i?1:-1;
  const trail=air*(i ? .48 : .21)+.15*sign*swing;
  b['thigh'+i].rotation.set(-flex-trail,0,sign*air*(i ? .28 : .17)+sign*swing*.085);
  b['shin'+i].rotation.x=flex*2+trail*1.92;
  b['foot'+i].rotation.x=-flex+air*.21-trail*.36;
 }
 root.rotation.set(0,ry,angle);
 root.position.set(Math.sin(angle)*4.5,-.41+hop*unit+(1-Math.cos(angle))*4.5,0);
}
function say(t){tag.textContent=t;tag.style.opacity=1;clearTimeout(tagT);tagT=setTimeout(()=>tag.style.opacity=0,1400)}
function play(i){if(!acts[i])return;if(sceneBeat)finishBeat();clearArc();closeQuestion();gesture='';afterTrick=false;wake(acts[i][1]+500);act=i;fired=false;t0=idle=performance.now();say(acts[i][0])}
/* effects layer: never blocks clicks */
const fx=document.createElement('canvas'),c2=fx.getContext('2d');
fx.style.cssText='position:fixed;left:0;top:0;width:100vw;height:100vh;pointer-events:none;z-index:2147481999';
const size_=()=>{if(dirty){fx.width=innerWidth;fx.height=innerHeight}};addEventListener('resize',size_);
let dots=[],bolt=null,clone=null,dirty=false;
function puff(px,py,n=26){if(calm)return;for(let i=0;i<n;i++)dots.push({x:px,y:py,vx:Math.random()*160-80,vy:Math.random()*160-110,l:1})}
function dagger(px,py,rot){c2.save();c2.translate(px,py);c2.rotate(rot);c2.shadowColor='#4cffb1';c2.shadowBlur=8;
 c2.fillStyle='#d8fff0';c2.beginPath();c2.moveTo(0,-20);c2.lineTo(3,0);c2.lineTo(-3,0);c2.fill();
 c2.fillStyle='#c9a227';c2.fillRect(-6,0,12,3);c2.fillRect(-2,3,4,7);c2.restore()}
function snake(px,py,t){c2.save();c2.strokeStyle='#2fbf6b';c2.lineWidth=7;c2.lineCap='round';c2.beginPath();
 for(let i=0;i<=24;i++){const a=px-24+i*2,o=py-7+Math.sin(i/3+t/90)*5;i?c2.lineTo(a,o):c2.moveTo(a,o)}c2.stroke();
 const hy=py-7+Math.sin(8+t/90)*5;c2.fillStyle='#2fbf6b';c2.beginPath();c2.arc(px+26,hy,6,0,7);c2.fill();
 c2.fillStyle='#ffe66d';c2.fillRect(px+27,hy-3,2,2);c2.restore()}
function dissolve(){if(!clone)return;puff(clone.x,clone.y-50,40);clone.el.remove();clone=null}
function decoy(){dissolve();const im=document.createElement('canvas');im.width=display.width;im.height=display.height;render();im.getContext('2d').drawImage(display,0,0);
 im.style.cssText=`position:fixed;left:${x-S/2}px;top:${y-S+FOOT}px;width:${S}px;height:${S}px;pointer-events:none;z-index:2147481998;opacity:.6;filter:sepia(1) hue-rotate(90deg) saturate(3)`;
 document.body.appendChild(im);clone={el:im,x,y,end:performance.now()+4000};x+=x>innerWidth/2?-90:90}
addEventListener('pointerdown',e=>{if(clone&&Math.abs(e.clientX-clone.x)<30&&e.clientY<clone.y&&e.clientY>clone.y-H)dissolve()},true);
/* teleport only to the two side margins, so he stays out of the reading area */
function teleport(){wake();grounded=true;puff(x,y-50);const left=x>innerWidth/2,m=40+Math.random()*80;x=left?m:innerWidth-m;y=innerHeight-4;vx=vy=0;puff(x,y-50)}
/* small controls, shown only near the pet */
const mk=(txt,label,css,fn)=>{const k=document.createElement('button');k.textContent=txt;k.setAttribute('aria-label',label);k.title=label;
 k.style.cssText='width:24px;height:24px;border-radius:50%;border:1px solid #81ffbf;background:#02201a;color:#81ffbf;cursor:pointer;pointer-events:auto;'+css;k.onclick=fn;return k};
let crown=null,sceneBeat=null,presses=[];
let ctrlT;const zap=el.appendChild(mk('⚡','Return Dhíva to the corner','position:absolute;right:20px;bottom:70px',()=>{
 finishBeat();afterTrick=false;thrown=false;act=null;puff(x,y-60);x=innerWidth-90;y=innerHeight-4;vx=vy=0;grounded=true;land(900);wake();pulse('land');puff(x,y-60)}));
const hide=el.appendChild(mk('×','Hide pet','position:absolute;right:20px;bottom:40px',()=>{setHidden(true)}));
const back=document.body.appendChild(mk('♟','Show pet','position:fixed;right:10px;bottom:10px;z-index:2147482000',()=>{setHidden(false)}));
back.style.display='none';
function controls(on){if(sceneBeat)on=false;clearTimeout(ctrlT);const set=v=>[zap,hide].forEach(k=>{k.style.opacity=v?1:0;k.style.visibility=v?'visible':'hidden'});
 if(on){
  const side=x>innerWidth-68?'left':'right';
  for(const button of [zap,hide]){button.style.left=button.style.right='auto';button.style[side]='20px'}
  set(1);ctrlT=setTimeout(()=>set(0),3000)}else set(0)}
controls(false);[hit,zap,hide].forEach(k=>['pointerenter','pointerdown','focus'].forEach(n=>k.addEventListener(n,()=>controls(true))));
// Questions stay local. Only the named section button changes the scroll position.
const questions=[
 ['See all six projects?','Projects','projectsWrap'],
 ['Who built this site?','About','ext-studio'],
 ['Where did I intern?','Experience','eduSection'],
 ['Check my credentials?','Certificates','insights'],
 ['How do I spot threats?','Expertise','expertiseSection'],
 ['Have an idea to share?','Contact','contact']
];
const guideStyle=document.createElement('style');
guideStyle.textContent=`
#dhivaGuide{position:fixed;z-index:2147482001;box-sizing:border-box;width:min(181px,calc(100vw - 16px));padding:4px 10px 6px;border:1px solid #63efb962;border-radius:13px 13px 13px 5px;background:linear-gradient(125deg,#0a3028f7,#031513fa 80%);color:#f3fff9;box-shadow:0 5px 16px #0004;text-align:left;font:500 13px/1.3 Inter,Arial,sans-serif;transform-origin:var(--pin) bottom;isolation:isolate}
#dhivaGuide::after{content:'';position:absolute;left:var(--pin);bottom:-10px;width:11px;height:14px;background:#75f5c0;clip-path:polygon(32% 0,100% 0,53% 39%,88% 39%,0 100%,26% 52%,0 52%);pointer-events:none}
#dhivaGuide div{display:flex;align-items:center;justify-content:space-between;gap:4px}
#dhivaGuide b{display:flex;align-items:center;gap:4px;color:#86ffcd;font:650 13px/1 Inter,Arial,sans-serif;letter-spacing:.015em}
#dhivaGuide svg{height:14px;width:12px;fill:currentColor}
#dhivaGuide p{margin:0 0 4px;font:500 13px/1.35 Inter,Arial,sans-serif;letter-spacing:-.01em}
#dhivaGuide button{border:none;font:600 12px/1 Inter,Arial,sans-serif;color:#bde7d7;border-radius:6px;padding:0 6px;min-height:26px;cursor:pointer;background:transparent}
#dhivaGuide div:first-child button{font:400 18px/1 Arial;margin-right:-5px;width:26px}
#dhivaGuide button:hover{background:#ffffff16;color:#fff}
#dhivaGuide button:focus-visible{outline:2px solid #94ffd6;outline-offset:0}
#dhivaGuide button[data-visit]{background:#83f5c0;color:#02271c;padding:0 10px}
#dhivaGuide button[data-visit]:hover{background:#c0ffe0}
@media(pointer:coarse){#dhivaGuide button{min-height:32px}}
@media(prefers-reduced-motion:no-preference){
 #dhivaGuide:not([hidden]){animation:dhivaArrive .29s cubic-bezier(.2,.8,.22,1) both}
 @keyframes dhivaArrive{0%{opacity:0;transform:translateY(6px) scale(.92);border-color:#baffec}55%{opacity:1;box-shadow:0 0 12px #59ffbf32}100%{opacity:1;transform:none}}
}`;
document.head.append(guideStyle);
const bubble=document.createElement('aside');
bubble.id='dhivaGuide';
bubble.setAttribute('aria-label','Dhíva’s portfolio guide');
bubble.innerHTML='<div><b><svg aria-hidden="true" viewBox="0 0 14 18"><path d="M7 0h6L8 7h5L1 18l4-8H1z"/></svg>Dhíva</b><button aria-label="Close question">×</button></div><p aria-live="polite"></p><div><button data-visit></button><button aria-label="Next question">Next</button></div>';
bubble.hidden=true;
const [dismiss,visit,another]=bubble.querySelectorAll('button');
let hoverTimer,leaveTimer,expiry,q=0,target,over=false,inGuide=false;
hit.setAttribute('aria-controls',bubble.id);
hit.setAttribute('aria-expanded','false');
function closeQuestion(){
 clearTimeout(hoverTimer);clearTimeout(leaveTimer);clearTimeout(expiry);
 if(bubble.hidden)return;
 bubble.hidden=true;watching=false;inGuide=false;
 hit.setAttribute('aria-expanded','false');
}
function locate(){
 if(bubble.hidden)return;
 const w=bubble.offsetWidth,h=bubble.offsetHeight;
 const left=clamp(x-w*.5,8,innerWidth-w-8);
 bubble.style.left=left+'px';
 bubble.style.top=clamp(y-H-h-12,8,innerHeight-h-8)+'px';
 bubble.style.setProperty('--pin',clamp(x-left-5,13,w-24)+'px');
}
function ask(){
 if(sceneBeat||hidden||drag?.moved||!grounded||document.hidden||afterTrick||act!==null)return;
 clearTimeout(leaveTimer);clearTimeout(hoverTimer);clearTimeout(expiry);
 const row=Math.random()<.01?['Six projects. No cape?','Investigate','projectsWrap']:questions[q++%questions.length];
 const opening=bubble.hidden;
 bubble.querySelector('p').textContent=row[0];visit.textContent=row[1];target=row[2];
 watching=true;bubble.hidden=false;idle=performance.now();locate();
 hit.setAttribute('aria-expanded','true');
 express(opening?'wave':'curious',opening?1250:780);
 if(opening)pulse('hello',.85);
 expiry=setTimeout(()=>{if(!inGuide&&!bubble.contains(document.activeElement)&&document.activeElement!==hit)closeQuestion()},6500);
}
function leave(){
 clearTimeout(hoverTimer);clearTimeout(leaveTimer);
 leaveTimer=setTimeout(()=>{if(!inGuide&&!over&&!bubble.contains(document.activeElement)&&document.activeElement!==hit)closeQuestion()},560);
}
hit.setAttribute('aria-label','Dhíva. Hover or focus for a portfolio question. Click for a trick or drag to lift.');
hit.addEventListener('pointerenter',e=>{
 if(e.pointerType==='touch'||drag)return;
 over=true;clearTimeout(leaveTimer);
 if(!drag&&bubble.hidden){
  function ready(){
   if(sceneBeat||!over||drag||hidden||document.hidden)return;
   if(act!==null||afterTrick||!grounded){hoverTimer=setTimeout(ready,350);return}
   ask()
  }
  hoverTimer=setTimeout(ready,480);
 }
});
hit.addEventListener('pointerleave',e=>{over=false;if(e.pointerType!=='touch')leave()});
hit.addEventListener('focus',()=>{if(bubble.hidden)ask()});
hit.addEventListener('blur',leave);
bubble.addEventListener('pointerenter',e=>{inGuide=e.pointerType!=='touch';clearTimeout(leaveTimer)});
bubble.addEventListener('pointerleave',e=>{inGuide=false;if(e.pointerType!=='touch')leave()});
bubble.addEventListener('focusout',leave);
bubble.addEventListener('keydown',e=>{
 if(e.key==='Tab'&&e.shiftKey&&e.target===dismiss){e.preventDefault();hit.focus({preventScroll:true});closeQuestion()}
});
another.onclick=ask;
dismiss.onclick=closeQuestion;
visit.onclick=()=>{
 const section=document.getElementById(target);
 closeQuestion();
 if(section){section.scrollIntoView({behavior:calm?'instant':'smooth'});express('bow',1250)}
};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){closeQuestion();if(sceneBeat){finishBeat();wake()}}
 if(e.key==='Tab'&&!bubble.hidden&&document.activeElement===hit&&!e.shiftKey){
  e.preventDefault();dismiss.focus();
 }
});
document.addEventListener('pointerdown',e=>{if(!bubble.contains(e.target)&&e.target!==hit)closeQuestion()},true);
addEventListener('resize',closeQuestion);
addEventListener('scroll',closeQuestion,{passive:true});
document.addEventListener('visibilitychange',closeQuestion);
document.body.append(bubble);

// Build a small articulated crown once, on demand. Both renderers use the same mesh.
function makeCrown(){
 const group=new THREE.Group();
 bones.head.add(group);
 const vertices=[],rgba=[],indices=[];
 const gold=[204,152,64,240],rim=[255,219,119,255],bronze=[121,80,33,204],dark=[50,63,47,178];
 function point(x,y,z,c){vertices.push(x,y,z);rgba.push(...c);return vertices.length/3-1}
 function strip(rows,N,fn){
  let start=vertices.length/3;
  for(let r=0;r<rows;r++)for(let j=0;j<N;j++){
   fn(r,j*2*Math.PI/N);
   if(!r)continue;
   const a=start+(r-1)*N+j,b=start+(r-1)*N+(j+1)%N;
   indices.push(a,b,a+N,b,b+N,a+N);
  }
 }
 // The front of the circlet dips at the brow, under a raised emerald.
 const band=[[-.025,.94,bronze],[.025,1,rim],[.09,1.01,gold],[.15,1,dark],[.36,.995,dark],[.41,1,rim],[.47,.97,gold],[.49,.88,bronze]];
 strip(band.length,36,(i,a)=>{
  const [h,r,c]=band[i],s=Math.sin(a),z=Math.cos(a);
  point(1.68*r*s,h+.19*Math.abs(s)-.16*Math.max(z,0)**12,1.57*r*z,c);
 });
 for(const sign of [-1,1]){
  // Sweep a tapered tube along a bent centre line. Twist the ridge as it narrows.
  const path=[[1.07,.34,1.01,.19],[1.24,.52,1.07,.35],[1.38,.74,1.11,.34],[1.52,.98,1.15,.30],[1.65,1.33,1.19,.256],[1.7,1.67,1.24,.216],[1.68,2.01,1.3,.18],[1.59,2.33,1.37,.14],[1.45,2.62,1.46,.105],[1.27,2.87,1.57,.07],[1.03,3.1,1.67,.008]];
  strip(path.length,12,(i,a)=>{
   const [x,y,z,r]=path[i],p=path[Math.max(i-1,0)],q=path[Math.min(i+1,path.length-1)];
   const pitch=Math.atan2(q[0]-p[0],q[1]-p[1]),u=sign*a+.47*i/path.length;
   const h=r*Math.sin(u);
   point(sign*(x+h*Math.cos(pitch)),y-h*Math.sin(pitch),z+r*Math.cos(u),i>8?rim:i===1?bronze:i<3?gold:Math.cos(3*u)>.4?rim:gold);
  });
 }
 const rings=[[1.42,.63,.5,bronze],[1.61,.52,.43,rim],[1.66,.32,.29,gold],[1.69,.23,.23,[6,127,87,200]],[1.79,.01,.01,[84,255,187,230]]];
 strip(rings.length,4,(i,a)=>{
  const [z,w,h,c]=rings[i];point(Math.cos(a)*w,.18+Math.sin(a)*h,z,c)
 });
 const geom=new THREE.BufferGeometry(),p=new Float32Array(vertices),tri=new Uint16Array(indices),col=new Uint8Array(rgba);
 geom.setAttribute('position',new THREE.BufferAttribute(p,3));
 geom.setAttribute('pigment',new THREE.BufferAttribute(col,4,true));
 geom.setIndex(new THREE.BufferAttribute(tri,1));geom.computeVertexNormals();
 if(gpu)group.add(new THREE.Mesh(geom,material));
 else parts.push({group,p,tri,col,norm:Int8Array.from(geom.attributes.normal.array,v=>Math.round(v*127)),screen:new Float32Array(p.length)});
 return group;
}

const riseMs=1600,holdMs=7600;
const caption=el.appendChild(document.createElement('span'));
caption.setAttribute('role','status');
caption.setAttribute('aria-live','polite');
caption.style.cssText='position:absolute;top:-9px;left:50%;transform:translateX(-50%);white-space:nowrap;padding:4px 9px;border-radius:10px 10px 10px 3px;color:#e9fff4;background:#031e19f5;border:1px solid #80fbc384;font:600 12px/1.3 Inter,Arial,sans-serif;pointer-events:none';
caption.hidden=true;
function line(words,low){
 if(caption.textContent!==words)caption.textContent=words;
 caption.hidden=!words;
 caption.style.top=Math.round(-9+58*low)+'px';
 caption.style.left=(80+clamp(x,72,innerWidth-72)-x)+'px';
}
function finishBeat(){
 presses=[];pokes=[];
 if(!sceneBeat)return;
 sceneBeat=null;caption.hidden=true;caption.textContent='';
 crown.visible=false;display.style.removeProperty('opacity');
 ink.clearRect(0,0,S,S);idle=performance.now();lastCharge=-1000;
 hit.style.height=H+'px';
}
function press(touchGuide=false){
 const now=performance.now();
 if(sceneBeat){
  if(sceneBeat.fall===null){
   sceneBeat.fall=Math.max(sceneBeat.start+(calm?550:riseMs+380),now);
   wake(4700);
  }
  return;
 }
 if(grounded){
  presses=presses.filter(t=>now-t<7000);
  presses.push(now);
  if(presses.length===5){
   closeQuestion();clearArc();clearTimeout(tagT);tag.style.opacity=0;
   gesture='';act=null;afterTrick=false;bolt=null;dots.length=0;
   if(clone){clone.el.remove();clone=null}
   crown??=makeCrown();
   pokes=[];presses=[];vx=vy=0;idle=now;
   sceneBeat={start:now,fall:null,dir:x>innerWidth/2?1:-1,jumped:false};
   hit.style.height='122px';
   controls(false);wake(2000);return;
  }
 }
 // A fourth quick tap brings the toy back from the snake trick.
 if(presses.length===4&&act===8){
  act=null;pokes=[];tag.style.opacity=0;clearTimeout(tagT);
  express('roll',1100);wake();return;
 }
 if(touchGuide)ask();else tap();
}
// The sixth tap queues the pratfall even when the horns are still growing.
function royalPose(now){
 const beat=sceneBeat,b=bones;
 const age=now-beat.start,fall=beat.fall===null?-1:(now-beat.fall)/1000;
 const d=beat.dir,escape=calm?2.1:3.02,end=calm?3.25:4.15;
 const waiting=beat.fall===null;
 if((waiting&&age>holdMs+600)||fall>=end){finishBeat();return}
 const rise=calm?1:ease(age/riseMs);
 const down=calm?0:ease(fall/.61)*(1-ease((fall-1.94)/.69));
 const cry=ease((fall-.61)/.3)*(1-ease((fall-1.72)/.3));
 const peek=ease((fall-1.7)/.32)*(1-ease((fall-2.78)/.36));
 const vanish=calm?0:ease((fall-2.78)/.24)*(1-ease((fall-3.02)/.31));
 const appear=waiting?1-ease((age-holdMs)/600):1-ease((fall-.18)/.46);
 const grow=rise*appear;
 crown.visible=grow>.012;
 crown.position.set(-.20,1.53+.24*(1-rise),-.19);
 crown.rotation.set(-.033,.035,.06);
 crown.scale.set(.72+.28*grow,Math.max(.001,grow),.77+.23*grow);
 if(fall>=escape&&!beat.jumped){
  // Move between the two margins only while invisible.
  beat.jumped=true;
  const margin=Math.min(87,innerWidth*.21);
  x=d>0?margin:innerWidth-margin;
  vx=vy=0;
 }
 const words=fall>=escape?'Fooled you!':fall>=2.03?'Look behind you!':fall>=.57?'Ouch… *sniff*':fall>=0?'':(calm||age>540)&&(!waiting||age<holdMs)?'Don’t touch me!':'';
 line(words,down);
 const warn=(calm?1:ease(age/700))*appear;
 const sob=calm?0:cry*Math.sin(fall*23);
 const knock=calm?0:Math.sin(Math.PI*clamp(fall/.64,0,1));
 const bounce=calm?0:Math.max(0,Math.sin((fall-.6)*17))*Math.exp(-Math.max(0,fall-.6)*6)*(fall>.6?1:0);
 const laugh=ease((fall-escape)/.32)*(1-ease((fall-end+.47)/.47));
 b.knife.scale.setScalar(1-.999*Math.max(warn,ease(fall*8)*(1-ease((fall-3.51)/.55))));
 b.brow.rotation.z=-.42*warn+.28*cry-.25*peek;
 b.brow.position.y+=.14*(peek+laugh)-.06*warn;
 b.smile.scale.x=1-.5*warn-.77*cry+.6*(peek+laugh);
 b.smile.rotation.z=.35*(peek+laugh);
 b.gaze.position.x+=d*(.10*peek-.06*warn);
 if(calm)return;
 b.head.rotation.y+=.25*warn*Math.sin(age*.009)*ease((2450-age)/760)-d*.31*peek;
 b.head.rotation.z+=d*(.10*warn+.24*knock-.14*down+.065*sob-.22*laugh);
 b.head.rotation.x+=.12*warn+.14*cry-.16*peek;
 b.body.rotation.z+=d*(.17*knock+.05*sob-.16*peek);
 b.body.rotation.x+=.16*knock+.1*cry;
 b.locks0.rotation.z+=d*(-.36*knock+.19*down-.22*bounce);
 b.locks1.rotation.z+=d*(-.28*knock+.25*down-.13*bounce);
 b.cape.rotation.x+=.27*knock+.14*bounce;
 if(d<0)b.cape.rotation.y+=1.04*ease(down*1.65);
 for(let i=0;i<2;i++){
  const sign=i?1:-1;
  arms(i,[.17*sign,-.9,.53],[-sign,.25,.32],warn);
  if(i===1)arms(i,[.76,-.24,.82],[.14,1,.59],warn);
  arms(i,[sign,.4,.28],[sign,.8,.24],knock);
  arms(i,[.65*sign,-.35,1],[-.54*sign,1,.03],down);
  arms(i,[.56*sign,.1,1],[-.5*sign,1+.18*sob,.12],cry);
  b['thigh'+i].rotation.x-=down*(i ? .8 : .45)+.26*knock+.06*sob;
  b['shin'+i].rotation.x+=down*(i?1.19:.86)+.43*knock;
  b['foot'+i].rotation.x-=.23*down;
  b['thigh'+i].rotation.z+=sign*(.25*knock+.11*down);
 }
 // Roll from the ankles onto the shoulder. The larger head settles first.
 const tilt=d*(1.48*down-.12*knock-.105*bounce);
 root.rotation.z=tilt;
 root.position.x=4.58*Math.sin(tilt);
 if(fall>=0&&fall<2.65){
  root.updateMatrixWorld(true);
  // Find ground contact in the current pose, with separate heels, toes and temples.
  let low=Infinity;
  function support(group,x,y,z,r=0){
   const m=group.matrixWorld.elements;
   low=Math.min(low,m[1]*x+m[5]*y+m[9]*z+m[13]-r);
  }
  for(const side of [-1,1]){
   support(b.foot0,.25*side,-.48,.02);
   support(b.foot0,.28*side,-.42,.65);
   support(b.foot1,.38*side,-.48,.03);
   support(b.head,-.18+side*.13,1.37,.06,1.40);
   support(b.head,-.12+side*1.28,.65,-.22,.36);
  }
  support(b.hand0,0,0,0,.31);support(b.hand1,0,0,0,.31);
  root.position.y+=-low+.18*bounce+.08*Math.abs(sob);
 }
 beat.opacity=1-vanish;
}
const tearPoint=new V();
function royalEffects(now){
 const beat=sceneBeat;
 ink.clearRect(0,0,S,S);
 if(calm)return;
 const age=(now-beat.start)*.001,f=beat.fall===null?-1:(now-beat.fall)*.001;
 ink.save();
 // A few points of light trace the growing horn tips.
 if(age<1.6&&f<0){
  for(const side of [-1,1]){
   crown.localToWorld(tearPoint.set(side*1.04,3.04,1.66));
   const u=80+tearPoint.x/unit,v=140-tearPoint.y/unit;
   const r=Math.sin(Math.PI*age/1.6)*(2+.9*Math.sin(age*22));
   ink.fillStyle='#fff3bd';ink.fillRect(u-r,v-.5,2*r,1);ink.fillRect(u-.5,v-r,1,2*r);
  }
 }
 if(f>.67&&f<2.01){
  for(let i=0;i<2;i++){
   bones.head.localToWorld(tearPoint.set(i ? .48 : -.66,i ? .93 : .67,1.18));
   const u=80+tearPoint.x/unit,v=140-tearPoint.y/unit;
   const p=((f-.67)*2.35+.48*i)%1;
   const tx=u+beat.dir*(3+12*p),ty=v-1+11*p*p;
   ink.globalAlpha=ease((2.01-f)*6);
   ink.fillStyle='#a6efff';ink.beginPath();ink.ellipse(u+beat.dir*2,v,1.4,2.8,0,0,Math.PI*2);ink.fill();
   ink.globalAlpha*=1-p*p*p;
   ink.fillStyle='#59d5ff';ink.beginPath();ink.moveTo(tx,ty-5);
   ink.quadraticCurveTo(tx-6.6,ty+3,tx,ty+3.6);ink.quadraticCurveTo(tx+6.6,ty+3,tx,ty-5);ink.fill();
   ink.fillStyle='#f1ffff';ink.fillRect(tx-1.6,ty,1.8,1.8);
  }
 }
 if(f>2.74&&f<3.45){
  const t=(f-2.74)/.71;
  ink.fillStyle='#91ffd4';ink.globalAlpha=Math.sin(Math.PI*t);
  for(let i=0;i<14;i++){
   const a=2.4*i+t*3,rad=15+21*Math.sin(Math.PI*t);
   ink.fillRect(79+Math.sin(a)*rad,93+Math.cos(a)*rad*1.34,2,3)
  }
 }
 ink.restore();

}

function tap(){clearArc();closeQuestion();gesture="";afterTrick=false;const n=performance.now();pokes=pokes.filter(t=>n-t<1800).concat(n);
 if(pokes.length>=3){pokes=[];clearArc();puff(x,y-50,40);play(8)}
 else if(!calm&&grounded&&pokes.length===2&&n-pokes[0]<530){
  act=null;clearTimeout(tagT);tag.style.opacity=0;
  lastCharge=-1000;express('summon',1350);pulse('summon');
 }
 
 else if(!calm&&grounded&&act===null){afterTrick=true;express('glance',720)}
 else{play(next);next=(next+1)%6}}
hit.addEventListener('pointerdown',e=>{if(e.button||drag)return;nextDraw=0;wake();e.preventDefault();hit.setPointerCapture(e.pointerId);
 drag={id:e.pointerId,dx:x-e.clientX,dy:y-e.clientY,sx:e.clientX,sy:e.clientY,moved:false,t:e.timeStamp};vx=vy=0;hit.style.cursor='grabbing'});
hit.addEventListener('pointermove',e=>{if(!drag||e.pointerId!==drag.id)return;
 if(Math.hypot(e.clientX-drag.sx,e.clientY-drag.sy)>5){if(!drag.moved){finishBeat();thrown=true;pulse('trail',.68);over=false;closeQuestion();gesture="";afterTrick=false}drag.moved=true;grounded=false;act=null}
 if(!drag.moved)return;const dt=Math.max(e.timeStamp-drag.t,8)/1000,nx=e.clientX+drag.dx,ny=e.clientY+drag.dy;
 const blend=1-Math.exp(-dt*38);
 vx+=(clamp((nx-x)/dt,-1350,1350)-vx)*blend;vy+=(clamp((ny-y)/dt,-1200,1350)-vy)*blend;
 x=clamp(nx,31,innerWidth-31);y=clamp(ny,H,innerHeight-4);wake();drag.t=e.timeStamp});
const drop=e=>{if(!drag||e.pointerId!==drag.id)return;if(!drag.moved&&e.type==='pointerup'){
  press(e.pointerType==='touch'&&bubble.hidden&&act===null&&!afterTrick&&e.timeStamp-(drop.last??-2000)>550);drop.last=e.timeStamp;
 }
 else if(e.timeStamp-drag.t>85||e.type!=='pointerup')vx=vy=0;
 if(drag.moved){grounded=false;clearArc();lastCharge=-1000}drag=null;nextDraw=0;wake();idle=performance.now();hit.style.cursor='grab'};
hit.addEventListener('pointerup',drop);hit.addEventListener('pointercancel',drop);hit.addEventListener('lostpointercapture',drop);
hit.addEventListener('click',e=>{if(e.detail===0)press()});
window.petPlay=play;
function tick(now){
 frame=0;
 if(document.hidden||hidden)return;
 const busyNow=!!(drag||!grounded||act!==null||now<wakeUntil||Math.abs(vx)>0||dots.length||bolt);
 const interval=busyNow?(gpu?1000/60:1000/30):(now<scrollUntil?160:gpu?66:100);
 if(now+.7<nextDraw){frame=requestAnimationFrame(tick);return}
 nextDraw=Math.max(now,Math.min(nextDraw+interval,now+interval));
 if(nextDraw<=now)nextDraw=now+interval;
 const dt=clamp((now-prev)/1000,0,.12);prev=now;
 const floor=innerHeight-4,W=innerWidth;
 const steps=Math.max(1,Math.ceil(dt*240));
 for(let k=0;k<steps;k++)advance(dt/steps,floor,W);
 if(!sceneBeat&&!calm&&!drag&&!watching&&!over&&!gesture&&act===null&&y===floor&&now-idle>14000&&now>scrollUntil){
  const choice=['walk','behind','flip','cross','roll','smirk','curious','sigh'][cycle++%8];
  if(choice==='flip'||choice==='sigh')play(choice==='flip'?5:6);
  else express(choice,choice==='walk'?2750:2450);
 }
 let ry=0,rx=0,rz=0,hop=0,hx=0,hy=0,hz=0;
 if(drag&&drag.moved){hz=calm?0:Math.sin(now/250)*.035}
 else if(act!==null){const p=(now-t0)/acts[act][1],w=Math.sin(p*Math.PI*4),a=Math.sin(p*Math.PI);
  if(p>=1){const old=act;act=null;idle=now;if(old<=4||old===8)express('innocent',2200)}
  else if(act===0)ry=p>.5?(1-Math.cos((p-.5)*2*Math.PI))*Math.PI:0;
  else if(act===1){if(!fired&&p>.15){fired=true;decoy()}hop=a*14}
  else if(act===2){rx=p<.3?-p:a*.25;if(!fired&&p>.3){fired=true;const d=x>W/2?-1:1;bolt={x:x+d*25,y:y-55,d,l:1}}}
  else if(act===3){if(!fired&&p>.5){fired=true;teleport()}ry=p>.5 ? .7 : 0}
  else if(act===4){hx=-a*.25;hop=a*8}
  else if(act===5){hz=-a*.35;hx=-a*.2;ry=a*.45}
  else if(act===6){hx=a*.35;hy=w*.15;hop=Math.abs(Math.sin(p*Math.PI*10))*3;rx=a*.08}
  else if(act===7){const k=Math.min(p*3,1,(1-p)*6);rz=k*1.35;hy=p>.6&&p<.85?.7:0}
  else{if(p>.78){const q=(p-.78)/.22;hop=Math.sin(q*Math.PI)*26;rx=Math.sin(q*Math.PI)*.4}}}
 else if(!calm){hz=Math.sin(now/900)*.05}
 pose(now,rx,ry,rz,hop,hx,hy,hz);personality(now);
 if(sceneBeat)royalPose(now);
 const pos=`translate3d(${(x-S/2).toFixed(2)}px,${(y-S+FOOT).toFixed(2)}px,0)`;
 if(pos!==lastPose){
  el.style.transform=lastPose=pos;
  if(zap.style.visibility==='visible' && (x>W-68)!==(zap.style.left==='20px'))controls(true);
 }
 render();
 if(sceneBeat)royalEffects(now);else electricity(now);
 /* effects */
 const p=act===null?0:(now-t0)/acts[act][1],cv=display;
 cv.style.opacity=sceneBeat?.opacity??(act===8&&p<.78?0:1);
 const glitch=act===3&&!calm;
 cv.style.transform=glitch?`translateX(${Math.random()*14-7}px) skewX(${Math.random()*24-12}deg)`:'';
 cv.style.filter=glitch?`hue-rotate(${Math.random()*180}deg) drop-shadow(5px 0 #0ff8) drop-shadow(-5px 0 #f0f8)`:'';
 if(clone&&now>clone.end)dissolve();
 const busy=dots.length||bolt||[0,4,8].includes(act);
 if(busy&&!dirty){dirty=true;size_()}
 if(busy)c2.clearRect(0,0,fx.width,fx.height);
 else if(dirty){fx.width=fx.height=1;dirty=false}
 if(act===0){
  const wrist=bones.hand0.getWorldPosition(new THREE.Vector3());
  dagger(x+wrist.x/unit,y-wrist.y/unit,p*Math.PI*8);
 }
 if(act===4){c2.fillStyle='#81ffbf';for(let i=0;i<60;i++){const u=(i/60+p*2)%1,a=u*14+(i%2)*Math.PI;
   c2.globalAlpha=Math.sin(p*Math.PI)*(1-u*.5);c2.fillRect(x+Math.cos(a)*34,y-u*120,3,5)}c2.globalAlpha=1}
 if(act===8){if(p<.78)snake(x,y,now);else dagger(x+34,y-50-hop,1.57)}
 if(bolt){bolt.x+=bolt.d*600*dt;bolt.l-=dt*1.8;c2.save();c2.globalAlpha=Math.max(bolt.l,0);c2.shadowColor='#4cffb1';c2.shadowBlur=18;
   c2.fillStyle='#81ffbf';c2.beginPath();c2.ellipse(bolt.x,bolt.y,18,7,0,0,7);c2.fill();c2.restore();if(bolt.l<=0)bolt=null}
 dots=dots.filter(d=>(d.l-=dt*1.4)>0);c2.fillStyle='#81ffbf';
 dots.forEach(d=>{d.x+=d.vx*dt;d.y+=d.vy*dt;c2.globalAlpha=d.l;c2.fillRect(d.x,d.y,3,3)});c2.globalAlpha=1;
 if(calm&&!sceneBeat&&!drag&&act===null&&!bolt&&!clone&&!dots.length)return;
 if(frame)return;
 if(busyNow||act!==null)frame=requestAnimationFrame(tick);
 else alarm=setTimeout(()=>{alarm=0;frame=requestAnimationFrame(tick)},Math.max(1,interval-10));
}
document.body.append(fx,el);
resume();
})();
