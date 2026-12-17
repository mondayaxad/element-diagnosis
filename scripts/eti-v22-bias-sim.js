// 実行: node scripts/eti-v22-bias-sim.js [追加キャラの JSON]（N=20000 が既定。環境変数 N で変更）
// 偏りの検査：(A) 20軸を N(50,15) で独立に生成（前回 REBALANCE と同じ合成）、(B) 100問に無作為回答 → 実際の採点
const fs=require('fs'),vm=require('vm');const path=require('path');const R=path.join(__dirname,'..','js')+'/';
const ctx={};vm.createContext(ctx);
for(const f of ['ETI_v2_QUESTIONS_100.js','eti_v2_prototypes.js','eti_v2_engine.js','characters118_v2_1.js'])vm.runInContext(fs.readFileSync(R+f,'utf8'),ctx);
const X=vm.runInContext('({E:ETIv2,META:ETI_V2_META,C:ETI_V2_CHARACTERS_2_1_0,Q:ETI_V2_QUESTIONS,EP:ELEMENT_PROTOTYPES_V2,WP:WEAPON_PROTOTYPES_V2,NP:NATION_PROTOTYPES_V2})',ctx);
const NEW=JSON.parse(fs.readFileSync(process.argv[2]||path.join(__dirname,'..','docs/eti_mirror_v22/new_characters_v22.json'),'utf8'));
const base=JSON.parse(JSON.stringify(X.C));const all=base.concat(NEW);
let seed=20261215;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648};
const gauss=()=>{let u=0,v=0;while(!u)u=rnd();v=rnd();return Math.sqrt(-2*Math.log(u))*Math.cos(2*Math.PI*v)};
const clamp=x=>Math.max(0,Math.min(100,x));
const M=X.META;
function synth(){const o=(axes)=>Object.fromEntries(axes.map(a=>[a,clamp(50+15*gauss())]));return {personality:o(M.personalityAxes),style:o(M.styleAxes),values:o(M.valueAxes)}}
function answered(){const a={};for(const q of X.Q)a[q.id]=Math.floor(rnd()*5)-2;const r=X.E.computeResultsV2(a,{elementPrototypes:X.EP,weaponPrototypes:X.WP,nationPrototypes:X.NP});
  const pick=(o)=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,typeof v==='object'?v.display:v]));
  return {personality:pick(r.personality||r.scores.personality),style:pick(r.style||r.scores.style),values:pick(r.values||r.scores.values)}}
function run(chars,gen,n){const top1={},top5={},top10={};for(let i=0;i<n;i++){const u=gen();const s=X.E.computeMirrorV2(u,chars,M);
  top1[s[0].name]=(top1[s[0].name]||0)+1;for(let k=0;k<10;k++){if(k<5)top5[s[k].name]=(top5[s[k].name]||0)+1;top10[s[k].name]=(top10[s[k].name]||0)+1;}}
  const pct=(m,d)=>Object.fromEntries(Object.entries(m).map(([k,v])=>[k,+(100*v/n/d).toFixed(3)]));
  return {top1:pct(top1,1),top5:pct(top5,5),top10:pct(top10,10),zeroTop1:chars.filter(c=>!top1[c.name]).map(c=>c.name)}}
function summary(tag,res,chars){const t=Object.entries(res.top1).sort((a,b)=>b[1]-a[1]);
  const max=t[0];const conc=(k)=>{const arr=Object.values(res['top'+k]).sort((a,b)=>b-a);return +(arr.slice(0,k).reduce((a,b)=>a+b,0)).toFixed(2)};
  console.log(`[${tag}] n=${chars.length} 最大top1=${max[0]} ${max[1]}% / 上位5人のtop1合計=${t.slice(0,5).reduce((a,b)=>a+b[1],0).toFixed(2)}% / top1ゼロ=${res.zeroTop1.length}人`);
  console.log('   上位10:',t.slice(0,10).map(e=>e[0]+e[1]).join(' '));
  console.log('   新6人:',NEW.map(c=>`${c.name} top1=${res.top1[c.name]||0}% top10率=${res.top10[c.name]||0}%`).join(' / '));
}
const N=+process.env.N||20000;
for(const [tag,gen] of [['A:N(50,15)合成',synth],['B:100問の無作為回答',answered]]){
  seed=20261215;const r0=run(base,gen,N);seed=20261215;const r1=run(all,gen,N);
  summary(tag+' 現行118',r0,base);summary(tag+' 新124',r1,all);
  // 既存キャラの top1 の変化（減少の大きい順）
  const d=base.map(c=>[c.name,+( (r1.top1[c.name]||0)-(r0.top1[c.name]||0)).toFixed(3)]).sort((a,b)=>a[1]-b[1]);
  console.log('   既存で減少が大きい:',d.slice(0,8).map(e=>e[0]+e[1]).join(' '));
}
// 既存キャラとの近さ（20軸の RMSE＋価値観コサイン）で、最も近い既存人物
for(const n of NEW){let best=null;for(const c of base){const s=X.E.computeMirrorV2({personality:n.personality,style:n.style,values:n.values},[c],M)[0];if(!best||s.mirrorScoreRaw>best[1])best=[c.name,s.mirrorScoreRaw];}console.log('最も近い既存:',n.name,'→',best[0],best[1].toFixed(1));}
