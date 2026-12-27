import * as XLSX from 'xlsx';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  size?: string;
  webViewLink?: string;
  parents?: string[];
}

export interface SheetTableData {
  title: string;
  rows: string[][];
}

export type DrivePreviewResult =
  | { kind: 'sheets'; sheets: SheetTableData[] }
  | { kind: 'text'; text: string }
  | { kind: 'pdf'; blobUrl: string }
  | { kind: 'unsupported'; reason: string };

export class DriveAuthError extends Error {
  constructor(message = 'Tu sesión de Google Drive expiró. Vuelve a conectarte para continuar.') {
    super(message);
    this.name = 'DriveAuthError';
  }
}

export const MIME_FOLDER = 'application/vnd.google-apps.folder';
export const MIME_GSHEET = 'application/vnd.google-apps.spreadsheet';
export const MIME_GDOC = 'application/vnd.google-apps.document';
export const MIME_PDF = 'application/pdf';
export const MIME_XLSX =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const MIME_XLS = 'application/vnd.ms-excel';
export const MIME_CSV = 'text/csv';

function escapeDriveQuery(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export function getDriveFileTypeLabel(mimeType: string): string {
  if (mimeType === MIME_FOLDER) return 'Carpeta';
  if (mimeType === MIME_GSHEET) return 'Hoja de cálculo';
  if (mimeType === MIME_XLSX || mimeType === MIME_XLS) return 'Excel';
  if (mimeType === MIME_CSV) return 'CSV';
  if (mimeType === MIME_GDOC) return 'Documento';
  if (mimeType === MIME_PDF) return 'PDF';
  if (mimeType.startsWith('text/')) return 'Texto';
  return 'Archivo';
}

export function formatFileSize(sizeStr?: string): string {
  if (!sizeStr) return '—';
  const bytes = Number(sizeStr);
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatDriveDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

async function driveFetch(url: string, token: string): Promise<Response> {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    throw new DriveAuthError();
  }
  if (!res.ok) {
    let detail = `Error ${res.status} al consultar Google Drive.`;
    try {
      const errJson = await res.json();
      if (errJson?.error?.message) {
        detail = String(errJson.error.message);
      }
    } catch {
      // Ignore parse error
    }
    throw new Error(detail);
  }
  return res;
}

export async function listDriveFiles(params: {
  token: string;
  folderId?: string | null;
  search?: string;
  filterMode?: 'all' | 'orders' | 'sheets' | 'folders' | 'docs';
  pageSize?: number;
}): Promise<DriveFileItem[]> {
  const clauses: string[] = ['trashed = false'];

  const trimmed = params.search?.trim() || '';
  if (trimmed) {
    clauses.push(`name contains '${escapeDriveQuery(trimmed)}'`);
  } else if (params.folderId) {
    clauses.push(`'${escapeDriveQuery(params.folderId)}' in parents`);
  } else if (params.filterMode === 'orders') {
    clauses.push(
      `(name contains 'orden' or name contains 'Orden' or name contains 'ORDEN' or name contains 'produccion' or name contains 'producción' or name contains 'det' or name contains 'formula' or name contains 'fórmula')`
    );
  } else if (params.filterMode === 'all') {
    clauses.push(`'root' in parents`);
  }

  if (params.filterMode === 'sheets') {
    clauses.push(
      `(mimeType = '${MIME_GSHEET}' or mimeType = '${MIME_XLSX}' or mimeType = '${MIME_XLS}' or mimeType = '${MIME_CSV}')`
    );
  } else if (params.filterMode === 'folders') {
    clauses.push(`mimeType = '${MIME_FOLDER}'`);
  } else if (params.filterMode === 'docs') {
    clauses.push(`(mimeType = '${MIME_GDOC}' or mimeType = '${MIME_PDF}')`);
  }

  const q = encodeURIComponent(clauses.join(' and '));
  const fields = encodeURIComponent(
    'files(id,name,mimeType,modifiedTime,size,webViewLink,parents)'
  );
  const pageSize = params.pageSize ?? 50;
  const url = `https://www.googleapis.com/drive/v3/files?q=${q}&fields=${fields}&orderBy=folder,modifiedTime%20desc&pageSize=${pageSize}&includeItemsFromAllDrives=true&supportsAllDrives=true`;

  const res = await driveFetch(url, params.token);
  const data = await res.json();
  return Array.isArray(data.files) ? (data.files as DriveFileItem[]) : [];
}

function normalizeMatrix(rows: unknown[][]): string[][] {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const maxCols = Math.min(
    20,
    Math.max(
      1,
      ...rows.slice(0, 200).map((r) => (Array.isArray(r) ? r.length : 0))
    )
  );
  return rows.slice(0, 200).map((r) => {
    const arr = Array.isArray(r) ? r : [];
    const out: string[] = [];
    for (let i = 0; i < maxCols; i++) {
      const val = arr[i];
      out.push(val === null || val === undefined ? '' : String(val));
    }
    return out;
  });
}

export async function readDriveFilePreview(
  token: string,
  file: DriveFileItem
): Promise<DrivePreviewResult> {
  // 1. Native Google Sheet -> Sheets API metadata + values
  if (file.mimeType === MIME_GSHEET) {
    const metaUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
      file.id
    )}?fields=properties.title,sheets.properties.title`;
    const metaRes = await driveFetch(metaUrl, token);
    const meta = await metaRes.json();
    const sheetNames: string[] = (meta.sheets || [])
      .map((s: { properties?: { title?: string } }) => s.properties?.title)
      .filter((t: unknown): t is string => typeof t === 'string' && t.length > 0)
      .slice(0, 6);

    if (sheetNames.length === 0) {
      return { kind: 'sheets', sheets: [] };
    }

    const sheets: SheetTableData[] = [];
    for (const title of sheetNames) {
      const range = encodeURIComponent(`'${title.replace(/'/g, "''")}'!A1:T150`);
      const valUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        file.id
      )}/values/${range}`;
      const valRes = await driveFetch(valUrl, token);
      const valJson = await valRes.json();
      sheets.push({
        title,
        rows: normalizeMatrix(valJson.values || []),
      });
    }
    return { kind: 'sheets', sheets };
  }

  // 2. Excel (.xlsx / .xls) or CSV uploaded to Drive -> parse with SheetJS
  if (
    file.mimeType === MIME_XLSX ||
    file.mimeType === MIME_XLS ||
    file.mimeType === MIME_CSV ||
    /\.(xlsx|xls|csv)$/i.test(file.name)
  ) {
    const dlUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      file.id
    )}?alt=media`;
    const res = await driveFetch(dlUrl, token);
    const buffer = await res.arrayBuffer();
    const wb = XLSX.read(buffer, { type: 'array' });
    const sheets: SheetTableData[] = wb.SheetNames.slice(0, 6).map((title) => {
      const ws = wb.Sheets[title];
      const matrix = XLSX.utils.sheet_to_json<unknown[]>(ws, {
        header: 1,
        raw: false,
        defval: '',
      });
      return {
        title,
        rows: normalizeMatrix(matrix),
      };
    });
    return { kind: 'sheets', sheets };
  }

  // 3. Google Doc -> export as plain text
  if (file.mimeType === MIME_GDOC) {
    const expUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      file.id
    )}/export?mimeType=text/plain`;
    const res = await driveFetch(expUrl, token);
    const text = await res.text();
    return { kind: 'text', text };
  }

  // 4. PDF -> Blob URL for inline viewing
  if (file.mimeType === MIME_PDF || /\.pdf$/i.test(file.name)) {
    const dlUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      file.id
    )}?alt=media`;
    const res = await driveFetch(dlUrl, token);
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    return { kind: 'pdf', blobUrl };
  }

  // 5. Plain text / JSON / TSV
  if (file.mimeType.startsWith('text/') || file.mimeType === 'application/json') {
    const dlUrl = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
      file.id
    )}?alt=media`;
    const res = await driveFetch(dlUrl, token);
    const text = await res.text();
    return { kind: 'text', text };
  }

  return {
    kind: 'unsupported',
    reason:
      'Este tipo de archivo no tiene vista previa integrada. Puedes abrirlo directamente en Google Drive.',
  };
}
