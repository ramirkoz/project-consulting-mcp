// Recomputes every number of the README from data.json. No network, no dependencies: node benchmarks/long-questions/score.mjs [--details]
import {readFileSync} from 'node:fs';
const d=JSON.parse(readFileSync(new URL('data.json',import.meta.url),'utf8'));
const mean=(l,f)=>l.reduce((s,x)=>s+f(x),0)/l.length;
export function measure(version,language){
 const list=d.questions.filter(q=>!language||q.language===language),g=q=>q.results[version].map(n=>q.grades[n]);
 return {questions:list.length,useful:mean(list,q=>g(q).filter(x=>x>0).length),doesTheTask:mean(list,q=>g(q).filter(x=>x===2).length),besideThePoint:mean(list,q=>g(q).filter(x=>x===0).length),
  firstUseful:list.filter(q=>g(q)[0]>0).length,firstDoesTheTask:list.filter(q=>g(q)[0]===2).length,nothingUseful:list.filter(q=>!g(q).some(x=>x>0)).length};
}
if(process.argv[1]&&/long-questions[\\/]score\.mjs$/.test(process.argv[1])){
 for(const language of [undefined,'en','uk'])for(const v of Object.keys(d.versions)){
  const m=measure(v,language);
  console.log(`${language??'all'} ${v}: ${m.questions} questions, of the first five useful ${m.useful.toFixed(2)}, do the task ${m.doesTheTask.toFixed(2)}, beside the point ${m.besideThePoint.toFixed(2)}, first useful ${m.firstUseful}, first does the task ${m.firstDoesTheTask}, nothing useful ${m.nothingUseful}`);
 }
 if(process.argv.includes('--details'))for(const q of d.questions){
  console.log(`\n${q.question}\n  searched before: ${q.searched.before}\n  searched now:    ${q.searched.now}`);
  for(const v of ['before','published'])console.log('  '+v+'\n'+q.results[v].map(n=>`    ${q.grades[n]} ${n} | ${d.listings[n][1]}`).join('\n'));
 }
}
