// Optional Ultra-Light 6-Character Room Code WebSocket Signaling Server
// Deploy this on Render / Fly.io / Railway / Cloudflare Workers so players can connect with a short 6-letter code like "X7K9P2"
// Run locally with: node server/signaling.js

import http from 'node:http';
import crypto from 'node:crypto';

const PORT = process.env.PORT || 8787;
const rooms = new Map(); // code -> { offer, answer, createdAt }

function makeShortCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) out += chars[crypto.randomInt(chars.length)];
  return out;
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  const url = new URL(req.url, `http://localhost:${PORT}`);
  let body = '';
  req.on('data', (chunk) => { body += chunk; });
  req.on('end', () => {
    // POST /room -> stores Host WebRTC Offer and returns short 6-char room code!
    if (req.method === 'POST' && url.pathname === '/room') {
      const code = makeShortCode();
      rooms.set(code, { offer: JSON.parse(body), answer: null, createdAt: Date.now() });
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ code }));
      return;
    }
    // GET /room/XXXXXX -> Guest fetches Offer, or Host polls for Guest's Answer!
    const match = url.pathname.match(/^\/room\/([A-Z0-9]{6})$/);
    if (match && req.method === 'GET') {
      const room = rooms.get(match[1]);
      if (!room) { res.writeHead(404); res.end('Room not found'); return; }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(room));
      return;
    }
    // POST /room/XXXXXX/answer -> Guest submits Answer!
    const ansMatch = url.pathname.match(/^\/room\/([A-Z0-9]{6})\/answer$/);
    if (ansMatch && req.method === 'POST') {
      const room = rooms.get(ansMatch[1]);
      if (!room) { res.writeHead(404); res.end('Room not found'); return; }
      room.answer = JSON.parse(body);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: true }));
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });
});

server.listen(PORT, () => {
  console.log(`[1v1 Room Code Signaling Server] listening on http://localhost:${PORT}`);
});
