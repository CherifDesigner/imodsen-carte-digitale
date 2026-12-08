/**
 * Serveur statique minimal pour prévisualiser le dossier dist/.
 * Aucune dépendance. MIME correct pour le .vcf, redirection des dossiers
 * vers leur URL avec slash final.
 *
 * Usage : node scripts/serve.js dist 4173
 */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(process.argv[2] || 'dist');
const port = Number(process.argv[3] || 4173);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.vcf': 'text/vcard; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.woff2': 'font/woff2'
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { 'Cache-Control': 'no-store', ...headers });
  res.end(body);
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    return send(res, 400, 'Requête invalide');
  }

  if (pathname.includes('\0')) return send(res, 400, 'Requête invalide');

  let filePath = path.join(root, pathname);
  const relative = path.relative(root, filePath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    return send(res, 403, 'Accès refusé');
  }

  fs.stat(filePath, (err, stat) => {
    if (!err && stat.isDirectory()) {
      if (!pathname.endsWith('/')) {
        return send(res, 301, '', { Location: pathname + '/' });
      }
      filePath = path.join(filePath, 'index.html');
    }

    fs.stat(filePath, (err2, stat2) => {
      if (err2 || !stat2.isFile()) {
        const notFound = path.join(root, '404.html');
        return fs.readFile(notFound, (e, buf) => {
          if (e) return send(res, 404, 'Page introuvable');
          send(res, 404, buf, { 'Content-Type': MIME['.html'] });
        });
      }

      res.writeHead(200, {
        'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream',
        'Content-Length': stat2.size,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      fs.createReadStream(filePath).pipe(res);
    });
  });
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Aperçu : http://127.0.0.1:${port}/`);
  console.log(`Dossier : ${root}`);
});
