'use strict';
// Servidor local do Controle de OS: banco SQLite (arquivo único), backups automáticos
// e API acessível somente pela janela do próprio programa (127.0.0.1 + token por abertura).
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const initSqlJs = require('sql.js');

const SCHEMA = `
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, num INTEGER, cliente TEXT, status TEXT, dt_abertura TEXT, data TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS ix_orders_num ON orders(num);
CREATE TABLE IF NOT EXISTS customers(id TEXT PRIMARY KEY, nome TEXT, doc TEXT, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS products(id TEXT PRIMARY KEY, nome TEXT, data TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY, v TEXT);`;
// coleções que a tela grava inteiras (cada gravação é uma transação)
const COLL = {
  os_orders:    { sql: 'INSERT INTO orders(id,num,cliente,status,dt_abertura,data) VALUES(?,?,?,?,?,?)', table: 'orders',
                  cols: o => [o.id, Number(o.num) || 0, o.cliente || '', o.status || '', o.dtAbertura || ''] },
  os_customers: { sql: 'INSERT INTO customers(id,nome,doc,data) VALUES(?,?,?,?)', table: 'customers', cols: c => [c.id, c.cliente || '', c.doc || ''] },
  os_products:  { sql: 'INSERT INTO products(id,nome,data) VALUES(?,?,?)', table: 'products', cols: p => [p.id, p.nome || ''] }
};
const SETTINGS = ['os_cfg', 'os_last'];
const CSP = "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'";
const MIME = { '.js': 'text/javascript', '.png': 'image/png', '.ico': 'image/x-icon', '.css': 'text/css' };

module.exports = async function start({ dataDir, backupDir, publicDir, configFile, logFile }) {
  const log = m => { try { if (logFile) fs.appendFileSync(logFile, new Date().toISOString() + ' ' + m + '\n'); } catch (_) {} };
  const DEF = { proximaOS: 1, backupExtra: '' };
  const readConfig = () => { try { return Object.assign({}, DEF, JSON.parse(fs.readFileSync(configFile, 'utf8').replace(/^\uFEFF/, ''))); } catch (_) { return Object.assign({}, DEF); } };
  fs.mkdirSync(dataDir, { recursive: true });
  if (configFile && !fs.existsSync(configFile)) { try { fs.writeFileSync(configFile, JSON.stringify(DEF, null, 2)); } catch (_) {} }

  const SQL = await initSqlJs();
  const file = path.join(dataDir, 'sistema-os.db');
  const existed = fs.existsSync(file);
  const db = existed ? new SQL.Database(fs.readFileSync(file)) : new SQL.Database();
  db.run(SCHEMA);

  // ---- backup automático: 1 cópia por dia (a última do dia), mantém as 30 mais recentes
  function backupTo(dir) {
    fs.mkdirSync(dir, { recursive: true });
    fs.copyFileSync(file, path.join(dir, `sistema-os-${new Date().toLocaleDateString('sv-SE')}.db`));
    fs.readdirSync(dir).filter(f => /^sistema-os-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort().slice(0, -30)
      .forEach(f => fs.unlinkSync(path.join(dir, f)));
  }
  function backup() {
    for (const d of [backupDir, readConfig().backupExtra]) {   // 2ª pasta é opcional (config.json)
      if (!d) continue;
      try { backupTo(d); } catch (e) { log('Falha no backup em ' + d + ': ' + e.message); }
    }
  }
  // grava em arquivo temporário e troca, para nunca deixar o banco pela metade
  function persist() {
    fs.writeFileSync(file + '.tmp', Buffer.from(db.export()));
    fs.renameSync(file + '.tmp', file);
    backup();
  }

  const rows = sql => { const r = db.exec(sql); return r.length ? r[0].values : []; };
  const list = sql => rows(sql).map(v => JSON.parse(v[0]));
  const getSet = (k, d) => { const r = rows(`SELECT v FROM settings WHERE k='${k}'`); return r.length ? JSON.parse(r[0][0]) : d; };
  const setSet = (k, v) => db.run('INSERT OR REPLACE INTO settings(k,v) VALUES(?,?)', [k, JSON.stringify(v)]);
  const bad = m => Object.assign(new Error(m), { code: 400 });

  function replaceAll(key, arr) {
    const m = COLL[key];
    if (!Array.isArray(arr)) throw bad('Dados inválidos.');
    db.run('BEGIN');
    try {
      db.run('DELETE FROM ' + m.table);
      const st = db.prepare(m.sql);
      for (const o of arr) { if (!o || typeof o.id !== 'string') throw bad('Registro inválido.'); st.run(m.cols(o).concat(JSON.stringify(o))); }
      st.free(); db.run('COMMIT');
    } catch (e) { try { db.run('ROLLBACK'); } catch (_) {} throw e; }
  }
  // numeração inicial (opcional, por config.json) – só vale enquanto não há nenhuma OS
  if (getSet('os_last', null) === null && !rows('SELECT 1 FROM orders LIMIT 1').length) {
    const n = Math.floor(Number(readConfig().proximaOS)) || 1;
    if (n > 1) { setSet('os_last', n - 1); }
  }
  if (!existed) persist(); else backup();

  const boot = () => ({
    os_orders: list('SELECT data FROM orders ORDER BY num, rowid'), os_customers: list('SELECT data FROM customers ORDER BY nome'),
    os_products: list('SELECT data FROM products ORDER BY nome'), os_cfg: getSet('os_cfg', {}), os_last: getSet('os_last', 0)
  });

  const token = crypto.randomBytes(24).toString('hex');
  const hasCookie = req => (req.headers.cookie || '').split(/;\s*/).includes('sid=' + token);
  const send = (res, code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
  const readBody = req => new Promise((ok, no) => {
    let b = ''; req.on('data', c => { b += c; if (b.length > 80e6) { no(new Error('Corpo muito grande')); req.destroy(); } });
    req.on('end', () => { try { ok(b ? JSON.parse(b) : {}); } catch (e) { no(bad('JSON inválido.')); } });
  });

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1'), u = url.pathname;
      if (u.startsWith('/api/')) {
        if (req.headers['x-app'] !== '1' || !hasCookie(req)) return send(res, 403, { erro: 'Acesso negado.' });
        if (req.method === 'PUT' && u === '/api/store') {
          const { k, v } = await readBody(req);
          if (COLL[k]) replaceAll(k, v); else if (SETTINGS.includes(k)) setSet(k, v); else throw bad('Chave inválida.');
          persist(); return send(res, 200, { ok: true });
        }
        return send(res, 404, { erro: 'Não encontrado.' });
      }
      if (u === '/') {
        const hdr = {};
        if (url.searchParams.get('k') === token) hdr['Set-Cookie'] = `sid=${token}; Path=/; HttpOnly; SameSite=Strict`;
        else if (!hasCookie(req)) return send(res, 403, { erro: 'Acesso negado.' });
        const json = JSON.stringify(boot()).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
        const html = fs.readFileSync(path.join(publicDir, 'index.html'), 'utf8').replace('window.__DB=null;/*BOOT*/', () => 'window.__DB=' + json + ';');
        res.writeHead(200, Object.assign(hdr, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Security-Policy': CSP }));
        return res.end(html);
      }
      let rel; try { rel = decodeURIComponent(u); } catch (_) { return send(res, 400, { erro: 'Endereço inválido.' }); }
      const f = path.join(publicDir, path.normalize(rel));
      if (rel === '/index.html' || !path.resolve(f).startsWith(path.resolve(publicDir) + path.sep)) return send(res, 404, { erro: 'Não encontrado.' });
      let buf; try { buf = fs.readFileSync(f); } catch (_) { return send(res, 404, { erro: 'Não encontrado.' }); }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
      res.end(buf);
    } catch (e) {
      log('Erro: ' + e.message);
      if (res.headersSent) return res.end();
      send(res, e.code === 400 ? 400 : 500, { erro: e.message });
    }
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok({ port: server.address().port, token, close: () => server.close() })));
};
