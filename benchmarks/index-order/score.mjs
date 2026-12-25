// Recomputes every number of the README from data.json. No network, no dependencies: node benchmarks/index-order/score.mjs [--details]
import {readFileSync} from 'node:fs';
const d=JSON.parse(readFileSync(new URL('data.json',import.meta.url),'utf8')),details=process.argv.includes('--details');
const mean=(l,f)=>l.reduce((s,x)=>s+f(x),0)/l.length,pct=x=>Math.round(100*x)+'%';
const gain=g=>2**g-1,dcg=l=>l.reduce((s,g,i)=>s+gain(g)/Math.log2(i+2),0);
const versions=list=>Object.keys(d.versions).filter(v=>list.every(e=>e.results[v]));
export function products(set){
 const list=d.products.filter(e=>e.set===set);
 return Object.fromEntries(versions(list).map(v=>{
  const at=e=>{const i=e.results[v].findIndex(n=>e.own.includes(n));return i<0?Infinity:i+1;};
  return [v,{questions:list.length,first:mean(list,e=>+(at(e)===1)),inThree:mean(list,e=>+(at(e)<=3)),inFive:mean(list,e=>+(at(e)<=5)),mrr10:mean(list,e=>1/at(e)),
   missed:list.filter(e=>at(e)>5).map(e=>e.search)}];}));
}
export function graded(list){
 return Object.fromEntries(versions(list).map(v=>{
  const g=e=>e.results[v].map(n=>d.grades[e.search][n]),best=e=>Object.values(d.grades[e.search]).sort((a,b)=>b-a).slice(0,5);
  return [v,{questions:list.length,ndcg5:mean(list,e=>dcg(best(e))?dcg(g(e))/dcg(best(e)):1),direct:mean(list,e=>g(e).filter(x=>x===2).length/5),firstDirect:mean(list,e=>+(g(e)[0]===2)),
   beside:mean(list,e=>g(e).filter(x=>x===0).length/5),unanswered:list.filter(e=>!e.results[v].length).length,weak:list.filter(e=>!g(e).includes(2)).map(e=>e.search)}];}));
}
if(process.argv[1]&&import.meta.url.endsWith('/score.mjs')&&/score\.mjs$/.test(process.argv[1])){
 for(const set of ['blind','development'])for(const [v,r] of Object.entries(products(set)))
  console.log(`products ${set} ${v}: ${r.questions} names, own server first ${pct(r.first)}, in three ${pct(r.inThree)}, in five ${pct(r.inFive)}, MRR@10 ${r.mrr10.toFixed(3)}`+(details?'\n  not in five: '+(r.missed.join(', ')||'none'):''));
 for(const [name,list] of [['tasks blind',d.tasks.filter(e=>e.set==='blind')],['tasks development',d.tasks.filter(e=>e.set==='development')],['sentences',d.sentences]])for(const [v,r] of Object.entries(graded(list)))
  console.log(`${name} ${v}: ${r.questions} questions, nDCG@5 ${r.ndcg5.toFixed(3)}, direct in five ${pct(r.direct)}, first direct ${pct(r.firstDirect)}, beside the point ${pct(r.beside)}, no answer ${r.unanswered}`+(details?'\n  nothing direct in five: '+(r.weak.join(', ')||'none'):''));
}
