// 結果を開く演出の描画（納品キット orbit.js v3 をそのまま収録）。計算・保存・購入には関わらない。呼ぶ側は js/orbit-reveal.js
/* Result animation, independent from the diagnosis and scoring code.
   Canvas renderer also supports deterministic still/video render via draw(). */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.DiagnosisOrbit=factory()})(typeof globalThis!=='undefined'?globalThis:this,function(){
'use strict';
const TAU=Math.PI*2, TOP=-Math.PI/2, DURATION=3900;
const ELEMENTS={
 pyro:{label:'炎',point:[.511,.221],color:'#ff581b',slot:7},
 hydro:{label:'水',point:[.664,.704],color:'#098bff',slot:2},
 cryo:{label:'氷',point:[.774,.540],color:'#70dfff',slot:1},
 electro:{label:'雷',point:[.716,.327],color:'#a444ff',slot:3},
 anemo:{label:'風',point:[.351,.704],color:'#13e2c0',slot:5},
 geo:{label:'岩',point:[.238,.540],color:'#ffb21b',slot:8},
 dendro:{label:'草',point:[.298,.326],color:'#44e542',slot:9}
};
// Official input palette previously supplied by the site owner. The 12 DTI points
// are decorative, not phase scores. Unassigned slots remain warm rose.
const DTI_SLOTS={'#9563cf':3,'#7db3c6':1,'#ece8f2':0,'#3f82bc':2,'#c9a04e':8,'#c9503c':7,'#7a2a2a':6,'#78a84a':9,'#4fae98':5};
const DTI_NAMES={'#9563cf':'紫','#7db3c6':'銀青','#ece8f2':'白銀','#3f82bc':'青','#c9a04e':'金','#c9503c':'朱赤','#7a2a2a':'濃赤','#78a84a':'若草色','#4fae98':'青緑'};
const clamp=(v,lo=0,hi=1)=>Math.max(lo,Math.min(hi,v)),smooth=t=>{t=clamp(t);return t*t*(3-2*t)},frac=(t,a,b)=>clamp((t-a)/(b-a)),mod=v=>((v%TAU)+TAU)%TAU;
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),rgba=(h,a)=>'rgba('+rgb(h).join(',')+','+clamp(a)+')';
const colorOK=c=>typeof c==='string'&&/^#[0-9a-f]{6}$/i.test(c);
function mix(a,b,t){return '#'+rgb(a).map((v,i)=>Math.round(v+(rgb(b)[i]-v)*t).toString(16).padStart(2,'0')).join('')}
function targetsFor(mode,record){
 if(mode==='eti'){
  const e=ELEMENTS[record.element];if(!e)throw Error('Unknown ETI character element');
  return [{label:e.label,color:e.color,point:e.point}];
 }
 if(mode!=='dti'||!Array.isArray(record.fatuiColors)||record.fatuiColors.length!==2)throw Error('Expected DTI and two Fatui colors');
 const pair=record.fatuiColors.map(c=>c.toLowerCase());
 if(pair.some(c=>!Object.hasOwn(DTI_SLOTS,c))||pair[0]===pair[1])throw Error('Unknown or duplicate Fatui color');
 return pair.map(c=>({label:DTI_NAMES[c],color:c,angle:TOP+DTI_SLOTS[c]*TAU/12,slot:DTI_SLOTS[c]}));
}
function geometry(mode){return mode==='eti'?{cx:.511,cy:.492,r:.347,cut:.238}:{cx:.476,cy:.493,r:.347,cut:.253}}
function stateAt(mode,record,t){
 t=clamp(t,0,DURATION);const g=geometry(mode),targets=targetsFor(mode,record);
 const starts=mode==='eti'?[0]:[0,160],ends=mode==='eti'?[2450]:[2390,2580];
 const live=targets.map((target,i)=>{
  const a=target.angle??Math.atan2(target.point[1]-g.cy,target.point[0]-g.cx);
  const dir=i===1?-1:1,delta=dir===1?mod(a-TOP):mod(TOP-a);
  const total=dir*(TAU+delta);
  let u=frac(t,starts[i],ends[i]);let travel=smooth(u);
  const angle=TOP+total*travel;
  const hit=frac(t,ends[i],ends[i]+440),lit=smooth(hit);
  const q=target.point??[g.cx+g.r*Math.cos(a),g.cy+g.r*Math.sin(a)];
  return {...target,angle,finalAngle:a,dir,total,u,travel,lit,hit,position:q,visible:t>=starts[i]};
 });
 const last=ends.at(-1),reveal=smooth(frac(t,last+300,last+900));
 return {targets:live,geometry:g,reveal,done:t>=DURATION,t,mode};
}
function glow(c,x,y,r,h,a){
 if(a<=0)return;const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,rgba(h,.9*a));g.addColorStop(.18,rgba(h,.35*a));g.addColorStop(.5,rgba(h,.075*a));g.addColorStop(1,rgba(h,0));c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2)
}
function star(c,x,y,r,h,alpha=1){
 if(alpha<=0)return;c.save();c.translate(x,y);c.globalAlpha=clamp(alpha);glow(c,0,0,r*5.1,h,.98);glow(c,0,0,r*2.2,mix(h,'#ffffff',.8),.74);c.fillStyle=mix(h,'#ffffff',.9);c.beginPath();c.moveTo(0,-r*1.25);c.quadraticCurveTo(r*.12,-r*.13,r,0);c.quadraticCurveTo(r*.12,r*.13,0,r*1.25);c.quadraticCurveTo(-r*.12,r*.13,-r,0);c.quadraticCurveTo(-r*.12,-r*.13,0,-r*1.25);c.fill();c.fillStyle='#ffffff';c.beginPath();c.arc(0,0,r*.16,0,TAU);c.fill();c.restore()
}
function polar(g,a){return [g.cx+g.r*Math.cos(a),g.cy+g.r*Math.sin(a)]}
function strokeArc(c,g,start,end,color,alpha,width){
 c.beginPath();c.arc(g.cx,g.cy,g.r,start,end,end<start);c.strokeStyle=rgba(color,alpha);c.lineWidth=width;c.lineCap='round';c.stroke()
}
function jewel(c,x,y,col,lit,diamond){
 if(lit<=0)return;c.save();c.translate(x,y);c.globalAlpha=lit;let r=.024;
 glow(c,0,0,.15,col,1);
 c.strokeStyle=rgba(mix(col,'#ffffff',.68),.95);c.lineWidth=.0022;c.beginPath();c.arc(0,0,r*1.6,0,TAU);c.stroke();
 const grad=c.createLinearGradient(-r,-r,r,r);grad.addColorStop(0,mix(col,'#ffffff',.76));grad.addColorStop(.31,col);grad.addColorStop(.67,mix(col,'#111222',.52));grad.addColorStop(1,mix(col,'#ffffff',.86));
 c.fillStyle=grad;c.beginPath();const sides=diamond?4:8;for(let i=0;i<sides;i++){let a=TOP+i*TAU/sides;let X=Math.cos(a)*r,Y=Math.sin(a)*r;i?c.lineTo(X,Y):c.moveTo(X,Y)}c.closePath();c.fill();c.strokeStyle=mix(col,'#ffffff',.72);c.lineWidth=.0018;c.stroke();
 c.globalAlpha=.95*lit;star(c,0,0,.018,mix(col,'#ffffff',.55));c.restore()
}
function draw(c,w,h,options,t){
 const {mode,record,hero,icon}=options,S=stateAt(mode,record,t),g=S.geometry;
 c.save();c.clearRect(0,0,w,h);const dimension=Math.min(w,h);c.translate((w-dimension)/2,(h-dimension)/2);c.scale(dimension,dimension);
 // Preserve the approved outer geometry, gently dim the center for the final icon.
 if(hero){
  c.save();c.beginPath();c.rect(0,0,1,1);(mode==='dti'?c.ellipse(g.cx,g.cy,.234,.132,0,0,TAU,true):c.arc(g.cx,g.cy,g.cut,0,TAU,true));c.clip('evenodd');c.globalAlpha=.60+S.reveal*.11;c.drawImage(hero,0,0,1,1);c.restore();
  c.save();c.beginPath();(mode==='dti'?c.ellipse(g.cx,g.cy,.234,.132,0,0,TAU):c.arc(g.cx,g.cy,g.cut,0,TAU));c.clip();c.globalAlpha=(.74-.69*S.reveal);c.drawImage(hero,0,0,1,1);c.restore();
 }
 for(let j=0;j<S.targets.length;j++){
  let p=S.targets[j];if(!p.visible)continue;
  const starCol=mix(p.color,mode==='eti'?'#e3f3ff':'#ffe5ee',.72);
  const fade=1-smooth(frac(p.hit,.1,.88));
  // Comet trail follows the actual arc, with the tail diminishing smoothly.
  if(p.u>0&&fade>0){
   let trail=Math.min(Math.abs(p.total*p.travel),1.02);
   for(let k=0;k<28;k++){let a=p.angle-p.dir*trail*(k+1)/28,b=p.angle-p.dir*trail*k/28;strokeArc(c,g,a,b,starCol,fade*(1-k/28)**2*.12,.014);strokeArc(c,g,a,b,starCol,fade*(1-k/28)**2*.91,.0034+.0035*(1-k/28))}
   let [x,y]=polar(g,p.angle);star(c,x,y,.026,starCol,fade)
  }
  if(p.lit>0){
   const [ox,oy]=polar(g,p.finalAngle),[x,y]=p.position;
   // A light travels inward to the ETI gemstone or remains at the DTI outer jewel.
   if(mode==='eti'){
    c.save();c.globalAlpha=p.lit*.75;c.strokeStyle=rgba(p.color,.78);c.lineWidth=.003;c.beginPath();c.moveTo(ox,oy);c.lineTo(x,y);c.stroke();c.restore();
    glow(c,ox,oy,.086,p.color,.65*p.lit);
    if(hero){c.save();c.beginPath();c.arc(x,y,.035,0,TAU);c.clip();c.globalAlpha=p.lit;c.drawImage(hero,0,0,1,1);c.restore()}
    glow(c,x,y,.15,p.color,1*p.lit);star(c,x,y,.025,mix(p.color,'#ffffff',.6),p.lit);
   }else jewel(c,x,y,p.color,p.lit,p.slot%3===0);
   let pulse=1-frac(p.hit,.05,1);if(pulse>0){
    c.beginPath();c.arc(x,y,.035+.078*p.hit,0,TAU);c.strokeStyle=rgba(mix(p.color,'#ffffff',.4),.5*pulse);c.lineWidth=.0019;c.stroke()
   }
  }
 }
 if(S.reveal>0){
  const size=.49*(.92+.08*S.reveal);
  let colors=mode==='dti'?record.fatuiColors:record.colors;
  if(!Array.isArray(colors)||!colors.every(colorOK))colors=[S.targets[0].color,S.targets[0].color];
  glow(c,g.cx-.075,g.cy,.26,colors[0],.27*S.reveal);glow(c,g.cx+.075,g.cy,.26,colors[1],.27*S.reveal);
  if(icon){c.save();c.globalAlpha=S.reveal;c.drawImage(icon,g.cx-size/2,g.cy-size/2,size,size);c.restore()}
 }
 c.restore();return S;
}
function load(src){return new Promise((ok,fail)=>{const i=new Image();const timer=setTimeout(()=>fail(Error('画像の読み込み時間を超過しました')),2000);i.onload=()=>{clearTimeout(timer);ok(i)};i.onerror=()=>{clearTimeout(timer);fail(Error('画像の読み込みに失敗しました'))};i.src=src})}
const playing=new WeakMap();
async function play(canvas,{mode,record,heroSrc,iconSrc,onState=()=>{},onComplete=()=>{},reducedMotion=undefined}){
 const old=playing.get(canvas);if(old)old.cancel();
 let cancelled=false,raf=0,complete=false,ready=false,assets=null,skipPending=false,start=0;
 const context=canvas.getContext('2d');
 const ctrl={cancel(){cancelled=true;cancelAnimationFrame(raf);if(playing.get(canvas)===ctrl)playing.delete(canvas)},skip(){if(cancelled||complete)return;if(!ready){skipPending=true;return}finish()}};
 playing.set(canvas,ctrl);
 function frame(t){const s=draw(context,canvas.width,canvas.height,assets,t);onState(s);return s}
 function finish(){if(cancelled||complete)return;complete=true;cancelAnimationFrame(raf);frame(DURATION);if(playing.get(canvas)===ctrl)playing.delete(canvas);onComplete()}
 try{
  targetsFor(mode,record);const [hero,icon]=await Promise.all([load(heroSrc),load(iconSrc)]);
  if(cancelled)return ctrl;assets={mode,record,hero,icon};ready=true;
  if(skipPending||(reducedMotion??(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches))){finish();return ctrl}
  function tick(now){if(cancelled||complete)return;if(!start)start=now;let t=now-start;if(t>=DURATION){finish();return}frame(t);raf=requestAnimationFrame(tick)}
  frame(0);raf=requestAnimationFrame(tick);return ctrl
 }catch(err){ctrl.cancel();throw err}
}
function skip(canvas){playing.get(canvas)?.skip()}
function cancel(canvas){playing.get(canvas)?.cancel()}
return {ELEMENTS,DTI_SLOTS,DTI_NAMES,DURATION,targetsFor,stateAt,draw,play,skip,cancel};
});
