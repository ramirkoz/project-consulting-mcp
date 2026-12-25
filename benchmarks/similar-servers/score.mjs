// Recomputes every number of the README from data.json. No network, no dependencies: node benchmarks/similar-servers/score.mjs [--details]
import {readFileSync} from 'node:fs';
const d=JSON.parse(readFileSync(new URL('data.json',import.meta.url),'utf8'));
const gradesOf=(q,version)=>q.results[version].map(n=>d.grades[q.name][n]);
// One version of the answers over one set of servers: averages for one server, except the last four.
export function measure(set,version){
 const list=d.questions.filter(q=>(set==='all'||q.set===set)&&q.results[version]),all=list.map(q=>gradesOf(q,version)),mean=f=>all.reduce((s,l)=>s+f(l),0)/all.length;
 return {servers:list.length,sameJob:mean(l=>l.filter(g=>g===2).length),useful:mean(l=>l.filter(g=>g>0).length),somethingElse:mean(l=>l.filter(g=>g===0).length),
  answers:all.flat().length,firstUseful:all.filter(l=>l[0]>0).length,nothingUseful:all.filter(l=>!l.some(g=>g>0)).length,fewerThanEight:all.filter(l=>l.length<8).length};
}
// How far the word "close" can be trusted: the grades of the close and of the related answers.
export function closeness(){
 const out={close:[],related:[]};for(const q of d.questions)for(const n of q.results.published)out[q.close.includes(n)?'close':'related'].push(d.grades[q.name][n]);
 return Object.fromEntries(Object.entries(out).map(([k,l])=>[k,{answers:l.length,useful:l.filter(g=>g>0).length/l.length,sameJob:l.filter(g=>g===2).length/l.length}]));
}
if(process.argv[1]&&import.meta.url.endsWith('/score.mjs')&&/score\.mjs$/.test(process.argv[1])){
 const n=x=>x.toFixed(2),pct=x=>Math.round(100*x)+'%';
 for(const [set,version] of [['all','before'],['all','published'],['blind','before'],['blind','blindCheck'],['blind','published'],['development','before'],['development','published']]){const r=measure(set,version);
  console.log(`${set} ${version}: ${r.servers} servers, ${r.answers} answers; for one server same job ${n(r.sameJob)}, useful ${n(r.useful)}, something else ${n(r.somethingElse)}; first answer useful ${r.firstUseful}, nothing useful ${r.nothingUseful}, fewer than eight ${r.fewerThanEight}`);}
 for(const [k,r] of Object.entries(closeness()))console.log(`${k}: ${r.answers} answers, useful ${pct(r.useful)}, same job ${pct(r.sameJob)}`);
 if(process.argv.includes('--details'))for(const q of d.questions)console.log(`${q.set} ${q.name}: before ${gradesOf(q,'before').join('')||'-'}${q.results.blindCheck?' blindCheck '+(gradesOf(q,'blindCheck').join('')||'-'):''} published ${gradesOf(q,'published').join('')||'-'}`);
}
