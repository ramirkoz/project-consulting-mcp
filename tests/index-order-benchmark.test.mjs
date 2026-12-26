// The numbers in the text of the benchmark are the ones its data gives.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {products,graded} from '../benchmarks/index-order/score.mjs';
const read=p=>readFileSync(new URL('../benchmarks/index-order/'+p,import.meta.url),'utf8');
const d=JSON.parse(read('data.json')),text=read('README.md'),pct=x=>Math.round(100*x)+'%';
const row=label=>{const line=text.split('\n').find(l=>l.startsWith('| '+label));assert.ok(line,label);return line.split('|').slice(2,-1).map(x=>x.replaceAll('*','').trim());};
test('every listed answer is graded, every set has its size and nobody is in two sets',()=>{
 assert.deepEqual([d.products.length,d.tasks.length,d.sentences.length,d.servers],[128,70,32,105223]);
 for(const e of [...d.tasks,...d.sentences])for(const l of Object.values(e.results)){assert.ok(l.length<=5);for(const n of l)assert.ok([0,1,2].includes(d.grades[e.search][n]),e.search+' '+n);}
 const all=[...d.products,...d.tasks,...d.sentences].map(e=>e.search);assert.equal(new Set(d.products.map(e=>e.search)).size,128);assert.ok(all.every(q=>q.length<=160));
 assert.ok(d.products.every(e=>e.own.length&&['blind','development'].includes(e.set)&&('blindCheck' in e.results)===(e.set==='blind')));
});
test('the tables and sentences of the text',()=>{
 const p=products('blind'),dev=products('development'),blind=graded(d.tasks.filter(e=>e.set==='blind')),devTasks=graded(d.tasks.filter(e=>e.set==='development')),s=graded(d.sentences);
 assert.deepEqual(row('Product names: the company'),[pct(p.before.first),pct(p.blindCheck.first)]);assert.deepEqual(row('... is among the first five'),[pct(p.before.inFive),pct(p.blindCheck.inFive)]);
 assert.deepEqual(row('Tasks: share of the first five answers'),[pct(blind.before.direct),pct(blind.blindCheck.direct)]);assert.deepEqual(row('Tasks: nDCG@5'),[blind.before.ndcg5.toFixed(3),blind.blindCheck.ndcg5.toFixed(3)]);
 assert.deepEqual(row('Tasks: the very first answer'),[pct(blind.before.firstDirect),pct(blind.blindCheck.firstDirect)]);assert.deepEqual(row('Tasks: share of the first five beside'),[pct(blind.before.beside),pct(blind.blindCheck.beside)]);
 const three=f=>['before','blindCheck','published'].map(v=>f(s[v]));
 assert.deepEqual(row('Share of the first five answers'),three(x=>pct(x.direct)));assert.deepEqual(row('Share of the first five beside'),three(x=>pct(x.beside)));assert.deepEqual(row('Questions without any answer'),three(x=>String(x.unanswered)));
 for(const k of ['direct','firstDirect','beside','ndcg5'])assert.equal(blind.published[k].toFixed(3),blind.blindCheck[k].toFixed(3),k);
 assert.ok(text.includes(`first five (${pct(p.published.inFive)})`));
 assert.ok(text.includes(`first for ${pct(dev.published.first)} of the names (${pct(dev.before.first)} before), and ${pct(devTasks.published.direct)} of the first five answers do the task (${pct(devTasks.before.direct)} before)`));
});
test('the second version: names and short tasks as before, sentences better',()=>{
 const part=text.slice(text.indexOf('## Since 26 December 2026'),text.indexOf('## What this does not show')),line=label=>{const l=part.split('\n').find(x=>x.startsWith('| '+label));assert.ok(l,label);return l.split('|').slice(2,-1).map(x=>x.replaceAll('*','').trim());};
 const s=graded(d.sentences),both=f=>[f(s.published),f(s.orderV2)];
 assert.deepEqual(line('Share of the first five answers'),both(x=>pct(x.direct)));assert.deepEqual(line('Share of the first five beside'),both(x=>pct(x.beside)));assert.deepEqual(line('nDCG@5'),both(x=>x.ndcg5.toFixed(3)));
 assert.equal(d.sentences.filter(e=>String(e.results.published)!==String(e.results.orderV2)).length,22);assert.ok(part.includes('Of the 32 sentences 22 have another list'));
 for(const set of ['blind','development']){const p=products(set),t=graded(d.tasks.filter(e=>e.set===set));assert.deepEqual([p.orderV2.first,p.orderV2.inFive],[p.published.first,p.published.inFive]);assert.equal(t.orderV2.ndcg5,t.published.ndcg5);}
});
