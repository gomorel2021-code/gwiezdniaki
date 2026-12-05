// Uruchamia grę na tym komputerze z lokalną bazą: `npm run graj`
// (najpierw `npm run db:start`, żeby baza działała w Dockerze).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const port = Number(process.env.PORT) || 8080;
createServer(async (req, res) => {
  try { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(await readFile('index.html')); }
  catch (e) { res.writeHead(500); res.end(String(e)); }
}).listen(port, '127.0.0.1', () => {
  console.log(`Gwiezdniaki z lokalną bazą: http://127.0.0.1:${port}/?baza=lokalna`);
  console.log('Zatrzymanie: Ctrl+C');
});
