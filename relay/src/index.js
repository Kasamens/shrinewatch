/* Schreinwacht relay: passes the messages of an online match between two players whose devices cannot connect directly.
   One room per six digit code. Nothing is stored or logged. */
import { DurableObject } from 'cloudflare:workers';

const GAME = ['https://kasamens.github.io']; // pages that may use this relay
const allowed = o => GAME.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o || '');
const MAX_PLAYERS = 6, MAX_SIZE = 8000, MAX_PER_SECOND = 90;

export default {
  async fetch(request, env) {
    const url = new URL(request.url), code = url.pathname.match(/^\/room\/(\d{6})$/)?.[1], side = url.searchParams.get('side');
    if (url.pathname === '/') return new Response('The Schreinwacht relay is running.');
    if (!code || !/^[hg]$/.test(side || '')) return new Response('Not found', { status: 404 });
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return new Response('WebSocket only', { status: 426 });
    if (!allowed(request.headers.get('Origin'))) return new Response('Not allowed', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
  },
};

export class Room extends DurableObject {
  counts = new WeakMap();
  constructor(ctx, env) { super(ctx, env); ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); }
  fetch(request) {
    if (this.ctx.getWebSockets().length >= MAX_PLAYERS) return new Response('Room full', { status: 429 });
    const { 0: client, 1: server } = new WebSocketPair();
    this.ctx.acceptWebSocket(server, [new URL(request.url).searchParams.get('side')]); // the room sleeps while nobody talks
    return new Response(null, { status: 101, webSocket: client });
  }
  /* what the host says goes to the guests, and the other way round */
  webSocketMessage(ws, text) {
    if (typeof text !== 'string' || text.length > MAX_SIZE) return ws.close(1009, 'too big');
    const now = Date.now(), c = this.counts.get(ws) || { at: now, n: 0 }; if (now - c.at > 1000) { c.at = now; c.n = 0; } this.counts.set(ws, c); if (++c.n > MAX_PER_SECOND) return ws.close(1008, 'too fast');
    for (const other of this.ctx.getWebSockets(this.ctx.getTags(ws)[0] === 'h' ? 'g' : 'h')) try { other.send(text); } catch { }
  }
  webSocketClose(ws, code) { try { ws.close(code === 1005 || code === 1006 ? 1000 : code); } catch { } }
  webSocketError() { }
}
