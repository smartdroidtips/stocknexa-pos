const path = require('path');
const crypto = require('crypto');
const express = require('express');
const { DatabaseSync } = require('node:sqlite');

const app = express();
const PORT = Number(process.env.PORT || 3000);
const db = new DatabaseSync(path.join(__dirname, 'pos.db'));
const sessions = new Map();

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password, stored) {
  const [salt, expected] = stored.split(':');
  const actual = crypto.scryptSync(password, salt, 64).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(actual, 'hex'), Buffer.from(expected, 'hex'));
}

function setupDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      full_name TEXT NOT NULL,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'Admin',
      active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) STRICT;
    CREATE TABLE IF NOT EXISTS product_categories (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) STRICT;
    CREATE TABLE IF NOT EXISTS makers (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) STRICT;
    CREATE TABLE IF NOT EXISTS products (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      category_id INTEGER NOT NULL,
      maker_id INTEGER NOT NULL,
      purchase_price REAL NOT NULL DEFAULT 0,
      sale_price REAL NOT NULL DEFAULT 0,
      quantity INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(name, category_id, maker_id),
      FOREIGN KEY(category_id) REFERENCES product_categories(id),
      FOREIGN KEY(maker_id) REFERENCES makers(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS suppliers (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) STRICT;
    CREATE TABLE IF NOT EXISTS customers (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      phone TEXT NOT NULL DEFAULT '',
      address TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) STRICT;
    CREATE TABLE IF NOT EXISTS purchase_invoices (
      id INTEGER PRIMARY KEY,
      invoice_no TEXT NOT NULL UNIQUE,
      supplier_id INTEGER,
      invoice_date TEXT NOT NULL,
      total_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'Moved',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(supplier_id) REFERENCES suppliers(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS purchase_lines (
      id INTEGER PRIMARY KEY,
      purchase_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      purchase_rate REAL NOT NULL,
      sale_rate REAL NOT NULL DEFAULT 0,
      line_total REAL NOT NULL,
      FOREIGN KEY(purchase_id) REFERENCES purchase_invoices(id),
      FOREIGN KEY(product_id) REFERENCES products(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS supplier_payments (
      id INTEGER PRIMARY KEY,
      supplier_id INTEGER NOT NULL,
      payment_date TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_type TEXT NOT NULL DEFAULT 'Cash',
      bank_id INTEGER,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(supplier_id) REFERENCES suppliers(id),
      FOREIGN KEY(bank_id) REFERENCES banks(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sale_invoices (
      id INTEGER PRIMARY KEY,
      invoice_no TEXT NOT NULL UNIQUE,
      customer_id INTEGER,
      created_by_user_id INTEGER,
      invoice_date TEXT NOT NULL,
      total_amount REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(customer_id) REFERENCES customers(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sale_lines (
      id INTEGER PRIMARY KEY,
      sale_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      sale_rate REAL NOT NULL,
      line_total REAL NOT NULL,
      FOREIGN KEY(sale_id) REFERENCES sale_invoices(id),
      FOREIGN KEY(product_id) REFERENCES products(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS banks (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      account_title TEXT NOT NULL DEFAULT '',
      account_number TEXT NOT NULL DEFAULT '',
      opening_balance REAL NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sale_payments (
      id INTEGER PRIMARY KEY,
      sale_id INTEGER NOT NULL,
      payment_type TEXT NOT NULL,
      bank_id INTEGER,
      amount REAL NOT NULL,
      payment_date TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(sale_id) REFERENCES sale_invoices(id),
      FOREIGN KEY(bank_id) REFERENCES banks(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sale_holds (
      id INTEGER PRIMARY KEY,
      hold_no TEXT NOT NULL UNIQUE,
      customer_id INTEGER,
      invoice_date TEXT NOT NULL,
      gross_amount REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      cash_received REAL NOT NULL DEFAULT 0,
      bank_received REAL NOT NULL DEFAULT 0,
      bank_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(customer_id) REFERENCES customers(id),
      FOREIGN KEY(bank_id) REFERENCES banks(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sale_hold_lines (
      id INTEGER PRIMARY KEY,
      hold_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      sale_rate REAL NOT NULL,
      line_total REAL NOT NULL,
      FOREIGN KEY(hold_id) REFERENCES sale_holds(id),
      FOREIGN KEY(product_id) REFERENCES products(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sale_quotations (
      id INTEGER PRIMARY KEY,
      quotation_no TEXT NOT NULL UNIQUE,
      customer_id INTEGER,
      quotation_date TEXT NOT NULL,
      gross_amount REAL NOT NULL DEFAULT 0,
      discount_amount REAL NOT NULL DEFAULT 0,
      total_amount REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(customer_id) REFERENCES customers(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sale_quotation_lines (
      id INTEGER PRIMARY KEY,
      quotation_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      sale_rate REAL NOT NULL,
      line_total REAL NOT NULL,
      FOREIGN KEY(quotation_id) REFERENCES sale_quotations(id),
      FOREIGN KEY(product_id) REFERENCES products(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sale_returns (
      id INTEGER PRIMARY KEY,
      return_no TEXT NOT NULL UNIQUE,
      sale_id INTEGER NOT NULL,
      return_date TEXT NOT NULL,
      total_amount REAL NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(sale_id) REFERENCES sale_invoices(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS sale_return_lines (
      id INTEGER PRIMARY KEY,
      sale_return_id INTEGER NOT NULL,
      sale_line_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      sale_rate REAL NOT NULL,
      line_total REAL NOT NULL,
      FOREIGN KEY(sale_return_id) REFERENCES sale_returns(id),
      FOREIGN KEY(sale_line_id) REFERENCES sale_lines(id),
      FOREIGN KEY(product_id) REFERENCES products(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS bank_transfers (
      id INTEGER PRIMARY KEY,
      transfer_no TEXT NOT NULL UNIQUE,
      from_bank_id INTEGER NOT NULL,
      to_bank_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      transfer_date TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(from_bank_id) REFERENCES banks(id),
      FOREIGN KEY(to_bank_id) REFERENCES banks(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS expense_categories (
      id INTEGER PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      description TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) STRICT;
    CREATE TABLE IF NOT EXISTS expenses (
      id INTEGER PRIMARY KEY,
      expense_no TEXT NOT NULL UNIQUE,
      category_id INTEGER NOT NULL,
      expense_date TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_type TEXT NOT NULL DEFAULT 'Cash',
      bank_id INTEGER,
      note TEXT NOT NULL DEFAULT '',
      created_by_user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(category_id) REFERENCES expense_categories(id),
      FOREIGN KEY(bank_id) REFERENCES banks(id),
      FOREIGN KEY(created_by_user_id) REFERENCES users(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS shop_assets (
      id INTEGER PRIMARY KEY,
      asset_name TEXT NOT NULL,
      asset_date TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_type TEXT NOT NULL DEFAULT 'Cash',
      bank_id INTEGER,
      note TEXT NOT NULL DEFAULT '',
      created_by_user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(bank_id) REFERENCES banks(id),
      FOREIGN KEY(created_by_user_id) REFERENCES users(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS owner_drawings (
      id INTEGER PRIMARY KEY,
      drawing_date TEXT NOT NULL,
      amount REAL NOT NULL,
      payment_type TEXT NOT NULL DEFAULT 'Cash',
      bank_id INTEGER,
      note TEXT NOT NULL DEFAULT '',
      created_by_user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(bank_id) REFERENCES banks(id),
      FOREIGN KEY(created_by_user_id) REFERENCES users(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS capital_contributions (
      id INTEGER PRIMARY KEY,
      contribution_date TEXT NOT NULL,
      amount REAL NOT NULL CHECK(amount > 0),
      payment_type TEXT NOT NULL DEFAULT 'Cash',
      bank_id INTEGER,
      note TEXT NOT NULL DEFAULT '',
      created_by_user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(bank_id) REFERENCES banks(id),
      FOREIGN KEY(created_by_user_id) REFERENCES users(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS replacements (
      id INTEGER PRIMARY KEY,
      replacement_no TEXT NOT NULL UNIQUE,
      replacement_date TEXT NOT NULL,
      sale_id INTEGER NOT NULL,
      customer_id INTEGER,
      returned_product_id INTEGER NOT NULL,
      replacement_product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      note TEXT NOT NULL DEFAULT '',
      created_by_user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(sale_id) REFERENCES sale_invoices(id),
      FOREIGN KEY(customer_id) REFERENCES customers(id),
      FOREIGN KEY(returned_product_id) REFERENCES products(id),
      FOREIGN KEY(replacement_product_id) REFERENCES products(id),
      FOREIGN KEY(created_by_user_id) REFERENCES users(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS purchase_returns (
      id INTEGER PRIMARY KEY,
      return_no TEXT NOT NULL UNIQUE,
      purchase_id INTEGER NOT NULL,
      return_date TEXT NOT NULL,
      total_amount REAL NOT NULL DEFAULT 0,
      created_by_user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(purchase_id) REFERENCES purchase_invoices(id),
      FOREIGN KEY(created_by_user_id) REFERENCES users(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS purchase_return_lines (
      id INTEGER PRIMARY KEY,
      purchase_return_id INTEGER NOT NULL,
      purchase_line_id INTEGER NOT NULL,
      product_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      purchase_rate REAL NOT NULL,
      line_total REAL NOT NULL,
      FOREIGN KEY(purchase_return_id) REFERENCES purchase_returns(id),
      FOREIGN KEY(purchase_line_id) REFERENCES purchase_lines(id),
      FOREIGN KEY(product_id) REFERENCES products(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS stock_adjustments (
      id INTEGER PRIMARY KEY,
      adjustment_no TEXT NOT NULL UNIQUE,
      product_id INTEGER NOT NULL,
      adjustment_date TEXT NOT NULL,
      previous_quantity INTEGER NOT NULL,
      change_quantity INTEGER NOT NULL,
      new_quantity INTEGER NOT NULL,
      value_effect REAL NOT NULL DEFAULT 0,
      reason TEXT NOT NULL DEFAULT '',
      created_by_user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(product_id) REFERENCES products(id),
      FOREIGN KEY(created_by_user_id) REFERENCES users(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS customer_collections (
      id INTEGER PRIMARY KEY,
      collection_no TEXT NOT NULL UNIQUE,
      customer_id INTEGER NOT NULL,
      collection_date TEXT NOT NULL,
      amount REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      payment_type TEXT NOT NULL DEFAULT 'Cash',
      bank_id INTEGER,
      note TEXT NOT NULL DEFAULT '',
      created_by_user_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY(customer_id) REFERENCES customers(id),
      FOREIGN KEY(bank_id) REFERENCES banks(id),
      FOREIGN KEY(created_by_user_id) REFERENCES users(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS customer_collection_allocations (
      id INTEGER PRIMARY KEY,
      collection_id INTEGER NOT NULL,
      sale_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      discount_amount REAL NOT NULL DEFAULT 0,
      FOREIGN KEY(collection_id) REFERENCES customer_collections(id),
      FOREIGN KEY(sale_id) REFERENCES sale_invoices(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS user_permissions (
      user_id INTEGER PRIMARY KEY,
      sales INTEGER NOT NULL DEFAULT 1,
      purchases INTEGER NOT NULL DEFAULT 1,
      reports INTEGER NOT NULL DEFAULT 1,
      setup INTEGER NOT NULL DEFAULT 1,
      FOREIGN KEY(user_id) REFERENCES users(id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS app_settings (
      setting_key TEXT PRIMARY KEY,
      setting_value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) STRICT;
    CREATE TABLE IF NOT EXISTS document_sequences (
      sequence_key TEXT PRIMARY KEY,
      last_number INTEGER NOT NULL DEFAULT 0
    ) STRICT;
  `);
  // Keep existing installations compatible while adding landed-cost details.
  const invoiceColumns = [
    ['currency_code', "TEXT NOT NULL DEFAULT 'PKR'"],
    ['exchange_rate', 'REAL NOT NULL DEFAULT 1'],
    ['goods_amount', 'REAL NOT NULL DEFAULT 0'],
    ['freight_amount', 'REAL NOT NULL DEFAULT 0'],
    ['freight_currency', "TEXT NOT NULL DEFAULT 'PKR'"],
    ['freight_pkr', 'REAL NOT NULL DEFAULT 0']
  ];
  const existingInvoiceColumns = new Set(db.prepare('PRAGMA table_info(purchase_invoices)').all().map((column) => column.name));
  for (const [name, definition] of invoiceColumns) {
    if (!existingInvoiceColumns.has(name)) db.exec(`ALTER TABLE purchase_invoices ADD COLUMN ${name} ${definition}`);
  }
  const saleInvoiceColumns = [
    ['gross_amount', 'REAL NOT NULL DEFAULT 0'],
    ['discount_amount', 'REAL NOT NULL DEFAULT 0'],
    ['cash_received', 'REAL NOT NULL DEFAULT 0'],
    ['bank_received', 'REAL NOT NULL DEFAULT 0'],
    ['bank_id', 'INTEGER'],
    ['balance_amount', 'REAL NOT NULL DEFAULT 0']
  ];
  const existingSaleInvoiceColumns = new Set(db.prepare('PRAGMA table_info(sale_invoices)').all().map((column) => column.name));
  for (const [name, definition] of saleInvoiceColumns) {
    if (!existingSaleInvoiceColumns.has(name)) db.exec(`ALTER TABLE sale_invoices ADD COLUMN ${name} ${definition}`);
  }
  if (!existingSaleInvoiceColumns.has('created_by_user_id')) db.exec('ALTER TABLE sale_invoices ADD COLUMN created_by_user_id INTEGER');
  const productColumns = new Set(db.prepare('PRAGMA table_info(products)').all().map((column) => column.name));
  if (!productColumns.has('expiry_date')) db.exec('ALTER TABLE products ADD COLUMN expiry_date TEXT');
  if (!productColumns.has('is_active')) db.exec('ALTER TABLE products ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1');
  for (const table of ['suppliers','customers']) { const cols = new Set(db.prepare(`PRAGMA table_info(${table})`).all().map(c => c.name)); if (!cols.has('is_active')) db.exec(`ALTER TABLE ${table} ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1`); if (!cols.has('reference_person')) db.exec(`ALTER TABLE ${table} ADD COLUMN reference_person TEXT NOT NULL DEFAULT ''`); if (!cols.has('contact_person')) db.exec(`ALTER TABLE ${table} ADD COLUMN contact_person TEXT NOT NULL DEFAULT ''`); if (!cols.has('reference_phone')) db.exec(`ALTER TABLE ${table} ADD COLUMN reference_phone TEXT NOT NULL DEFAULT ''`); }
  db.prepare('UPDATE sale_invoices SET gross_amount = total_amount WHERE gross_amount = 0 AND total_amount > 0').run();
  db.prepare('UPDATE sale_invoices SET balance_amount = total_amount - cash_received - bank_received WHERE balance_amount = 0 AND total_amount > 0').run();
  const existingBankColumns = new Set(db.prepare('PRAGMA table_info(banks)').all().map((column) => column.name));
  if (!existingBankColumns.has('opening_balance')) db.exec('ALTER TABLE banks ADD COLUMN opening_balance REAL NOT NULL DEFAULT 0');
  if (!existingBankColumns.has('is_active')) db.exec('ALTER TABLE banks ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1');
  const supplierPaymentColumns = new Set(db.prepare('PRAGMA table_info(supplier_payments)').all().map((column) => column.name));
  if (!supplierPaymentColumns.has('payment_type')) db.exec("ALTER TABLE supplier_payments ADD COLUMN payment_type TEXT NOT NULL DEFAULT 'Cash'");
  if (!supplierPaymentColumns.has('bank_id')) db.exec('ALTER TABLE supplier_payments ADD COLUMN bank_id INTEGER');
  const stockAdjustmentColumns = new Set(db.prepare('PRAGMA table_info(stock_adjustments)').all().map((column) => column.name));
  if (!stockAdjustmentColumns.has('value_effect')) db.exec('ALTER TABLE stock_adjustments ADD COLUMN value_effect REAL NOT NULL DEFAULT 0');
  const collectionColumns = new Set(db.prepare('PRAGMA table_info(customer_collections)').all().map((column) => column.name));
  if (!collectionColumns.has('discount_amount')) db.exec('ALTER TABLE customer_collections ADD COLUMN discount_amount REAL NOT NULL DEFAULT 0');
  const collectionAllocationColumns = new Set(db.prepare('PRAGMA table_info(customer_collection_allocations)').all().map((column) => column.name));
  if (!collectionAllocationColumns.has('discount_amount')) db.exec('ALTER TABLE customer_collection_allocations ADD COLUMN discount_amount REAL NOT NULL DEFAULT 0');
  const admin = db.prepare('SELECT id FROM users WHERE username = ?').get('admin');
  if (!admin) {
    db.prepare('INSERT INTO users (full_name, username, password_hash, role) VALUES (?, ?, ?, ?)')
      .run('System Administrator', 'admin', hashPassword('admin123'), 'Admin');
  }
  const walkInCustomer = db.prepare(`
    SELECT id FROM customers
    WHERE lower(trim(name)) IN ('walk-in customer', 'walk in customer')
    LIMIT 1
  `).get();
  if (!walkInCustomer) {
    db.prepare('INSERT INTO customers (name, phone, address) VALUES (?, ?, ?)')
      .run('Walk-in Customer', '', '');
  }
  const defaultSettings = [
    ['low_stock_level', '5'],
    ['default_profit_percent', '0'],
    ['sale_rounding_step', '100'],
    ['cash_opening_balance', '0']
  ];
  const upsertSetting = db.prepare('INSERT OR IGNORE INTO app_settings (setting_key, setting_value) VALUES (?, ?)');
  for (const [key, value] of defaultSettings) upsertSetting.run(key, value);
  db.prepare('INSERT OR IGNORE INTO user_permissions (user_id) SELECT id FROM users').run();
}

function parseCookies(header = '') {
  return header.split(';').reduce((cookies, item) => {
    const index = item.indexOf('=');
    if (index > -1) cookies[item.slice(0, index).trim()] = decodeURIComponent(item.slice(index + 1).trim());
    return cookies;
  }, {});
}

function getUser(req) {
  const token = parseCookies(req.headers.cookie).pos_session;
  return token ? sessions.get(token) : null;
}

function requireAuth(req, res, next) {
  const user = getUser(req);
  req.user = user || { id: 1, fullName: 'Admin', username: 'admin', role: 'Admin' };
  next();
}

function isAdmin(user) {
  return String(user?.role || '').trim().toLowerCase() === 'admin';
}

setupDatabase();
app.use(express.json());
require('./accounting')(app, db, requireAuth);
app.use('/api', (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res) {
    res.setHeader('Cache-Control', 'no-store, max-age=0, must-revalidate');
  }
}));

app.post('/api/auth/login', (req, res) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  if (!username || !password) return res.status(400).json({ message: 'Username and password are required.' });

  const user = db.prepare('SELECT id, full_name, username, password_hash, role, active FROM users WHERE lower(username) = lower(?)').get(username);
  if (!user || !user.active || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ message: 'Username or password is incorrect.' });
  }

  const token = crypto.randomBytes(32).toString('hex');
  sessions.set(token, { id: user.id, fullName: user.full_name, username: user.username, role: user.role });
  res.setHeader('Set-Cookie', `pos_session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800`);
  res.json({ user: sessions.get(token) });
});

app.post('/api/auth/logout', (req, res) => {
  const token = parseCookies(req.headers.cookie).pos_session;
  if (token) sessions.delete(token);
  res.setHeader('Set-Cookie', 'pos_session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0');
  res.status(204).end();
});

app.get('/api/auth/me', requireAuth, (req, res) => res.json({ user: req.user }));
app.get('/api/dashboard', requireAuth, (req, res) => {
  const fromDate = validIsoDate(String(req.query.from || '').slice(0, 10)) ? String(req.query.from).slice(0, 10) : currentSystemDate();
  const toDate = validIsoDate(String(req.query.to || '').slice(0, 10)) ? String(req.query.to).slice(0, 10) : fromDate;
  const between = (column) => `${column} >= ? AND ${column} <= ?`;
  const total = (table, column, dateColumn) => Number(db.prepare(`SELECT COALESCE(SUM(${column}),0) AS value FROM ${table} WHERE ${between(dateColumn)}`).get(fromDate, toDate).value);
  const purchaseTotal = total('purchase_invoices', 'total_amount', 'invoice_date');
  const purchaseReturnTotal = total('purchase_returns', 'total_amount', 'return_date');
  const saleTotal = total('sale_invoices', 'total_amount', 'invoice_date');
  const saleReturnTotal = total('sale_returns', 'total_amount', 'return_date');
  const collectionTotal = total('customer_collections', 'amount', 'collection_date');
  const supplierPaidTotal = total('supplier_payments', 'amount', 'payment_date');
  const expenseTotal = total('expenses', 'amount', 'expense_date');
  const customerBalance = Number(db.prepare('SELECT COALESCE(SUM(balance_amount),0) AS value FROM sale_invoices').get().value);
  const supplierBalance = Math.max(0, Number(db.prepare('SELECT COALESCE(SUM(total_amount),0) AS value FROM purchase_invoices').get().value) - Number(db.prepare('SELECT COALESCE(SUM(amount),0) AS value FROM supplier_payments').get().value));
  const lowStockLevel = Number(moduleSettings().low_stock_level || 5);
  const stats = {
    visitedCustomers: Number(db.prepare("SELECT COUNT(*) AS value FROM customers WHERE lower(replace(name, '-', ' ')) <> 'walk in customer'").get().value),
    purchaseTotal, purchaseReturnTotal, saleTotal, saleReturnTotal, customerBalance, collectionTotal, supplierBalance, supplierPaidTotal, expenseTotal,
    lowStock: Number(db.prepare('SELECT COUNT(*) AS value FROM products WHERE quantity <= ?').get(lowStockLevel).value)
  };
  const recentInvoices = db.prepare(`
    SELECT invoice_no, invoice_date AS entry_date, total_amount, 'Sale' AS entry_type FROM sale_invoices WHERE ${between('invoice_date')}
    UNION ALL
    SELECT invoice_no, invoice_date AS entry_date, total_amount, 'Purchase' AS entry_type FROM purchase_invoices WHERE ${between('invoice_date')}
    ORDER BY entry_date DESC, invoice_no DESC LIMIT 10
  `).all(fromDate, toDate, fromDate, toDate);
  const topProducts = db.prepare(`
    SELECT COALESCE(p.name, 'Deleted product') AS product_name, SUM(l.quantity) AS quantity, SUM(l.line_total) AS amount
    FROM sale_lines l JOIN sale_invoices s ON s.id=l.sale_id LEFT JOIN products p ON p.id=l.product_id
    WHERE ${between('s.invoice_date')}
    GROUP BY l.product_id ORDER BY amount DESC LIMIT 10
  `).all(fromDate, toDate);
  res.json({ stats, recentInvoices, topProducts, fromDate, toDate });
});

app.get('/api/product-categories', requireAuth, (req, res) => {
  res.json({ items: db.prepare('SELECT id, name, description, created_at FROM product_categories ORDER BY name').all() });
});

app.post('/api/product-categories', requireAuth, (req, res) => {
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  if (!name) return res.status(400).json({ message: 'Category name is required.' });
  try {
    const result = db.prepare('INSERT INTO product_categories (name, description) VALUES (?, ?)').run(name, description);
    res.status(201).json({ item: db.prepare('SELECT id, name, description, created_at FROM product_categories WHERE id = ?').get(result.lastInsertRowid) });
  } catch (error) {
    const item = db.prepare('SELECT id, name, description, created_at FROM product_categories WHERE lower(name) = lower(?)').get(name);
    res.status(409).json({ message: 'This category already exists.', item });
  }
});

app.put('/api/product-categories/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  if (!Number.isInteger(id) || !name) return res.status(400).json({ message: 'Valid category name is required.' });
  try {
    const result = db.prepare('UPDATE product_categories SET name = ?, description = ? WHERE id = ?').run(name, description, id);
    if (!result.changes) return res.status(404).json({ message: 'Category was not found.' });
    res.json({ item: db.prepare('SELECT id, name, description, created_at FROM product_categories WHERE id = ?').get(id) });
  } catch (error) {
    res.status(409).json({ message: 'This category already exists.' });
  }
});

app.delete('/api/product-categories/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid category.' });
  const result = db.prepare('DELETE FROM product_categories WHERE id = ?').run(id);
  if (!result.changes) return res.status(404).json({ message: 'Category was not found.' });
  res.status(204).end();
});

function masterHandlers(pathName, tableName, label) {
  app.get(`/api/${pathName}`, requireAuth, (req, res) => res.json({ items: db.prepare(`SELECT id, name, description, created_at FROM ${tableName} ORDER BY name`).all() }));
  app.post(`/api/${pathName}`, requireAuth, (req, res) => {
    const name = String(req.body.name || '').trim(); const description = String(req.body.description || '').trim();
    if (!name) return res.status(400).json({ message: `${label} name is required.` });
    try { const result = db.prepare(`INSERT INTO ${tableName} (name, description) VALUES (?, ?)`).run(name, description); res.status(201).json({ item: db.prepare(`SELECT id, name, description, created_at FROM ${tableName} WHERE id = ?`).get(result.lastInsertRowid) }); }
    catch { const item = db.prepare(`SELECT id, name, description, created_at FROM ${tableName} WHERE lower(name) = lower(?)`).get(name); res.status(409).json({ message: `This ${label.toLowerCase()} already exists.`, item }); }
  });
  app.put(`/api/${pathName}/:id`, requireAuth, (req, res) => {
    const id = Number(req.params.id); const name = String(req.body.name || '').trim(); const description = String(req.body.description || '').trim();
    if (!Number.isInteger(id) || !name) return res.status(400).json({ message: `Valid ${label.toLowerCase()} name is required.` });
    try { const result = db.prepare(`UPDATE ${tableName} SET name = ?, description = ? WHERE id = ?`).run(name, description, id); if (!result.changes) return res.status(404).json({ message: `${label} was not found.` }); res.json({ item: db.prepare(`SELECT id, name, description, created_at FROM ${tableName} WHERE id = ?`).get(id) }); }
    catch { res.status(409).json({ message: `This ${label.toLowerCase()} already exists.` }); }
  });
  app.delete(`/api/${pathName}/:id`, requireAuth, (req, res) => { const result = db.prepare(`DELETE FROM ${tableName} WHERE id = ?`).run(Number(req.params.id)); if (!result.changes) return res.status(404).json({ message: `${label} was not found.` }); res.status(204).end(); });
}

masterHandlers('makers', 'makers', 'Maker');

app.get('/api/products', requireAuth, (req, res) => {
  res.json({ items: db.prepare(`SELECT p.id, p.name, p.purchase_price, p.sale_price, p.quantity, p.expiry_date, p.is_active, p.category_id, p.maker_id, c.name AS category_name, m.name AS maker_name FROM products p JOIN product_categories c ON c.id = p.category_id JOIN makers m ON m.id = p.maker_id ORDER BY p.name`).all() });
});
app.post('/api/products', requireAuth, (req, res) => {
  const name = String(req.body.name || '').trim(); const categoryId = Number(req.body.categoryId); const makerId = Number(req.body.makerId); const purchasePrice = Number(req.body.purchasePrice || 0); const salePrice = Number(req.body.salePrice || 0); const quantity = Number(req.body.quantity || 0);
  if (!name || !Number.isInteger(categoryId) || !Number.isInteger(makerId) || !Number.isFinite(purchasePrice) || !Number.isFinite(salePrice) || !Number.isInteger(quantity) || purchasePrice < 0 || salePrice < 0 || quantity < 0) return res.status(400).json({ message: 'Enter valid product, category, maker, prices and quantity.' });
  try {
    const result = db.prepare('INSERT INTO products (name, category_id, maker_id, purchase_price, sale_price, quantity) VALUES (?, ?, ?, ?, ?, ?)').run(name, categoryId, makerId, purchasePrice, salePrice, quantity);
    const item = db.prepare(`SELECT p.id, p.name, p.purchase_price, p.sale_price, p.quantity, p.expiry_date, c.name AS category_name, m.name AS maker_name FROM products p JOIN product_categories c ON c.id = p.category_id JOIN makers m ON m.id = p.maker_id WHERE p.id = ?`).get(result.lastInsertRowid);
    res.status(201).json({ message: 'Product added successfully.', item });
  }
  catch {
    const item = db.prepare(`SELECT p.id, p.name, p.purchase_price, p.sale_price, p.quantity, p.expiry_date, c.name AS category_name, m.name AS maker_name FROM products p JOIN product_categories c ON c.id = p.category_id JOIN makers m ON m.id = p.maker_id WHERE lower(p.name) = lower(?) AND p.category_id = ? AND p.maker_id = ?`).get(name, categoryId, makerId);
    res.status(409).json({ message: 'This product already exists for the selected category and maker.', item });
  }
});

app.put('/api/products/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id); const name = String(req.body.name || '').trim(); const categoryId = Number(req.body.categoryId); const makerId = Number(req.body.makerId); const purchasePrice = Number(req.body.purchasePrice || 0); const salePrice = Number(req.body.salePrice || 0); const quantity = Number(req.body.quantity || 0);
  if (!Number.isInteger(id) || !name || !Number.isInteger(categoryId) || !Number.isInteger(makerId) || ![purchasePrice, salePrice, quantity].every(Number.isFinite) || quantity < 0 || purchasePrice < 0 || salePrice < 0) return res.status(400).json({ message: 'Enter valid product details.' });
  try { const result = db.prepare('UPDATE products SET name=?, category_id=?, maker_id=?, purchase_price=?, sale_price=?, quantity=? WHERE id=?').run(name, categoryId, makerId, purchasePrice, salePrice, quantity, id); if (!result.changes) return res.status(404).json({ message: 'Product not found.' }); res.json({ message: 'Product updated.' }); } catch { res.status(409).json({ message: 'A similar product already exists.' }); }
});
app.patch('/api/products/:id/status', requireAuth, (req,res)=>{const active=Number(req.body.isActive);if(![0,1].includes(active))return res.status(400).json({message:'Invalid product status.'});const r=db.prepare('UPDATE products SET is_active=? WHERE id=?').run(active,Number(req.params.id));if(!r.changes)return res.status(404).json({message:'Product not found.'});res.json({message:active?'Product activated.':'Product deactivated.'});});
app.delete('/api/products/:id', requireAuth, (req, res) => { const result = db.prepare('DELETE FROM products WHERE id=?').run(Number(req.params.id)); if (!result.changes) return res.status(404).json({ message: 'Product not found.' }); res.status(204).end(); });

function contactHandlers(pathName, tableName, label) {
  app.get(`/api/${pathName}`, requireAuth, (req, res) => { let items=db.prepare(`SELECT id, name, phone, address, contact_person, reference_person, reference_phone, is_active, created_at FROM ${tableName} ORDER BY name`).all(); if(pathName==='suppliers') items=items.map(x=>({...x,balance:Number(db.prepare('SELECT COALESCE((SELECT SUM(total_amount) FROM purchase_invoices WHERE supplier_id=?),0)-COALESCE((SELECT SUM(amount) FROM supplier_payments WHERE supplier_id=?),0) balance').get(x.id,x.id).balance||0)})); res.json({items}); });
  app.post(`/api/${pathName}`, requireAuth, (req, res) => { const name=String(req.body.name||'').trim(), contactPerson=String(req.body.contactPerson||req.body.contact_person||'').trim(), phone=String(req.body.phone||'').trim(), address=String(req.body.address||'').trim(), referencePerson=String(req.body.referencePerson||req.body.reference_person||'').trim(), referencePhone=String(req.body.referencePhone||req.body.reference_phone||'').trim(); if (!name) return res.status(400).json({message:`${label} name is required.`}); try { const result=db.prepare(`INSERT INTO ${tableName} (name,contact_person,phone,address,reference_person,reference_phone) VALUES (?,?,?,?,?,?)`).run(name,contactPerson,phone,address,referencePerson,referencePhone); const item=db.prepare(`SELECT id,name,contact_person,phone,address,reference_person,reference_phone,is_active,created_at FROM ${tableName} WHERE id=?`).get(result.lastInsertRowid); res.status(201).json({message:`${label} added successfully.`,item}); } catch { const item=db.prepare(`SELECT id,name,phone,address,created_at FROM ${tableName} WHERE lower(name)=lower(?)`).get(name); res.status(409).json({message:`This ${label.toLowerCase()} already exists.`,item}); } });
  app.put(`/api/${pathName}/:id`, requireAuth, (req, res) => { const id=Number(req.params.id), name=String(req.body.name||'').trim(), contactPerson=String(req.body.contactPerson||req.body.contact_person||'').trim(), phone=String(req.body.phone||'').trim(), address=String(req.body.address||'').trim(), referencePerson=String(req.body.referencePerson||req.body.reference_person||'').trim(), referencePhone=String(req.body.referencePhone||req.body.reference_phone||'').trim(); if (!Number.isInteger(id)||!name) return res.status(400).json({message:`Valid ${label.toLowerCase()} name is required.`}); try { const result=db.prepare(`UPDATE ${tableName} SET name=?,contact_person=?,phone=?,address=?,reference_person=?,reference_phone=? WHERE id=?`).run(name,contactPerson,phone,address,referencePerson,referencePhone,id); if (!result.changes) return res.status(404).json({message:`${label} not found.`}); res.json({message:`${label} updated.`}); } catch { res.status(409).json({message:`This ${label.toLowerCase()} already exists.`}); } });
  app.patch(`/api/${pathName}/:id/status`, requireAuth, (req,res)=>{const active=Number(req.body.isActive);if(![0,1].includes(active))return res.status(400).json({message:'Invalid status.'});const r=db.prepare(`UPDATE ${tableName} SET is_active=? WHERE id=?`).run(active,Number(req.params.id));if(!r.changes)return res.status(404).json({message:`${label} not found.`});res.json({message:active?`${label} activated.`:`${label} deactivated.`});});
  app.delete(`/api/${pathName}/:id`, requireAuth, (req,res)=>{const result=db.prepare(`DELETE FROM ${tableName} WHERE id=?`).run(Number(req.params.id)); if(!result.changes)return res.status(404).json({message:`${label} not found.`});res.status(204).end();});
}
contactHandlers('suppliers','suppliers','Supplier');
contactHandlers('customers','customers','Customer');

app.get('/api/purchase-form-data', requireAuth, (req, res) => {
  res.json({ suppliers: db.prepare('SELECT id, name FROM suppliers WHERE is_active=1 ORDER BY name').all(), products: db.prepare('SELECT id, name, quantity, purchase_price, sale_price FROM products WHERE is_active=1 ORDER BY name').all() });
});
app.get('/api/products/search', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim();
  const inStock = String(req.query.inStock || '') === '1';
  if (q.length < 1) return res.json({ items: [] });
  const where = inStock ? 'AND quantity > 0' : '';
  res.json({ items: db.prepare(`SELECT p.id,p.name,p.quantity,p.purchase_price,p.sale_price,c.name AS category_name FROM products p LEFT JOIN product_categories c ON c.id=p.category_id WHERE p.name LIKE ? AND p.is_active=1 ${where} ORDER BY p.name LIMIT 12`).all(`%${q}%`) });
});
app.get('/api/customers/search', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim();
  const walkInOrder = `CASE WHEN lower(replace(name, '-', ' ')) = 'walk in customer' THEN 0 ELSE 1 END`;
  if (!q) {
    return res.json({
      items: db.prepare(`
        SELECT id, name, phone FROM customers
        WHERE lower(replace(name, '-', ' ')) = 'walk in customer'
        ORDER BY name COLLATE NOCASE
        LIMIT 1
      `).all()
    });
  }
  const pattern = `%${q}%`;
  res.json({
    items: db.prepare(`
      SELECT id, name, phone FROM customers
      WHERE is_active=1 AND (name LIKE ? OR phone LIKE ?)
      ORDER BY ${walkInOrder}, name COLLATE NOCASE
      LIMIT 12
    `).all(pattern, pattern)
  });
});
app.get('/api/suppliers/search', requireAuth, (req, res) => {
  const q = String(req.query.q || '').trim();
  if (!q) return res.json({ items: [] });
  const pattern = `%${q}%`;
  res.json({
    items: db.prepare(`
      SELECT id, name, phone FROM suppliers
      WHERE is_active=1 AND (name LIKE ? OR phone LIKE ?)
      ORDER BY name COLLATE NOCASE
      LIMIT 12
    `).all(pattern, pattern)
  });
});
app.get('/api/suppliers/:id/purchase-history', requireAuth, (req,res)=>{const id=Number(req.params.id);const supplier=db.prepare('SELECT id,name,phone,address,is_active FROM suppliers WHERE id=?').get(id);if(!supplier)return res.status(404).json({message:'Supplier not found.'});const items=db.prepare(`SELECT id,invoice_no,invoice_date,total_amount,status,currency_code FROM purchase_invoices WHERE supplier_id=? ORDER BY invoice_date DESC,id DESC`).all(id);const purchased=items.reduce((a,x)=>a+Number(x.total_amount||0),0);const paid=Number(db.prepare('SELECT COALESCE(SUM(amount),0) value FROM supplier_payments WHERE supplier_id=?').get(id).value||0);res.json({supplier,items,balance:purchased-paid,totalPurchased:purchased,totalPaid:paid});});
app.get('/api/purchases', requireAuth, (req, res) => {
  res.json({ items: db.prepare(`SELECT p.id,p.invoice_no,p.invoice_date,p.total_amount,p.status,p.currency_code,p.exchange_rate,p.freight_pkr,COALESCE(s.name,'Cash Purchase') supplier_name FROM purchase_invoices p LEFT JOIN suppliers s ON s.id=p.supplier_id ORDER BY p.id DESC`).all() });
});
app.get('/api/purchases/search', requireAuth, (req, res) => {
  const query = String(req.query.q || '').trim();
  const pattern = `%${query}%`;
  res.json({ items: db.prepare(`
    SELECT p.id, p.invoice_no, p.invoice_date, p.total_amount, COALESCE(s.name, 'Deleted supplier') AS supplier_name
    FROM purchase_invoices p LEFT JOIN suppliers s ON s.id=p.supplier_id
    WHERE p.status='Moved' AND (?='' OR p.invoice_no LIKE ? OR COALESCE(s.name, '') LIKE ?)
    ORDER BY p.id DESC LIMIT 20
  `).all(query, pattern, pattern) });
});
function preparePurchase(body) {
  const supplierId = Number(body.supplierId), invoiceDate = String(body.invoiceDate || '').slice(0, 10), currencyCode = String(body.currencyCode || 'PKR').trim().toUpperCase().slice(0, 8), exchangeRate = Number(body.exchangeRate), freightAmount = Number(body.freightAmount || 0), freightCurrency = String(body.freightCurrency || 'PKR').trim().toUpperCase().slice(0, 8), freightExchangeRate = Number(body.freightExchangeRate || 1), rawLines = Array.isArray(body.lines) ? body.lines : [];
  if (!invoiceDate || !rawLines.length || !Number.isInteger(supplierId) || supplierId <= 0 || !currencyCode || !freightCurrency || !Number.isFinite(exchangeRate) || exchangeRate <= 0 || !Number.isFinite(freightAmount) || freightAmount < 0 || !Number.isFinite(freightExchangeRate) || freightExchangeRate <= 0) throw new Error('Select a supplier and enter valid currency, exchange rate, freight and purchase lines.');
  const grouped = new Map();
  for (const row of rawLines) {
    const productId = Number(row.productId), quantity = Number(row.quantity), purchaseRate = Number(row.purchaseRate), saleRate = Number(row.saleRate || 0);
    if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity <= 0 || !Number.isFinite(purchaseRate) || purchaseRate <= 0 || !Number.isFinite(saleRate) || saleRate < 0) throw new Error('Each line needs a product, quantity and purchase rate above zero.');
    const current = grouped.get(productId);
    if (current) { current.quantity += quantity; current.totalCost += quantity * purchaseRate; current.saleRate = saleRate || current.saleRate; }
    else grouped.set(productId, { productId, quantity, totalCost: quantity * purchaseRate, saleRate });
  }
  const goodsAmount = [...grouped.values()].reduce((sum, line) => sum + line.totalCost, 0), freightPkr = freightAmount * freightExchangeRate, total = goodsAmount * exchangeRate + freightPkr;
  return { supplierId, invoiceDate, currencyCode, exchangeRate, freightAmount, freightCurrency, freightPkr, goodsAmount, total, lines: [...grouped.values()] };
}
function savePurchaseLines(purchaseId, purchase) {
  const insertLine = db.prepare('INSERT INTO purchase_lines (purchase_id,product_id,quantity,purchase_rate,sale_rate,line_total) VALUES (?,?,?,?,?,?)');
  for (const line of purchase.lines) { const lineTotal = line.totalCost * purchase.exchangeRate + (purchase.goodsAmount ? purchase.freightPkr * line.totalCost / purchase.goodsAmount : 0); insertLine.run(purchaseId, line.productId, line.quantity, lineTotal / line.quantity, line.saleRate, lineTotal); }
}
function ensurePurchaseSupplier(supplierId) {
  if (!db.prepare('SELECT id FROM suppliers WHERE id=?').get(supplierId)) throw new Error('Selected supplier was not found.');
}
function applyPurchaseStock(purchaseId) {
  const lines = db.prepare('SELECT * FROM purchase_lines WHERE purchase_id=?').all(purchaseId);
  const get = db.prepare('SELECT * FROM products WHERE id=?');
  const update = db.prepare('UPDATE products SET quantity=?,purchase_price=?,sale_price=? WHERE id=?');
  for (const line of lines) {
    const product = get.get(line.product_id);
    if (!product) throw new Error('A product from this purchase no longer exists.');
    const quantity = product.quantity + line.quantity;
    const averagePurchaseRate = ((product.quantity * product.purchase_price) + line.line_total) / quantity;
    update.run(quantity, averagePurchaseRate, line.sale_rate > 0 ? line.sale_rate : product.sale_price, product.id);
  }
  db.prepare("UPDATE purchase_invoices SET status='Moved' WHERE id=?").run(purchaseId);
}
app.post('/api/purchases', requireAuth, (req, res) => {
  try {
    const purchase = preparePurchase(req.body);
    const moveStock = req.body && req.body.moveStock === true;
    ensurePurchaseSupplier(purchase.supplierId);
    db.exec('BEGIN IMMEDIATE');
    const nextId = db.prepare('SELECT COALESCE(MAX(id),0)+1 AS next_id FROM purchase_invoices').get().next_id;
    const invoiceNo = `PUR-${String(nextId).padStart(6, '0')}`;
    const invoice = db.prepare("INSERT INTO purchase_invoices (invoice_no,supplier_id,invoice_date,total_amount,status,currency_code,exchange_rate,goods_amount,freight_amount,freight_currency,freight_pkr) VALUES (?,?,?,?, 'Unmoved',?,?,?,?,?,?)").run(invoiceNo, purchase.supplierId, purchase.invoiceDate, purchase.total, purchase.currencyCode, purchase.exchangeRate, purchase.goodsAmount, purchase.freightAmount, purchase.freightCurrency, purchase.freightPkr);
    savePurchaseLines(invoice.lastInsertRowid, purchase);
    if (moveStock) applyPurchaseStock(invoice.lastInsertRowid);
    db.exec('COMMIT');
    res.status(201).json({ message: moveStock ? 'Purchase saved and stock moved.' : 'Purchase saved. Stock is not moved yet.', invoiceNo, moved: moveStock });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Purchase could not be saved.' });
  }
});
app.get('/api/purchases/:id', requireAuth, (req,res)=>{ const invoice=db.prepare('SELECT * FROM purchase_invoices WHERE id=?').get(Number(req.params.id)); if(!invoice)return res.status(404).json({message:'Purchase invoice not found.'}); const lines=db.prepare('SELECT l.product_id productId,l.quantity,l.purchase_rate purchaseRate,l.sale_rate saleRate,p.name FROM purchase_lines l JOIN products p ON p.id=l.product_id WHERE l.purchase_id=?').all(invoice.id); res.json({invoice,lines}); });
app.put('/api/purchases/:id', requireAuth, (req,res)=>{ try { const id=Number(req.params.id), current=db.prepare('SELECT * FROM purchase_invoices WHERE id=?').get(id); if(!current)return res.status(404).json({message:'Purchase invoice not found.'}); if(current.status==='Moved')return res.status(400).json({message:'Moved purchase cannot be edited.'}); const purchase=preparePurchase(req.body); ensurePurchaseSupplier(purchase.supplierId); db.exec('BEGIN IMMEDIATE'); db.prepare('UPDATE purchase_invoices SET supplier_id=?,invoice_date=?,total_amount=?,currency_code=?,exchange_rate=?,goods_amount=?,freight_amount=?,freight_currency=?,freight_pkr=? WHERE id=?').run(purchase.supplierId,purchase.invoiceDate,purchase.total,purchase.currencyCode,purchase.exchangeRate,purchase.goodsAmount,purchase.freightAmount,purchase.freightCurrency,purchase.freightPkr,id); db.prepare('DELETE FROM purchase_lines WHERE purchase_id=?').run(id); savePurchaseLines(id,purchase); db.exec('COMMIT');res.json({message:'Unmoved purchase updated.'}); } catch(error){try{db.exec('ROLLBACK')}catch{}res.status(400).json({message:error.message||'Purchase could not be updated.'});} });
app.post('/api/purchases/:id/move', requireAuth, (req,res)=>{ try { const id=Number(req.params.id), invoice=db.prepare('SELECT * FROM purchase_invoices WHERE id=?').get(id); if(!invoice)return res.status(404).json({message:'Purchase invoice not found.'}); if(invoice.status==='Moved')return res.status(400).json({message:'This purchase is already moved.'}); db.exec('BEGIN IMMEDIATE'); applyPurchaseStock(id); db.exec('COMMIT');res.json({message:'Stock moved successfully.'});}catch(error){try{db.exec('ROLLBACK')}catch{}res.status(400).json({message:error.message||'Stock could not be moved.'});} });
app.get('/api/supplier-payments', requireAuth, (req, res) => {
  res.json({ items: db.prepare(`
    SELECT sp.*, s.name AS supplier_name, COALESCE(b.name, '') AS bank_name
    FROM supplier_payments sp
    JOIN suppliers s ON s.id=sp.supplier_id
    LEFT JOIN banks b ON b.id=sp.bank_id
    ORDER BY sp.payment_date DESC, sp.id DESC
  `).all() });
});

app.post('/api/supplier-payments', requireAuth, (req, res) => {
  try {
    const supplierId = Number(req.body.supplierId);
    const amount = Number(req.body.amount);
    const paymentDate = String(req.body.paymentDate || '').slice(0, 10);
    const paymentType = String(req.body.paymentType || 'Cash') === 'Bank' ? 'Bank' : 'Cash';
    const bankId = paymentType === 'Bank' ? Number(req.body.bankId) : null;
    const note = String(req.body.note || '').trim();
    if (!Number.isInteger(supplierId) || !Number.isFinite(amount) || amount <= 0 || !validIsoDate(paymentDate)) {
      throw new Error('Select supplier, date and valid amount.');
    }
    if (!db.prepare('SELECT id FROM suppliers WHERE id=?').get(supplierId)) throw new Error('Supplier not found.');
    if (paymentType === 'Bank') {
      if (!Number.isInteger(bankId)) throw new Error('Select the bank used for this supplier payment.');
      const bank = getBankBalance(bankId);
      if (!bank || !db.prepare('SELECT id FROM banks WHERE id=? AND is_active=1').get(bankId)) throw new Error('Select an active bank account for this supplier payment.');
      if (Number(bank.balance) + 0.000001 < amount) throw new Error(`Insufficient balance in ${bank.name}.`);
    }
    const result = db.prepare('INSERT INTO supplier_payments (supplier_id,payment_date,amount,payment_type,bank_id,note) VALUES (?,?,?,?,?,?)')
      .run(supplierId, paymentDate, amount, paymentType, bankId, note);
    res.status(201).json({
      message: `Supplier ${paymentType.toLowerCase()} payment saved.`,
      item: db.prepare(`SELECT sp.*,s.name supplier_name,COALESCE(b.name,'') bank_name FROM supplier_payments sp JOIN suppliers s ON s.id=sp.supplier_id LEFT JOIN banks b ON b.id=sp.bank_id WHERE sp.id=?`).get(result.lastInsertRowid)
    });
  } catch (error) {
    res.status(400).json({ message: error.message || 'Supplier payment could not be saved.' });
  }
});
app.get('/api/banks', requireAuth, (req, res) => {
  const query = String(req.query.q || '').trim();
  const includeInactive = String(req.query.includeInactive || '') === '1';
  const clauses = [];
  const params = [];
  if (!includeInactive) clauses.push('is_active=1');
  if (query) {
    clauses.push('(name LIKE ? OR account_title LIKE ? OR account_number LIKE ?)');
    params.push(`%${query}%`, `%${query}%`, `%${query}%`);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  res.json({ items: db.prepare(`SELECT id, name, account_title, account_number, opening_balance, is_active FROM banks ${where} ORDER BY name`).all(...params) });
});

app.post('/api/banks', requireAuth, (req, res) => {
  const name = String(req.body.name || '').trim();
  const accountTitle = String(req.body.accountTitle || '').trim();
  const accountNumber = String(req.body.accountNumber || '').trim();
  const openingBalance = Number(req.body.openingBalance || 0);
  if (!name || !Number.isFinite(openingBalance) || openingBalance < 0) return res.status(400).json({ message: 'Enter a bank name and valid opening balance.' });
  try {
    const result = db.prepare('INSERT INTO banks (name, account_title, account_number, opening_balance) VALUES (?,?,?,?)').run(name, accountTitle, accountNumber, openingBalance);
    res.status(201).json({ message: 'Bank added.', item: db.prepare('SELECT id, name, account_title, account_number, opening_balance, is_active FROM banks WHERE id=?').get(result.lastInsertRowid) });
  } catch {
    const item = db.prepare('SELECT id, name, account_title, account_number, opening_balance, is_active FROM banks WHERE lower(name)=lower(?)').get(name);
    res.status(409).json({ message: 'This bank already exists.', item });
  }
});

app.put('/api/banks/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const name = String(req.body.name || '').trim();
  const accountTitle = String(req.body.accountTitle || '').trim();
  const accountNumber = String(req.body.accountNumber || '').trim();
  const openingBalance = Number(req.body.openingBalance || 0);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Invalid bank account.' });
  if (!name || !Number.isFinite(openingBalance) || openingBalance < 0) return res.status(400).json({ message: 'Enter a bank name and valid opening balance.' });
  try {
    const result = db.prepare('UPDATE banks SET name=?, account_title=?, account_number=?, opening_balance=? WHERE id=?').run(name, accountTitle, accountNumber, openingBalance, id);
    if (!result.changes) return res.status(404).json({ message: 'Bank account not found.' });
    res.json({ message: 'Bank account details updated.' });
  } catch {
    res.status(409).json({ message: 'Another bank account already uses this bank name.' });
  }
});

app.patch('/api/banks/:id/status', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const isActive = req.body.isActive === true || req.body.isActive === 1 || req.body.isActive === '1';
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Invalid bank account.' });
  const result = db.prepare('UPDATE banks SET is_active=? WHERE id=?').run(isActive ? 1 : 0, id);
  if (!result.changes) return res.status(404).json({ message: 'Bank account not found.' });
  res.json({ message: isActive ? 'Bank account activated.' : 'Bank account deactivated.' });
});

function getBankBalanceRows() {
  return db.prepare(`
    SELECT b.id, b.name, b.account_title, b.account_number, b.opening_balance, b.is_active,
      COALESCE((SELECT SUM(sp.amount) FROM sale_payments sp WHERE sp.bank_id=b.id AND sp.payment_type='Bank'), 0) AS sale_received,
      COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.bank_id=b.id AND e.payment_type='Bank'), 0) AS expense_paid,
      COALESCE((SELECT SUM(a.amount) FROM shop_assets a WHERE a.bank_id=b.id AND a.payment_type='Bank'), 0) AS asset_paid,
      COALESCE((SELECT SUM(d.amount) FROM owner_drawings d WHERE d.bank_id=b.id AND d.payment_type='Bank'), 0) AS drawings_paid,
      COALESCE((SELECT SUM(sp.amount) FROM supplier_payments sp WHERE sp.bank_id=b.id AND sp.payment_type='Bank'), 0) AS supplier_paid,
      COALESCE((SELECT SUM(bt.amount) FROM bank_transfers bt WHERE bt.to_bank_id=b.id), 0) AS transfer_in,
      COALESCE((SELECT SUM(bt.amount) FROM bank_transfers bt WHERE bt.from_bank_id=b.id), 0) AS transfer_out,
      b.opening_balance
        + COALESCE((SELECT SUM(sp.amount) FROM sale_payments sp WHERE sp.bank_id=b.id AND sp.payment_type='Bank'), 0)
        - COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.bank_id=b.id AND e.payment_type='Bank'), 0)
        - COALESCE((SELECT SUM(a.amount) FROM shop_assets a WHERE a.bank_id=b.id AND a.payment_type='Bank'), 0)
        - COALESCE((SELECT SUM(d.amount) FROM owner_drawings d WHERE d.bank_id=b.id AND d.payment_type='Bank'), 0)
        - COALESCE((SELECT SUM(sp.amount) FROM supplier_payments sp WHERE sp.bank_id=b.id AND sp.payment_type='Bank'), 0)
        + COALESCE((SELECT SUM(bt.amount) FROM bank_transfers bt WHERE bt.to_bank_id=b.id), 0)
        - COALESCE((SELECT SUM(bt.amount) FROM bank_transfers bt WHERE bt.from_bank_id=b.id), 0)
        + COALESCE((SELECT SUM(c.amount) FROM capital_contributions c WHERE c.bank_id=b.id AND c.payment_type='Bank'),0)
        - COALESCE((SELECT SUM(t.amount) FROM accounting_tax_entries t WHERE t.bank_id=b.id AND t.payment_type='Bank' AND t.tax_type IN ('Expense','Payment')),0) AS balance
    FROM banks b
    ORDER BY b.name
  `).all();
}

function getBankBalance(id) {
  return db.prepare(`
    SELECT b.id, b.name,
      b.opening_balance
        + COALESCE((SELECT SUM(sp.amount) FROM sale_payments sp WHERE sp.bank_id=b.id AND sp.payment_type='Bank'), 0)
        - COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.bank_id=b.id AND e.payment_type='Bank'), 0)
        - COALESCE((SELECT SUM(a.amount) FROM shop_assets a WHERE a.bank_id=b.id AND a.payment_type='Bank'), 0)
        - COALESCE((SELECT SUM(d.amount) FROM owner_drawings d WHERE d.bank_id=b.id AND d.payment_type='Bank'), 0)
        - COALESCE((SELECT SUM(sp.amount) FROM supplier_payments sp WHERE sp.bank_id=b.id AND sp.payment_type='Bank'), 0)
        + COALESCE((SELECT SUM(bt.amount) FROM bank_transfers bt WHERE bt.to_bank_id=b.id), 0)
        - COALESCE((SELECT SUM(bt.amount) FROM bank_transfers bt WHERE bt.from_bank_id=b.id), 0)
        + COALESCE((SELECT SUM(c.amount) FROM capital_contributions c WHERE c.bank_id=b.id AND c.payment_type='Bank'),0)
        - COALESCE((SELECT SUM(t.amount) FROM accounting_tax_entries t WHERE t.bank_id=b.id AND t.payment_type='Bank' AND t.tax_type IN ('Expense','Payment')),0) AS balance
    FROM banks b
    WHERE b.id=?
  `).get(id);
}

app.get('/api/bank-balances', requireAuth, (req, res) => {
  res.json({ items: getBankBalanceRows() });
});

app.get('/api/bank-transfers', requireAuth, (req, res) => {
  res.json({ items: db.prepare(`
    SELECT t.id, t.transfer_no, t.transfer_date, t.amount, t.note,
      fb.name AS from_bank_name, tb.name AS to_bank_name
    FROM bank_transfers t
    JOIN banks fb ON fb.id=t.from_bank_id
    JOIN banks tb ON tb.id=t.to_bank_id
    ORDER BY t.id DESC
    LIMIT 100
  `).all() });
});

app.post('/api/bank-transfers', requireAuth, (req, res) => {
  try {
    const fromBankId = Number(req.body.fromBankId);
    const toBankId = Number(req.body.toBankId);
    const amount = Number(req.body.amount);
    const transferDate = String(req.body.transferDate || '').slice(0, 10);
    const note = String(req.body.note || '').trim();
    if (!Number.isInteger(fromBankId) || !Number.isInteger(toBankId) || fromBankId <= 0 || toBankId <= 0 || fromBankId === toBankId || !Number.isFinite(amount) || amount <= 0 || !transferDate) {
      throw new Error('Select two different banks, date and a valid transfer amount.');
    }
    db.exec('BEGIN IMMEDIATE');
    const fromBank = getBankBalance(fromBankId);
    const toBank = getBankBalance(toBankId);
    if (!fromBank || !toBank || Number(db.prepare('SELECT COUNT(*) AS count FROM banks WHERE id IN (?,?) AND is_active=1').get(fromBankId, toBankId).count) !== 2) throw new Error('Select two active bank accounts.');
    if (Number(fromBank.balance) + 0.000001 < amount) throw new Error(`Insufficient balance in ${fromBank.name}.`);
    const nextId = db.prepare('SELECT COALESCE(MAX(id),0)+1 AS next_id FROM bank_transfers').get().next_id;
    const transferNo = `BTR-${String(nextId).padStart(6, '0')}`;
    db.prepare('INSERT INTO bank_transfers (transfer_no, from_bank_id, to_bank_id, amount, transfer_date, note) VALUES (?,?,?,?,?,?)').run(transferNo, fromBankId, toBankId, amount, transferDate, note);
    db.exec('COMMIT');
    res.status(201).json({ message: 'Bank balance transferred.', transferNo });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Bank transfer could not be saved.' });
  }
});

app.delete('/api/banks/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid bank.' });
  const inUse = db.prepare(`
    SELECT 1 AS used FROM sale_payments WHERE bank_id=?
    UNION SELECT 1 FROM sale_invoices WHERE bank_id=?
    UNION SELECT 1 FROM sale_holds WHERE bank_id=?
    UNION SELECT 1 FROM expenses WHERE bank_id=?
    UNION SELECT 1 FROM shop_assets WHERE bank_id=?
    UNION SELECT 1 FROM owner_drawings WHERE bank_id=?
    UNION SELECT 1 FROM supplier_payments WHERE bank_id=?
    UNION SELECT 1 FROM bank_transfers WHERE from_bank_id=? OR to_bank_id=?
    LIMIT 1
  `).get(id, id, id, id, id, id, id, id, id);
  if (inUse) return res.status(400).json({ message: 'This bank is already used in a sale and cannot be deleted.' });
  const result = db.prepare('DELETE FROM banks WHERE id=?').run(id);
  if (!result.changes) return res.status(404).json({ message: 'Bank not found.' });
  res.status(204).end();
});

function currentSystemDate() {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function prepareSale(body) {
  const customerValue = body.customerId;
  const bankValue = body.bankId;
  const customerId = customerValue === null || customerValue === undefined || customerValue === '' ? null : Number(customerValue);
  const bankId = bankValue === null || bankValue === undefined || bankValue === '' ? null : Number(bankValue);
  const invoiceDate = currentSystemDate();
  const discountAmount = Number(body.discountAmount || 0);
  const cashReceived = Number(body.cashReceived || 0);
  const bankReceived = Number(body.bankReceived || 0);
  const saleMode = String(body.saleMode || '').trim().toLowerCase();
  const rawLines = Array.isArray(body.lines) ? body.lines : [];

  if (!rawLines.length || !Number.isInteger(customerId) || customerId <= 0) {
    throw new Error('Select a customer, including Walk-in Customer for a counter sale, and add at least one product.');
  }
  if (![discountAmount, cashReceived, bankReceived].every(Number.isFinite) || discountAmount < 0 || cashReceived < 0 || bankReceived < 0) {
    throw new Error('Discount and received payments must be valid positive amounts.');
  }
  if (bankId !== null && (!Number.isInteger(bankId) || bankId <= 0)) throw new Error('Select a valid bank account.');
  if (bankReceived > 0 && bankId === null) throw new Error('Select the bank where the bank payment was received.');

  const grouped = new Map();
  for (const row of rawLines) {
    const productId = Number(row.productId);
    const quantity = Number(row.quantity);
    const saleRate = Number(row.saleRate);
    if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity <= 0 || !Number.isFinite(saleRate) || saleRate <= 0) {
      throw new Error('Each sale line needs product, quantity and rate above zero.');
    }
    const old = grouped.get(productId);
    if (old) {
      old.quantity += quantity;
      old.saleRate = saleRate;
    } else {
      grouped.set(productId, { productId, quantity, saleRate });
    }
  }

  const lines = [...grouped.values()];
  const grossAmount = lines.reduce((total, line) => total + line.quantity * line.saleRate, 0);
  if (discountAmount > grossAmount) throw new Error('Discount cannot be greater than the sale amount.');
  const totalAmount = grossAmount - discountAmount;
  const receivedAmount = cashReceived + bankReceived;
  if (receivedAmount > totalAmount + 0.000001) throw new Error('Cash and bank received cannot be greater than the net sale amount.');

  return {
    customerId,
    bankId,
    invoiceDate,
    discountAmount,
    cashReceived,
    bankReceived,
    receivedAmount,
    grossAmount,
    totalAmount,
    balanceAmount: totalAmount - receivedAmount,
    saleMode,
    lines
  };
}

function assertSaleReferences(sale) {
  const customer = db.prepare('SELECT id, name FROM customers WHERE id=?').get(sale.customerId);
  if (!customer) {
    throw new Error('Selected customer was not found.');
  }
  if (sale.bankId !== null && !db.prepare('SELECT id FROM banks WHERE id=? AND is_active=1').get(sale.bankId)) {
    throw new Error('Selected bank account was not found.');
  }
  return customer;
}

function isWalkInCustomer(customer) {
  return String(customer?.name || '').trim().toLowerCase().replace(/-/g, ' ').replace(/\s+/g, ' ') === 'walk in customer';
}

function validateSalePaymentMode(sale) {
  const customer = assertSaleReferences(sale);
  const mode = ['cash', 'credit'].includes(sale.saleMode)
    ? sale.saleMode
    : (sale.balanceAmount > 0.000001 ? 'credit' : 'cash');

  if (isWalkInCustomer(customer)) {
    if (sale.bankReceived > 0.000001 || sale.balanceAmount > 0.000001 || sale.cashReceived + 0.000001 < sale.totalAmount) {
      throw new Error('Walk-in Customer invoices must be fully paid as Cash Sale. Bank and credit are not allowed for Walk-in Customer.');
    }
    return 'cash';
  }
  if (mode === 'cash' && sale.balanceAmount > 0.000001) {
    throw new Error('Cash Sale needs the full net amount received. Use Credit Sale when a balance remains.');
  }
  if (mode === 'credit' && sale.balanceAmount <= 0.000001) {
    throw new Error('Credit Sale needs a remaining balance. Use Cash Sale for a fully paid invoice.');
  }
  return mode;
}

function saveHoldLines(holdId, sale) {
  const product = db.prepare('SELECT id FROM products WHERE id=?');
  const insert = db.prepare('INSERT INTO sale_hold_lines (hold_id, product_id, quantity, sale_rate, line_total) VALUES (?,?,?,?,?)');
  for (const line of sale.lines) {
    if (!product.get(line.productId)) throw new Error('A selected product no longer exists.');
    insert.run(holdId, line.productId, line.quantity, line.saleRate, line.quantity * line.saleRate);
  }
}

function persistSaleHold(id, sale) {
  assertSaleReferences(sale);
  let holdId = id;
  let holdNo;
  if (holdId !== null) {
    const current = db.prepare('SELECT id, hold_no FROM sale_holds WHERE id=?').get(holdId);
    if (!current) throw new Error('Held invoice was not found.');
    holdNo = current.hold_no;
    db.prepare(`UPDATE sale_holds SET customer_id=?, invoice_date=?, gross_amount=?, discount_amount=?, total_amount=?, cash_received=?, bank_received=?, bank_id=?, updated_at=CURRENT_TIMESTAMP WHERE id=?`).run(
      sale.customerId, sale.invoiceDate, sale.grossAmount, sale.discountAmount, sale.totalAmount, sale.cashReceived, sale.bankReceived, sale.bankId, holdId
    );
    db.prepare('DELETE FROM sale_hold_lines WHERE hold_id=?').run(holdId);
  } else {
    const nextId = db.prepare('SELECT COALESCE(MAX(id),0)+1 AS next_id FROM sale_holds').get().next_id;
    holdNo = `HLD-${String(nextId).padStart(6, '0')}`;
    const saved = db.prepare(`INSERT INTO sale_holds (hold_no, customer_id, invoice_date, gross_amount, discount_amount, total_amount, cash_received, bank_received, bank_id) VALUES (?,?,?,?,?,?,?,?,?)`).run(
      holdNo, sale.customerId, sale.invoiceDate, sale.grossAmount, sale.discountAmount, sale.totalAmount, sale.cashReceived, sale.bankReceived, sale.bankId
    );
    holdId = Number(saved.lastInsertRowid);
  }
  saveHoldLines(holdId, sale);
  return { id: holdId, holdNo };
}

function nextPlainDocumentNumber(sequenceKey, tableName, columnName) {
  let sequence = db.prepare('SELECT last_number FROM document_sequences WHERE sequence_key=?').get(sequenceKey);
  if (!sequence) {
    const existing = db.prepare(`SELECT COALESCE(MAX(CAST(${columnName} AS INTEGER)), 0) AS last_number FROM ${tableName}`).get();
    db.prepare('INSERT INTO document_sequences (sequence_key, last_number) VALUES (?,?)').run(sequenceKey, Number(existing.last_number || 0));
    sequence = { last_number: Number(existing.last_number || 0) };
  }
  const nextNumber = Number(sequence.last_number) + 1;
  db.prepare('UPDATE document_sequences SET last_number=? WHERE sequence_key=?').run(nextNumber, sequenceKey);
  return String(nextNumber);
}

function prepareQuotation(body) {
  return prepareSale({ ...(body || {}), saleMode: 'quotation', cashReceived: 0, bankReceived: 0, bankId: null });
}

function saveQuotationLines(quotationId, quotation) {
  const product = db.prepare('SELECT id FROM products WHERE id=?');
  const insert = db.prepare('INSERT INTO sale_quotation_lines (quotation_id, product_id, quantity, sale_rate, line_total) VALUES (?,?,?,?,?)');
  for (const line of quotation.lines) {
    if (!product.get(line.productId)) throw new Error('A selected product no longer exists.');
    insert.run(quotationId, line.productId, line.quantity, line.saleRate, line.quantity * line.saleRate);
  }
}

function persistQuotation(id, quotation) {
  assertSaleReferences(quotation);
  let quotationId = id;
  let quotationNo;
  if (quotationId !== null) {
    const current = db.prepare('SELECT id, quotation_no FROM sale_quotations WHERE id=?').get(quotationId);
    if (!current) throw new Error('Quotation was not found.');
    quotationNo = current.quotation_no;
    db.prepare(`
      UPDATE sale_quotations
      SET customer_id=?, quotation_date=?, gross_amount=?, discount_amount=?, total_amount=?, updated_at=CURRENT_TIMESTAMP
      WHERE id=?
    `).run(
      quotation.customerId, quotation.invoiceDate, quotation.grossAmount, quotation.discountAmount, quotation.totalAmount, quotationId
    );
    db.prepare('DELETE FROM sale_quotation_lines WHERE quotation_id=?').run(quotationId);
  } else {
    quotationNo = nextPlainDocumentNumber('sale_quotation', 'sale_quotations', 'quotation_no');
    const saved = db.prepare(`
      INSERT INTO sale_quotations (quotation_no, customer_id, quotation_date, gross_amount, discount_amount, total_amount)
      VALUES (?,?,?,?,?,?)
    `).run(
      quotationNo, quotation.customerId, quotation.invoiceDate, quotation.grossAmount, quotation.discountAmount, quotation.totalAmount
    );
    quotationId = Number(saved.lastInsertRowid);
  }
  saveQuotationLines(quotationId, quotation);
  return { id: quotationId, quotationNo };
}

app.get('/api/sale-form-data', requireAuth, (req, res) => {
  res.json({
    user: { id: req.user.id, role: req.user.role, fullName: req.user.fullName },
    customers: db.prepare('SELECT id,name FROM customers WHERE is_active=1 ORDER BY name').all(),
    products: db.prepare('SELECT id,name,quantity,sale_price FROM products WHERE quantity > 0 AND is_active=1 ORDER BY name').all(),
    banks: db.prepare('SELECT id,name,account_title,account_number FROM banks WHERE is_active=1 ORDER BY name').all()
  });
});

app.get('/api/sale-holds', requireAuth, (req, res) => {
  res.json({ items: db.prepare(`
    SELECT h.id, h.hold_no, h.invoice_date, h.gross_amount, h.discount_amount, h.total_amount, h.cash_received, h.bank_received, h.bank_id, h.updated_at,
      COALESCE(c.name, 'Walk-in Customer') AS customer_name, COALESCE(b.name, '') AS bank_name,
      COALESCE((SELECT SUM(quantity) FROM sale_hold_lines WHERE hold_id=h.id), 0) AS item_quantity
    FROM sale_holds h
    LEFT JOIN customers c ON c.id=h.customer_id
    LEFT JOIN banks b ON b.id=h.bank_id
    ORDER BY h.updated_at DESC, h.id DESC
  `).all() });
});

app.get('/api/sale-holds/:id', requireAuth, (req, res) => {
  const hold = db.prepare(`SELECT h.*, COALESCE(c.name, 'Walk-in Customer') AS customer_name, COALESCE(b.name, '') AS bank_name FROM sale_holds h LEFT JOIN customers c ON c.id=h.customer_id LEFT JOIN banks b ON b.id=h.bank_id WHERE h.id=?`).get(Number(req.params.id));
  if (!hold) return res.status(404).json({ message: 'Held invoice not found.' });
  const lines = db.prepare(`SELECT hl.product_id AS productId, hl.quantity, hl.sale_rate AS saleRate, COALESCE(p.name, 'Deleted product') AS name, COALESCE(p.quantity, 0) AS stock FROM sale_hold_lines hl LEFT JOIN products p ON p.id=hl.product_id WHERE hl.hold_id=? ORDER BY hl.id`).all(hold.id);
  res.json({ hold, lines });
});

app.post('/api/sale-holds', requireAuth, (req, res) => {
  try {
    const sale = prepareSale(req.body);
    db.exec('BEGIN IMMEDIATE');
    const item = persistSaleHold(null, sale);
    db.exec('COMMIT');
    res.status(201).json({ message: 'Invoice held. Stock has not changed.', item });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Invoice could not be held.' });
  }
});

app.put('/api/sale-holds/:id', requireAuth, (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new Error('Invalid held invoice.');
    const sale = prepareSale(req.body);
    db.exec('BEGIN IMMEDIATE');
    const item = persistSaleHold(id, sale);
    db.exec('COMMIT');
    res.json({ message: 'Held invoice updated. Stock has not changed.', item });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Held invoice could not be updated.' });
  }
});

app.delete('/api/sale-holds/:id', requireAuth, (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) throw new Error('Invalid held invoice.');
    db.exec('BEGIN IMMEDIATE');
    db.prepare('DELETE FROM sale_hold_lines WHERE hold_id=?').run(id);
    const result = db.prepare('DELETE FROM sale_holds WHERE id=?').run(id);
    if (!result.changes) throw new Error('Held invoice not found.');
    db.exec('COMMIT');
    res.status(204).end();
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Held invoice could not be deleted.' });
  }
});

app.get('/api/sale-quotations', requireAuth, (req, res) => {
  res.json({ items: db.prepare(`
    SELECT q.id, q.quotation_no, q.quotation_date, q.gross_amount, q.discount_amount, q.total_amount, q.updated_at,
      COALESCE(c.name, 'Walk-in Customer') AS customer_name,
      COALESCE((SELECT SUM(quantity) FROM sale_quotation_lines WHERE quotation_id=q.id), 0) AS item_quantity
    FROM sale_quotations q
    LEFT JOIN customers c ON c.id=q.customer_id
    ORDER BY q.updated_at DESC, q.id DESC
  `).all() });
});

app.get('/api/sale-quotations/:id', requireAuth, (req, res) => {
  const quotation = db.prepare(`
    SELECT q.*, COALESCE(c.name, 'Walk-in Customer') AS customer_name
    FROM sale_quotations q
    LEFT JOIN customers c ON c.id=q.customer_id
    WHERE q.id=?
  `).get(Number(req.params.id));
  if (!quotation) return res.status(404).json({ message: 'Quotation was not found.' });
  const lines = db.prepare(`
    SELECT ql.product_id AS productId, ql.quantity, ql.sale_rate AS saleRate,
      COALESCE(p.name, 'Deleted product') AS name, COALESCE(p.quantity, 0) AS stock
    FROM sale_quotation_lines ql
    LEFT JOIN products p ON p.id=ql.product_id
    WHERE ql.quotation_id=?
    ORDER BY ql.id
  `).all(quotation.id);
  res.json({ quotation, lines });
});

app.post('/api/sale-quotations', requireAuth, (req, res) => {
  try {
    const quotation = prepareQuotation(req.body);
    db.exec('BEGIN IMMEDIATE');
    const item = persistQuotation(null, quotation);
    db.exec('COMMIT');
    res.status(201).json({ message: 'Quotation saved. Stock has not changed.', item });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Quotation could not be saved.' });
  }
});

app.put('/api/sale-quotations/:id', requireAuth, (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new Error('Invalid quotation.');
    const quotation = prepareQuotation(req.body);
    db.exec('BEGIN IMMEDIATE');
    const item = persistQuotation(id, quotation);
    db.exec('COMMIT');
    res.json({ message: 'Quotation updated. Stock has not changed.', item });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Quotation could not be updated.' });
  }
});

app.delete('/api/sale-quotations/:id', requireAuth, (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new Error('Invalid quotation.');
    db.exec('BEGIN IMMEDIATE');
    db.prepare('DELETE FROM sale_quotation_lines WHERE quotation_id=?').run(id);
    const deleted = db.prepare('DELETE FROM sale_quotations WHERE id=?').run(id);
    if (!deleted.changes) throw new Error('Quotation was not found.');
    db.exec('COMMIT');
    res.status(204).end();
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Quotation could not be deleted.' });
  }
});

app.get('/api/sales', requireAuth, (req, res) => {
  const query = String(req.query.q || '').trim();
  const where = query ? "WHERE s.invoice_no LIKE ? OR COALESCE(c.name, 'Walk-in Customer') LIKE ?" : '';
  const params = query ? [`%${query}%`, `%${query}%`] : [];
  const items = db.prepare(`
    SELECT s.id, s.invoice_no, s.invoice_date, s.gross_amount, s.discount_amount, s.total_amount, s.cash_received, s.bank_received, s.balance_amount, s.bank_id,
      COALESCE(c.name, 'Walk-in Customer') AS customer_name, COALESCE(b.name, '') AS bank_name,
      EXISTS(SELECT 1 FROM sale_returns sr WHERE sr.sale_id=s.id) AS has_returns
    FROM sale_invoices s
    LEFT JOIN customers c ON c.id=s.customer_id
    LEFT JOIN banks b ON b.id=s.bank_id
    ${where}
    ORDER BY s.id DESC
    LIMIT 20
  `).all(...params);
  res.json({ items });
});

function getSaleInvoiceDetails(id) {
  const invoice = db.prepare(`
    SELECT s.*, COALESCE(c.name, 'Walk-in Customer') AS customer_name, COALESCE(b.name, '') AS bank_name
    FROM sale_invoices s
    LEFT JOIN customers c ON c.id=s.customer_id
    LEFT JOIN banks b ON b.id=s.bank_id
    WHERE s.id=?
  `).get(id);
  if (!invoice) return null;
  const lines = db.prepare(`
    SELECT l.id, l.product_id AS productId, p.name, l.quantity, l.sale_rate AS saleRate, l.line_total AS lineTotal,
      COALESCE(p.quantity, 0) AS stock,
      COALESCE((SELECT SUM(rl.quantity) FROM sale_return_lines rl WHERE rl.sale_line_id=l.id), 0) AS returned_quantity
    FROM sale_lines l
    LEFT JOIN products p ON p.id=l.product_id
    WHERE l.sale_id=?
    ORDER BY l.id
  `).all(id);
  const payments = db.prepare(`SELECT sp.payment_type, sp.amount, sp.payment_date, COALESCE(b.name, '') AS bank_name FROM sale_payments sp LEFT JOIN banks b ON b.id=sp.bank_id WHERE sp.sale_id=? ORDER BY sp.id`).all(id);
  return { invoice, lines, payments };
}

app.get('/api/sales/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid sale invoice.' });
  const detail = getSaleInvoiceDetails(id);
  if (!detail) return res.status(404).json({ message: 'Sale invoice not found.' });
  res.json(detail);
});

app.post('/api/sales', requireAuth, (req, res) => {
  try {
    const sale = prepareSale(req.body);
    const holdValue = req.body.holdId;
    const holdId = holdValue === null || holdValue === undefined || holdValue === '' ? null : Number(holdValue);
    const quotationValue = req.body.quotationId;
    const quotationId = quotationValue === null || quotationValue === undefined || quotationValue === '' ? null : Number(quotationValue);
    if (holdId !== null && (!Number.isInteger(holdId) || holdId <= 0)) throw new Error('Invalid held invoice.');
    if (quotationId !== null && (!Number.isInteger(quotationId) || quotationId <= 0)) throw new Error('Invalid quotation.');
    if (holdId !== null && quotationId !== null) throw new Error('A sale cannot use both a held invoice and a quotation.');

    db.exec('BEGIN IMMEDIATE');
    validateSalePaymentMode(sale);
    if (holdId !== null && !db.prepare('SELECT id FROM sale_holds WHERE id=?').get(holdId)) {
      throw new Error('Held invoice was not found.');
    }
    if (quotationId !== null && !db.prepare('SELECT id FROM sale_quotations WHERE id=?').get(quotationId)) {
      throw new Error('Quotation was not found.');
    }
    const getProduct = db.prepare('SELECT id, quantity FROM products WHERE id=?');
    const updateStock = db.prepare('UPDATE products SET quantity=? WHERE id=?');
    for (const line of sale.lines) {
      const product = getProduct.get(line.productId);
      if (!product || product.quantity < line.quantity) throw new Error('Insufficient stock for a selected product.');
    }

    const invoiceNo = nextPlainDocumentNumber('sale_invoice', 'sale_invoices', 'invoice_no');
    const saved = db.prepare(`
      INSERT INTO sale_invoices (invoice_no, customer_id, created_by_user_id, invoice_date, gross_amount, discount_amount, total_amount, cash_received, bank_received, bank_id, balance_amount)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)
    `).run(invoiceNo, sale.customerId, req.user.id, sale.invoiceDate, sale.grossAmount, sale.discountAmount, sale.totalAmount, sale.cashReceived, sale.bankReceived, sale.bankId, sale.balanceAmount);
    const saleId = Number(saved.lastInsertRowid);
    const insertLine = db.prepare('INSERT INTO sale_lines (sale_id,product_id,quantity,sale_rate,line_total) VALUES (?,?,?,?,?)');
    for (const line of sale.lines) {
      const product = getProduct.get(line.productId);
      const lineTotal = line.quantity * line.saleRate;
      insertLine.run(saleId, line.productId, line.quantity, line.saleRate, lineTotal);
      updateStock.run(product.quantity - line.quantity, product.id);
    }
    const insertPayment = db.prepare('INSERT INTO sale_payments (sale_id, payment_type, bank_id, amount, payment_date) VALUES (?,?,?,?,?)');
    if (sale.cashReceived > 0) insertPayment.run(saleId, 'Cash', null, sale.cashReceived, sale.invoiceDate);
    if (sale.bankReceived > 0) insertPayment.run(saleId, 'Bank', sale.bankId, sale.bankReceived, sale.invoiceDate);
    if (holdId !== null) {
      db.prepare('DELETE FROM sale_hold_lines WHERE hold_id=?').run(holdId);
      db.prepare('DELETE FROM sale_holds WHERE id=?').run(holdId);
    }
    if (quotationId !== null) {
      db.prepare('DELETE FROM sale_quotation_lines WHERE quotation_id=?').run(quotationId);
      db.prepare('DELETE FROM sale_quotations WHERE id=?').run(quotationId);
    }
    db.exec('COMMIT');
    res.status(201).json({ message: `Sale saved and stock updated. Balance: PKR ${sale.balanceAmount.toFixed(2)}.`, invoiceNo });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Sale could not be saved.' });
  }
});

app.put('/api/sales/:id', requireAuth, (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).json({ message: 'Only an Admin can edit a saved sale invoice.' });
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new Error('Invalid sale invoice.');
    const sale = prepareSale(req.body);

    db.exec('BEGIN IMMEDIATE');
    const current = db.prepare('SELECT id, invoice_no FROM sale_invoices WHERE id=?').get(id);
    if (!current) throw new Error('Sale invoice not found.');
    if (db.prepare('SELECT 1 FROM sale_returns WHERE sale_id=? LIMIT 1').get(id)) {
      throw new Error('A sale with a return cannot be edited. Create a correction sale instead.');
    }
    if (db.prepare('SELECT 1 FROM customer_collection_allocations WHERE sale_id=? LIMIT 1').get(id)) {
      throw new Error('A sale with a customer collection cannot be edited. Keep the payment record intact.');
    }
    validateSalePaymentMode(sale);

    const existingLines = db.prepare('SELECT product_id, quantity FROM sale_lines WHERE sale_id=?').all(id);
    const getProduct = db.prepare('SELECT id, quantity FROM products WHERE id=?');
    const updateStock = db.prepare('UPDATE products SET quantity=? WHERE id=?');
    for (const line of existingLines) {
      const product = getProduct.get(line.product_id);
      if (!product) throw new Error('A product from this sale no longer exists.');
      updateStock.run(Number(product.quantity) + Number(line.quantity), product.id);
    }
    for (const line of sale.lines) {
      const product = getProduct.get(line.productId);
      if (!product || Number(product.quantity) < line.quantity) throw new Error('Insufficient stock for a selected product.');
    }

    db.prepare(`
      UPDATE sale_invoices
      SET customer_id=?, invoice_date=?, gross_amount=?, discount_amount=?, total_amount=?, cash_received=?, bank_received=?, bank_id=?, balance_amount=?
      WHERE id=?
    `).run(
      sale.customerId, sale.invoiceDate, sale.grossAmount, sale.discountAmount, sale.totalAmount,
      sale.cashReceived, sale.bankReceived, sale.bankId, sale.balanceAmount, id
    );
    db.prepare('DELETE FROM sale_lines WHERE sale_id=?').run(id);
    const insertLine = db.prepare('INSERT INTO sale_lines (sale_id,product_id,quantity,sale_rate,line_total) VALUES (?,?,?,?,?)');
    for (const line of sale.lines) {
      const product = getProduct.get(line.productId);
      insertLine.run(id, line.productId, line.quantity, line.saleRate, line.quantity * line.saleRate);
      updateStock.run(Number(product.quantity) - line.quantity, product.id);
    }
    db.prepare('DELETE FROM sale_payments WHERE sale_id=?').run(id);
    const insertPayment = db.prepare('INSERT INTO sale_payments (sale_id, payment_type, bank_id, amount, payment_date) VALUES (?,?,?,?,?)');
    if (sale.cashReceived > 0) insertPayment.run(id, 'Cash', null, sale.cashReceived, sale.invoiceDate);
    if (sale.bankReceived > 0) insertPayment.run(id, 'Bank', sale.bankId, sale.bankReceived, sale.invoiceDate);
    db.exec('COMMIT');
    res.json({ message: `Sale updated and stock reconciled. Balance: PKR ${sale.balanceAmount.toFixed(2)}.`, invoiceNo: current.invoice_no });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Sale invoice could not be updated.' });
  }
});

app.delete('/api/sales/:id', requireAuth, (req, res) => {
  if (!isAdmin(req.user)) return res.status(403).json({ message: 'Only an Admin can delete a saved sale invoice.' });
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new Error('Invalid sale invoice.');
    db.exec('BEGIN IMMEDIATE');
    const current = db.prepare('SELECT id, invoice_no FROM sale_invoices WHERE id=?').get(id);
    if (!current) throw new Error('Sale invoice not found.');
    if (db.prepare('SELECT 1 FROM sale_returns WHERE sale_id=? LIMIT 1').get(id)) {
      throw new Error('A sale with a return cannot be deleted. Keep it for the return history.');
    }
    if (db.prepare('SELECT 1 FROM customer_collection_allocations WHERE sale_id=? LIMIT 1').get(id)) {
      throw new Error('A sale with a customer collection cannot be deleted. Keep the collection record intact.');
    }

    const bankPayments = db.prepare(`
      SELECT bank_id, amount
      FROM sale_payments
      WHERE sale_id=? AND payment_type='Bank' AND bank_id IS NOT NULL
    `).all(id);
    for (const payment of bankPayments) {
      const bank = getBankBalance(payment.bank_id);
      if (!bank || Number(bank.balance) - Number(payment.amount) < -0.000001) {
        throw new Error('This bank receipt has already been used in a transfer, so the invoice cannot be deleted.');
      }
    }

    const lines = db.prepare('SELECT product_id, quantity FROM sale_lines WHERE sale_id=?').all(id);
    const getProduct = db.prepare('SELECT id, quantity FROM products WHERE id=?');
    const restoreStock = db.prepare('UPDATE products SET quantity=? WHERE id=?');
    for (const line of lines) {
      const product = getProduct.get(line.product_id);
      if (!product) throw new Error('A product from this sale no longer exists, so stock cannot be restored safely.');
      restoreStock.run(Number(product.quantity) + Number(line.quantity), product.id);
    }
    db.prepare('DELETE FROM sale_payments WHERE sale_id=?').run(id);
    db.prepare('DELETE FROM sale_lines WHERE sale_id=?').run(id);
    db.prepare('DELETE FROM sale_invoices WHERE id=?').run(id);
    db.exec('COMMIT');
    res.json({ message: `Invoice ${current.invoice_no} deleted and stock restored.` });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Sale invoice could not be deleted.' });
  }
});

function escapeMarkup(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

function invoiceMoney(value) {
  return Number(value || 0).toFixed(2);
}

function getInvoicePreview(detail) {
  const { invoice, lines, payments } = detail;
  const lineRows = lines.map((line, index) => `
    <tr><td>${index + 1}</td><td>${escapeMarkup(line.name || 'Deleted product')}</td><td>${line.quantity}</td><td>${invoiceMoney(line.saleRate)}</td><td>${invoiceMoney(line.lineTotal)}</td></tr>
  `).join('');
  const paymentRows = payments.length
    ? payments.map((payment) => `<tr><td>${escapeMarkup(payment.payment_type)}</td><td>${escapeMarkup(payment.bank_name || '—')}</td><td>${invoiceMoney(payment.amount)}</td><td>${escapeMarkup(payment.payment_date)}</td></tr>`).join('')
    : '<tr><td colspan="4">No payment received on this invoice.</td></tr>';
  const grossAmount = Number(invoice.gross_amount || invoice.total_amount);
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeMarkup(invoice.invoice_no)} — Invoice Preview</title>
<style>
  *{box-sizing:border-box} body{margin:0;background:#edf3f5;color:#17313d;font:14px Arial,sans-serif}.sheet{max-width:850px;margin:28px auto;padding:30px;background:#fff;box-shadow:0 4px 24px #7b919633}.head{display:flex;justify-content:space-between;gap:18px;border-bottom:3px solid #079abd;padding-bottom:16px}.brand{font-size:22px;font-weight:800;letter-spacing:.4px}.sub{margin-top:4px;color:#61757e;font-size:12px}.invoice-no{text-align:right;font-size:18px;font-weight:800}.meta{display:flex;justify-content:space-between;gap:16px;margin:18px 0}.meta small,.summary span{display:block;color:#5d7380;font-size:11px;text-transform:uppercase}.meta b{display:block;margin-top:4px}.actions{display:flex;gap:8px;margin:16px 0}.actions a,.actions button{display:inline-block;border:0;border-radius:3px;padding:9px 12px;background:#078bb8;color:#fff;font:inherit;font-weight:700;text-decoration:none;cursor:pointer}.actions .excel{background:#157347}table{width:100%;border-collapse:collapse;margin-top:12px}th{background:#087f9f;color:#fff;text-align:left;font-size:12px}th,td{border:1px solid #d7e2e6;padding:9px}td:nth-child(1),td:nth-child(3),td:nth-child(4),td:nth-child(5){text-align:right}.summary{margin-left:auto;width:min(330px,100%);border:1px solid #c8dce2}.summary div{display:flex;justify-content:space-between;padding:8px 10px;border-bottom:1px solid #e2ecef}.summary div:last-child{border:0;background:#e8fbff;font-weight:800}.payment-title{margin:24px 0 0;font-size:15px}@media print{body{background:#fff}.sheet{box-shadow:none;margin:0;max-width:none}.actions{display:none}}@media(max-width:560px){.head,.meta{display:block}.invoice-no{text-align:left;margin-top:12px}.sheet{margin:0;padding:18px}}
</style></head><body><main class="sheet">
  <header class="head"><div><div class="brand">STOCKNEXA</div><div class="sub">Sale Invoice</div></div><div class="invoice-no">${escapeMarkup(invoice.invoice_no)}<div class="sub">${escapeMarkup(invoice.invoice_date)}</div></div></header>
  <section class="meta"><div><small>Customer</small><b>${escapeMarkup(invoice.customer_name)}</b></div><div><small>Bank Account</small><b>${escapeMarkup(invoice.bank_name || '—')}</b></div></section>
  <div class="actions"><a href="/api/sales/${invoice.id}/excel" class="excel">Open in Excel</a><button type="button" onclick="window.print()">Print Preview</button></div>
  <table><thead><tr><th>#</th><th>Product</th><th>Qty.</th><th>Rate (PKR)</th><th>Total (PKR)</th></tr></thead><tbody>${lineRows}</tbody></table>
  <section class="summary"><div><span>Sub Total</span><b>PKR ${invoiceMoney(grossAmount)}</b></div><div><span>Discount</span><b>PKR ${invoiceMoney(invoice.discount_amount)}</b></div><div><span>Cash Received</span><b>PKR ${invoiceMoney(invoice.cash_received)}</b></div><div><span>Bank Received</span><b>PKR ${invoiceMoney(invoice.bank_received)}</b></div><div><span>Net Total</span><b>PKR ${invoiceMoney(invoice.total_amount)}</b></div><div><span>Balance</span><b>PKR ${invoiceMoney(invoice.balance_amount)}</b></div></section>
  <h2 class="payment-title">Payment Received</h2><table><thead><tr><th>Type</th><th>Bank</th><th>Amount (PKR)</th><th>Date</th></tr></thead><tbody>${paymentRows}</tbody></table>
</main></body></html>`;
}

function spreadsheetCell(value, type = 'String', styleId = '', mergeAcross = 0) {
  const style = styleId ? ` ss:StyleID="${styleId}"` : '';
  const merge = mergeAcross ? ` ss:MergeAcross="${mergeAcross}"` : '';
  const safeValue = type === 'Number' ? Number(value || 0).toFixed(2) : escapeMarkup(value);
  return `<Cell${style}${merge}><Data ss:Type="${type}">${safeValue}</Data></Cell>`;
}

function getInvoiceExcel(detail) {
  const { invoice, lines, payments } = detail;
  const row = (cells) => `<Row>${cells.join('')}</Row>`;
  const blank = () => spreadsheetCell('');
  const grossAmount = Number(invoice.gross_amount || invoice.total_amount);
  const linesRows = lines.map((line, index) => row([
    spreadsheetCell(index + 1, 'Number'), spreadsheetCell(line.name || 'Deleted product'),
    spreadsheetCell(line.quantity, 'Number'), spreadsheetCell(line.saleRate, 'Number', 'Money'),
    spreadsheetCell(line.lineTotal, 'Number', 'Money')
  ])).join('');
  const paymentRows = payments.length
    ? payments.map((payment) => row([
      spreadsheetCell(payment.payment_type), spreadsheetCell(payment.bank_name || '—'),
      spreadsheetCell(payment.amount, 'Number', 'Money'), spreadsheetCell(payment.payment_date), blank()
    ])).join('')
    : row([spreadsheetCell('No payment received on this invoice.', 'String', 'Note', 4)]);
  const totalRow = (label, amount) => row([blank(), blank(), blank(), spreadsheetCell(label, 'String', 'Total'), spreadsheetCell(amount, 'Number', 'TotalMoney')]);
  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet" xmlns:html="http://www.w3.org/TR/REC-html40">
  <Styles>
    <Style ss:ID="Default" ss:Name="Normal"><Alignment ss:Vertical="Center"/><Font ss:FontName="Arial" ss:Size="10"/></Style>
    <Style ss:ID="Title"><Font ss:Bold="1" ss:Size="15" ss:Color="#063B4D"/><Alignment ss:Horizontal="Center"/></Style>
    <Style ss:ID="Meta"><Font ss:Bold="1" ss:Color="#4A6470"/></Style>
    <Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#078BB8" ss:Pattern="Solid"/><Alignment ss:Horizontal="Center"/></Style>
    <Style ss:ID="Money"><NumberFormat ss:Format="#,##0.00"/><Alignment ss:Horizontal="Right"/></Style>
    <Style ss:ID="Total"><Font ss:Bold="1"/><Interior ss:Color="#E7FBFF" ss:Pattern="Solid"/></Style>
    <Style ss:ID="TotalMoney"><Font ss:Bold="1"/><Interior ss:Color="#E7FBFF" ss:Pattern="Solid"/><NumberFormat ss:Format="#,##0.00"/><Alignment ss:Horizontal="Right"/></Style>
    <Style ss:ID="Note"><Font ss:Italic="1" ss:Color="#62747D"/></Style>
  </Styles>
  <Worksheet ss:Name="Invoice"><Table>
    <Column ss:Width="42"/><Column ss:Width="250"/><Column ss:Width="55"/><Column ss:Width="90"/><Column ss:Width="105"/>
    ${row([spreadsheetCell('STOCKNEXA — SALE INVOICE', 'String', 'Title', 4)])}
    ${row([spreadsheetCell('Invoice No.', 'String', 'Meta'), spreadsheetCell(invoice.invoice_no), blank(), spreadsheetCell('Sale Date', 'String', 'Meta'), spreadsheetCell(invoice.invoice_date)])}
    ${row([spreadsheetCell('Customer', 'String', 'Meta'), spreadsheetCell(invoice.customer_name), blank(), spreadsheetCell('Bank', 'String', 'Meta'), spreadsheetCell(invoice.bank_name || '—')])}
    ${row([blank(), blank(), blank(), blank(), blank()])}
    ${row(['#', 'Product', 'Qty.', 'Rate (PKR)', 'Total (PKR)'].map((label) => spreadsheetCell(label, 'String', 'Header')))}
    ${linesRows}
    ${totalRow('Sub Total', grossAmount)}
    ${totalRow('Discount', invoice.discount_amount)}
    ${totalRow('Cash Received', invoice.cash_received)}
    ${totalRow('Bank Received', invoice.bank_received)}
    ${totalRow('Net Total', invoice.total_amount)}
    ${totalRow('Balance', invoice.balance_amount)}
    ${row([blank(), blank(), blank(), blank(), blank()])}
    ${row([spreadsheetCell('PAYMENT RECEIVED', 'String', 'Header', 4)])}
    ${row(['Payment Type', 'Bank', 'Amount (PKR)', 'Payment Date', ''].map((label) => spreadsheetCell(label, 'String', 'Header')))}
    ${paymentRows}
  </Table></Worksheet>
</Workbook>`;
}

app.get('/api/sales/:id/preview', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).send('Invalid sale invoice.');
  const detail = getSaleInvoiceDetails(id);
  if (!detail) return res.status(404).send('Sale invoice not found.');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';");
  res.type('html').send(getInvoicePreview(detail));
});

app.get('/api/sales/:id/excel', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).send('Invalid sale invoice.');
  const detail = getSaleInvoiceDetails(id);
  if (!detail) return res.status(404).send('Sale invoice not found.');
  const filename = `${String(detail.invoice.invoice_no).replace(/[^A-Za-z0-9._-]+/g, '-')}.xml`;
  res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(getInvoiceExcel(detail));
});

function getPriceListRows() {
  return db.prepare(`
    SELECT p.id, p.name, p.quantity, p.purchase_price, p.sale_price,
      COALESCE(c.name, '—') AS category_name, COALESCE(m.name, '—') AS maker_name
    FROM products p
    LEFT JOIN product_categories c ON c.id=p.category_id
    LEFT JOIN makers m ON m.id=p.maker_id
    WHERE p.quantity > 0
    ORDER BY category_name COLLATE NOCASE, p.name COLLATE NOCASE
  `).all();
}

function getPriceListExcel(items) {
  const row = (cells) => `<Row>${cells.join('')}</Row>`;
  const rows = items.map((item, index) => row([
    spreadsheetCell(index + 1, 'Number'), spreadsheetCell(item.name), spreadsheetCell(item.category_name),
    spreadsheetCell(item.maker_name), spreadsheetCell(item.purchase_price, 'Number', 'Money'),
    spreadsheetCell(item.sale_price, 'Number', 'Money'), spreadsheetCell(item.quantity, 'Number')
  ])).join('');
  return `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
  <Styles><Style ss:ID="Header"><Font ss:Bold="1" ss:Color="#FFFFFF"/><Interior ss:Color="#078BB8" ss:Pattern="Solid"/></Style><Style ss:ID="Money"><NumberFormat ss:Format="#,##0.00"/></Style></Styles>
  <Worksheet ss:Name="Price List"><Table>
    <Column ss:Width="36"/><Column ss:Width="230"/><Column ss:Width="120"/><Column ss:Width="120"/><Column ss:Width="90"/><Column ss:Width="90"/><Column ss:Width="62"/>
    ${row(['#', 'Product', 'Category', 'Maker', 'Purchase Rate', 'Sale Rate', 'Quantity'].map((label) => spreadsheetCell(label, 'String', 'Header')))}
    ${rows}
  </Table></Worksheet>
</Workbook>`;
}

app.get('/api/reports/price-list/preview', requireAuth, (req, res) => {
  let lastCategory = null; let sequence = 0;
  const rows = getPriceListRows().map((item) => { let html = ''; if (item.category_name !== lastCategory) { html += `<tr class="category"><td colspan="5">${escapeMarkup(item.category_name || 'Uncategorized')}</td></tr>`; lastCategory = item.category_name; } sequence += 1; html += `<tr><td>${sequence}</td><td>${escapeMarkup(item.name)}</td><td>${invoiceMoney(item.purchase_price)}</td><td>${invoiceMoney(item.sale_price)}</td><td>${item.quantity}</td></tr>`; return html; }).join('');
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline';");
  res.type('html').send(`<!doctype html><html><head><meta charset="utf-8"><title>Price List</title><style>body{font:13px Arial;color:#17313d;margin:28px}h1{margin:0 0 5px}p{color:#5c737c}.actions{margin:18px 0}.actions button{background:#078bb8;color:#fff;border:0;padding:8px 12px;font-weight:700;cursor:pointer}table{border-collapse:collapse;width:100%}th,td{border:1px solid #cbdde3;padding:8px;text-align:left}th{background:#087f9f;color:#fff}.category td{background:#dcecf1;font-weight:700;text-align:left}td:nth-child(1),td:nth-child(3),td:nth-child(4),td:nth-child(5){text-align:right}@media print{.actions{display:none}body{margin:0}}</style></head><body><h1>STOCKNEXA — Price List</h1><p>Generated ${escapeMarkup(currentSystemDate())}</p><div class="actions"><button onclick="window.print()">Print Price List</button></div><table><thead><tr><th>#</th><th>Product</th><th>Purchase Rate</th><th>Sale Rate</th><th>Qty.</th></tr></thead><tbody>${rows || '<tr><td colspan="5">No products found.</td></tr>'}</tbody></table></body></html>`);
});

app.get('/api/reports/price-list/excel', requireAuth, (req, res) => {
  res.setHeader('Content-Type', 'application/vnd.ms-excel; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="StockNexa-Price-List.xml"');
  res.send(getPriceListExcel(getPriceListRows()));
});

app.get('/api/sale-returns', requireAuth, (req, res) => {
  res.json({ items: db.prepare(`SELECT r.id, r.return_no, r.return_date, r.total_amount, s.invoice_no FROM sale_returns r JOIN sale_invoices s ON s.id=r.sale_id ORDER BY r.id DESC LIMIT 20`).all() });
});

app.get('/api/sale-returns/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Invalid sale return.' });
  const item = db.prepare(`SELECT r.id, r.return_no, r.return_date, r.total_amount, s.invoice_no FROM sale_returns r JOIN sale_invoices s ON s.id=r.sale_id WHERE r.id=?`).get(id);
  if (!item) return res.status(404).json({ message: 'Sale return was not found.' });
  const lines = db.prepare(`SELECT p.name AS product_name, rl.quantity, rl.sale_rate, rl.line_total FROM sale_return_lines rl LEFT JOIN products p ON p.id=rl.product_id WHERE rl.sale_return_id=? ORDER BY rl.id`).all(id);
  res.json({ ...item, lines });
});

app.post('/api/sales/:id/return', requireAuth, (req, res) => {
  try {
    const saleId = Number(req.params.id);
    const returnDate = String(req.body.returnDate || '').slice(0, 10);
    const rawLines = Array.isArray(req.body.lines) ? req.body.lines : [];
    if (!Number.isInteger(saleId) || saleId <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(returnDate) || !rawLines.length) throw new Error('Select a sale invoice, valid return date and returned products.');
    const grouped = new Map();
    for (const row of rawLines) {
      const saleLineId = Number(row.saleLineId);
      const quantity = Number(row.quantity);
      if (!Number.isInteger(saleLineId) || !Number.isInteger(quantity) || quantity <= 0) throw new Error('Enter valid return quantities.');
      grouped.set(saleLineId, (grouped.get(saleLineId) || 0) + quantity);
    }

    db.exec('BEGIN IMMEDIATE');
    if (!db.prepare('SELECT id FROM sale_invoices WHERE id=?').get(saleId)) throw new Error('Sale invoice was not found.');
    const getLine = db.prepare(`
      SELECT l.id, l.product_id, l.quantity, l.sale_rate,
        COALESCE((SELECT SUM(quantity) FROM sale_return_lines WHERE sale_line_id=l.id), 0) AS returned_quantity
      FROM sale_lines l WHERE l.id=? AND l.sale_id=?
    `);
    const getProduct = db.prepare('SELECT id, quantity FROM products WHERE id=?');
    const approved = [];
    let totalAmount = 0;
    for (const [saleLineId, quantity] of grouped) {
      const original = getLine.get(saleLineId, saleId);
      if (!original || quantity > original.quantity - original.returned_quantity) throw new Error('Return quantity is greater than the available quantity for a sale line.');
      const product = getProduct.get(original.product_id);
      if (!product) throw new Error('A returned product no longer exists.');
      const lineTotal = quantity * original.sale_rate;
      approved.push({ saleLineId, productId: original.product_id, quantity, saleRate: original.sale_rate, lineTotal, currentStock: product.quantity });
      totalAmount += lineTotal;
    }
    const nextId = db.prepare('SELECT COALESCE(MAX(id),0)+1 AS next_id FROM sale_returns').get().next_id;
    const returnNo = `SRT-${String(nextId).padStart(6, '0')}`;
    const saved = db.prepare('INSERT INTO sale_returns (return_no, sale_id, return_date, total_amount) VALUES (?,?,?,?)').run(returnNo, saleId, returnDate, totalAmount);
    const returnId = Number(saved.lastInsertRowid);
    const insertLine = db.prepare('INSERT INTO sale_return_lines (sale_return_id, sale_line_id, product_id, quantity, sale_rate, line_total) VALUES (?,?,?,?,?,?)');
    const updateStock = db.prepare('UPDATE products SET quantity=? WHERE id=?');
    for (const line of approved) {
      insertLine.run(returnId, line.saleLineId, line.productId, line.quantity, line.saleRate, line.lineTotal);
      updateStock.run(line.currentStock + line.quantity, line.productId);
    }
    db.exec('COMMIT');
    res.status(201).json({ message: 'Sale return saved and stock restored.', returnNo });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Sale return could not be saved.' });
  }
});

function validIsoDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(value || ''));
}

function dateFilter(column, from, to, initial = []) {
  const conditions = [...initial];
  const params = [];
  const fromDate = String(from || '').slice(0, 10);
  const toDate = String(to || '').slice(0, 10);
  if (validIsoDate(fromDate)) { conditions.push(`${column} >= ?`); params.push(fromDate); }
  if (validIsoDate(toDate)) { conditions.push(`${column} <= ?`); params.push(toDate); }
  return { where: conditions.length ? `WHERE ${conditions.join(' AND ')}` : '', params };
}

function moduleSettings() {
  const rows = db.prepare('SELECT setting_key, setting_value FROM app_settings').all();
  return Object.fromEntries(rows.map((row) => [row.setting_key, row.setting_value]));
}

app.get('/api/settings', requireAuth, (req, res) => res.json({ settings: moduleSettings() }));

app.put('/api/settings', requireAuth, (req, res) => {
  const values = req.body || {};
  const lowStockLevel = Number(values.lowStockLevel);
  const defaultProfitPercent = Number(values.defaultProfitPercent);
  const saleRoundingStep = Number(values.saleRoundingStep);
  const cashOpeningBalance = Number(values.cashOpeningBalance);
  if (!Number.isInteger(lowStockLevel) || lowStockLevel < 0 || !Number.isFinite(defaultProfitPercent) || defaultProfitPercent < 0 || !Number.isFinite(saleRoundingStep) || saleRoundingStep <= 0 || !Number.isFinite(cashOpeningBalance)) {
    return res.status(400).json({ message: 'Enter valid stock, profit, rounding and cash-opening values.' });
  }
  const update = db.prepare("INSERT INTO app_settings (setting_key, setting_value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(setting_key) DO UPDATE SET setting_value=excluded.setting_value, updated_at=CURRENT_TIMESTAMP");
  update.run('low_stock_level', String(lowStockLevel));
  update.run('default_profit_percent', String(defaultProfitPercent));
  update.run('sale_rounding_step', String(saleRoundingStep));
  update.run('cash_opening_balance', String(cashOpeningBalance));
  res.json({ message: 'Settings saved.', settings: moduleSettings() });
});

app.get('/api/expense-categories', requireAuth, (req, res) => {
  res.json({ items: db.prepare('SELECT id, name, description, created_at FROM expense_categories ORDER BY name COLLATE NOCASE').all() });
});

app.post('/api/expense-categories', requireAuth, (req, res) => {
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  if (!name) return res.status(400).json({ message: 'Expense category name is required.' });
  try {
    const saved = db.prepare('INSERT INTO expense_categories (name, description) VALUES (?,?)').run(name, description);
    res.status(201).json({ message: 'Expense category added.', item: db.prepare('SELECT id, name, description, created_at FROM expense_categories WHERE id=?').get(saved.lastInsertRowid) });
  } catch {
    res.status(409).json({ message: 'This expense category already exists.' });
  }
});

app.put('/api/expense-categories/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const name = String(req.body.name || '').trim();
  const description = String(req.body.description || '').trim();
  if (!Number.isInteger(id) || !name) return res.status(400).json({ message: 'Enter a valid expense category.' });
  try {
    const result = db.prepare('UPDATE expense_categories SET name=?, description=? WHERE id=?').run(name, description, id);
    if (!result.changes) return res.status(404).json({ message: 'Expense category not found.' });
    res.json({ message: 'Expense category updated.' });
  } catch {
    res.status(409).json({ message: 'This expense category already exists.' });
  }
});

app.delete('/api/expense-categories/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid expense category.' });
  if (db.prepare('SELECT 1 FROM expenses WHERE category_id=? LIMIT 1').get(id)) return res.status(400).json({ message: 'This category is already used in expenses and cannot be deleted.' });
  const result = db.prepare('DELETE FROM expense_categories WHERE id=?').run(id);
  if (!result.changes) return res.status(404).json({ message: 'Expense category not found.' });
  res.status(204).end();
});

app.get('/api/expenses', requireAuth, (req, res) => {
  const filter = dateFilter('e.expense_date', req.query.from, req.query.to);
  res.json({ items: db.prepare(`
    SELECT e.*, ec.name AS category_name, COALESCE(b.name, '') AS bank_name, COALESCE(u.full_name, 'Admin') AS user_name
    FROM expenses e
    JOIN expense_categories ec ON ec.id=e.category_id
    LEFT JOIN banks b ON b.id=e.bank_id
    LEFT JOIN users u ON u.id=e.created_by_user_id
    ${filter.where}
    ORDER BY e.expense_date DESC, e.id DESC
  `).all(...filter.params) });
});

app.post('/api/expenses', requireAuth, (req, res) => {
  try {
    const categoryId = Number(req.body.categoryId);
    const expenseDate = String(req.body.expenseDate || '').slice(0, 10);
    const amount = Number(req.body.amount);
    const paymentType = String(req.body.paymentType || 'Cash') === 'Bank' ? 'Bank' : 'Cash';
    const bankValue = req.body.bankId;
    const bankId = paymentType === 'Bank' ? Number(bankValue) : null;
    const note = String(req.body.note || '').trim();
    if (!Number.isInteger(categoryId) || !validIsoDate(expenseDate) || !Number.isFinite(amount) || amount <= 0) throw new Error('Select category, date and a valid expense amount.');
    if (!db.prepare('SELECT id FROM expense_categories WHERE id=?').get(categoryId)) throw new Error('Selected expense category was not found.');
    if (paymentType === 'Bank') {
      if (!Number.isInteger(bankId) || !getBankBalance(bankId)) throw new Error('Select a valid bank account.');
      if (Number(getBankBalance(bankId).balance) + 0.000001 < amount) throw new Error('Selected bank does not have enough balance for this expense.');
    }
    db.exec('BEGIN IMMEDIATE');
    const expenseNo = nextPlainDocumentNumber('expense', 'expenses', 'expense_no');
    const saved = db.prepare('INSERT INTO expenses (expense_no, category_id, expense_date, amount, payment_type, bank_id, note, created_by_user_id) VALUES (?,?,?,?,?,?,?,?)').run(expenseNo, categoryId, expenseDate, amount, paymentType, bankId, note, req.user.id);
    db.exec('COMMIT');
    res.status(201).json({ message: 'Expense saved.', expenseNo, item: db.prepare('SELECT * FROM expenses WHERE id=?').get(saved.lastInsertRowid) });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Expense could not be saved.' });
  }
});

app.put('/api/expenses/:id', requireAuth, (req, res) => {
  try {
    const id = Number(req.params.id);
    const categoryId = Number(req.body.categoryId);
    const expenseDate = String(req.body.expenseDate || '').slice(0, 10);
    const amount = Number(req.body.amount);
    const paymentType = String(req.body.paymentType || 'Cash') === 'Bank' ? 'Bank' : 'Cash';
    const bankId = paymentType === 'Bank' ? Number(req.body.bankId) : null;
    const note = String(req.body.note || '').trim();
    if (!Number.isInteger(id) || !Number.isInteger(categoryId) || !validIsoDate(expenseDate) || !Number.isFinite(amount) || amount <= 0) {
      throw new Error('Select category, date and a valid expense amount.');
    }
    const current = db.prepare('SELECT * FROM expenses WHERE id=?').get(id);
    if (!current) throw new Error('Expense not found.');
    if (!db.prepare('SELECT id FROM expense_categories WHERE id=?').get(categoryId)) throw new Error('Selected expense category was not found.');
    if (paymentType === 'Bank') {
      if (!Number.isInteger(bankId)) throw new Error('Select a valid bank account.');
      const bank = getBankBalance(bankId);
      if (!bank) throw new Error('Select a valid bank account.');
      const releasedAmount = String(current.payment_type) === 'Bank' && Number(current.bank_id) === bankId ? Number(current.amount) : 0;
      if (Number(bank.balance) + releasedAmount + 0.000001 < amount) throw new Error('Selected bank does not have enough balance for this expense.');
    }
    db.prepare('UPDATE expenses SET category_id=?,expense_date=?,amount=?,payment_type=?,bank_id=?,note=? WHERE id=?')
      .run(categoryId, expenseDate, amount, paymentType, bankId, note, id);
    res.json({ message: 'Expense updated.' });
  } catch (error) {
    res.status(400).json({ message: error.message || 'Expense could not be updated.' });
  }
});

app.delete('/api/expenses/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid expense.' });
  const result = db.prepare('DELETE FROM expenses WHERE id=?').run(id);
  if (!result.changes) return res.status(404).json({ message: 'Expense not found.' });
  res.status(204).end();
});

function prepareAccountOutflow(body, dateField, label) {
  const entryDate = String(body[dateField] || '').slice(0, 10);
  const amount = Number(body.amount);
  const paymentType = String(body.paymentType || 'Cash') === 'Bank' ? 'Bank' : 'Cash';
  const bankId = paymentType === 'Bank' ? Number(body.bankId) : null;
  const note = String(body.note || '').trim();
  if (!validIsoDate(entryDate) || !Number.isFinite(amount) || amount <= 0) {
    throw new Error(`Enter ${label.toLowerCase()} date and a valid amount.`);
  }
  return { entryDate, amount, paymentType, bankId, note };
}

function validateAccountOutflowBank(payment, label) {
  if (payment.paymentType !== 'Bank') return;
  if (!Number.isInteger(payment.bankId)) throw new Error(`Select the bank used for this ${label.toLowerCase()}.`);
  const bank = getBankBalance(payment.bankId);
  if (!bank) throw new Error(`Select the bank used for this ${label.toLowerCase()}.`);
  if (Number(bank.balance) + 0.000001 < payment.amount) {
    throw new Error(`${bank.name} does not have enough balance for this ${label.toLowerCase()}.`);
  }
}

app.get('/api/shop-assets', requireAuth, (req, res) => {
  const filter = dateFilter('a.asset_date', req.query.from, req.query.to);
  res.json({ items: db.prepare(`
    SELECT a.*, COALESCE(b.name, '') AS bank_name, COALESCE(u.full_name, 'Admin') AS user_name
    FROM shop_assets a
    LEFT JOIN banks b ON b.id=a.bank_id
    LEFT JOIN users u ON u.id=a.created_by_user_id
    ${filter.where}
    ORDER BY a.asset_date DESC, a.id DESC
  `).all(...filter.params) });
});

app.post('/api/shop-assets', requireAuth, (req, res) => {
  try {
    const assetName = String(req.body.assetName || '').trim();
    const payment = prepareAccountOutflow(req.body, 'assetDate', 'Shop Asset');
    if (!assetName) throw new Error('Enter shop asset name.');
    db.exec('BEGIN IMMEDIATE');
    validateAccountOutflowBank(payment, 'Shop Asset');
    const saved = db.prepare('INSERT INTO shop_assets (asset_name,asset_date,amount,payment_type,bank_id,note,created_by_user_id) VALUES (?,?,?,?,?,?,?)')
      .run(assetName, payment.entryDate, payment.amount, payment.paymentType, payment.bankId, payment.note, req.user.id);
    db.exec('COMMIT');
    res.status(201).json({ message: 'Shop asset saved.', item: db.prepare('SELECT * FROM shop_assets WHERE id=?').get(saved.lastInsertRowid) });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Shop asset could not be saved.' });
  }
});

app.delete('/api/shop-assets/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid shop asset.' });
  const result = db.prepare('DELETE FROM shop_assets WHERE id=?').run(id);
  if (!result.changes) return res.status(404).json({ message: 'Shop asset not found.' });
  res.status(204).end();
});

app.get('/api/owner-drawings', requireAuth, (req, res) => {
  const filter = dateFilter('d.drawing_date', req.query.from, req.query.to);
  res.json({ items: db.prepare(`
    SELECT d.*, COALESCE(b.name, '') AS bank_name, COALESCE(u.full_name, 'Admin') AS user_name
    FROM owner_drawings d
    LEFT JOIN banks b ON b.id=d.bank_id
    LEFT JOIN users u ON u.id=d.created_by_user_id
    ${filter.where}
    ORDER BY d.drawing_date DESC, d.id DESC
  `).all(...filter.params) });
});

app.post('/api/owner-drawings', requireAuth, (req, res) => {
  try {
    const payment = prepareAccountOutflow(req.body, 'drawingDate', 'Owner Drawing');
    db.exec('BEGIN IMMEDIATE');
    validateAccountOutflowBank(payment, 'Owner Drawing');
    const saved = db.prepare('INSERT INTO owner_drawings (drawing_date,amount,payment_type,bank_id,note,created_by_user_id) VALUES (?,?,?,?,?,?)')
      .run(payment.entryDate, payment.amount, payment.paymentType, payment.bankId, payment.note, req.user.id);
    db.exec('COMMIT');
    res.status(201).json({ message: 'Owner drawing saved.', item: db.prepare('SELECT * FROM owner_drawings WHERE id=?').get(saved.lastInsertRowid) });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Owner drawing could not be saved.' });
  }
});

app.delete('/api/owner-drawings/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) return res.status(400).json({ message: 'Invalid owner drawing.' });
  const result = db.prepare('DELETE FROM owner_drawings WHERE id=?').run(id);
  if (!result.changes) return res.status(404).json({ message: 'Owner drawing not found.' });
  res.status(204).end();
});


app.get('/api/capital-contributions', requireAuth, (req,res)=>{
  const items=db.prepare(`SELECT c.*, b.name AS bank_name FROM capital_contributions c LEFT JOIN banks b ON b.id=c.bank_id ORDER BY c.contribution_date DESC,c.id DESC`).all();
  res.json({items, total:items.reduce((sum,x)=>sum+Number(x.amount||0),0)});
});
app.post('/api/capital-contributions', requireAuth, (req,res)=>{try{
  const date=String(req.body.date||'').slice(0,10), amount=Number(req.body.amount), type=String(req.body.paymentType||'Cash'), bankId=req.body.bankId?Number(req.body.bankId):null, note=String(req.body.note||'').slice(0,500);
  if(!validIsoDate(date)||!Number.isFinite(amount)||amount<=0)throw new Error('Enter a valid date and capital amount greater than zero.');
  if(type==='Bank'&&(!bankId||!db.prepare('SELECT id FROM banks WHERE id=? AND is_active=1').get(bankId)))throw new Error('Select an active bank account.');
  const result=db.prepare('INSERT INTO capital_contributions (contribution_date,amount,payment_type,bank_id,note,created_by_user_id) VALUES (?,?,?,?,?,?)').run(date,amount,type,type==='Bank'?bankId:null,note,req.user.id);
  res.status(201).json({message:'Capital contribution saved.',id:Number(result.lastInsertRowid)});
}catch(e){res.status(400).json({message:e.message||'Capital contribution could not be saved.'})}});
app.delete('/api/capital-contributions/:id', requireAuth, (req,res)=>{const r=db.prepare('DELETE FROM capital_contributions WHERE id=?').run(Number(req.params.id));if(!r.changes)return res.status(404).json({message:'Capital entry not found.'});res.status(204).end()});
app.get('/api/customers/:id/sale-history', requireAuth, (req,res)=>{const id=Number(req.params.id);const customer=db.prepare('SELECT id,name,phone FROM customers WHERE id=?').get(id);if(!customer)return res.status(404).json({message:'Customer not found.'});const items=db.prepare('SELECT id,invoice_no,invoice_date,total_amount,cash_received,bank_received,balance_amount FROM sale_invoices WHERE customer_id=? ORDER BY invoice_date DESC,id DESC').all(id);res.json({customer,items})});
app.get('/api/purchase-returns/:id', requireAuth, (req,res)=>{const id=Number(req.params.id);const item=db.prepare(`SELECT r.*,p.invoice_no AS purchase_invoice_no,p.supplier_id,COALESCE(s.name,'') AS supplier_name FROM purchase_returns r JOIN purchase_invoices p ON p.id=r.purchase_id LEFT JOIN suppliers s ON s.id=p.supplier_id WHERE r.id=?`).get(id);if(!item)return res.status(404).json({message:'Purchase return not found.'});item.lines=db.prepare(`SELECT l.id,l.purchase_line_id,l.product_id,l.quantity,l.purchase_rate,l.line_total,pl.quantity AS purchased_quantity,COALESCE((SELECT SUM(x.quantity) FROM purchase_return_lines x WHERE x.purchase_line_id=l.purchase_line_id AND x.purchase_return_id<>?),0) AS other_returned,p.name AS product_name FROM purchase_return_lines l JOIN purchase_lines pl ON pl.id=l.purchase_line_id LEFT JOIN products p ON p.id=l.product_id WHERE l.purchase_return_id=?`).all(id,id);res.json({item})});
app.get('/api/replacements', requireAuth, (req,res)=>{const items=db.prepare(`SELECT r.*,s.invoice_no,c.name AS customer_name,oldp.name AS returned_product_name,newp.name AS replacement_product_name FROM replacements r JOIN sale_invoices s ON s.id=r.sale_id LEFT JOIN customers c ON c.id=r.customer_id JOIN products oldp ON oldp.id=r.returned_product_id JOIN products newp ON newp.id=r.replacement_product_id ORDER BY r.replacement_date DESC,r.id DESC`).all();res.json({items})});
app.post('/api/replacements', requireAuth, (req,res)=>{try{const date=String(req.body.date||'').slice(0,10),saleId=Number(req.body.saleId),oldId=Number(req.body.returnedProductId),newId=Number(req.body.replacementProductId),qty=Number(req.body.quantity),note=String(req.body.note||'').slice(0,500);if(!validIsoDate(date)||!Number.isInteger(saleId)||!Number.isInteger(oldId)||!Number.isInteger(newId)||oldId===newId||!Number.isInteger(qty)||qty<1)throw new Error('Enter valid replacement details.');db.exec('BEGIN IMMEDIATE');const sale=db.prepare('SELECT id,customer_id FROM sale_invoices WHERE id=?').get(saleId);if(!sale)throw new Error('Original sale invoice not found.');const sold=db.prepare('SELECT COALESCE(SUM(quantity),0) qty FROM sale_lines WHERE sale_id=? AND product_id=?').get(saleId,oldId).qty;const already=db.prepare('SELECT COALESCE(SUM(quantity),0) qty FROM replacements WHERE sale_id=? AND returned_product_id=?').get(saleId,oldId).qty;if(Number(sold)-Number(already)<qty)throw new Error('Replacement quantity exceeds quantity sold on original invoice.');const oldp=db.prepare('SELECT id,quantity FROM products WHERE id=?').get(oldId),newp=db.prepare('SELECT id,quantity FROM products WHERE id=?').get(newId);if(!oldp||!newp||Number(newp.quantity)<qty)throw new Error('Invalid product or insufficient replacement stock.');const no=nextPlainDocumentNumber('replacement','replacements','replacement_no');const r=db.prepare('INSERT INTO replacements(replacement_no,replacement_date,sale_id,customer_id,returned_product_id,replacement_product_id,quantity,note,created_by_user_id) VALUES(?,?,?,?,?,?,?,?,?)').run(no,date,saleId,sale.customer_id,oldId,newId,qty,note,req.user.id);db.prepare('UPDATE products SET quantity=quantity+? WHERE id=?').run(qty,oldId);db.prepare('UPDATE products SET quantity=quantity-? WHERE id=?').run(qty,newId);db.exec('COMMIT');res.status(201).json({message:'Replacement saved and stock updated.',replacementNo:no,id:Number(r.lastInsertRowid)});}catch(e){try{db.exec('ROLLBACK')}catch{}res.status(400).json({message:e.message||'Replacement could not be saved.'})}});

app.get('/api/purchase-returns', requireAuth, (req, res) => {
  const filter = dateFilter('r.return_date', req.query.from, req.query.to);
  res.json({ items: db.prepare(`
    SELECT r.id, r.return_no, r.return_date, r.total_amount, p.invoice_no, COALESCE(s.name, 'Deleted supplier') AS supplier_name,
      COALESCE((SELECT SUM(quantity) FROM purchase_return_lines WHERE purchase_return_id=r.id), 0) AS item_quantity
    FROM purchase_returns r
    JOIN purchase_invoices p ON p.id=r.purchase_id
    LEFT JOIN suppliers s ON s.id=p.supplier_id
    ${filter.where}
    ORDER BY r.return_date DESC, r.id DESC
  `).all(...filter.params) });
});

app.put('/api/purchase-returns/:id', requireAuth, (req,res)=>{try{const id=Number(req.params.id),date=String(req.body.returnDate||'').slice(0,10),rawLines=Array.isArray(req.body.lines)?req.body.lines:null;if(!validIsoDate(date))throw new Error('Enter a valid return date.');db.exec('BEGIN IMMEDIATE');const ret=db.prepare('SELECT * FROM purchase_returns WHERE id=?').get(id);if(!ret)throw new Error('Purchase return not found.');const existing=db.prepare('SELECT * FROM purchase_return_lines WHERE purchase_return_id=?').all(id);const lines=rawLines||existing.map(x=>({purchaseLineId:x.purchase_line_id,quantity:x.quantity}));const grouped=new Map();for(const l of lines){const plid=Number(l.purchaseLineId),q=Number(l.quantity);if(!Number.isInteger(plid)||!Number.isInteger(q)||q<0)throw new Error('Return quantities must be zero or a positive whole number.');if(q)grouped.set(plid,(grouped.get(plid)||0)+q)}const oldByProduct=new Map();for(const x of existing)oldByProduct.set(x.product_id,(oldByProduct.get(x.product_id)||0)+Number(x.quantity));const newLines=[];let total=0;for(const [plid,q] of grouped){const pl=db.prepare('SELECT pl.*,p.quantity stock FROM purchase_lines pl JOIN products p ON p.id=pl.product_id WHERE pl.id=? AND pl.purchase_id=?').get(plid,ret.purchase_id);if(!pl)throw new Error('A return line does not belong to the original purchase invoice.');const other=Number(db.prepare('SELECT COALESCE(SUM(quantity),0) q FROM purchase_return_lines WHERE purchase_line_id=? AND purchase_return_id<>?').get(plid,id).q);if(q>Number(pl.quantity)-other)throw new Error('Return quantity exceeds the remaining purchased quantity.');newLines.push({purchaseLineId:plid,productId:pl.product_id,quantity:q,rate:Number(pl.purchase_rate),lineTotal:q*Number(pl.purchase_rate)});total+=q*Number(pl.purchase_rate)}const del=db.prepare('DELETE FROM purchase_return_lines WHERE purchase_return_id=?');del.run(id);const adjust=db.prepare('UPDATE products SET quantity=quantity+? WHERE id=?');for(const [pid,q] of oldByProduct)adjust.run(q,pid);for(const line of newLines){const stock=db.prepare('SELECT quantity FROM products WHERE id=?').get(line.productId);if(Number(stock.quantity)<line.quantity)throw new Error('Current stock is insufficient for the edited return.');adjust.run(-line.quantity,line.productId);db.prepare('INSERT INTO purchase_return_lines(purchase_return_id,purchase_line_id,product_id,quantity,purchase_rate,line_total) VALUES(?,?,?,?,?,?)').run(id,line.purchaseLineId,line.productId,line.quantity,line.rate,line.lineTotal)}db.prepare('UPDATE purchase_returns SET return_date=?,total_amount=? WHERE id=?').run(date,total,id);db.exec('COMMIT');res.json({message:'Purchase return invoice updated.'});}catch(error){try{db.exec('ROLLBACK')}catch{}res.status(400).json({message:error.message||'Purchase return could not be updated.'})}});
app.delete('/api/purchase-returns/:id', requireAuth, (req,res)=>{ try { const id=Number(req.params.id); db.exec('BEGIN IMMEDIATE'); const ret=db.prepare('SELECT id FROM purchase_returns WHERE id=?').get(id); if(!ret) throw new Error('Purchase return not found.'); const lines=db.prepare('SELECT product_id,quantity FROM purchase_return_lines WHERE purchase_return_id=?').all(id); const add=db.prepare('UPDATE products SET quantity=quantity+? WHERE id=?'); for(const line of lines)add.run(line.quantity,line.product_id); db.prepare('DELETE FROM purchase_return_lines WHERE purchase_return_id=?').run(id); db.prepare('DELETE FROM purchase_returns WHERE id=?').run(id); db.exec('COMMIT');res.json({message:'Purchase return deleted and stock restored.'}); }catch(error){try{db.exec('ROLLBACK')}catch{}res.status(400).json({message:error.message||'Purchase return could not be deleted.'});} });

app.get('/api/purchases/:id/returnable', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const purchase = db.prepare(`SELECT p.*, COALESCE(s.name, 'Deleted supplier') AS supplier_name FROM purchase_invoices p LEFT JOIN suppliers s ON s.id=p.supplier_id WHERE p.id=?`).get(id);
  if (!purchase || purchase.status !== 'Moved') return res.status(404).json({ message: 'Moved purchase invoice was not found.' });
  const lines = db.prepare(`
    SELECT pl.id AS purchaseLineId, pl.product_id AS productId, pl.quantity, pl.purchase_rate AS purchaseRate, pl.line_total AS lineTotal,
      COALESCE(pr.returned_quantity, 0) AS returnedQuantity, COALESCE(p.name, 'Deleted product') AS name, COALESCE(p.quantity, 0) AS stock
    FROM purchase_lines pl
    LEFT JOIN products p ON p.id=pl.product_id
    LEFT JOIN (SELECT purchase_line_id, SUM(quantity) AS returned_quantity FROM purchase_return_lines GROUP BY purchase_line_id) pr ON pr.purchase_line_id=pl.id
    WHERE pl.purchase_id=?
    ORDER BY pl.id
  `).all(id).map((line) => ({ ...line, returnableQuantity: Math.max(0, Number(line.quantity) - Number(line.returnedQuantity)) }));
  res.json({ purchase, lines });
});

app.post('/api/purchases/:id/return', requireAuth, (req, res) => {
  try {
    const purchaseId = Number(req.params.id);
    const returnDate = String(req.body.returnDate || '').slice(0, 10);
    const rawLines = Array.isArray(req.body.lines) ? req.body.lines : [];
    if (!Number.isInteger(purchaseId) || !validIsoDate(returnDate) || !rawLines.length) throw new Error('Select a purchase invoice, return date and returned products.');
    const grouped = new Map();
    for (const raw of rawLines) {
      const purchaseLineId = Number(raw.purchaseLineId);
      const quantity = Number(raw.quantity);
      if (!Number.isInteger(purchaseLineId) || !Number.isInteger(quantity) || quantity <= 0) throw new Error('Enter valid purchase-return quantities.');
      grouped.set(purchaseLineId, (grouped.get(purchaseLineId) || 0) + quantity);
    }
    db.exec('BEGIN IMMEDIATE');
    const invoice = db.prepare("SELECT id, status FROM purchase_invoices WHERE id=?").get(purchaseId);
    if (!invoice || invoice.status !== 'Moved') throw new Error('Only a moved purchase can be returned.');
    const getLine = db.prepare(`
      SELECT pl.*, COALESCE((SELECT SUM(quantity) FROM purchase_return_lines WHERE purchase_line_id=pl.id), 0) AS returned_quantity
      FROM purchase_lines pl WHERE pl.id=? AND pl.purchase_id=?
    `);
    const getProduct = db.prepare('SELECT id, quantity FROM products WHERE id=?');
    const approved = [];
    let totalAmount = 0;
    for (const [purchaseLineId, quantity] of grouped) {
      const line = getLine.get(purchaseLineId, purchaseId);
      if (!line || quantity > Number(line.quantity) - Number(line.returned_quantity)) throw new Error('Return quantity is greater than the available quantity for a purchase line.');
      const product = getProduct.get(line.product_id);
      if (!product || Number(product.quantity) < quantity) throw new Error('Current stock is lower than the requested return quantity.');
      const lineTotal = quantity * Number(line.purchase_rate);
      approved.push({ purchaseLineId, productId: line.product_id, quantity, purchaseRate: line.purchase_rate, lineTotal, stock: product.quantity });
      totalAmount += lineTotal;
    }
    const returnNo = nextPlainDocumentNumber('purchase_return', 'purchase_returns', 'return_no');
    const saved = db.prepare('INSERT INTO purchase_returns (return_no, purchase_id, return_date, total_amount, created_by_user_id) VALUES (?,?,?,?,?)').run(returnNo, purchaseId, returnDate, totalAmount, req.user.id);
    const returnId = Number(saved.lastInsertRowid);
    const insertLine = db.prepare('INSERT INTO purchase_return_lines (purchase_return_id, purchase_line_id, product_id, quantity, purchase_rate, line_total) VALUES (?,?,?,?,?,?)');
    const updateStock = db.prepare('UPDATE products SET quantity=? WHERE id=?');
    for (const line of approved) {
      insertLine.run(returnId, line.purchaseLineId, line.productId, line.quantity, line.purchaseRate, line.lineTotal);
      updateStock.run(Number(line.stock) - line.quantity, line.productId);
    }
    db.exec('COMMIT');
    res.status(201).json({ message: 'Purchase return saved and stock reduced.', returnNo });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Purchase return could not be saved.' });
  }
});

app.get('/api/stock-adjustments', requireAuth, (req, res) => {
  const filter = dateFilter('a.adjustment_date', req.query.from, req.query.to);
  res.json({ items: db.prepare(`
    SELECT a.*, p.name AS product_name, COALESCE(u.full_name, 'Admin') AS user_name
    FROM stock_adjustments a JOIN products p ON p.id=a.product_id LEFT JOIN users u ON u.id=a.created_by_user_id
    ${filter.where} ORDER BY a.adjustment_date DESC, a.id DESC
  `).all(...filter.params) });
});

app.post('/api/stock-adjustments', requireAuth, (req, res) => {
  try {
    const productId = Number(req.body.productId);
    const adjustmentDate = String(req.body.adjustmentDate || '').slice(0, 10);
    const newQuantity = Number(req.body.newQuantity);
    const reason = String(req.body.reason || '').trim();
    if (!Number.isInteger(productId) || !validIsoDate(adjustmentDate) || !Number.isInteger(newQuantity) || newQuantity < 0) throw new Error('Select product, date and a valid new stock quantity.');
    db.exec('BEGIN IMMEDIATE');
    const product = db.prepare('SELECT id, quantity, purchase_price FROM products WHERE id=?').get(productId);
    if (!product) throw new Error('Selected product was not found.');
    const previousQuantity = Number(product.quantity);
    const adjustmentNo = nextPlainDocumentNumber('stock_adjustment', 'stock_adjustments', 'adjustment_no');
    db.prepare('UPDATE products SET quantity=? WHERE id=?').run(newQuantity, productId);
    const changeQuantity = newQuantity - previousQuantity;
    const valueEffect = changeQuantity * Number(product.purchase_price || 0);
    db.prepare('INSERT INTO stock_adjustments (adjustment_no, product_id, adjustment_date, previous_quantity, change_quantity, new_quantity, value_effect, reason, created_by_user_id) VALUES (?,?,?,?,?,?,?,?,?)').run(adjustmentNo, productId, adjustmentDate, previousQuantity, changeQuantity, newQuantity, valueEffect, reason, req.user.id);
    db.exec('COMMIT');
    res.status(201).json({ message: 'Stock adjusted.', adjustmentNo });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Stock adjustment could not be saved.' });
  }
});

app.put('/api/products/:id/expiry', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  const expiryDate = String(req.body.expiryDate || '').slice(0, 10);
  if (!Number.isInteger(id) || (expiryDate && !validIsoDate(expiryDate))) return res.status(400).json({ message: 'Enter a valid expiry date.' });
  const result = db.prepare('UPDATE products SET expiry_date=? WHERE id=?').run(expiryDate || null, id);
  if (!result.changes) return res.status(404).json({ message: 'Product not found.' });
  res.json({ message: expiryDate ? 'Expiry date saved.' : 'Expiry date cleared.' });
});

app.get('/api/customer-collections', requireAuth, (req, res) => {
  const filter = dateFilter('cc.collection_date', req.query.from, req.query.to);
  res.json({ items: db.prepare(`
    SELECT cc.*, c.name AS customer_name, COALESCE(b.name, '') AS bank_name, COALESCE(u.full_name, 'Admin') AS user_name
    FROM customer_collections cc JOIN customers c ON c.id=cc.customer_id LEFT JOIN banks b ON b.id=cc.bank_id LEFT JOIN users u ON u.id=cc.created_by_user_id
    ${filter.where} ORDER BY cc.collection_date DESC, cc.id DESC
  `).all(...filter.params) });
});

app.post('/api/customer-collections', requireAuth, (req, res) => {
  try {
    const customerId = Number(req.body.customerId);
    const collectionDate = String(req.body.collectionDate || '').slice(0, 10);
    const amount = Number(req.body.amount);
    const discountAmount = Number(req.body.discountAmount || 0);
    const paymentType = String(req.body.paymentType || 'Cash') === 'Bank' ? 'Bank' : 'Cash';
    const bankId = paymentType === 'Bank' ? Number(req.body.bankId) : null;
    const note = String(req.body.note || '').trim();
    if (!Number.isInteger(customerId) || !validIsoDate(collectionDate) || ![amount, discountAmount].every(Number.isFinite) || amount < 0 || discountAmount < 0 || amount + discountAmount <= 0) {
      throw new Error('Select customer, date and a valid received amount or discount.');
    }
    if (!db.prepare('SELECT id FROM customers WHERE id=?').get(customerId)) throw new Error('Selected customer was not found.');
    if (paymentType === 'Bank' && (!Number.isInteger(bankId) || !db.prepare('SELECT id FROM banks WHERE id=? AND is_active=1').get(bankId))) throw new Error('Select an active bank account where the collection was received.');
    db.exec('BEGIN IMMEDIATE');
    const outstanding = db.prepare(`
      SELECT id, balance_amount FROM sale_invoices WHERE customer_id=? AND balance_amount > 0.000001 ORDER BY invoice_date, id
    `).all(customerId);
    const available = outstanding.reduce((sum, invoice) => sum + Number(invoice.balance_amount), 0);
    if (!outstanding.length) throw new Error('This customer has no credit sale balance.');
    if (amount + discountAmount > available + 0.000001) throw new Error(`Received amount and discount are greater than customer balance (PKR ${available.toFixed(2)}).`);
    const collectionNo = nextPlainDocumentNumber('customer_collection', 'customer_collections', 'collection_no');
    const saved = db.prepare('INSERT INTO customer_collections (collection_no, customer_id, collection_date, amount, discount_amount, payment_type, bank_id, note, created_by_user_id) VALUES (?,?,?,?,?,?,?,?,?)').run(collectionNo, customerId, collectionDate, amount, discountAmount, paymentType, bankId, note, req.user.id);
    const collectionId = Number(saved.lastInsertRowid);
    const insertAllocation = db.prepare('INSERT INTO customer_collection_allocations (collection_id, sale_id, amount, discount_amount) VALUES (?,?,?,?)');
    const updateSale = paymentType === 'Bank'
      ? db.prepare('UPDATE sale_invoices SET bank_received=bank_received+?, discount_amount=discount_amount+?, total_amount=total_amount-?, balance_amount=balance_amount-?-?, bank_id=COALESCE(bank_id, ?) WHERE id=?')
      : db.prepare('UPDATE sale_invoices SET cash_received=cash_received+?, discount_amount=discount_amount+?, total_amount=total_amount-?, balance_amount=balance_amount-?-? WHERE id=?');
    const insertPayment = db.prepare('INSERT INTO sale_payments (sale_id, payment_type, bank_id, amount, payment_date) VALUES (?,?,?,?,?)');
    let remainingCash = amount;
    let remainingDiscount = discountAmount;
    for (const invoice of outstanding) {
      if (remainingCash + remainingDiscount <= 0.000001) break;
      const availableBalance = Number(invoice.balance_amount);
      const cashAllocation = Math.min(remainingCash, availableBalance);
      const discountAllocation = Math.min(remainingDiscount, availableBalance - cashAllocation);
      insertAllocation.run(collectionId, invoice.id, cashAllocation, discountAllocation);
      if (paymentType === 'Bank') updateSale.run(cashAllocation, discountAllocation, discountAllocation, cashAllocation, discountAllocation, bankId, invoice.id);
      else updateSale.run(cashAllocation, discountAllocation, discountAllocation, cashAllocation, discountAllocation, invoice.id);
      if (cashAllocation > 0) insertPayment.run(invoice.id, paymentType, bankId, cashAllocation, collectionDate);
      remainingCash -= cashAllocation;
      remainingDiscount -= discountAllocation;
    }
    db.exec('COMMIT');
    res.status(201).json({ message: 'Customer collection and discount saved; credit invoices updated.', collectionNo });
  } catch (error) {
    try { db.exec('ROLLBACK'); } catch {}
    res.status(400).json({ message: error.message || 'Customer collection could not be saved.' });
  }
});

app.get('/api/users', requireAuth, (req, res) => {
  const items = db.prepare(`
    SELECT u.id, u.full_name, u.username, u.role, u.active, u.created_at,
      COALESCE(p.sales,1) AS sales, COALESCE(p.purchases,1) AS purchases, COALESCE(p.reports,1) AS reports, COALESCE(p.setup,1) AS setup
    FROM users u LEFT JOIN user_permissions p ON p.user_id=u.id
    ORDER BY u.id
  `).all();
  res.json({ items });
});

app.post('/api/users', requireAuth, (req, res) => {
  try {
    const fullName = String(req.body.fullName || '').trim();
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    const role = ['Admin', 'Manager', 'Cashier'].includes(String(req.body.role || '')) ? String(req.body.role) : 'Cashier';
    if (!fullName || !username || password.length < 4) throw new Error('Enter full name, username and a password of at least 4 characters.');
    const saved = db.prepare('INSERT INTO users (full_name, username, password_hash, role) VALUES (?,?,?,?)').run(fullName, username, hashPassword(password), role);
    db.prepare('INSERT INTO user_permissions (user_id) VALUES (?)').run(saved.lastInsertRowid);
    res.status(201).json({ message: 'User added.' });
  } catch (error) {
    res.status(400).json({ message: /UNIQUE/.test(String(error.message || '')) ? 'This username already exists.' : (error.message || 'User could not be added.') });
  }
});

app.put('/api/users/:id', requireAuth, (req, res) => {
  try {
    const id = Number(req.params.id);
    const fullName = String(req.body.fullName || '').trim();
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    const role = ['Admin', 'Manager', 'Cashier'].includes(String(req.body.role || '')) ? String(req.body.role) : 'Cashier';
    const active = req.body.active === false || req.body.active === 'false' || req.body.active === 0 || req.body.active === '0' ? 0 : 1;
    if (!Number.isInteger(id) || !fullName || !username) throw new Error('Enter valid user details.');
    if (id === req.user.id && !active) throw new Error('You cannot deactivate the logged-in user.');
    if (!db.prepare('SELECT id FROM users WHERE id=?').get(id)) throw new Error('User not found.');
    if (password) {
      if (password.length < 4) throw new Error('Password must have at least 4 characters.');
      db.prepare('UPDATE users SET full_name=?, username=?, password_hash=?, role=?, active=? WHERE id=?').run(fullName, username, hashPassword(password), role, active, id);
    } else {
      db.prepare('UPDATE users SET full_name=?, username=?, role=?, active=? WHERE id=?').run(fullName, username, role, active, id);
    }
    res.json({ message: 'User updated.' });
  } catch (error) {
    res.status(400).json({ message: /UNIQUE/.test(String(error.message || '')) ? 'This username already exists.' : (error.message || 'User could not be updated.') });
  }
});

app.get('/api/user-permissions', requireAuth, (req, res) => {
  db.prepare('INSERT OR IGNORE INTO user_permissions (user_id) SELECT id FROM users').run();
  res.json({ items: db.prepare(`
    SELECT u.id, u.full_name, u.username, u.role, u.active, p.sales, p.purchases, p.reports, p.setup
    FROM users u JOIN user_permissions p ON p.user_id=u.id ORDER BY u.id
  `).all() });
});

app.put('/api/user-permissions/:id', requireAuth, (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || !db.prepare('SELECT id FROM users WHERE id=?').get(id)) return res.status(404).json({ message: 'User not found.' });
  const bool = (value) => value === true || value === 'true' || value === 1 || value === '1' ? 1 : 0;
  db.prepare('INSERT INTO user_permissions (user_id, sales, purchases, reports, setup) VALUES (?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET sales=excluded.sales, purchases=excluded.purchases, reports=excluded.reports, setup=excluded.setup').run(id, bool(req.body.sales), bool(req.body.purchases), bool(req.body.reports), bool(req.body.setup));
  res.json({ message: 'Permissions saved.' });
});

app.get('/api/module-data/:module', requireAuth, (req, res) => {
  const module = String(req.params.module || '');
  const from = req.query.from;
  const to = req.query.to;
  let items;
  let summary = null;

  if (module === 'supplier-purchases') {
    const filter = dateFilter('p.invoice_date', from, to);
    items = db.prepare(`SELECT p.id, p.invoice_no, p.invoice_date, p.total_amount, p.status, COALESCE(s.name, 'Deleted supplier') AS supplier_name, COALESCE((SELECT SUM(quantity) FROM purchase_lines WHERE purchase_id=p.id),0) AS item_quantity FROM purchase_invoices p LEFT JOIN suppliers s ON s.id=p.supplier_id ${filter.where} ORDER BY p.invoice_date DESC, p.id DESC`).all(...filter.params);
  } else if (module === 'product-purchases') {
    const filter = dateFilter('pi.invoice_date', from, to);
    items = db.prepare(`SELECT pi.id AS purchase_id, pi.invoice_no, pi.invoice_date, COALESCE(s.name, 'Deleted supplier') AS supplier_name, p.name AS product_name, pl.quantity, pl.purchase_rate, pl.sale_rate, pl.line_total FROM purchase_lines pl JOIN purchase_invoices pi ON pi.id=pl.purchase_id LEFT JOIN suppliers s ON s.id=pi.supplier_id LEFT JOIN products p ON p.id=pl.product_id ${filter.where} ORDER BY pi.invoice_date DESC, pl.id DESC`).all(...filter.params);
  } else if (module === 'customer-history') {
    const filter = dateFilter('s.invoice_date', from, to);
    const joinDate = filter.where ? ` AND ${filter.where.slice(6)}` : '';
    items = db.prepare(`SELECT c.id, c.name, c.phone, COALESCE(SUM(s.total_amount),0) AS sale_amount, COALESCE(SUM(s.cash_received+s.bank_received),0) AS received_amount, COALESCE(SUM(s.balance_amount),0) AS balance_amount, COUNT(s.id) AS invoice_count FROM customers c LEFT JOIN sale_invoices s ON s.customer_id=c.id${joinDate} GROUP BY c.id ORDER BY c.name COLLATE NOCASE`).all(...filter.params);
  } else if (module === 'customer-register') {
    const saleFilter = dateFilter('s.invoice_date', from, to);
    const collectionFilter = dateFilter('cc.collection_date', from, to);
    items = db.prepare(`
      SELECT s.invoice_date AS entry_date, c.name AS customer_name, 'Sale' AS entry_type, s.invoice_no AS reference_no, s.total_amount AS debit, 0 AS credit, s.balance_amount AS current_balance
      FROM sale_invoices s JOIN customers c ON c.id=s.customer_id ${saleFilter.where}
      UNION ALL
      SELECT cc.collection_date AS entry_date, c.name AS customer_name, 'Collection' AS entry_type, cc.collection_no AS reference_no, 0 AS debit, cc.amount AS credit, 0 AS current_balance
      FROM customer_collections cc JOIN customers c ON c.id=cc.customer_id ${collectionFilter.where}
      ORDER BY entry_date DESC, reference_no DESC
    `).all(...saleFilter.params, ...collectionFilter.params);
  } else if (module === 'customer-products') {
    const customerId = Number(req.query.customerId);
    const productId = Number(req.query.productId);
    const conditions = [];
    const params = [];
    if (Number.isInteger(customerId) && customerId > 0) { conditions.push('s.customer_id=?'); params.push(customerId); }
    if (Number.isInteger(productId) && productId > 0) { conditions.push('l.product_id=?'); params.push(productId); }
    if (validIsoDate(from)) { conditions.push('s.invoice_date >= ?'); params.push(from); }
    if (validIsoDate(to)) { conditions.push('s.invoice_date <= ?'); params.push(to); }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    items = db.prepare(`SELECT c.name AS customer_name, p.name AS product_name, SUM(l.quantity) AS quantity, SUM(l.line_total) AS sale_amount, COUNT(DISTINCT s.id) AS invoice_count FROM sale_lines l JOIN sale_invoices s ON s.id=l.sale_id JOIN customers c ON c.id=s.customer_id LEFT JOIN products p ON p.id=l.product_id ${where} GROUP BY c.id, l.product_id ORDER BY sale_amount DESC, customer_name`).all(...params);
  } else if (module === 'customer-credit') {
    const customerId = Number(req.query.customerId);
    const view = String(req.query.view || 'invoices');
    const conditions = ["lower(trim(replace(c.name, '-', ' '))) <> 'walk in customer'"];
    const params = [];
    if (Number.isInteger(customerId) && customerId > 0) { conditions.push('s.customer_id=?'); params.push(customerId); }
    if (validIsoDate(from)) { conditions.push('s.invoice_date >= ?'); params.push(from); }
    if (validIsoDate(to)) { conditions.push('s.invoice_date <= ?'); params.push(to); }
    items = db.prepare(`SELECT s.id, s.invoice_no, s.invoice_date, c.name AS customer_name, s.total_amount, s.cash_received, s.bank_received, s.balance_amount,
      (SELECT GROUP_CONCAT(product_summary, ', ') FROM (SELECT COALESCE(p.name, 'Deleted product') || ' × ' || l.quantity AS product_summary FROM sale_lines l LEFT JOIN products p ON p.id=l.product_id WHERE l.sale_id=s.id ORDER BY l.id)) AS products
      FROM sale_invoices s JOIN customers c ON c.id=s.customer_id WHERE ${conditions.join(' AND ')} ORDER BY s.invoice_date DESC, s.id DESC`).all(...params);
  } else if (module === 'stock' || module === 'all-stock' || module === 'price-list' || module === 'low-stock' || module === 'products-low-stock' || module === 'zero-stock' || module === 'stock-expiry') {
    const threshold = Number(moduleSettings().low_stock_level || 5);
    let predicate = '';
    if (module === 'stock') predicate = 'WHERE p.quantity > 0';
    if (module === 'low-stock') predicate = 'WHERE p.quantity > 0 AND p.quantity <= ?';
    if (module === 'products-low-stock') predicate = 'WHERE p.quantity >= 0 AND p.quantity < 15';
    if (module === 'zero-stock') predicate = 'WHERE p.quantity = 0';
    if (module === 'stock-expiry') predicate = '';
    const parameters = module === 'low-stock' ? [threshold] : [];
    items = module === 'price-list'
      ? getPriceListRows()
      : db.prepare(`SELECT p.id, p.name, p.quantity, p.purchase_price, p.sale_price, p.expiry_date, c.name AS category_name, m.name AS maker_name FROM products p LEFT JOIN product_categories c ON c.id=p.category_id LEFT JOIN makers m ON m.id=p.maker_id ${predicate} ORDER BY ${module === 'stock-expiry' ? 'p.expiry_date IS NULL, p.expiry_date ASC, p.name' : 'p.name COLLATE NOCASE'}`).all(...parameters);
    summary = { lowStockLevel: threshold };
  } else if (module === 'product-profit') {
    const filter = dateFilter('s.invoice_date', from, to);
    items = db.prepare(`SELECT COALESCE(p.name,'Deleted product') AS product_name, SUM(l.quantity) AS quantity, SUM(l.line_total) AS sale_amount, SUM(l.quantity * COALESCE(p.purchase_price,0)) AS cost_amount, SUM(l.line_total - l.quantity * COALESCE(p.purchase_price,0)) AS profit_amount FROM sale_lines l JOIN sale_invoices s ON s.id=l.sale_id LEFT JOIN products p ON p.id=l.product_id ${filter.where} GROUP BY l.product_id ORDER BY profit_amount DESC`).all(...filter.params);
  } else if (module === 'customer-profit') {
    const filter = dateFilter('s.invoice_date', from, to);
    items = db.prepare(`SELECT COALESCE(c.name,'Walk-in Customer') AS customer_name, SUM(l.line_total) AS sale_amount, SUM(l.quantity * COALESCE(p.purchase_price,0)) AS cost_amount, SUM(l.line_total - l.quantity * COALESCE(p.purchase_price,0)) AS profit_amount FROM sale_lines l JOIN sale_invoices s ON s.id=l.sale_id LEFT JOIN customers c ON c.id=s.customer_id LEFT JOIN products p ON p.id=l.product_id ${filter.where} GROUP BY s.customer_id ORDER BY profit_amount DESC`).all(...filter.params);
  } else if (module === 'product-aging') {
    items = db.prepare(`SELECT p.id,p.name,p.quantity,MIN(pi.invoice_date) AS purchase_date,CASE WHEN MIN(pi.invoice_date) IS NULL THEN NULL ELSE CAST(julianday('now')-julianday(MIN(pi.invoice_date)) AS INTEGER) END AS age_days,p.quantity*COALESCE(p.purchase_price,0) AS stock_value FROM products p LEFT JOIN purchase_lines pl ON pl.product_id=p.id LEFT JOIN purchase_invoices pi ON pi.id=pl.purchase_id AND pi.status='Moved' WHERE p.quantity>0 GROUP BY p.id ORDER BY age_days DESC,p.name COLLATE NOCASE`).all();
  } else if (module === 'balance-sheet') {
    const cash = Number(moduleSettings().cash_opening_balance||0) + Number(db.prepare(`SELECT COALESCE(SUM(CASE WHEN payment_type='Cash' THEN amount ELSE 0 END),0) amount FROM sale_payments`).get().amount) - Number(db.prepare(`SELECT COALESCE(SUM(amount),0) amount FROM expenses WHERE payment_type='Cash'`).get().amount) - Number(db.prepare(`SELECT COALESCE(SUM(amount),0) amount FROM supplier_payments WHERE payment_type='Cash'`).get().amount) - Number(db.prepare(`SELECT COALESCE(SUM(amount),0) amount FROM shop_assets WHERE payment_type='Cash'`).get().amount) - Number(db.prepare(`SELECT COALESCE(SUM(amount),0) amount FROM owner_drawings WHERE payment_type='Cash'`).get().amount) + Number(db.prepare(`SELECT COALESCE(SUM(amount),0) amount FROM capital_contributions WHERE payment_type='Cash'`).get().amount) + Number(db.prepare(`SELECT COALESCE(SUM(amount),0) amount FROM customer_collections WHERE payment_type='Cash'`).get().amount);
    const bank = Number(db.prepare(`SELECT COALESCE(SUM(opening_balance),0) amount FROM banks`).get().amount) + Number(db.prepare(`SELECT COALESCE(SUM(amount),0) amount FROM sale_payments WHERE payment_type='Bank'`).get().amount) - Number(db.prepare(`SELECT COALESCE(SUM(amount),0) amount FROM expenses WHERE payment_type='Bank'`).get().amount) - Number(db.prepare(`SELECT COALESCE(SUM(amount),0) amount FROM supplier_payments WHERE payment_type='Bank'`).get().amount) - Number(db.prepare(`SELECT COALESCE(SUM(amount),0) amount FROM shop_assets WHERE payment_type='Bank'`).get().amount) - Number(db.prepare(`SELECT COALESCE(SUM(amount),0) amount FROM owner_drawings WHERE payment_type='Bank'`).get().amount) + Number(db.prepare(`SELECT COALESCE(SUM(amount),0) amount FROM capital_contributions WHERE payment_type='Bank'`).get().amount) + Number(db.prepare(`SELECT COALESCE(SUM(amount),0) amount FROM customer_collections WHERE payment_type='Bank'`).get().amount);
    const stock = Number(db.prepare('SELECT COALESCE(SUM(quantity*purchase_price),0) amount FROM products').get().amount);
    const receivables = Number(db.prepare('SELECT COALESCE(SUM(balance_amount),0) amount FROM sale_invoices').get().amount);
    const payables = Math.max(0,Number(db.prepare('SELECT COALESCE(SUM(total_amount),0) amount FROM purchase_invoices').get().amount)-Number(db.prepare('SELECT COALESCE(SUM(total_amount),0) amount FROM purchase_returns').get().amount)-Number(db.prepare('SELECT COALESCE(SUM(amount),0) amount FROM supplier_payments').get().amount));
    const capital = Number(db.prepare('SELECT COALESCE(SUM(amount),0) amount FROM capital_contributions').get().amount);
    const assetsHeld = Number(db.prepare('SELECT COALESCE(SUM(amount),0) amount FROM shop_assets').get().amount);
    const drawings = Number(db.prepare('SELECT COALESCE(SUM(amount),0) amount FROM owner_drawings').get().amount);
    const profit = Number(db.prepare('SELECT COALESCE(SUM(total_amount),0) amount FROM sale_invoices').get().amount)-Number(db.prepare('SELECT COALESCE(SUM(total_amount),0) amount FROM sale_returns').get().amount)-Number(db.prepare('SELECT COALESCE(SUM(l.quantity*p.purchase_price),0) amount FROM sale_lines l JOIN products p ON p.id=l.product_id').get().amount)+Number(db.prepare('SELECT COALESCE(SUM(rl.quantity*p.purchase_price),0) amount FROM sale_return_lines rl JOIN products p ON p.id=rl.product_id').get().amount)-Number(db.prepare('SELECT COALESCE(SUM(amount),0) amount FROM expenses').get().amount);
    const totalAssets = cash+bank+stock+receivables+assetsHeld; const equity=capital+profit-drawings; const liabilities=payables; const difference=totalAssets-liabilities-equity;
    items=[{entry:'Cash in Hand (estimated)',amount:cash},{entry:'Bank Balances (estimated)',amount:bank},{entry:'Inventory at Current Purchase Rate',amount:stock},{entry:'Customer Receivables',amount:receivables},{entry:'Shop Assets Recorded',amount:assetsHeld},{entry:'Total Assets',amount:totalAssets},{entry:'Supplier Payables (estimated)',amount:liabilities},{entry:'Capital Contributions',amount:capital},{entry:'Retained Earnings (estimated)',amount:profit},{entry:'Less: Owner Drawings',amount:-drawings},{entry:'Total Equity',amount:equity},{entry:'Liabilities + Equity',amount:liabilities+equity},{entry:'Unreconciled Difference',amount:difference}]; summary={assets:totalAssets,liabilities,equity,difference,cash,bank,stock,receivables,capital,drawings};
  } else if (module === 'cash-states' || module === 'cash-in-hand') {
    const saleFilter = dateFilter('sp.payment_date', from, to, ["sp.payment_type='Cash'"]);
    const expenseFilter = dateFilter('e.expense_date', from, to, ["e.payment_type='Cash'"]);
    const supplierFilter = dateFilter('sp.payment_date', from, to, ["sp.payment_type='Cash'"]);
    const assetFilter = dateFilter('a.asset_date', from, to, ["a.payment_type='Cash'"]);
    const drawingsFilter = dateFilter('d.drawing_date', from, to, ["d.payment_type='Cash'"]);
    const cashSales = Number(db.prepare(`SELECT COALESCE(SUM(sp.amount),0) AS amount FROM sale_payments sp ${saleFilter.where}`).get(...saleFilter.params).amount);
    const cashExpenses = Number(db.prepare(`SELECT COALESCE(SUM(e.amount),0) AS amount FROM expenses e ${expenseFilter.where}`).get(...expenseFilter.params).amount);
    const supplierPaid = Number(db.prepare(`SELECT COALESCE(SUM(sp.amount),0) AS amount FROM supplier_payments sp ${supplierFilter.where}`).get(...supplierFilter.params).amount);
    const assetPaid = Number(db.prepare(`SELECT COALESCE(SUM(a.amount),0) AS amount FROM shop_assets a ${assetFilter.where}`).get(...assetFilter.params).amount);
    const ownerDrawings = Number(db.prepare(`SELECT COALESCE(SUM(d.amount),0) AS amount FROM owner_drawings d ${drawingsFilter.where}`).get(...drawingsFilter.params).amount);
    const fromDate = validIsoDate(String(from || '').slice(0, 10)) ? String(from).slice(0, 10) : '';
    const cashBefore = (table, alias, dateColumn) => fromDate
      ? Number(db.prepare(`SELECT COALESCE(SUM(${alias}.amount),0) AS amount FROM ${table} ${alias} WHERE ${alias}.payment_type='Cash' AND ${alias}.${dateColumn} < ?`).get(fromDate).amount)
      : 0;
    const opening = Number(moduleSettings().cash_opening_balance || 0)
      + cashBefore('sale_payments', 'sp', 'payment_date')
      - cashBefore('expenses', 'e', 'expense_date')
      - cashBefore('supplier_payments', 'sp', 'payment_date')
      - cashBefore('shop_assets', 'a', 'asset_date')
      - cashBefore('owner_drawings', 'd', 'drawing_date');
    const cashInHand = opening + cashSales - cashExpenses - supplierPaid - assetPaid - ownerDrawings;
    items = [
      { entry: 'Opening Cash for Selected Period', amount: opening },
      { entry: 'Cash Sale / Collection Received', amount: cashSales },
      { entry: 'Cash Expenses', amount: -cashExpenses },
      { entry: 'Purchase Cash Payments', amount: -supplierPaid },
      { entry: 'Shop Asset Cash Paid', amount: -assetPaid },
      { entry: 'Owner Cash Drawings', amount: -ownerDrawings },
      { entry: 'Cash in Locker (Closing)', amount: cashInHand }
    ];
    summary = { cashInHand, cashSales, cashExpenses, supplierPaid, assetPaid, ownerDrawings, opening };
  } else {
    return res.status(404).json({ message: 'Module data was not found.' });
  }
  res.json({ items, summary });
});

app.get('*splat', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));

app.listen(PORT, '0.0.0.0', () => {
  console.log(`StockNexa POS is running on http://localhost:${PORT}`);
  console.log('Default first login: admin / admin123 (change it after first login)');
});
