// 0.1.20: a question of more than twelve words is searched by its telling words, not by its beginning. Shorter questions, lists of
// keywords and other languages are read as before.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readSearch} from '../src/search-term.mjs';
const term=q=>readSearch(q).term;

test('a long question keeps the words that name a product or a task',()=>{
 for(const [typed,searched] of [
  ['I want to find an MCP server that can read my emails from Gmail and create calendar events from them','read emails Gmail create calendar events'],
  ['Is there any server which would allow Claude to search through my Notion workspace and update pages there?','allow Claude search Notion workspace update pages'],
  ['Мені потрібен сервер, який допоможе асистентові знаходити вакансії на сайтах і зберігати їх у таблицю Google Sheets','вакансії сайтах зберігати таблицю Google Sheets'],
  ['Підкажіть, будь ласка, чи існує якийсь сервер, який сам шукав би дешеві авіаквитки до Лісабона без моєї участі','шукав дешеві авіаквитки Лісабона моєї участі'],
  ['We have a shop. The assistant should update the stock. What can I use for WooCommerce and WordPress?','shop update stock WooCommerce WordPress']]){
  const {term:t,notes}=readSearch(typed);assert.equal(t,searched);assert.deepEqual(notes,['Of this long question only these words were searched: '+searched+'.']);
 }
});
test('at most eight telling words are searched, each once',()=>{
 assert.equal(term('Please find a tool for running Python code safely in an isolated sandbox with pandas and returning files and plots to me'),'running Python code safely isolated sandbox pandas returning');
 assert.equal(term('translate the text and then translate the text again, and after that translate the text of the page into German'),'translate text page German');
});
test('when more is left than is searched, names go first, in the order of the question',()=>{
 for(const [typed,searched] of [
  ['The agent should collect the invoices which our suppliers send every month, rename the files by date and put them into a folder on Google Drive','collect invoices suppliers send month rename Google Drive'],
  ['I need something that uploads the pictures and documents from my old laptop to a cheap storage such as S3 or Backblaze B2','uploads pictures documents old laptop S3 Backblaze B2'],
  ['Мені треба, щоб агент читав листи в Gmail, знаходив рахунки від постачальників і складав їх у папку на Google Drive','читав листи Gmail рахунки постачальників складав Google Drive']])assert.equal(term(typed),searched);
 // A headline names nothing by its capital letters, a word with a digit is a name there too.
 assert.equal(term('Upload All The Pictures And Documents From An Old Laptop And A Phone To Cheap Cloud Storage Like S3'),'Upload Pictures Documents Old Laptop Phone Cheap S3');
});
test('a day of the week after "every" is a date, the product Monday stays',()=>{
 assert.equal(term('Our team plans its work in Asana and I want a short report of overdue tasks every Monday'),'team plans work Asana short report overdue tasks');
 assert.equal(term('I want the assistant to create the items for our sprint on a board in Monday and to tell the team'),'create items sprint board Monday team');
 assert.equal(term('We plan the work of the team in monday.com and I want a report from every board there'),'plan work team monday.com report board');
});
test('a name inside the sentence stays whole; the beginning of a sentence and a headline name nothing',()=>{
 assert.equal(term('I would like to control the lights and the thermostat of my house with Home Assistant from a chat window'),'control lights thermostat house Home Assistant chat window');
 assert.equal(term('How do I install io.github.github/github-mcp-server in Claude Code, and what does it need from me before that?'),'install io.github.github/github-mcp-server Claude Code');
 const headline='Find Me A Server That Can Read My Emails From Gmail And Create Calendar Events';
 assert.equal(term(headline),'Read Emails Gmail Create Calendar Events');assert.equal(term(headline.toUpperCase()),'READ EMAILS GMAIL CREATE CALENDAR EVENTS');
 // "I" and "AI" are written with capital letters and are no names.
 assert.doesNotMatch(term('A tool with which I and my AI agent can see what the MCP server of the shop sells to me'),/\b(?:I|AI|MCP)\b/);
});
test('up to twelve words, lists of keywords and other languages are read as before',()=>{
 for(const q of ['find me a server that can read my emails from Gmail','I need a tool to read my mail and the calendar','what can you do for me'])assert.deepEqual(readSearch(q),{term:q,notes:[]});
 for(const [typed,first] of [['github issues pull requests review branches commits actions workflows releases labels milestones wiki projects','github issues pull requests review branches commits actions workflows releases labels milestones'],
  ['Ich brauche einen Server, der meine Nachrichten aus Gmail lesen und daraus Termine im Google Kalender anlegen kann','Ich brauche einen Server der meine Nachrichten aus Gmail lesen und daraus'],
  ['Je cherche un serveur qui lit mes courriels Gmail et qui crée des événements dans mon agenda Google','Je cherche un serveur qui lit mes courriels Gmail et qui crée'],
  // Nothing but words that name nothing.
  ['what can you do for me and how do I use this with my agent and what is it for','what can you do for me and how do I use this']]){
  assert.deepEqual(readSearch(typed),{term:first,notes:['Only the first 12 words were searched.']});
 }
});
test('private parts never leave in a long question either, and the note repeats only what was searched',()=>{
 const {term:t,notes}=readSearch('Please find a server that can send a mail to john.doe@example.com with my key sk-abcdefghijklmnopqrstuvwx and password=hunter2 when the build of the project fails');
 assert.equal(t,'send mail key build project fails');assert.equal(notes.length,2);assert.doesNotMatch(notes.join(),/john|sk-abc|hunter2/);
 for(const q of ['a '.repeat(200),'the and or '.repeat(40),'x'.repeat(400)+' and the of to in on at by for from with it'])assert.ok(term(q).length<=160);
});
