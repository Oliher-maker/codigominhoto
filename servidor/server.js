// Servidor online do Guima City I — serve o jogo e liga os jogadores entre si
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { WebSocketServer } = require('ws');
const PORT = Number(process.env.PORT) || 3000, MAX = 32;
const jogo = path.join(__dirname, 'public', 'index.html');

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url !== '/' && url !== '/index.html') { res.writeHead(404); return res.end('Nao encontrado'); }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
  fs.createReadStream(jogo).pipe(res);
});

const wss = new WebSocketServer({ server, maxPayload: 1024 });
let nextId = 1;
const players = new Map();
const nums = (a, n) => Array.isArray(a) && a.length === n && a.every(v => Number.isFinite(v) && Math.abs(v) < 1e5);
const send = (ws, o) => { if (ws.readyState === 1) ws.send(JSON.stringify(o)); };
const broadcast = o => players.forEach((p, ws) => send(ws, o));

wss.on('connection', ws => {
  if (players.size >= MAX) return ws.close(1013, 'Servidor cheio');
  const p = { id: nextId++, name: null, s: null, k: null };
  players.set(ws, p);
  ws.alive = true;
  ws.on('pong', () => (ws.alive = true));
  ws.on('error', () => {});
  send(ws, { t: 'ola', id: p.id });
  ws.on('message', raw => {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m) return;
    if (m.t === 'nome' && !p.name) {
      const k = m.k;
      p.k = Array.isArray(k) && k.length === 4 && k.every(v => Number.isInteger(v) && v >= 0 && v <= 0xffffff) ? k : null;
      p.name = String(m.name || '').replace(/[^\p{L}\p{N} _.-]/gu, '').trim().slice(0, 16) || 'Jogador ' + p.id;
      broadcast({ t: 'entrou', id: p.id, name: p.name });
      console.log('+ ' + p.name + ' (' + players.size + ' online)');
    } else if (m.t === 's' && p.name && nums(m.c, 6) && (m.f === null || nums(m.f, 4))) {
      p.s = { c: m.c, f: m.f };
    }
  });
  ws.on('close', () => {
    players.delete(ws);
    if (p.name) { broadcast({ t: 'saiu', id: p.id, name: p.name }); console.log('- ' + p.name); }
  });
});

// estado de todos, 15 vezes por segundo
setInterval(() => {
  const list = [...players.values()].filter(p => p.name && p.s).map(p => ({ id: p.id, name: p.name, c: p.s.c, f: p.s.f, k: p.k }));
  broadcast({ t: 'w', p: list, n: players.size });
}, 66);
// limpar ligações mortas
setInterval(() => wss.clients.forEach(ws => { if (!ws.alive) return ws.terminate(); ws.alive = false; ws.ping(); }), 15000);

server.listen(PORT, () => {
  console.log('\nGuima City I online!\n  Neste PC:      http://localhost:' + PORT);
  Object.values(os.networkInterfaces()).flat()
    .filter(i => i && i.family === 'IPv4' && !i.internal)
    .forEach(i => console.log('  Na mesma rede: http://' + i.address + ':' + PORT));
  console.log('\nDeixa esta janela aberta enquanto jogam.\n');
});
