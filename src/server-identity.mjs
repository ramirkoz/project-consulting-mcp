// How the server introduces itself to an MCP client: one place for the npm package and the remote endpoint.
export const IDENTITY=Object.freeze({name:'project-consulting-index',title:'Project Consulting: Index',websiteUrl:'https://pc.zp.ua/developers/',
 icons:Object.freeze([Object.freeze({src:'https://pc.zp.ua/assets/project-consulting-logo.png',mimeType:'image/png',sizes:Object.freeze(['512x512'])})])});
// What every client is told about both servers.
export const INSTRUCTIONS='Project Consulting Index: read-only search of dated public MCP server metadata (Official MCP Registry and census sources), plus static guidance for AI billing exports. '+
 'Listings are not proof of safety, uptime or task success. Send public identifiers and generic keywords only; never send secrets, personal or customer data, private prompts or billing data. '+
 'Hosting may log requests; privacy: https://pc.zp.ua/index/privacy/. Do not install or run listed servers automatically.';
