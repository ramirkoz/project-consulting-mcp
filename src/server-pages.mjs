// Every server of the nightly catalog has a page for people: what its publisher declares, configuration for every client, the
// Index's own live checks, quality signals and similar servers. The address is the exact name of the server, so one line with
// the pattern serves all results of an answer.
import * as z from 'zod/v4';
const ROOT='https://pc.zp.ua/index/server/';
export const SERVER_PAGES=ROOT+'{name}/';
export const TOPIC_PAGES='https://pc.zp.ua/index/topics/';
export const serverPagesSchema=z.string().max(120).optional().describe('Address of the page of each listed server for people; {name} is its exact name.');
export const serverPageSchema=z.string().regex(/^https:\/\/pc\.zp\.ua\/index\/server\/[A-Za-z0-9._/-]{3,160}\/$/).optional().describe('Page of this server for people.');
export const PAGES_LINE='Page of each of them for people, with setup, checks and similar servers: '+ROOT+'<exact name>/';
const LISTED=/^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9._-]+$/,ON_PAGE=/^https:\/\/pc\.zp\.ua\/index\/server\/([A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9._-]+)(?:\/(?:uk\/?|data\.json)?)?$/;
export const serverPage=name=>LISTED.test(name)?ROOT+name+'/':null;
// The exact name in the address of such a page; every other text comes back as it is.
export const nameOnPage=text=>ON_PAGE.exec(String(text??''))?.[1]??text;
// The pages belong to the nightly catalog and to an Index that offers them.
export const offersServerPages=capabilities=>capabilities?.freeAgentServerPages?.address===ROOT+'<name>/';
