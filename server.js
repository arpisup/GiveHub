const express = require('express');
const path = require('path');
const bodyParser = require('body-parser');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');
const db = require('./db');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const JWT_SECRET = process.env.GIVEHUB_JWT_SECRET || 'dev-secret-change-me';

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Ensure uploads dir exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname);
    const base = Date.now() + '-' + Math.random().toString(36).slice(2,8);
    cb(null, base + ext);
  }
});
const upload = multer({ storage });

// Serve frontend static
app.use('/', express.static(path.join(__dirname, '..', 'frontend')));
app.use('/uploads', express.static(uploadsDir));

// Public: upload product (donation)
app.post('/api/products', upload.single('image'), (req, res) => {
  const { name, description, category } = req.body;
  const image = req.file ? `/uploads/${req.file.filename}` : null;
  const trackingCode = 'GH-' + Math.random().toString(36).slice(2,10).toUpperCase();
  const stmt = db.prepare(`INSERT INTO products (name, description, image, status, created_at, tracking_history, category, tracking_code) VALUES (?,?,?,?,datetime('now'),?,?,?)`);
  const initialTracking = JSON.stringify([{ t: new Date().toISOString(), status: 'uploaded', note: 'Product uploaded and pending approval' }]);
  stmt.run(name, description, image, 'pending', initialTracking, category || null, trackingCode, function(err) {
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id: this.lastID, tracking_code: trackingCode });
  });
});

// Admin: list all products
// auth middleware
function authMiddleware(req, res, next){
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) return res.status(401).json({ error: 'Unauthorized' });
  const token = auth.slice(7);
  try{
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  }catch(e){
    return res.status(401).json({ error: 'Invalid token' });
  }
}

app.get('/api/admin/products', authMiddleware, (req, res) => {
  db.all('SELECT * FROM products ORDER BY created_at DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    rows.forEach(r => { try { r.tracking_history = JSON.parse(r.tracking_history || '[]'); } catch(e){ r.tracking_history = []; } });
    res.json(rows);
  });
});

// Admin: approve product
app.post('/api/admin/products/:id/approve', authMiddleware, (req, res) => {
  const id = req.params.id;
  db.get('SELECT * FROM products WHERE id = ?', [id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: 'Not found' });
    const history = JSON.parse(row.tracking_history || '[]');
    history.push({ t: new Date().toISOString(), status: 'approved', note: 'Admin approved product' });
    db.run('UPDATE products SET status = ?, tracking_history = ? WHERE id = ?', ['approved', JSON.stringify(history), id], function(err2){
      if (err2) return res.status(500).json({ error: err2.message });
      res.json({ ok: true });
    });
  });
});

// Auth: register
app.post('/api/auth/register', async (req, res) => {
  const { username, password, role } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  try{
    const hash = await bcrypt.hash(password, 10);
    db.run('INSERT INTO users (username, password_hash, role, created_at) VALUES (?,?,?,datetime("now"))', [username, hash, role||'user'], function(err){
      if (err) return res.status(500).json({ error: err.message });
      res.json({ id: this.lastID });
    });
  }catch(e){ res.status(500).json({ error: e.message }); }
});

// Auth: login
app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (!username || !password) return res.status(400).json({ error: 'username and password required' });
  db.get('SELECT * FROM users WHERE username = ?', [username], async (err, user) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });
    const ok = await bcrypt.compare(password, user.password_hash);
    if (!ok) return res.status(401).json({ error: 'Invalid credentials' });
    const token = jwt.sign({ id: user.id, username: user.username, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token });
  });
});

// Public: list approved products (optional filter by category)
app.get('/api/products', (req, res) => {
  const { category } = req.query;
  const params = ['approved'];
  let sql = 'SELECT id, name, description, image, status, created_at, area, category FROM products WHERE status = ?';
  if (category){ sql += ' AND (category = ?)'; params.push(category); }
  sql += ' ORDER BY created_at DESC';
  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Public: product details
app.get('/api/products/:id', (req, res) => {
  db.get('SELECT * FROM products WHERE id = ?', [req.params.id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: 'Not found' });
    try { row.tracking_history = JSON.parse(row.tracking_history || '[]'); } catch(e){ row.tracking_history = []; }
    res.json(row);
  });
});

// Claim (avail) a product for charity - assigns area and changes status
app.post('/api/products/:id/claim', (req, res) => {
  const id = req.params.id;
  const { claimant, area } = req.body;
  if (!claimant || !area) return res.status(400).json({ error: 'claimant and area required' });
  db.get('SELECT * FROM products WHERE id = ?', [id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: 'Not found' });
    const history = JSON.parse(row.tracking_history || '[]');
    history.push({ t: new Date().toISOString(), status: 'claimed', note: `Claimed by ${claimant} for area ${area}` });
    db.run('UPDATE products SET status = ?, claimed_by = ?, area = ?, tracking_history = ? WHERE id = ?', ['claimed', claimant, area, JSON.stringify(history), id], function(err2){
      if (err2) return res.status(500).json({ error: err2.message });
      res.json({ ok: true });
    });
  });
});

// Public: tracking info
app.get('/api/products/:id/track', (req, res) => {
  db.get('SELECT id, name, status, area, tracking_history, tracking_code, category FROM products WHERE id = ?', [req.params.id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: 'Not found' });
    try { row.tracking_history = JSON.parse(row.tracking_history || '[]'); } catch(e){ row.tracking_history = []; }
    res.json(row);
  });
});

// Admin: append tracking event (status/note/area)
app.post('/api/admin/products/:id/track', authMiddleware, (req, res) => {
  const id = req.params.id;
  const { status, note, area } = req.body || {};
  if (!status && !note && !area) return res.status(400).json({ error: 'status or note or area required' });
  db.get('SELECT * FROM products WHERE id = ?', [id], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(404).json({ error: 'Not found' });
    const history = JSON.parse(row.tracking_history || '[]');
    const evt = { t: new Date().toISOString() };
    if (status) evt.status = status;
    if (note) evt.note = note;
    if (area) evt.area = area;
    history.push(evt);
    const newArea = area || row.area;
    db.run('UPDATE products SET area = ?, tracking_history = ? WHERE id = ?', [newArea, JSON.stringify(history), id], function(err2){
      if (err2) return res.status(500).json({ error: err2.message });
      res.json({ ok: true });
    });
  });
});

// Public: submit support ticket
app.post('/api/support', (req, res) => {
  const { name, email, subject, message } = req.body || {};
  if (!name || !email || !subject || !message) return res.status(400).json({ error: 'All fields are required' });
  db.run('INSERT INTO support_tickets (name, email, subject, message, status, created_at) VALUES (?,?,?,?,?,datetime("now"))', [name, email, subject, message, 'open'], function(err){
    if (err) return res.status(500).json({ error: err.message });
    res.json({ id: this.lastID });
  });
});

// Admin: list support tickets
app.get('/api/admin/support', authMiddleware, (req, res) => {
  db.all('SELECT * FROM support_tickets ORDER BY created_at DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Admin: resolve a ticket
app.post('/api/admin/support/:id/resolve', authMiddleware, (req, res) => {
  const id = req.params.id;
  db.run('UPDATE support_tickets SET status = ? WHERE id = ?', ['resolved', id], function(err){
    if (err) return res.status(500).json({ error: err.message });
    if (this.changes === 0) return res.status(404).json({ error: 'Not found' });
    res.json({ ok: true });
  });
});

// Start
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`GiveHub server running on port ${PORT}`));
