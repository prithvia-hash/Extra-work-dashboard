import { DsDataRow, EvSummaryData, ProjectSummaryMeta } from '../types/dashboard';
import {
  getTodayIsoDate,
  parseGoogleSheetCsv,
  parseGoogleSheetMatrix,
  parseSummaryREvMatrix,
} from '../utils/csv';

export const DEFAULT_SPREADSHEET_ID = '1Vil1SzC0t_umUvfO-fd-gWwo5BlMRUBXwCO6zYdpw5A';
export const DEFAULT_SHEET_GID = '581255519';
export const DEFAULT_SHEET_URL = `https://docs.google.com/spreadsheets/d/${DEFAULT_SPREADSHEET_ID}/edit?gid=${DEFAULT_SHEET_GID}#gid=${DEFAULT_SHEET_GID}`;

export interface SheetSyncResult {
  source: 'live_oauth' | 'live_public' | 'cached_snapshot' | 'auth_required';
  rows?: DsDataRow[];
  summaryUnits?: ProjectSummaryMeta[];
  evSummary?: EvSummaryData;
  spreadsheetId: string;
  gid: string;
  spreadsheetTitle?: string;
  sheetTitle?: string;
  syncedAt?: string;
  syncedBy?: string;
  sheetRequiresAuth?: boolean;
}

export function parseGoogleSheetUrl(
  input: string
): { spreadsheetId: string; gid: string } | null {
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (/^[a-zA-Z0-9_-]{20,120}$/.test(trimmed)) {
    return { spreadsheetId: trimmed, gid: '0' };
  }

  const idMatch = trimmed.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
  if (!idMatch) return null;

  const gidMatch = trimmed.match(/[?&#]gid=([0-9]+)/);
  return {
    spreadsheetId: idMatch[1],
    gid: gidMatch ? gidMatch[1] : '0',
  };
}

export async function fetchSheetViaServer(
  spreadsheetId: string,
  gid: string
): Promise<SheetSyncResult> {
  const res = await fetch(
    `/api/sheet-sync?spreadsheetId=${encodeURIComponent(spreadsheetId)}&gid=${encodeURIComponent(gid)}`
  );
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || 'Failed to check Google Sheet.');
  }

  const data = (await res.json()) as {
    status: 'live_public' | 'cached_snapshot' | 'auth_required';
    spreadsheetId: string;
    gid: string;
    csvText?: string;
    rows?: DsDataRow[];
    summaryUnits?: ProjectSummaryMeta[];
    evSummary?: EvSummaryData;
    spreadsheetTitle?: string;
    sheetTitle?: string;
    syncedAt?: string;
    syncedBy?: string;
    sheetRequiresAuth?: boolean;
  };

  if (data.status === 'live_public' && data.csvText) {
    const parsed = parseGoogleSheetCsv(data.csvText, getTodayIsoDate());
    return {
      source: 'live_public',
      rows: parsed.rows,
      summaryUnits: parsed.summaryUnits,
      spreadsheetId: data.spreadsheetId,
      gid: data.gid,
      syncedAt: data.syncedAt,
      sheetRequiresAuth: false,
    };
  }

  if (data.status === 'cached_snapshot' && Array.isArray(data.rows)) {
    return {
      source: 'cached_snapshot',
      rows: data.rows,
      summaryUnits: data.summaryUnits,
      evSummary: data.evSummary,
      spreadsheetId: data.spreadsheetId,
      gid: data.gid,
      spreadsheetTitle: data.spreadsheetTitle,
      sheetTitle: data.sheetTitle,
      syncedAt: data.syncedAt,
      syncedBy: data.syncedBy,
      sheetRequiresAuth: data.sheetRequiresAuth,
    };
  }

  return {
    source: 'auth_required',
    spreadsheetId: data.spreadsheetId,
    gid: data.gid,
    sheetRequiresAuth: true,
  };
}

interface SpreadsheetMetadataResponse {
  properties?: { title?: string };
  sheets?: Array<{
    properties?: {
      sheetId?: number;
      title?: string;
    };
  }>;
}

async function fetchTabMatrix(
  spreadsheetId: string,
  sheetTitle: string,
  accessToken: string
): Promise<Array<Array<string | number>>> {
  const escapedTitle = sheetTitle.replace(/'/g, "''");
  const range = `'${escapedTitle}'`;
  const valuesRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}/values/${encodeURIComponent(range)}?valueRenderOption=FORMATTED_VALUE`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!valuesRes.ok) {
    throw new Error(`Unable to read tab "${sheetTitle}" (${valuesRes.status}).`);
  }
  const valuesJson = (await valuesRes.json()) as {
    values?: Array<Array<string | number>>;
  };
  return valuesJson.values || [];
}

export async function fetchSheetViaOAuth(
  spreadsheetId: string,
  gid: string,
  accessToken: string,
  userEmail?: string | null
): Promise<SheetSyncResult> {
  const metaRes = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      spreadsheetId
    )}?fields=properties.title,sheets(properties(sheetId,title))`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (metaRes.status === 401 || metaRes.status === 403) {
    const errJson = (await metaRes.json().catch(() => ({}))) as {
      error?: { message?: string };
    };
    const msg =
      errJson.error?.message ||
      'Permission denied for this Google Sheet. Make sure your signed-in Google account has view access.';
    const err = new Error(msg) as Error & { status?: number };
    err.status = metaRes.status;
    throw err;
  }

  if (!metaRes.ok) {
    throw new Error(`Google Sheets API error (${metaRes.status}).`);
  }

  const meta = (await metaRes.json()) as SpreadsheetMetadataResponse;
  const spreadsheetTitle = meta.properties?.title || 'Google Sheet';
  const sheets = meta.sheets || [];
  if (sheets.length === 0) {
    throw new Error('No tabs found in the connected Google Sheet.');
  }

  const targetGidNum = Number(gid);
  const matchedSheet =
    sheets.find((s) => s.properties?.sheetId === targetGidNum) || sheets[0];
  let sheetTitle = matchedSheet.properties?.title || 'Sheet1';

  const matrix = await fetchTabMatrix(spreadsheetId, sheetTitle, accessToken);
  const parsedPrimary = parseGoogleSheetMatrix(matrix, getTodayIsoDate());

  let rows = parsedPrimary.rows;
  let summaryUnits = parsedPrimary.summaryUnits;
  let evSummary: EvSummaryData | undefined;

  // If the linked gid is the Summary tab and the workbook also has a DS_Data tab,
  // merge flat-level rows from DS_Data while preserving exact Total units from Summary.
  if (parsedPrimary.mode === 'project_summary') {
    const dsTab = sheets.find((s) => {
      const norm = (s.properties?.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
      return norm === 'dsdata';
    });
    if (dsTab?.properties?.title && dsTab.properties.sheetId !== matchedSheet.properties?.sheetId) {
      try {
        const dsMatrix = await fetchTabMatrix(spreadsheetId, dsTab.properties.title, accessToken);
        const dsParsed = parseGoogleSheetMatrix(dsMatrix, getTodayIsoDate());
        if (dsParsed.mode === 'ds_data' && dsParsed.rows.length > 0) {
          rows = dsParsed.rows;
          sheetTitle = `${sheetTitle} + ${dsTab.properties.title}`;
        }
      } catch {
        // Keep parsed Summary tab rows if DS_Data tab has no valid rows
      }
    }
  }

  // Also check Summary(R) tab for EV vs EV(M) details
  const summaryRTab = sheets.find((s) => {
    const norm = (s.properties?.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    return norm === 'summaryr';
  });
  if (summaryRTab?.properties?.title) {
    try {
      const srMatrix = await fetchTabMatrix(spreadsheetId, summaryRTab.properties.title, accessToken);
      evSummary = parseSummaryREvMatrix(srMatrix, summaryRTab.properties.title) ?? undefined;
    } catch {
      // Optional Summary(R) tab
    }
  }

  const syncedAt = new Date().toISOString();

  // Save verified snapshot on server so incognito / shared link visitors also see updated data
  try {
    await fetch('/api/sheet-snapshot', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify({
        spreadsheetId,
        gid,
        spreadsheetTitle,
        sheetTitle,
        rows,
        summaryUnits,
        evSummary,
        syncedBy: userEmail || undefined,
      }),
    });
  } catch {
    // Non-fatal if snapshot caching fails
  }

  return {
    source: 'live_oauth',
    rows,
    summaryUnits,
    evSummary,
    spreadsheetId,
    gid,
    spreadsheetTitle,
    sheetTitle,
    syncedAt,
    syncedBy: userEmail || undefined,
    sheetRequiresAuth: false,
  };
}
