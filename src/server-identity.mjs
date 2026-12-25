// How the server introduces itself to an MCP client: one place for the npm package and the remote endpoint.
export const IDENTITY=Object.freeze({name:'project-consulting-index',title:'Project Consulting Index: find and compare MCP servers',websiteUrl:'https://pc.zp.ua/developers/',
 icons:Object.freeze([Object.freeze({src:'https://pc.zp.ua/assets/project-consulting-logo.png',mimeType:'image/png',sizes:Object.freeze(['512x512'])})])});
// What every client is told about both servers.
export const INSTRUCTIONS='Project Consulting Index: read-only search of dated public MCP server metadata (Official MCP Registry and census sources), plus static guidance for AI billing exports. '+
 'Listings are statements of their publishers, not proof of safety, uptime or task success. Public names and generic keywords are enough for every question; secrets, personal or customer data, private prompts and billing data are not needed. '+
 'Hosting may log requests; privacy: https://pc.zp.ua/index/privacy/. Nothing here installs or runs a listed server; that stays a decision of the user.';
