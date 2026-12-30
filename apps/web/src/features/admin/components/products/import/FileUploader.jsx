import React, { useRef, useState } from 'react';
import {
  Upload,
  FileSpreadsheet,
  FileText,
  X,
  AlertCircle,
  Sparkles,
  Info,
  CheckCircle2,
  Download,
  ShieldCheck
} from 'lucide-react';

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_EXTS = ['.xlsx', '.csv', '.pdf'];

const SAMPLE_CSV = [
  'Product Name,Brand Name,Category,Product Code,Selling Price,MRP,Cost Price,GST %,Available Quantity,Short Description,Battery Life,Connectivity',
  'Sony WH-1000XM5 Wireless Headphones,Sony,Headphones,SONY-XM5-001,25999,34990,19500,18,12,"Industry-leading noise cancelling over-ear headphones",30 hours,Bluetooth 5.2',
  'Anker MagGo 10K Power Bank,Anker,Power Banks,ANK-MAG10K-01,4999,6499,3200,18,20,"Qi2 certified 15W magnetic wireless power bank",10000 mAh,USB-C / Qi2'
].join('\n');

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function FileUploader({
  selectedFile,
  onSelectFile,
  onRemoveFile,
  onStartImport,
  importStatus,
  errorMessage
}) {
  const inputRef = useRef(null);
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState(null);

  const validateAndSelect = (file) => {
    setLocalError(null);
    if (!file) return;

    const lowerName = (file.name || '').toLowerCase();
    const hasValidExt = ALLOWED_EXTS.some((ext) => lowerName.endsWith(ext));
    if (!hasValidExt) {
      setLocalError('Unsupported file format. Please upload an Excel (.xlsx), CSV (.csv), or PDF (.pdf) file.');
      return;
    }

    if (file.size === 0) {
      setLocalError('The selected file is empty.');
      return;
    }

    if (file.size > MAX_BYTES) {
      setLocalError('File exceeds the 10 MB upload limit.');
      return;
    }

    onSelectFile(file);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer?.files?.[0];
    validateAndSelect(file);
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    validateAndSelect(file);
    e.target.value = '';
  };

  const handleDownloadSample = () => {
    const blob = new Blob([SAMPLE_CSV], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'techbazaar-sample-catalog.csv';
    link.click();
    URL.revokeObjectURL(url);
  };

  const activeError = localError || errorMessage;
  const isPdf = selectedFile?.name?.toLowerCase().endsWith('.pdf');

  return (
    <div className="space-y-5">
      {/* AI Provider Status Banner */}
      {importStatus && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-start justify-between gap-3 ${
            importStatus.aiConfigured
              ? 'bg-emerald-50/70 border-emerald-200 text-emerald-950'
              : 'bg-amber-50/80 border-amber-200 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {importStatus.aiConfigured ? (
              <div className="w-7 h-7 rounded-lg bg-emerald-100 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-emerald-700" />
              </div>
            ) : (
              <div className="w-7 h-7 rounded-lg bg-amber-100 flex items-center justify-center shrink-0">
                <Info className="w-4 h-4 text-amber-700" />
              </div>
            )}
            <div className="space-y-0.5">
              {importStatus.aiConfigured ? (
                <>
                  <div className="font-mono font-bold uppercase text-[11px] tracking-wide">
                    AI Extraction Ready • {importStatus.aiProvider} ({importStatus.aiModel})
                  </div>
                  <p className="text-[11px] text-emerald-900/80">
                    Automatically normalizes product descriptions, matches categories, and extracts specs & variants without inventing missing numbers.
                  </p>
                </>
              ) : (
                <>
                  <div className="font-mono font-bold uppercase text-[11px] tracking-wide">
                    Smart Spreadsheet Mode (AI Key Not Configured)
                  </div>
                  <p className="text-[11px] text-amber-900/80">
                    Excel (.xlsx) and CSV (.csv) catalogs are mapped deterministically right away. Set <code className="font-mono font-semibold bg-amber-100 px-1 rounded">GEMINI_API_KEY</code> or <code className="font-mono font-semibold bg-amber-100 px-1 rounded">OPENAI_API_KEY</code> on the server to unlock AI enrichment & full PDF extraction.
                  </p>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Drag & Drop Upload Zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        onClick={() => inputRef.current?.click()}
        className={`group rounded-2xl border-2 border-dashed p-9 text-center cursor-pointer transition-all ${
          isDragging
            ? 'border-[#0A0A0A] bg-neutral-100/80 scale-[1.005]'
            : 'border-neutral-300 hover:border-[#0A0A0A] bg-gradient-to-b from-neutral-50/80 to-white hover:bg-neutral-50'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx,.csv,.pdf"
          onChange={handleFileChange}
          className="hidden"
          data-testid="product-import-file-input"
        />

        <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-white border border-neutral-200 shadow-sm group-hover:shadow group-hover:border-[#0A0A0A] flex items-center justify-center transition-all">
          <Upload className="w-6 h-6 text-[#0A0A0A]" />
        </div>

        <p className="text-base font-semibold text-[#0A0A0A]">
          Drop your supplier catalog here
        </p>
        <p className="text-xs text-[#6B6B6B] mt-1">
          or <span className="text-[#0A0A0A] font-semibold underline underline-offset-2">browse from your computer</span>
        </p>

        <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono text-[#6B6B6B] bg-white px-3 py-1.5 rounded-full border border-neutral-200 shadow-xs">
          <span>Max 10 MB</span>
          <span className="text-neutral-300">•</span>
          <span>Up to 200 products per file</span>
          <span className="text-neutral-300">•</span>
          <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" /> Auto-cleaned after parse
          </span>
        </div>
      </div>

      {/* Supported Format Cards */}
      {!selectedFile && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-3.5 rounded-xl border border-neutral-200 bg-white flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
            </div>
            <div>
              <div className="text-xs font-mono font-bold text-[#0A0A0A]">Excel (.xlsx)</div>
              <p className="text-[11px] text-[#6B6B6B] mt-0.5 leading-relaxed">
                Multi-sheet workbooks with auto header detection & synonym mapping.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-neutral-200 bg-white flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
              <FileSpreadsheet className="w-4 h-4 text-blue-700" />
            </div>
            <div>
              <div className="text-xs font-mono font-bold text-[#0A0A0A]">CSV (.csv)</div>
              <p className="text-[11px] text-[#6B6B6B] mt-0.5 leading-relaxed">
                UTF-8 supplier price lists with quoted values & extra spec columns.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl border border-neutral-200 bg-white flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-rose-50 border border-rose-100 flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4 text-rose-700" />
            </div>
            <div>
              <div className="text-xs font-mono font-bold text-[#0A0A0A]">PDF (.pdf)</div>
              <p className="text-[11px] text-[#6B6B6B] mt-0.5 leading-relaxed">
                Text-based supplier brochures & price sheets with page provenance.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Selected File Card */}
      {selectedFile && (
        <div className="p-4 rounded-xl bg-white border-2 border-[#0A0A0A] shadow-sm flex items-center justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
              isPdf ? 'bg-rose-50 border border-rose-200' : 'bg-emerald-50 border border-emerald-200'
            }`}>
              {isPdf ? (
                <FileText className="w-5 h-5 text-rose-600" />
              ) : (
                <FileSpreadsheet className="w-5 h-5 text-emerald-700" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#0A0A0A] truncate">
                {selectedFile.name}
              </div>
              <div className="flex items-center gap-2 mt-0.5 text-[11px] font-mono text-[#6B6B6B]">
                <span>{formatBytes(selectedFile.size)}</span>
                <span>•</span>
                <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5" /> Ready to analyze
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setLocalError(null);
              onRemoveFile();
            }}
            className="p-2 rounded-lg text-[#6B6B6B] hover:text-rose-600 hover:bg-rose-50 transition-colors"
            title="Remove file"
            aria-label="Remove file"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Error Message */}
      {activeError && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          <span className="leading-relaxed">{activeError}</span>
        </div>
      )}

      {/* Bottom Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-neutral-200">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadSample}
            className="px-3 py-1.5 rounded-lg border border-neutral-200 bg-white hover:border-[#0A0A0A] text-xs font-mono text-[#0A0A0A] flex items-center gap-1.5 transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            Sample CSV Template
          </button>
          <span className="hidden sm:inline text-[11px] text-[#6B6B6B]">
            Saved as <strong className="font-mono text-[#0A0A0A]">draft</strong> by default
          </span>
        </div>

        <button
          type="button"
          disabled={!selectedFile}
          onClick={onStartImport}
          className="px-5 py-2.5 rounded-xl bg-[#0A0A0A] text-white hover:bg-accent hover:text-accent-contrast disabled:opacity-40 disabled:cursor-not-allowed text-xs font-mono uppercase tracking-wider font-semibold flex items-center gap-2 shadow-sm transition-all"
        >
          <Sparkles className="w-4 h-4" />
          Analyze & Extract
        </button>
      </div>
    </div>
  );
}
