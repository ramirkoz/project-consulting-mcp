// Passenger entry for https://mcp.pc.zp.ua/mcp. Before the first start the operator creates the state directory (0700)
// with gate.sqlite (0600, via initializeFixture) and gate-seal.json. The app never creates, repairs or replaces the gate.
import {readFileSync} from "node:fs";
import {homedir} from "node:os";
import {isAbsolute,join} from "node:path";
import {openAggregate} from "./gate.mjs";
import {createRemoteHttpServer} from "./http-adapter.mjs";
import {createIndexFetch} from "./private-way.mjs";
export const DEFAULT_STATE_DIR=join(homedir(),"private","index-mcp-remote-state");
const dir=process.env.PC_MCP_STATE_DIR||DEFAULT_STATE_DIR;
if(!isAbsolute(dir))throw new Error("STATE_DIR_NOT_ABSOLUTE");
const seal=JSON.parse(readFileSync(join(dir,"gate-seal.json"),"utf8"));
const gate=openAggregate(join(dir,"gate.sqlite"),seal);
// The Index API of the same account opens this socket. Where it is missing, every question takes the public address.
const socketPath=process.env.PC_MCP_INDEX_SOCKET||join(homedir(),"private","index-agent-socket","api.sock");
// Passenger replaces the port; the fallback only matters for a manual local run.
// PC_MCP_LISTEN_HOST lets a manual acceptance run bind to loopback only.
createRemoteHttpServer({gate,fetchImpl:createIndexFetch({socketPath})}).listen(Number(process.env.PORT)||3000,process.env.PC_MCP_LISTEN_HOST||undefined);
