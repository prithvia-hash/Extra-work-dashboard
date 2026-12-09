import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const SNAPSHOT_FILE = path.resolve('/tmp', 'ew_sheet_snapshots.json');

interface CachedSnapshot {
  spreadsheetId: string;
  gid: string;
  spreadsheetTitle?: string;
  sheetTitle?: string;
  rows: unknown[];
  summaryUnits?: unknown[];
  evSummary?: unknown;
  syncedAt: string;
  syncedBy?: string;
}

const memorySnapshots = new Map<string, CachedSnapshot>();

function loadSnapshotsFromDisk() {
  try {
    if (fs.existsSync(SNAPSHOT_FILE)) {
      const raw = fs.readFileSync(SNAPSHOT_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Record<string, CachedSnapshot>;
      for (const [k, v] of Object.entries(parsed)) {
        if (v && Array.isArray(v.rows)) {
          memorySnapshots.set(k, v);
        }
      }
    }
  } catch {
    // Ignore corrupt temp snapshot cache
  }
}

function persistSnapshotsToDisk() {
  try {
    const obj: Record<string, CachedSnapshot> = {};
    for (const [k, v] of memorySnapshots.entries()) {
      obj[k] = v;
    }
    fs.writeFileSync(SNAPSHOT_FILE, JSON.stringify(obj), 'utf8');
  } catch {
    // Ignore disk write failure on read-only environments
  }
}

loadSnapshotsFromDisk();

function snapshotKey(spreadsheetId: string, gid: string): string {
  return `${spreadsheetId}::${gid || '0'}`;
}

function isValidSpreadsheetId(id: string): boolean {
  return /^[a-zA-Z0-9_-]{10,120}$/.test(id);
}

function isValidGid(gid: string): boolean {
  return /^[0-9]{1,20}$/.test(gid);
}

function looksLikeHtmlLoginPage(text: string, contentType: string | null): boolean {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('text/html')) return true;
  const trimmed = text.trimStart().slice(0, 200).toLowerCase();
  return trimmed.startsWith('<!doctype') || trimmed.startsWith('<html');
}

async function tryFetchPublicSheetCsv(
  spreadsheetId: string,
  gid: string
): Promise<{ ok: true; csvText: string } | { ok: false; reason: 'auth_required' | 'fetch_failed' }> {
  const candidates = [
    `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv&gid=${gid}`,
    `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?tqx=out:csv&gid=${gid}`,
  ];

  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          Accept: 'text/csv,text/plain,*/*',
        },
      });

      if (res.status >= 300 && res.status < 400) {
        const location = res.headers.get('location') || '';
        if (location.includes('accounts.google.com')) {
          return { ok: false, reason: 'auth_required' };
        }
        // Follow single non-login redirect if Google uses a CDN redirect
        const redirected = await fetch(location, {
          method: 'GET',
          redirect: 'manual',
          headers: { Accept: 'text/csv,text/plain,*/*' },
        });
        if (redirected.status >= 300 && redirected.status < 400) {
          const loc2 = redirected.headers.get('location') || '';
          if (loc2.includes('accounts.google.com')) {
            return { ok: false, reason: 'auth_required' };
          }
          continue;
        }
        if (redirected.ok) {
          const text = await redirected.text();
          if (!looksLikeHtmlLoginPage(text, redirected.headers.get('content-type'))) {
            return { ok: true, csvText: text };
          }
          return { ok: false, reason: 'auth_required' };
        }
        continue;
      }

      if (res.status === 401 || res.status === 403) {
        return { ok: false, reason: 'auth_required' };
      }

      if (res.ok) {
        const text = await res.text();
        if (!looksLikeHtmlLoginPage(text, res.headers.get('content-type'))) {
          return { ok: true, csvText: text };
        }
        return { ok: false, reason: 'auth_required' };
      }
    } catch {
      // Try next endpoint
    }
  }

  return { ok: false, reason: 'fetch_failed' };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  // Public Google Sheet CSV proxy + snapshot fallback for incognito/shared views
  app.get('/api/sheet-sync', async (req, res) => {
    const spreadsheetId = String(req.query.spreadsheetId || '').trim();
    const gid = String(req.query.gid || '0').trim() || '0';

    if (!isValidSpreadsheetId(spreadsheetId) || !isValidGid(gid)) {
      res.status(400).json({ error: 'Invalid spreadsheetId or gid parameter.' });
      return;
    }

    const publicResult = await tryFetchPublicSheetCsv(spreadsheetId, gid);
    if (publicResult.ok) {
      res.json({
        status: 'live_public',
        spreadsheetId,
        gid,
        csvText: publicResult.csvText,
        syncedAt: new Date().toISOString(),
        sheetRequiresAuth: false,
      });
      return;
    }

    const cached = memorySnapshots.get(snapshotKey(spreadsheetId, gid));
    if (cached) {
      res.json({
        status: 'cached_snapshot',
        spreadsheetId,
        gid,
        spreadsheetTitle: cached.spreadsheetTitle,
        sheetTitle: cached.sheetTitle,
        rows: cached.rows,
        summaryUnits: cached.summaryUnits,
        evSummary: cached.evSummary,
        syncedAt: cached.syncedAt,
        syncedBy: cached.syncedBy,
        sheetRequiresAuth: publicResult.reason === 'auth_required',
      });
      return;
    }

    res.json({
      status: 'auth_required',
      spreadsheetId,
      gid,
      sheetRequiresAuth: true,
    });
  });

  // Save verified Google Sheet snapshot after client-side Google OAuth sync
  app.post('/api/sheet-snapshot', async (req, res) => {
    const authHeader = req.headers.authorization || '';
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Missing Bearer access token.' });
      return;
    }

    const body = req.body as Partial<CachedSnapshot> | undefined;
    const spreadsheetId = String(body?.spreadsheetId || '').trim();
    const gid = String(body?.gid || '0').trim() || '0';

    if (!isValidSpreadsheetId(spreadsheetId) || !isValidGid(gid)) {
      res.status(400).json({ error: 'Invalid spreadsheetId or gid.' });
      return;
    }
    if (!Array.isArray(body?.rows) || body.rows.length === 0) {
      res.status(400).json({ error: 'Snapshot must include at least one parsed row.' });
      return;
    }

    // Verify token actually grants read access to this exact Google Sheet
    try {
      const verifyRes = await fetch(
        `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=spreadsheetId,properties.title`,
        {
          headers: { Authorization: authHeader },
        }
      );
      if (!verifyRes.ok) {
        res.status(403).json({ error: 'Token cannot access the specified spreadsheet.' });
        return;
      }
    } catch {
      res.status(502).json({ error: 'Unable to verify Google Sheets access.' });
      return;
    }

    const snapshot: CachedSnapshot = {
      spreadsheetId,
      gid,
      spreadsheetTitle: typeof body.spreadsheetTitle === 'string' ? body.spreadsheetTitle : undefined,
      sheetTitle: typeof body.sheetTitle === 'string' ? body.sheetTitle : undefined,
      rows: body.rows,
      summaryUnits: Array.isArray(body.summaryUnits) ? body.summaryUnits : undefined,
      evSummary: body.evSummary && typeof body.evSummary === 'object' ? body.evSummary : undefined,
      syncedAt: new Date().toISOString(),
      syncedBy: typeof body.syncedBy === 'string' ? body.syncedBy : undefined,
    };

    memorySnapshots.set(snapshotKey(spreadsheetId, gid), snapshot);
    persistSnapshotsToDisk();

    res.json({ ok: true, syncedAt: snapshot.syncedAt });
  });

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
