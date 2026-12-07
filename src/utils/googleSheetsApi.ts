import type { FiveSState } from '../types/fiveS';
import { formatMonthLabel } from './fiveSLogic';
import {
  SHEET_TABS,
  buildArchiveSheetRows,
  buildBhvsReportRows,
  buildDataSheetRows,
  buildEvidenceSheetRows,
  parseArchiveSheetRows,
  parseDataSheetRows,
} from './sheetsMapper';

const SHEETS_API_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';

export interface SpreadsheetTabInfo {
  sheetId: number;
  title: string;
  rowCount: number;
  columnCount: number;
}

export interface SpreadsheetMetadata {
  spreadsheetId: string;
  title: string;
  spreadsheetUrl: string;
  sheets: SpreadsheetTabInfo[];
}

export class SheetsApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = 'SheetsApiError';
    this.status = status;
  }
}

async function sheetsFetch<T>(
  url: string,
  accessToken: string,
  init?: RequestInit,
): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });

  if (!res.ok) {
    let detail = `Lỗi Google Sheets API (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        detail = errBody.error.message;
      }
    } catch {
      // keep default detail
    }
    if (res.status === 401) {
      throw new SheetsApiError(
        'Phiên truy cập Google Sheets đã hết hạn. Vui lòng đăng nhập lại bằng Google.',
        401,
      );
    }
    if (res.status === 403) {
      throw new SheetsApiError(
        'Tài khoản Google chưa có quyền truy cập bảng tính này. Hãy kiểm tra quyền chia sẻ tệp.',
        403,
      );
    }
    if (res.status === 404) {
      throw new SheetsApiError(
        'Không tìm thấy Google Sheet với ID này. Vui lòng kiểm tra lại liên kết.',
        404,
      );
    }
    throw new SheetsApiError(detail, res.status);
  }

  return (await res.json()) as T;
}

function escapeSheetRangeName(title: string): string {
  const escaped = title.replace(/'/g, "''");
  return `'${escaped}'`;
}

/**
 * Fetches spreadsheet title, URL, and real sheet tab names (never hardcodes "Sheet1").
 */
export async function fetchSpreadsheetMetadata(
  spreadsheetId: string,
  accessToken: string,
): Promise<SpreadsheetMetadata> {
  const fields = encodeURIComponent(
    'spreadsheetId,spreadsheetUrl,properties.title,sheets.properties(sheetId,title,gridProperties)',
  );
  const data = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  }>(`${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}?fields=${fields}`, accessToken);

  return {
    spreadsheetId: data.spreadsheetId,
    title: data.properties?.title ?? 'Bảng tính Google Sheets',
    spreadsheetUrl:
      data.spreadsheetUrl ??
      `https://docs.google.com/spreadsheets/d/${data.spreadsheetId}/edit`,
    sheets: (data.sheets ?? []).map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title ?? '',
      rowCount: s.properties?.gridProperties?.rowCount ?? 0,
      columnCount: s.properties?.gridProperties?.columnCount ?? 0,
    })),
  };
}

/**
 * Reads cell values from a specific tab name (discovered dynamically via metadata).
 */
export async function fetchSheetValues(
  spreadsheetId: string,
  tabTitle: string,
  accessToken: string,
  maxRange = 'A1:AN100',
): Promise<string[][]> {
  const range = encodeURIComponent(`${escapeSheetRangeName(tabTitle)}!${maxRange}`);
  const data = await sheetsFetch<{ values?: string[][] }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(spreadsheetId)}/values/${range}`,
    accessToken,
  );
  return data.values ?? [];
}

/**
 * Ensures required 5S tabs exist in the connected spreadsheet before writing.
 */
async function ensureTabsExist(
  metadata: SpreadsheetMetadata,
  requiredTitles: string[],
  accessToken: string,
): Promise<SpreadsheetMetadata> {
  const existingTitles = new Set(metadata.sheets.map((s) => s.title));
  const missing = requiredTitles.filter((t) => !existingTitles.has(t));
  if (missing.length === 0) return metadata;

  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(metadata.spreadsheetId)}:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        requests: missing.map((title) => ({
          addSheet: { properties: { title } },
        })),
      }),
    },
  );

  return fetchSpreadsheetMetadata(metadata.spreadsheetId, accessToken);
}

/**
 * Creates a brand-new 5S Google Sheet with the 4 operational tabs and writes current state.
 */
export async function createFiveSSpreadsheet(
  state: FiveSState,
  monthKey: string,
  selectedAreaId: string,
  accessToken: string,
): Promise<SpreadsheetMetadata> {
  const title = `PHIẾU THEO DÕI 5S (BHVS 002/1) — ${formatMonthLabel(monthKey)}`;
  const created = await sheetsFetch<{
    spreadsheetId: string;
    spreadsheetUrl?: string;
    properties?: { title?: string };
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        gridProperties?: { rowCount?: number; columnCount?: number };
      };
    }>;
  }>(SHEETS_API_BASE, accessToken, {
    method: 'POST',
    body: JSON.stringify({
      properties: { title },
      sheets: [
        { properties: { title: SHEET_TABS.BHVS } },
        { properties: { title: SHEET_TABS.DATA } },
        { properties: { title: SHEET_TABS.ARCHIVE } },
        { properties: { title: SHEET_TABS.EVIDENCE } },
      ],
    }),
  });

  const metadata: SpreadsheetMetadata = {
    spreadsheetId: created.spreadsheetId,
    title: created.properties?.title ?? title,
    spreadsheetUrl:
      created.spreadsheetUrl ??
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    sheets: (created.sheets ?? []).map((s) => ({
      sheetId: s.properties?.sheetId ?? 0,
      title: s.properties?.title ?? '',
      rowCount: s.properties?.gridProperties?.rowCount ?? 0,
      columnCount: s.properties?.gridProperties?.columnCount ?? 0,
    })),
  };

  await syncFiveSStateToSpreadsheet(metadata, state, monthKey, selectedAreaId, accessToken);
  return metadata;
}

/**
 * Pushes BHVS 002/1 report, DATA catalog, LƯU TRỮ 5S JSON records, and MINH CHỨNG 5S metadata
 * into the target Google Sheet.
 */
export async function syncFiveSStateToSpreadsheet(
  metadata: SpreadsheetMetadata,
  state: FiveSState,
  monthKey: string,
  selectedAreaId: string,
  accessToken: string,
): Promise<{ updatedMetadata: SpreadsheetMetadata; updatedCells: number }> {
  const requiredTabs = [
    SHEET_TABS.BHVS,
    SHEET_TABS.DATA,
    SHEET_TABS.ARCHIVE,
    SHEET_TABS.EVIDENCE,
  ];
  const updatedMetadata = await ensureTabsExist(metadata, requiredTabs, accessToken);

  const bhvsRows = buildBhvsReportRows(state, monthKey, selectedAreaId);
  const dataRows = buildDataSheetRows(state);
  const archiveRows = buildArchiveSheetRows(state);
  const evidenceRows = buildEvidenceSheetRows(state);

  // Clear existing ranges on target tabs first so stale rows don't linger
  await sheetsFetch(
    `${SHEETS_API_BASE}/${encodeURIComponent(updatedMetadata.spreadsheetId)}/values:batchClear`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        ranges: requiredTabs.map((t) => `${escapeSheetRangeName(t)}!A1:AZ500`),
      }),
    },
  );

  const res = await sheetsFetch<{ totalUpdatedCells?: number }>(
    `${SHEETS_API_BASE}/${encodeURIComponent(updatedMetadata.spreadsheetId)}/values:batchUpdate`,
    accessToken,
    {
      method: 'POST',
      body: JSON.stringify({
        valueInputOption: 'USER_ENTERED',
        data: [
          { range: `${escapeSheetRangeName(SHEET_TABS.BHVS)}!A1`, values: bhvsRows },
          { range: `${escapeSheetRangeName(SHEET_TABS.DATA)}!A1`, values: dataRows },
          { range: `${escapeSheetRangeName(SHEET_TABS.ARCHIVE)}!A1`, values: archiveRows },
          { range: `${escapeSheetRangeName(SHEET_TABS.EVIDENCE)}!A1`, values: evidenceRows },
        ],
      }),
    },
  );

  return {
    updatedMetadata,
    updatedCells: res.totalUpdatedCells ?? 0,
  };
}

/**
 * Pulls DATA and LƯU TRỮ 5S tabs from a connected Google Sheet and merges them cleanly
 * into the current FiveSState.
 */
export async function pullFiveSStateFromSpreadsheet(
  metadata: SpreadsheetMetadata,
  dataTabTitle: string,
  archiveTabTitle: string | null,
  currentState: FiveSState,
  accessToken: string,
): Promise<{
  nextState: FiveSState;
  importedAreas: number;
  importedItems: number;
  importedArchives: number;
}> {
  const dataRows = await fetchSheetValues(
    metadata.spreadsheetId,
    dataTabTitle,
    accessToken,
    'A1:H500',
  );
  const parsedData = parseDataSheetRows(dataRows);

  let nextChecks = { ...currentState.checks };
  let nextArchiveMeta = { ...currentState.archiveMeta };
  let importedArchives = 0;

  if (archiveTabTitle) {
    const archiveRows = await fetchSheetValues(
      metadata.spreadsheetId,
      archiveTabTitle,
      accessToken,
      'A1:G500',
    );
    const parsedArchive = parseArchiveSheetRows(archiveRows);
    importedArchives = Object.keys(parsedArchive.checks).length;
    if (importedArchives > 0) {
      nextChecks = { ...nextChecks, ...parsedArchive.checks };
      nextArchiveMeta = { ...nextArchiveMeta, ...parsedArchive.archiveMeta };
    }
  }

  const nextState: FiveSState = {
    ...currentState,
    areas: parsedData.areas.length > 0 ? parsedData.areas : currentState.areas,
    items: parsedData.items.length > 0 ? parsedData.items : currentState.items,
    checks: nextChecks,
    archiveMeta: nextArchiveMeta,
  };

  return {
    nextState,
    importedAreas: parsedData.areas.length,
    importedItems: parsedData.items.length,
    importedArchives,
  };
}
