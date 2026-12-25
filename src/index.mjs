#!/usr/bin/env node
// Local stdio server: read-only Index tools and static Coster export guidance (src/tools.mjs).
// No raw files, no analytics, no Full Report, no ResearchBundle mutations.
import {McpServer} from '@modelcontextprotocol/server';
import {serveStdio} from '@modelcontextprotocol/server/stdio';
import {registerIndexTools} from './tools.mjs';
import {IDENTITY,INSTRUCTIONS} from './server-identity.mjs';
import {VERSION} from './version.mjs';
export function createServer(){
  return registerIndexTools(new McpServer({...IDENTITY,version:VERSION},{instructions:INSTRUCTIONS}));
}
// SDK v2 serves from a factory. serveStdio returns a handle, not a Promise.
// Never call createServer() here or append .catch() to that handle.
void serveStdio(createServer);
