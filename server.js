/* Zero-dependency Node.js (v10+) static server + JSON reservation API */
'use strict';

var http = require('http');
var fs = require('fs');
var path = require('path');
var url = require('url');

var PORT = Number(process.env.PORT) || 4173;
var HOST = process.env.HOST || '127.0.0.1';
var ROOT_DIR = __dirname;
var DATA_DIR = path.join(ROOT_DIR, 'data');
var DB_FILE = path.join(DATA_DIR, 'reservations.json');

var MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ics': 'text/calendar; charset=utf-8'
};

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR);
  }
}

function readReservations() {
  ensureDataDir();
  if (!fs.existsSync(DB_FILE)) {
    return null;
  }
  try {
    var raw = fs.readFileSync(DB_FILE, 'utf8');
    var parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : null;
  } catch (err) {
    return null;
  }
}

function writeReservations(list) {
  ensureDataDir();
  fs.writeFileSync(DB_FILE, JSON.stringify(list, null, 2), 'utf8');
}

function sendJson(res, statusCode, payload) {
  var body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function collectBody(req, callback) {
  var chunks = [];
  var size = 0;
  var limit = 1024 * 1024; // 1MB
  req.on('data', function (chunk) {
    size += chunk.length;
    if (size > limit) {
      callback(new Error('Payload too large'));
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', function () {
    try {
      var raw = Buffer.concat(chunks).toString('utf8');
      callback(null, raw ? JSON.parse(raw) : {});
    } catch (err) {
      callback(new Error('Invalid JSON'));
    }
  });
  req.on('error', function (err) {
    callback(err);
  });
}

function handleApi(req, res, pathname) {
  if (pathname === '/api/health' && req.method === 'GET') {
    sendJson(res, 200, { ok: true, persistence: 'file' });
    return;
  }

  if (pathname === '/api/reservations' && req.method === 'GET') {
    var list = readReservations();
    sendJson(res, 200, { reservations: list });
    return;
  }

  if (pathname === '/api/reservations' && req.method === 'PUT') {
    collectBody(req, function (err, body) {
      if (err) {
        sendJson(res, 400, { error: err.message });
        return;
      }
      if (!body || !Array.isArray(body.reservations)) {
        sendJson(res, 400, { error: 'Expected { reservations: [...] }' });
        return;
      }
      writeReservations(body.reservations);
      sendJson(res, 200, { ok: true, count: body.reservations.length });
    });
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
}

function serveStatic(req, res, pathname) {
  var rel = pathname === '/' ? '/index.html' : pathname;
  var decoded;
  try {
    decoded = decodeURIComponent(rel);
  } catch (err) {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  var safePath = path.normalize(decoded).replace(/^(\.\.[\/\\])+/, '');
  var filePath = path.join(ROOT_DIR, safePath);

  if (filePath !== ROOT_DIR && filePath.indexOf(ROOT_DIR + path.sep) !== 0) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  /* Block direct access to server-side json store */
  if (filePath === DATA_DIR || filePath.indexOf(DATA_DIR + path.sep) === 0) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, function (err, stat) {
    if (err || !stat.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not Found');
      return;
    }

    var ext = path.extname(filePath).toLowerCase();
    var contentType = MIME_TYPES[ext] || 'application/octet-stream';
    var headers = {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff'
    };
    if (ext === '.png' || ext === '.jpg' || ext === '.webp' || ext === '.svg') {
      headers['Cache-Control'] = 'public, max-age=86400';
    } else {
      headers['Cache-Control'] = 'no-cache';
    }

    res.writeHead(200, headers);
    fs.createReadStream(filePath).pipe(res);
  });
}

var server = http.createServer(function (req, res) {
  var parsed = url.parse(req.url || '/');
  var pathname = parsed.pathname || '/';

  if (pathname.indexOf('/api/') === 0) {
    handleApi(req, res, pathname);
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  serveStatic(req, res, pathname);
});

server.listen(PORT, HOST, function () {
  console.log("Zafri's Reservation server running at http://" + HOST + ':' + PORT);
});
