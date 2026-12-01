// Tiny Pages worker: sends /api/* and /mcp/* to the schoolify-api Worker (service binding API); everything else is the static app.
// OAuth discovery paths answer 404 JSON so Claude treats the connector as no-sign-in (the SPA fallback HTML made Claude try OAuth registration and fail).
// _routes.json include: ["/api/*","/mcp/*","/mcp","/.well-known/*","/register","/authorize","/token"]
const NF = () => new Response(JSON.stringify({ error: 'not_found' }), { status: 404, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' } });
export default { async fetch(req, env) { const p = new URL(req.url).pathname; if (p.startsWith('/api/') || p.startsWith('/mcp/') || p === '/mcp') return env.API.fetch(req); if (p.startsWith('/.well-known/') || p === '/register' || p === '/authorize' || p === '/token') return NF(); return env.ASSETS.fetch(req); } };
