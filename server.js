const express  = require('express');
const path     = require('path');
const mongoose = require('mongoose');

const app = express();
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ── اتصال به MongoDB Atlas از طریق متغیر محیطی Render ──
const dbUrl = process.env.MONGODB_URI;

mongoose.connect(dbUrl)
  .then(() => console.log('✅ دیتابیس مالی با موفقیت وصل شد'))
  .catch((err) => console.error('❌ خطا در اتصال به دیتابیس:', err));

// ── Mongoose Schema ──
const appDataSchema = new mongoose.Schema({
  key:       { type: String, required: true, unique: true },
  value:     { type: mongoose.Schema.Types.Mixed },
  updatedAt: { type: String }
});
const AppData = mongoose.model('AppData', appDataSchema);

// ── کمک‌کننده‌های دیتابیس ──
async function dbGet(key) {
  const doc = await AppData.findOne({ key }).lean();
  return doc ? doc.value : null;
}

async function dbSet(key, value) {
  await AppData.findOneAndUpdate(
    { key },
    { key, value, updatedAt: new Date().toISOString() },
    { upsert: true, new: true }
  );
}

// ── کش حافظه برای سرعت بیشتر ──
let dbCache   = null;
let logoCache = null;
let lastSaved = null;

// ── پیش‌بارگذاری داده‌ها هنگام اتصال ──
mongoose.connection.once('open', async () => {
  try {
    const [db, logo] = await Promise.all([dbGet('mainDB'), dbGet('logo')]);
    if (db)   { dbCache   = db;   console.log('📦 داده‌ها از MongoDB بارگذاری شد'); }
    if (logo) { logoCache = logo; }
  } catch (e) {
    console.error('خطا در پیش‌بارگذاری:', e.message);
  }
});

// ── API: دریافت دیتابیس ──
app.get('/api/db', async (req, res) => {
  try {
    if (dbCache === null) dbCache = await dbGet('mainDB');
    res.json({ ok: true, data: dbCache, lastSaved });
  } catch (e) {
    res.json({ ok: true, data: dbCache, lastSaved });
  }
});

// ── API: ذخیره دیتابیس ──
app.post('/api/db', async (req, res) => {
  try {
    dbCache   = req.body.data;
    lastSaved = new Date().toISOString();
    dbSet('mainDB', dbCache).catch(e => console.error('خطای نوشتن MongoDB:', e.message));
    res.json({ ok: true, lastSaved });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── API: دریافت لوگو ──
app.get('/api/logo', async (req, res) => {
  try {
    if (logoCache === null) logoCache = await dbGet('logo') || '';
    res.json({ ok: true, logo: logoCache || '' });
  } catch (e) {
    res.json({ ok: true, logo: logoCache || '' });
  }
});

// ── API: ذخیره لوگو ──
app.post('/api/logo', async (req, res) => {
  try {
    logoCache = req.body.logo || '';
    dbSet('logo', logoCache).catch(e => console.error('خطای لوگو:', e.message));
    res.json({ ok: true });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});

// ── API: وضعیت سرور ──
app.get('/api/health', (req, res) => {
  res.json({
    ok:            true,
    lastSaved,
    mongoConnected: mongoose.connection.readyState === 1,
    records:       dbCache ? Object.keys(dbCache).length : 0
  });
});

// همه مسیرهای دیگر فایل HTML را برمی‌گردانند
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`🚀 Orphan Prosperity در پورت ${PORT} اجرا شد`);
});
