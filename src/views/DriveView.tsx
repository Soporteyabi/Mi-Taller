import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  ChevronRight,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  HardDrive,
  Printer,
  RefreshCw,
  Search,
} from 'lucide-react';
import {
  DriveAuthError,
  formatDriveDate,
  formatFileSize,
  getDriveFileTypeLabel,
  listDriveFiles,
  MIME_CSV,
  MIME_FOLDER,
  MIME_GDOC,
  MIME_GSHEET,
  MIME_PDF,
  MIME_XLS,
  MIME_XLSX,
  readDriveFilePreview,
  type DriveFileItem,
  type DrivePreviewResult,
} from '../lib/googleDrive';

interface DriveViewProps {
  driveToken: string | null;
  onConnectDrive: () => Promise<void>;
  onTokenExpired: () => void;
}

interface Crumb {
  id: string | null;
  name: string;
}

type FilterMode = 'all' | 'orders' | 'sheets' | 'folders' | 'docs';

function GoogleGlyph() {
  return (
    <svg
      version="1.1"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 48 48"
      className="w-4 h-4 shrink-0"
      aria-hidden="true"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

function FileIcon({ mimeType }: { mimeType: string }) {
  if (mimeType === MIME_FOLDER) {
    return <Folder className="w-4 h-4 text-[#4E627E] shrink-0" />;
  }
  if (
    mimeType === MIME_GSHEET ||
    mimeType === MIME_XLSX ||
    mimeType === MIME_XLS ||
    mimeType === MIME_CSV
  ) {
    return <FileSpreadsheet className="w-4 h-4 text-[#15803D] shrink-0" />;
  }
  if (mimeType === MIME_GDOC || mimeType === MIME_PDF) {
    return <FileText className="w-4 h-4 text-[#1D4ED8] shrink-0" />;
  }
  return <FileText className="w-4 h-4 text-[#667A96] shrink-0" />;
}

export function DriveView({
  driveToken,
  onConnectDrive,
  onTokenExpired,
}: DriveViewProps) {
  const [connecting, setConnecting] = useState(false);
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchInput, setSearchInput] = useState('');
  const [activeSearch, setActiveSearch] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('orders');
  const [breadcrumbs, setBreadcrumbs] = useState<Crumb[]>([
    { id: null, name: 'Mi unidad' },
  ]);

  const [selectedFile, setSelectedFile] = useState<DriveFileItem | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [preview, setPreview] = useState<DrivePreviewResult | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [activeSheetIdx, setActiveSheetIdx] = useState(0);

  const blobUrlRef = useRef<string | null>(null);

  const currentFolderId = breadcrumbs[breadcrumbs.length - 1]?.id ?? null;

  const revokeCurrentBlob = useCallback(() => {
    if (blobUrlRef.current) {
      URL.revokeObjectURL(blobUrlRef.current);
      blobUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      revokeCurrentBlob();
    };
  }, [revokeCurrentBlob]);

  const fetchFiles = useCallback(async () => {
    if (!driveToken) return;
    setLoadingFiles(true);
    setError(null);
    try {
      const list = await listDriveFiles({
        token: driveToken,
        folderId: currentFolderId,
        search: activeSearch,
        filterMode: currentFolderId && !activeSearch ? 'all' : filterMode,
        pageSize: 60,
      });
      setFiles(list);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        onTokenExpired();
        setError(err.message);
      } else {
        setError(
          err instanceof Error
            ? err.message
            : 'No se pudieron consultar los archivos de Google Drive.'
        );
      }
    } finally {
      setLoadingFiles(false);
    }
  }, [driveToken, currentFolderId, activeSearch, filterMode, onTokenExpired]);

  useEffect(() => {
    if (driveToken) {
      void fetchFiles();
    }
  }, [driveToken, fetchFiles]);

  const handleOpenFile = async (file: DriveFileItem) => {
    if (file.mimeType === MIME_FOLDER) {
      setActiveSearch('');
      setSearchInput('');
      setFilterMode('all');
      setBreadcrumbs((prev) => [...prev, { id: file.id, name: file.name }]);
      return;
    }
    if (!driveToken) return;
    revokeCurrentBlob();
    setSelectedFile(file);
    setPreview(null);
    setPreviewError(null);
    setActiveSheetIdx(0);
    setLoadingPreview(true);
    try {
      const result = await readDriveFilePreview(driveToken, file);
      if (result.kind === 'pdf') {
        blobUrlRef.current = result.blobUrl;
      }
      setPreview(result);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        onTokenExpired();
      }
      setPreviewError(
        err instanceof Error
          ? err.message
          : 'No se pudo cargar la vista previa del archivo.'
      );
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleConnect = async () => {
    setConnecting(true);
    setError(null);
    try {
      await onConnectDrive();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo conectar con Google Drive.'
      );
    } finally {
      setConnecting(false);
    }
  };

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    setActiveSearch(searchInput.trim());
  };

  const handleFilterClick = (mode: FilterMode) => {
    setFilterMode(mode);
    setActiveSearch('');
    setSearchInput('');
    if (mode !== 'all') {
      setBreadcrumbs([{ id: null, name: 'Mi unidad' }]);
    }
  };

  const handleCrumbClick = (idx: number) => {
    setBreadcrumbs((prev) => prev.slice(0, idx + 1));
    setActiveSearch('');
    setSearchInput('');
  };

  if (!driveToken) {
    return (
      <div className="bg-white border border-[#DCE6F3] rounded-lg p-8 sm:p-10 max-w-2xl">
        <div className="w-10 h-10 rounded-md bg-[#EBF3FE] text-[#092A58] flex items-center justify-center mb-5">
          <HardDrive className="w-5 h-5" />
        </div>
        <h2 className="font-display text-xl font-semibold text-[#092A58] mb-2">
          Conecta tu Google Drive para revisar órdenes de producción
        </h2>
        <p className="text-sm text-[#4E627E] leading-relaxed mb-6">
          Mi Taller accederá en modo de solo lectura a tus archivos de{' '}
          <strong className="text-[#092A58]">Google Drive</strong> y{' '}
          <strong className="text-[#092A58]">Google Sheets</strong> para que
          puedas navegar carpetas, buscar tus órdenes de producción y revisar
          hojas de cálculo, Excel, documentos o PDF sin salir del panel.
        </p>

        <button
          type="button"
          onClick={handleConnect}
          disabled={connecting}
          className="inline-flex items-center gap-3 px-5 py-2.5 text-sm font-medium text-[#092A58] bg-white border border-[#C2D4EA] hover:bg-[#F3F7FC] disabled:opacity-60 rounded-md shadow-xs transition-colors whitespace-nowrap"
        >
          <GoogleGlyph />
          <span>{connecting ? 'Conectando...' : 'Conectar con Google Drive'}</span>
        </button>

        {error && (
          <p className="text-xs text-[#B91C1C] font-medium mt-4">{error}</p>
        )}
      </div>
    );
  }

  const activeSheet =
    preview?.kind === 'sheets' ? preview.sheets[activeSheetIdx] : null;

  return (
    <div className="space-y-4">
      {/* Search & filter bar */}
      <div className="bg-white border border-[#DCE6F3] rounded-lg p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
          <form onSubmit={handleSearchSubmit} className="flex gap-2 flex-1 max-w-xl">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#667A96] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Buscar orden de producción, Detergente, carpeta..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-[#C2D4EA] rounded-md focus:outline-none focus:ring-2 focus:ring-[#087BFF]/25 focus:border-[#092A58]"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 text-sm font-medium text-white bg-[#092A58] hover:bg-[#0066DB] rounded-md whitespace-nowrap"
            >
              Buscar
            </button>
          </form>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void fetchFiles()}
              disabled={loadingFiles}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1E3A5F] bg-white border border-[#C2D4EA] hover:bg-[#F3F7FC] rounded-md whitespace-nowrap"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${loadingFiles ? 'animate-spin' : ''}`}
              />
              Actualizar
            </button>
            <a
              href="https://drive.google.com/drive/home"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1E3A5F] bg-white border border-[#C2D4EA] hover:bg-[#F3F7FC] rounded-md whitespace-nowrap"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Abrir Drive
            </a>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#EBF3FE] rounded-md overflow-x-auto">
            {(
              [
                { id: 'orders', label: 'Órdenes y fórmulas' },
                { id: 'all', label: 'Mi unidad' },
                { id: 'sheets', label: 'Hojas / Excel' },
                { id: 'folders', label: 'Carpetas' },
                { id: 'docs', label: 'Docs / PDF' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => handleFilterClick(t.id)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  filterMode === t.id && !activeSearch
                    ? 'bg-white text-[#092A58] shadow-xs'
                    : 'text-[#4E627E] hover:text-[#092A58]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {breadcrumbs.length > 1 && !activeSearch && (
            <nav
              aria-label="Ruta de carpeta"
              className="flex items-center gap-1 text-xs text-[#4E627E] overflow-x-auto"
            >
              {breadcrumbs.map((crumb, idx) => (
                <span key={`${crumb.id || 'root'}-${idx}`} className="inline-flex items-center gap-1 shrink-0">
                  {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-[#8FA3BC]" />}
                  <button
                    type="button"
                    onClick={() => handleCrumbClick(idx)}
                    className={`hover:text-[#1D4ED8] ${
                      idx === breadcrumbs.length - 1
                        ? 'font-semibold text-[#092A58]'
                        : ''
                    }`}
                  >
                    {crumb.name}
                  </button>
                </span>
              ))}
            </nav>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] rounded-lg px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2">
          <span>{error}</span>
          <button
            type="button"
            onClick={handleConnect}
            className="underline font-semibold whitespace-nowrap"
          >
            Reconectar Google Drive
          </button>
        </div>
      )}

      {/* Split browser + viewer */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Files list */}
        <div className="xl:col-span-5 bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)]">
          <div className="px-4 py-3 border-b border-[#DCE6F3] flex items-center justify-between text-xs text-[#4E627E]">
            <span className="font-medium text-[#092A58]">
              {activeSearch
                ? `Resultados para "${activeSearch}"`
                : currentFolderId
                  ? breadcrumbs[breadcrumbs.length - 1].name
                  : filterMode === 'orders'
                    ? 'Coincidencias de órdenes y fórmulas'
                    : 'Archivos en Google Drive'}
            </span>
            <span className="font-mono tabular-nums">{files.length}</span>
          </div>

          {loadingFiles ? (
            <div className="p-4 space-y-2.5">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="h-12 bg-[#EBF3FE] rounded animate-pulse" />
              ))}
            </div>
          ) : files.length === 0 ? (
            <div className="px-5 py-12 text-center space-y-2">
              <FolderOpen className="w-7 h-7 text-[#8FA3BC] mx-auto" />
              <div className="text-sm font-medium text-[#092A58]">
                No se encontraron archivos aquí
              </div>
              <p className="text-xs text-[#667A96]">
                {filterMode === 'orders' && !activeSearch
                  ? 'Prueba cambiando a "Mi unidad" o buscando por el nombre exacto de tu archivo.'
                  : 'Intenta con otra palabra clave o navega otra carpeta.'}
              </p>
              {filterMode === 'orders' && !activeSearch && (
                <button
                  type="button"
                  onClick={() => handleFilterClick('all')}
                  className="mt-2 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] border border-[#C2D4EA] bg-[#EBF3FE] hover:bg-[#D9E9FD] rounded-md"
                >
                  Explorar Mi unidad
                </button>
              )}
            </div>
          ) : (
            <div className="divide-y divide-[#DCE6F3] max-h-[600px] overflow-y-auto">
              {files.map((file) => {
                const isSelected = selectedFile?.id === file.id;
                return (
                  <button
                    key={file.id}
                    type="button"
                    onClick={() => void handleOpenFile(file)}
                    className={`w-full px-4 py-3 text-left flex items-start justify-between gap-3 transition-colors ${
                      isSelected ? 'bg-[#EBF3FE]' : 'hover:bg-[#F3F7FC]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span className="mt-0.5">
                        <FileIcon mimeType={file.mimeType} />
                      </span>
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[#092A58] truncate">
                          {file.name}
                        </div>
                        <div className="text-xs text-[#667A96] mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>{getDriveFileTypeLabel(file.mimeType)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDriveDate(file.modifiedTime)}</span>
                          {file.size && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono tabular-nums">
                                {formatFileSize(file.size)}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                    {file.mimeType === MIME_FOLDER && (
                      <ChevronRight className="w-4 h-4 text-[#8FA3BC] shrink-0 mt-1" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* File preview panel */}
        <div className="xl:col-span-7 bg-white border border-[#DCE6F3] rounded-2xl overflow-hidden shadow-[0_8px_24px_-18px_rgba(9,42,88,0.18)] min-h-[420px]">
          {!selectedFile ? (
            <div className="h-[420px] flex flex-col items-center justify-center px-6 text-center text-[#667A96]">
              <FileSpreadsheet className="w-8 h-8 text-[#8FA3BC] mb-3" />
              <div className="text-sm font-medium text-[#092A58]">
                Selecciona una orden de producción para revisarla
              </div>
              <p className="text-xs mt-1 max-w-sm">
                Puedes visualizar hojas de Google Sheets, archivos Excel (.xlsx/.xls),
                CSV, documentos de Google Docs y PDFs directamente aquí.
              </p>
            </div>
          ) : (
            <div className="flex flex-col">
              <div className="px-5 py-4 border-b border-[#DCE6F3] flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs text-[#667A96]">
                    {getDriveFileTypeLabel(selectedFile.mimeType)} ·{' '}
                    {formatDriveDate(selectedFile.modifiedTime)}
                  </div>
                  <h2 className="font-display text-base font-semibold text-[#092A58] truncate mt-0.5">
                    {selectedFile.name}
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0 no-print">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#092A58] border border-[#C2D4EA] bg-white hover:bg-[#F3F7FC] rounded-md whitespace-nowrap"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#092A58]" />
                    Imprimir
                  </button>
                  {selectedFile.webViewLink && (
                    <a
                      href={selectedFile.webViewLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1D4ED8] border border-[#C2D4EA] bg-[#EBF3FE] hover:bg-[#D9E9FD] rounded-md whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Abrir en Drive
                    </a>
                  )}
                </div>
              </div>

              {loadingPreview ? (
                <div className="p-6 space-y-3">
                  {[0, 1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="h-6 bg-[#EBF3FE] rounded animate-pulse" />
                  ))}
                </div>
              ) : previewError ? (
                <div className="p-6 text-sm text-[#B91C1C]">{previewError}</div>
              ) : preview?.kind === 'sheets' ? (
                <div>
                  {preview.sheets.length > 1 && (
                    <div className="px-4 py-2 bg-[#F3F7FC] border-b border-[#DCE6F3] flex items-center gap-1 overflow-x-auto">
                      {preview.sheets.map((s, idx) => (
                        <button
                          key={s.title}
                          type="button"
                          onClick={() => setActiveSheetIdx(idx)}
                          className={`px-3 py-1 text-xs font-medium rounded whitespace-nowrap shrink-0 ${
                            activeSheetIdx === idx
                              ? 'bg-white text-[#092A58] border border-[#C2D4EA]'
                              : 'text-[#4E627E] hover:text-[#092A58]'
                          }`}
                        >
                          {s.title}
                        </button>
                      ))}
                    </div>
                  )}
                  {!activeSheet || activeSheet.rows.length === 0 ? (
                    <div className="p-10 text-center text-sm text-[#667A96]">
                      Esta hoja no contiene datos visibles.
                    </div>
                  ) : (
                    <div className="overflow-auto max-h-[540px]">
                      <table className="w-full text-xs border-collapse">
                        <thead className="bg-[#F3F7FC] sticky top-0 border-b border-[#DCE6F3]">
                          <tr>
                            <th className="px-2 py-2 text-right font-mono text-[#8FA3BC] border-r border-[#DCE6F3] w-10">
                              #
                            </th>
                            {activeSheet.rows[0].map((header, ci) => (
                              <th
                                key={ci}
                                className="px-3 py-2 text-left font-semibold text-[#1E3A5F] border-r border-[#DCE6F3] whitespace-nowrap"
                              >
                                {header || `Col ${ci + 1}`}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DCE6F3]">
                          {activeSheet.rows.slice(1).map((row, ri) => (
                            <tr key={ri} className="hover:bg-[#F3F7FC]">
                              <td className="px-2 py-1.5 text-right font-mono tabular-nums text-[#8FA3BC] border-r border-[#DCE6F3]">
                                {ri + 2}
                              </td>
                              {row.map((cell, ci) => (
                                <td
                                  key={ci}
                                  className="px-3 py-1.5 text-[#092A58] border-r border-[#DCE6F3] whitespace-nowrap max-w-[260px] truncate tabular-nums"
                                  title={cell}
                                >
                                  {cell}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ) : preview?.kind === 'text' ? (
                <div className="p-5 max-h-[540px] overflow-auto">
                  <pre className="text-xs font-mono text-[#092A58] whitespace-pre-wrap leading-relaxed">
                    {preview.text || '(Documento vacío)'}
                  </pre>
                </div>
              ) : preview?.kind === 'pdf' ? (
                <div className="bg-[#EBF3FE]">
                  <iframe
                    src={preview.blobUrl}
                    title={selectedFile.name}
                    className="w-full h-[560px] border-0"
                  />
                </div>
              ) : preview?.kind === 'unsupported' ? (
                <div className="p-10 text-center space-y-3 text-sm text-[#4E627E]">
                  <p>{preview.reason}</p>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
