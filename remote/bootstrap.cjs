"use strict";
// Passenger startup file (CommonJS) for the remote MCP app: it loads the ESM entry.
// A failed start exits non-zero so Passenger reports an error page instead of serving a half-started app.
import("./app.mjs").catch(() => { process.exit(1); });
