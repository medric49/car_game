'use strict';
const http = require('node:http');
const path = require('node:path');
const {publish} = require('../server/catalog');
const {serveFile} = require('../server');

// Only serve the built artifact at its hosting prefix. An accidental link
// to the domain root must fail here just as it would on a project site.
function createStaticServer(base) {
  const files = new Map();
  publish(files, path.join(__dirname, '../dist'), base);
  return http.createServer((req, res) => {
    const url = req.url.split('?')[0];
    const file = files.get(url.endsWith('/') ? url + 'index.html' : url);
    if (!file) return res.writeHead(404).end();
    serveFile(req, res, file);
  });
}

module.exports = {createStaticServer};
