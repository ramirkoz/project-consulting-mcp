// The numbers in the text of the check are the ones its data gives, and the package pages name the same ones.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {measure} from '../benchmarks/long-questions/score.mjs';
import {readSearch} from '../src/search-term.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8').replaceAll('\r\n','\n'),dir='benchmarks/long-questions/';
const d=JSON.parse(read(dir+'data.json')),text=read(dir+'README.md'),n=x=>x.toFixed(2);
const section=(from,to)=>text.slice(text.indexOf(from),text.indexOf(to)),row=(part,label)=>{const line=part.split('\n').find(l=>l.startsWith('| '+label));assert.ok(line,label);return line.split('|').slice(2,-1).map(x=>x.replaceAll('*','').trim());};
const LINES=[['Useful answers, on average',m=>n(m.useful)],['... of them do the task itself',m=>n(m.doesTheTask)],['Answers beside the point',m=>n(m.besideThePoint)],['Questions whose first answer was useful',m=>String(m.firstUseful)],['Questions without any useful answer',m=>String(m.nothingUseful)]];
test('long questions: every answer is graded and has its text, and the words are the ones the package searches',()=>{
 assert.deepEqual([d.questions.length,d.questions.filter(q=>q.language==='en').length,d.questions.filter(q=>q.language==='uk').length,d.servers],[40,28,12,105223]);
 assert.equal(new Set(d.questions.map(q=>q.question)).size,40);
 const used=new Set();
 for(const q of d.questions){
  assert.deepEqual(Object.keys(q.results),Object.keys(d.versions));assert.equal(readSearch(q.question).term,q.searched.now,q.question);assert.ok(q.question.split(/\s+/).length>12,q.question);
  for(const l of Object.values(q.results)){assert.ok(l.length<=5&&new Set(l).size===l.length);for(const x of l){used.add(x);assert.ok([0,1,2].includes(q.grades[x]),q.question+' '+x);}}
  assert.deepEqual(Object.keys(q.grades).sort(),[...new Set(Object.values(q.results).flat())].sort());
 }
 assert.deepEqual(Object.keys(d.listings).sort(),[...used].sort());
});
test('long questions: the tables and sentences of the text',()=>{
 const check=section('## Results','## What happened after'),after=section('## What happened after','## What this does not show'),[old,blind,now]=['before','blindCheck','published'].map(v=>measure(v));
 for(const [label,f] of LINES){assert.deepEqual(row(check,label),[f(old),f(blind)],label);assert.deepEqual(row(after,label),[f(now)],label);}
 assert.ok(check.includes(`gave ${n(measure('readingOnly').useful)} useful answers`));
 const two=l=>`(${n(measure('before',l).useful)} → ${n(measure('blindCheck',l).useful)})`;assert.ok(check.includes('Ukrainian questions '+two('uk'))&&check.includes('English ones '+two('en')));
 assert.equal(now.nothingUseful,3);assert.ok(text.includes('For three questions the published rules still find nothing useful'));
});
test('long questions: the package pages give the numbers of the check itself, not those of the rules corrected afterwards',()=>{
 const one=x=>(Math.round(x*10+1e-9)/10).toFixed(1),before=one(measure('before').useful),now=one(measure('blindCheck').useful);
 assert.ok(read('README.md').includes(`had ${now} useful servers among the first five results on average, before ${before}.`));
 assert.ok(read('README.uk.md').includes(`дали в середньому ${now.replace('.',',')} корисного сервера серед перших п’яти результатів, раніше ${before.replace('.',',')}.`));
 for(const p of ['README.md','README.uk.md'])assert.ok(read(p).includes('/tree/main/benchmarks/long-questions'),p);
});
