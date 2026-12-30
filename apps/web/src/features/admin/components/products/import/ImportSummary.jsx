import React from 'react';
import { CheckCircle2, XCircle, RotateCcw, Sparkles } from 'lucide-react';

export default function ImportSummary({ results, onRetryFailed, onDone }) {
  const succeeded = results.filter((r) => r.status === 'success');
  const failed = results.filter((r) => r.status === 'error');

  return (
    <div className="space-y-5">
      <div className="text-center space-y-1.5 pt-2">
        <div className={`w-12 h-12 mx-auto rounded-2xl flex items-center justify-center ${
          failed.length === 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
        }`}>
          <Sparkles className="w-6 h-6" />
        </div>
        <h3 className="text-base font-mono font-bold uppercase text-[#0A0A0A]">
          {failed.length === 0 ? 'Import Completed Successfully' : 'Import Finished with Partial Results'}
        </h3>
        <p className="text-xs text-[#6B6B6B]">
          All valid items were saved through TechBazaar&apos;s product creation pipeline.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-3 font-mono text-center">
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200">
          <div className="text-2xl font-bold text-emerald-700">{succeeded.length}</div>
          <div className="text-[11px] uppercase text-emerald-800 mt-1">Products Created</div>
        </div>
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200">
          <div className="text-2xl font-bold text-rose-700">{failed.length}</div>
          <div className="text-[11px] uppercase text-rose-800 mt-1">Failed / Needs Fix</div>
        </div>
      </div>

      <div className="rounded-xl border border-neutral-200 divide-y divide-neutral-100 max-h-[42vh] overflow-y-auto bg-white">
        {results.map((item) => (
          <div key={item.tempId} className="p-3.5 flex items-start justify-between gap-3 text-xs">
            <div className="flex items-start gap-2.5 min-w-0">
              {item.status === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="font-semibold text-[#0A0A0A] truncate">{item.name}</div>
                {item.status === 'success' ? (
                  <div className="text-[11px] font-mono text-emerald-700 mt-0.5">
                    Saved as <span className="uppercase font-bold">{item.savedStatus || 'draft'}</span> • SKU: {item.sku}
                  </div>
                ) : (
                  <div className="text-[11px] text-rose-600 mt-0.5">{item.error}</div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="pt-4 border-t border-neutral-200 flex items-center justify-between gap-3">
        {failed.length > 0 ? (
          <button
            type="button"
            onClick={onRetryFailed}
            className="px-4 py-2 rounded-xl border border-[#0A0A0A] text-xs font-mono uppercase font-semibold hover:bg-neutral-50 flex items-center gap-1.5 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Return to Review ({failed.length} Failed)
          </button>
        ) : (
          <span className="text-xs text-[#6B6B6B] font-mono">
            Products are ready in your Admin Product Catalog.
          </span>
        )}

        <button
          type="button"
          onClick={onDone}
          className="px-6 py-2.5 rounded-xl bg-[#0A0A0A] text-white hover:bg-accent hover:text-accent-contrast text-xs font-mono uppercase font-semibold shadow-sm transition-all"
        >
          Done
        </button>
      </div>
    </div>
  );
}
