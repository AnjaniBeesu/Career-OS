import http from 'node:http';
let latest;
http.createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/emails') {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    latest = { to: body.to?.[0], subject: body.subject, html: body.html };
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ id: 'test-email' }));
    return;
  }
  if (req.method === 'GET' && req.url === '/latest') {
    res.writeHead(latest ? 200 : 404, { 'content-type': 'application/json' });
    res.end(JSON.stringify(latest || null));
    return;
  }
  res.writeHead(404).end();
}).listen(4010, '127.0.0.1');
