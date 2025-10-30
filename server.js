// server.js
const express = require('express');
const bodyParser = require('body-parser');
const { Pool } = require('pg');
const path = require('path');
const fs = require('fs-extra');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use(require('cors')());

// ---------- Postgres Pool ----------
// Preferred: set DATABASE_URL (Railway/Heroku) like: postgres://user:pass@host:port/dbname
const connectionString = process.env.DATABASE_URL || null;

const pool = connectionString
  ? new Pool({ connectionString, ssl: { rejectUnauthorized: false } }) // Railway/Heroku require ssl:false? set rejectUnauthorized false
  : new Pool({
      host: process.env.PGHOST || 'localhost',
      user: process.env.PGUSER || 'postgres',
      password: process.env.PGPASSWORD || 'postgres',
      database: process.env.PGDATABASE || 'minhtruong',
      port: process.env.PGPORT || 5432,
    });

// helper for queries
async function q(text, params=[]) {
  const client = await pool.connect();
  try {
    const res = await client.query(text, params);
    return res;
  } finally {
    client.release();
  }
}

// ---------- Init DB (tables + seed) ----------
async function initDb() {
  // create tables
  await q(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'customer'
    );
  `);

  await q(`
    CREATE TABLE IF NOT EXISTS products (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      price INTEGER NOT NULL DEFAULT 0,
      price_old INTEGER DEFAULT 0,
      img TEXT DEFAULT 'product-placeholder.jpg',
      category TEXT DEFAULT 'Khác',
      is_featured BOOLEAN DEFAULT FALSE
    );
  `);

  await q(`
    CREATE TABLE IF NOT EXISTS orders (
      id SERIAL PRIMARY KEY,
      customer TEXT,
      phone TEXT,
      address TEXT,
      items JSONB,
      total INTEGER DEFAULT 0,
      status TEXT DEFAULT 'pending',
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );
  `);

  // seed admin if none
  const usersRes = await q(`SELECT COUNT(*) FROM users;`);
  const usersCount = Number(usersRes.rows[0].count);
  if (usersCount === 0) {
    const adminPass = await bcrypt.hash('admin123', 10);
    await q(`INSERT INTO users(username,password,role) VALUES($1,$2,$3)`, ['admin', adminPass, 'admin']);
    console.log('Seed admin -> username: admin / password: admin123');
  }

  // seed products if none
  const prodRes = await q(`SELECT COUNT(*) FROM products;`);
  const prodCount = Number(prodRes.rows[0].count);
  if (prodCount === 0) {
    const demo = [
      ['T-shirt cosmos graphic',130000,150000,'product1.jpg','Quần Áo',true],
      ['Short ni thun',150000,0,'product2.jpg','Quần Áo',true],
      ['Cap gegeen basic',90000,100000,'product3.jpg','Phụ Kiện',true],
      ['Backpack basic lc',140000,0,'product4.jpg','Túi Xách',true],
      ['Jeans basic ZR',125000,150000,'product5.jpg','Quần Áo',false],
      ['Key daz tiny bag',175000,200000,'product6.jpg','Phụ Kiện',false]
    ];
    for (const p of demo) {
      await q(`INSERT INTO products(name,price,price_old,img,category,is_featured) VALUES($1,$2,$3,$4,$5,$6)`, p);
    }
    console.log('Seed demo products');
  }
}

// run init
initDb().catch(err=> {
  console.error('Init DB error', err);
  process.exit(1);
});

// ---------- API ----------

// Register
app.post('/api/register', async (req, res) => {
  const { username, password } = req.body;
  if(!username || !password) return res.status(400).json({ msg: 'Thiếu username hoặc password' });
  try {
    const hashed = await bcrypt.hash(password, 10);
    await q(`INSERT INTO users(username,password,role) VALUES($1,$2,'customer')`, [username, hashed]);
    return res.json({ msg: 'Đăng ký thành công' });
  } catch (err) {
    if (err.code === '23505') return res.status(400).json({ msg: 'Tài khoản đã tồn tại' });
    console.error(err);
    return res.status(500).json({ msg: 'Lỗi server' });
  }
});

// Login
app.post('/api/login', async (req, res) => {
  const { username, password } = req.body;
  try {
    const r = await q(`SELECT id, username, password, role FROM users WHERE username=$1`, [username]);
    const row = r.rows[0];
    if (!row) return res.status(400).json({ msg: 'Sai tên đăng nhập hoặc mật khẩu' });
    const ok = await bcrypt.compare(password, row.password);
    if (!ok) return res.status(400).json({ msg: 'Sai tên đăng nhập hoặc mật khẩu' });
    return res.json({ msg: 'Đăng nhập thành công', role: row.role, username: row.username });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ msg: 'Lỗi server' });
  }
});

// Get products (optional filters)
app.get('/api/products', async (req, res) => {
  const { cat, featured } = req.query;
  try {
    if (featured) {
      const r = await q(`SELECT * FROM products WHERE is_featured = TRUE ORDER BY id DESC`);
      return res.json(r.rows);
    } else if (cat) {
      const r = await q(`SELECT * FROM products WHERE category ILIKE $1 ORDER BY id DESC`, [`%${cat}%`]);
      return res.json(r.rows);
    } else {
      const r = await q(`SELECT * FROM products ORDER BY id DESC`);
      return res.json(r.rows);
    }
  } catch (err) {
    console.error(err);
    return res.status(500).json({ msg: 'Lỗi server' });
  }
});

// Add product (admin)
app.post('/api/products', async (req, res) => {
  const { name, price, price_old, img, category, is_featured } = req.body;
  try {
    const r = await q(
      `INSERT INTO products(name,price,price_old,img,category,is_featured) VALUES($1,$2,$3,$4,$5,$6) RETURNING id`,
      [name, price||0, price_old||0, img||'product-placeholder.jpg', category||'Khác', is_featured?true:false]
    );
    return res.json({ msg: 'Thêm sản phẩm thành công', id: r.rows[0].id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ msg: 'Lỗi thêm sản phẩm' });
  }
});

// Create order
app.post('/api/orders', async (req, res) => {
  const { customer, phone, address, items, total } = req.body;
  if (!customer || !items) return res.status(400).json({ msg: 'Thiếu thông tin đơn hàng' });
  try {
    const r = await q(
      `INSERT INTO orders(customer,phone,address,items,total) VALUES($1,$2,$3,$4,$5) RETURNING id`,
      [customer, phone||'', address||'', JSON.stringify(items), total||0]
    );
    return res.json({ msg: 'Đặt hàng thành công', orderId: r.rows[0].id });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ msg: 'Lỗi lưu đơn hàng' });
  }
});

// Get orders (admin)
app.get('/api/orders', async (req, res) => {
  try {
    const r = await q(`SELECT * FROM orders ORDER BY created_at DESC`);
    return res.json(r.rows);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ msg: 'Lỗi server' });
  }
});

// Update order status (admin)
app.post('/api/orders/:id/status', async (req, res) => {
  const id = req.params.id;
  const { status } = req.body;
  try {
    await q(`UPDATE orders SET status=$1 WHERE id=$2`, [status, id]);
    return res.json({ msg: 'Cập nhật thành công' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ msg: 'Lỗi cập nhật' });
  }
});

// fallback to index
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// start
app.listen(PORT, () => {
  console.log(`Server chạy tại http://localhost:${PORT} (PORT=${PORT})`);
});