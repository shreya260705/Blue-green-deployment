import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { createReadStream } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { db, fileRepo } from './sqlite-store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');

const PORT = parseInt(process.env.PORT || '8002', 10);
const APP_RELEASE = process.env.APP_RELEASE || 'GREEN';
const APP_VERSION = process.env.APP_VERSION || '2.0.0';
const APP_ENV = process.env.APP_ENV || 'candidate';
const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || '/app/uploads');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const app = express();
app.use(express.json());

// Configure safe disk storage with UUID storage_keys
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).slice(0, 10).replace(/[^a-zA-Z0-9._-]/g, '');
    cb(null, `${randomUUID()}${ext || '.blob'}`);
  }
});

const upload = multer({
  storage,
  limits: {
    fileSize: 50 * 1024 * 1024, // 50MB per file limit
    files: 20
  }
});

// UUID verification regex
const isValidUUID = (id) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);

// 1. Health Endpoint
app.get('/health', (_req, res) => {
  try {
    const isDbHealthy = fileRepo.checkHealth();
    if (isDbHealthy) {
      return res.status(200).json({
        status: 'healthy',
        release: APP_RELEASE,
        version: APP_VERSION,
        environment: APP_ENV,
        database: 'connected'
      });
    }
    return res.status(503).json({
      status: 'unhealthy',
      release: APP_RELEASE,
      version: APP_VERSION,
      environment: APP_ENV,
      database: 'disconnected'
    });
  } catch (err) {
    return res.status(503).json({
      status: 'unhealthy',
      release: APP_RELEASE,
      version: APP_VERSION,
      environment: APP_ENV,
      database: 'disconnected',
      error: err.message
    });
  }
});

// 2. Version Endpoint
app.get('/api/version', (_req, res) => {
  res.json({
    release: APP_RELEASE,
    version: APP_VERSION,
    environment: APP_ENV,
    features: ['favorites', 'enhanced_recent', 'category_metrics', 'quick_share']
  });
});

// 3. List Files with search, category filter, and favorites filter
app.get('/api/files', (req, res) => {
  try {
    const search = req.query.search || req.query.q || '';
    const type = req.query.type || '';
    const favorite = req.query.favorite === 'true';
    const files = fileRepo.list({ search, type, favorite });
    res.json(files);
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve files: ' + err.message });
  }
});

// 4. Upload Files
app.post('/api/files', upload.array('files', 20), (req, res) => {
  try {
    if (!req.files || req.files.length === 0) {
      return res.status(400).json({ error: 'No files uploaded' });
    }

    const createdFiles = [];
    const now = new Date().toISOString();

    for (const file of req.files) {
      const sanitizedName = path.basename(file.originalname)
        .replace(/[\x00-\x1f\x7f]/g, '')
        .trim()
        .slice(0, 255) || 'unnamed-file';

      const fileRecord = fileRepo.create({
        id: randomUUID(),
        original_name: sanitizedName,
        storage_key: file.filename,
        mime_type: file.mimetype || 'application/octet-stream',
        size: file.size,
        uploaded_at: now,
        updated_at: now
      });
      createdFiles.push(fileRecord);
    }

    res.status(201).json(createdFiles);
  } catch (err) {
    res.status(500).json({ error: 'Upload failed: ' + err.message });
  }
});

// 5. Rename / Favorite / Update File Metadata
app.patch('/api/files/:id', (req, res) => {
  const { id } = req.params;
  if (!isValidUUID(id)) {
    return res.status(400).json({ error: 'Invalid file ID' });
  }

  const file = fileRepo.getById(id);
  if (!file) {
    return res.status(404).json({ error: 'File not found' });
  }

  try {
    if (typeof req.body.name === 'string') {
      const sanitized = path.basename(req.body.name)
        .replace(/[\x00-\x1f\x7f]/g, '')
        .trim()
        .slice(0, 255);
      if (!sanitized) {
        return res.status(400).json({ error: 'Filename cannot be empty' });
      }
      const updated = fileRepo.rename(id, sanitized);
      return res.json(updated);
    }

    if (typeof req.body.favorite === 'boolean') {
      const updated = fileRepo.setFavorite(id, req.body.favorite);
      return res.json(updated);
    }

    res.status(400).json({ error: 'Provide a valid name or favorite property' });
  } catch (err) {
    res.status(500).json({ error: 'Update failed: ' + err.message });
  }
});

// 6. Download File
app.get('/api/files/:id/download', (req, res) => {
  const { id } = req.params;
  if (!isValidUUID(id)) {
    return res.status(400).json({ error: 'Invalid file ID' });
  }

  const file = fileRepo.getById(id);
  if (!file) {
    return res.status(404).json({ error: 'File not found' });
  }

  const filePath = path.resolve(UPLOAD_DIR, file.storage_key);
  // Prevent directory traversal
  if (!filePath.startsWith(UPLOAD_DIR)) {
    return res.status(403).json({ error: 'Access denied' });
  }

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ error: 'Physical file missing from storage' });
  }

  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(file.original_name)}`);
  res.setHeader('Content-Type', file.mime_type || 'application/octet-stream');
  createReadStream(filePath).pipe(res);
});

// 7. Delete File
app.delete('/api/files/:id', (req, res) => {
  const { id } = req.params;
  if (!isValidUUID(id)) {
    return res.status(400).json({ error: 'Invalid file ID' });
  }

  const file = fileRepo.getById(id);
  if (!file) {
    return res.status(404).json({ error: 'File not found' });
  }

  try {
    const filePath = path.resolve(UPLOAD_DIR, file.storage_key);
    if (filePath.startsWith(UPLOAD_DIR) && fs.existsSync(filePath)) {
      try {
        fs.unlinkSync(filePath);
      } catch (err) {
        console.warn('Physical file delete warning:', err.message);
      }
    }
    fileRepo.delete(id);
    res.status(204).end();
  } catch (err) {
    res.status(500).json({ error: 'Delete failed: ' + err.message });
  }
});

// Serve frontend static assets
const distPath = path.join(rootDir, 'dist');
app.use(express.static(distPath));

// Single Page Application route fallback
app.get('*', (_req, res, next) => {
  const indexHtml = path.join(distPath, 'index.html');
  if (fs.existsSync(indexHtml)) {
    return res.sendFile(indexHtml);
  }
  next();
});

// Global error handler
app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'File size exceeds 50MB limit' });
    }
    return res.status(400).json({ error: `Upload error: ${err.message}` });
  }
  res.status(500).json({ error: err.message || 'Internal server error' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`CloudVault [${APP_RELEASE} v${APP_VERSION} - ${APP_ENV}] running on port ${PORT}`);
});
