// The numbers in the text of the benchmark are the ones its data gives, and the package page rounds them correctly.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {measure,closeness} from '../benchmarks/similar-servers/score.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8'),dir='benchmarks/similar-servers/';
const d=JSON.parse(read(dir+'data.json')),text=read(dir+'README.md'),n=x=>x.toFixed(2),pct=x=>Math.round(100*x)+'%';
const section=(from,to)=>text.slice(text.indexOf(from),text.indexOf(to)),row=(part,label)=>{const line=part.split('\n').find(l=>l.startsWith('| '+label));assert.ok(line,label);return line.split('|').slice(2,-1).map(x=>x.replaceAll('*','').trim());};
test('every answer is graded, half of the servers were put aside, and no server is offered as similar to itself',()=>{
 assert.deepEqual([d.questions.length,d.servers,new Set(d.questions.map(q=>q.name)).size],[54,105223,54]);
 const count=(k,v)=>d.questions.filter(q=>q[k]===v).length;assert.deepEqual([count('group','known'),count('group','used'),count('group','any'),count('set','blind'),count('set','development')],[24,16,14,27,27]);
 for(const q of d.questions){assert.equal('blindCheck' in q.results,q.set==='blind');assert.ok(q.close.every(x=>q.results.published.includes(x)));
  for(const l of Object.values(q.results)){assert.ok(l.length<=8&&!l.includes(q.name)&&new Set(l).size===l.length);for(const x of l)assert.ok([0,1,2].includes(d.grades[q.name][x]),q.name+' '+x);}}
});
test('the tables and sentences of the text',()=>{
 const blind=section('## Results on the blind half','## What happened'),after=section('## What happened','## What this does not show'),two=(set,a,b,f)=>[f(measure(set,a)),f(measure(set,b))];
 const same=x=>n(x.sameJob),useful=x=>n(x.useful),other=x=>n(x.somethingElse),first=x=>String(x.firstUseful);
 for(const [part,set,v] of [[blind,'blind','blindCheck'],[after,'all','published']])for(const [label,f] of [['Answers that do the same job',same],['Answers at least partly useful',useful],['Answers about something else',other],['Servers of '+measure(set,v).servers+' whose first',first]])
  assert.deepEqual(row(part,label),two(set,'before',v,f),label);
 assert.deepEqual(row(after,'Servers of 54 without any'),two('all','before','published',x=>String(x.nothingUseful)));
 const p=measure('blind','published'),c=closeness();assert.ok(text.includes(`the published rules give ${useful(p)} useful answers and ${other(p)} about something else`));
 assert.ok(text.includes(`Of ${c.close.answers} close answers ${pct(c.close.useful)} were useful and ${pct(c.close.sameJob)} do the same job; of ${c.related.answers} related ones ${pct(c.related.useful)} were useful and ${pct(c.related.sameJob)} do the same job`));
 assert.equal(measure('blind','blindCheck').fewerThanEight,0,'always eight answers at the blind check');
});
test('the package page names the same check',()=>{
 const x=y=>y.toFixed(1),before=measure('all','before').useful,now=measure('all','published').useful;
 assert.match(read('README.md'),new RegExp(`${x(now)} useful[^.]*\\.?[^.]*${x(before)}`));assert.ok(read('README.md').includes('benchmarks/similar-servers'));assert.ok(read('README.uk.md').includes('benchmarks/similar-servers'));
});
