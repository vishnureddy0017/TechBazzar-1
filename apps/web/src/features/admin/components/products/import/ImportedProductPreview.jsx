import React from 'react';
import { AlertTriangle, XCircle, FileText, Sparkles, Tag, Layers } from 'lucide-react';

export default function ImportedProductPreview({ product }) {
  const specEntries = Object.entries(product.specs || {});
  const variants = product.variants || [];
  const missingFields = product.missingFields || [];
  const warnings = product.warnings || [];
  const errors = product.errors || [];
  const suggested = product.aiSuggestedFields || [];

  const margin =
    product.price && product.costPrice && Number(product.price) > 0
      ? Math.round(((Number(product.price) - Number(product.costPrice)) / Number(product.price)) * 100)
      : null;

  return (
    <div className="p-4 bg-neutral-50/90 border-t border-neutral-200 space-y-4 text-xs">
      {/* Errors & Warnings */}
      {errors.length > 0 && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-1">
          <div className="font-mono font-bold text-[11px] uppercase text-rose-700 flex items-center gap-1.5">
            <XCircle className="w-3.5 h-3.5" /> Blocking Issues ({errors.length})
          </div>
          <ul className="list-disc pl-5 text-rose-700 space-y-0.5 text-[11px]">
            {errors.map((err, i) => (
              <li key={i}>{err}</li>
            ))}
          </ul>
        </div>
      )}

      {warnings.length > 0 && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
          <div className="font-mono font-bold text-[11px] uppercase text-amber-800 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" /> Review Warnings ({warnings.length})
          </div>
          <ul className="list-disc pl-5 text-amber-900 space-y-0.5 text-[11px]">
            {warnings.map((w, i) => (
              <li key={i}>{w}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Description & Pricing Metrics */}
        <div className="space-y-3">
          <div className="font-mono uppercase text-[10px] font-bold tracking-wider text-[#6B6B6B]">
            Description & Financial Snapshot
          </div>

          <p className="text-xs text-neutral-800 bg-white rounded-xl border border-neutral-200 p-3 leading-relaxed min-h-[48px]">
            {product.shortDescription || (
              <span className="italic text-neutral-400">No short description extracted from document</span>
            )}
          </p>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[11px]">
            <div className="p-2.5 rounded-xl bg-white border border-neutral-200">
              <div className="text-[10px] text-[#6B6B6B]">Cost Price</div>
              <div className="font-bold text-[#0A0A0A] mt-0.5">
                {product.costPrice !== null && product.costPrice !== undefined ? `₹${product.costPrice}` : '—'}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-neutral-200">
              <div className="text-[10px] text-[#6B6B6B]">Est. Margin</div>
              <div className={`font-bold mt-0.5 ${margin !== null && margin >= 25 ? 'text-emerald-700' : 'text-[#0A0A0A]'}`}>
                {margin !== null ? `${margin}%` : '—'}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-neutral-200">
              <div className="text-[10px] text-[#6B6B6B]">GST Slab</div>
              <div className="font-bold text-[#0A0A0A] mt-0.5">
                {product.gstRate !== null && product.gstRate !== undefined ? `${product.gstRate}%` : '—'}
              </div>
            </div>
            <div className="p-2.5 rounded-xl bg-white border border-neutral-200">
              <div className="text-[10px] text-[#6B6B6B]">MOQ / Pack</div>
              <div className="font-bold text-[#0A0A0A] mt-0.5">
                {product.moq ?? '—'} / {product.packSize ?? '—'}
              </div>
            </div>
          </div>

          {/* Missing & AI-suggested badges */}
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            {missingFields.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 font-mono text-[10px] text-amber-800">
                Missing: <strong>{missingFields.join(', ')}</strong>
              </span>
            )}
            {suggested.length > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200 font-mono text-[10px]">
                <Sparkles className="w-3 h-3" /> AI suggested: {suggested.join(', ')}
              </span>
            )}
          </div>
        </div>

        {/* Specifications & Variants */}
        <div className="space-y-3">
          <div className="font-mono uppercase text-[10px] font-bold tracking-wider text-[#6B6B6B] flex items-center gap-1.5">
            <Tag className="w-3 h-3" /> Specifications ({specEntries.length}) & Variants ({variants.length})
          </div>

          {specEntries.length > 0 ? (
            <div className="bg-white rounded-xl border border-neutral-200 divide-y divide-neutral-100 max-h-40 overflow-y-auto">
              {specEntries.map(([k, v]) => (
                <div key={k} className="px-3 py-2 flex justify-between gap-3 text-[11px]">
                  <span className="font-mono text-[#6B6B6B] shrink-0">{k}</span>
                  <span className="text-[#0A0A0A] font-medium text-right truncate">{String(v)}</span>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-3 rounded-xl bg-white border border-neutral-200 text-[11px] text-neutral-400 italic">
              No additional specifications detected. You can add them in Product Form → 5. Specs.
            </div>
          )}

          {variants.length > 0 && (
            <div className="bg-white rounded-xl border border-neutral-200 p-3 space-y-2">
              <div className="text-[10px] font-mono uppercase text-[#6B6B6B] flex items-center gap-1">
                <Layers className="w-3 h-3" /> Detected Variants
              </div>
              <div className="flex flex-wrap gap-1.5">
                {variants.map((v, i) => (
                  <span key={i} className="px-2.5 py-1 rounded-lg bg-neutral-100 border border-neutral-200 font-mono text-[10px] text-[#0A0A0A]">
                    {v.name}{v.price ? ` • ₹${v.price}` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Source provenance */}
          {product.source && (
            <div className="flex items-center gap-1.5 text-[10px] font-mono text-[#6B6B6B] bg-white px-2.5 py-1.5 rounded-lg border border-neutral-200 w-fit">
              <FileText className="w-3 h-3 text-neutral-400" />
              <span>
                Source: <strong className="text-[#0A0A0A]">{product.source.fileName}</strong>
                {product.source.sheet ? ` • Sheet "${product.source.sheet}"` : ''}
                {product.source.row ? ` • Row ${product.source.row}` : ''}
                {product.source.page ? ` • Page ${product.source.page}` : ''}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
