import React, { useState } from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  XCircle,
  ChevronDown,
  ChevronUp,
  Trash2,
  ExternalLink,
  ArrowLeft,
  Info,
  Search,
  Package,
  SlidersHorizontal
} from 'lucide-react';
import ImportedProductPreview from './ImportedProductPreview';

const CATEGORIES = [
  'Earbuds',
  'Headphones',
  'Smartwatches',
  'Speakers',
  'Smartphones',
  'Laptops',
  'Power Banks',
  'Chargers and Cables',
  'Accessories',
  'Cameras and CCTV',
  'Gaming'
];

export default function ProductExtractionReview({
  fileInfo,
  aiInfo,
  parseWarnings,
  products,
  selectedIds,
  savedMap,
  onToggleSelect,
  onToggleSelectAllValid,
  onUpdateProduct,
  onSetAllStatus,
  onRemoveProduct,
  onOpenInDrawer,
  onBackToUpload,
  onCancel,
  onBulkImport,
  isImporting
}) {
  const [filter, setFilter] = useState('all'); // all | green | yellow | red
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedId, setExpandedId] = useState(null);

  const counts = {
    all: products.length,
    green: products.filter((p) => p.validationStatus === 'green').length,
    yellow: products.filter((p) => p.validationStatus === 'yellow').length,
    red: products.filter((p) => p.validationStatus === 'red').length
  };

  const visibleProducts = products.filter((p) => {
    if (filter !== 'all' && p.validationStatus !== filter) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.trim().toLowerCase();
      const hay = `${p.name || ''} ${p.brand || ''} ${p.sku || ''} ${p.category || ''}`.toLowerCase();
      return hay.includes(q);
    }
    return true;
  });

  const selectableProducts = products.filter(
    (p) => p.validationStatus !== 'red' && !savedMap[p.tempId]
  );
  const allSelectableChecked =
    selectableProducts.length > 0 &&
    selectableProducts.every((p) => selectedIds.includes(p.tempId));

  const renderStatusBadge = (status, isSaved) => {
    if (isSaved) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-600 text-white font-mono text-[10px] uppercase font-bold">
          <CheckCircle2 className="w-3 h-3" /> Imported
        </span>
      );
    }
    if (status === 'green') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-mono text-[10px] uppercase font-bold">
          <CheckCircle2 className="w-3 h-3" /> Valid
        </span>
      );
    }
    if (status === 'yellow') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-mono text-[10px] uppercase font-bold">
          <AlertTriangle className="w-3 h-3" /> Review
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-rose-50 text-rose-700 border border-rose-200 font-mono text-[10px] uppercase font-bold">
        <XCircle className="w-3 h-3" /> Invalid
      </span>
    );
  };

  const kpiCards = [
    {
      id: 'all',
      label: 'Total Detected',
      value: counts.all,
      activeClass: 'border-[#0A0A0A] bg-[#0A0A0A] text-white',
      idleClass: 'border-neutral-200 bg-white text-[#0A0A0A] hover:border-neutral-400'
    },
    {
      id: 'green',
      label: 'Ready to Import',
      value: counts.green,
      activeClass: 'border-emerald-600 bg-emerald-600 text-white',
      idleClass: 'border-emerald-200 bg-emerald-50/50 text-emerald-900 hover:border-emerald-400'
    },
    {
      id: 'yellow',
      label: 'Needs Review',
      value: counts.yellow,
      activeClass: 'border-amber-500 bg-amber-500 text-white',
      idleClass: 'border-amber-200 bg-amber-50/50 text-amber-900 hover:border-amber-400'
    },
    {
      id: 'red',
      label: 'Blocking Issues',
      value: counts.red,
      activeClass: 'border-rose-600 bg-rose-600 text-white',
      idleClass: 'border-rose-200 bg-rose-50/50 text-rose-900 hover:border-rose-400'
    }
  ];

  return (
    <div className="space-y-4">
      {/* KPI Filter Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        {kpiCards.map((card) => {
          const isActive = filter === card.id;
          return (
            <button
              key={card.id}
              type="button"
              onClick={() => setFilter(card.id)}
              className={`p-3 rounded-xl border text-left transition-all ${
                isActive ? card.activeClass + ' shadow-sm' : card.idleClass
              }`}
            >
              <div className="text-xl font-bold font-mono leading-none">{card.value}</div>
              <div className={`text-[10px] font-mono uppercase tracking-wider mt-1.5 ${isActive ? 'opacity-90' : 'opacity-75'}`}>
                {card.label}
              </div>
            </button>
          );
        })}
      </div>

      {/* Notices & Parse Warnings */}
      {(aiInfo?.notice || (parseWarnings && parseWarnings.length > 0)) && (
        <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
          <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-0.5 text-[11px]">
            {aiInfo?.notice && <p>{aiInfo.notice}</p>}
            {(parseWarnings || []).map((w, i) => (
              <p key={i}>{w}</p>
            ))}
          </div>
        </div>
      )}

      {/* Search, Select All & Bulk Status Toolbar */}
      <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 cursor-pointer text-xs font-mono text-[#0A0A0A] font-medium">
            <input
              type="checkbox"
              checked={allSelectableChecked}
              onChange={onToggleSelectAllValid}
              className="w-4 h-4 accent-[#0A0A0A] rounded"
            />
            <span>
              Select importable ({selectedIds.length}/{selectableProducts.length})
            </span>
          </label>

          {onSetAllStatus && (
            <div className="flex items-center gap-1.5 text-[11px] font-mono text-[#6B6B6B] pl-2 border-l border-neutral-300">
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Set all:</span>
              <button
                type="button"
                onClick={() => onSetAllStatus('draft')}
                className="px-2 py-0.5 rounded bg-white border border-neutral-200 hover:border-[#0A0A0A] text-[#0A0A0A]"
              >
                Draft
              </button>
              <button
                type="button"
                onClick={() => onSetAllStatus('active')}
                className="px-2 py-0.5 rounded bg-white border border-neutral-200 hover:border-[#0A0A0A] text-[#0A0A0A]"
              >
                Active
              </button>
            </div>
          )}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-neutral-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter extracted products..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-white border border-neutral-200 text-xs outline-none focus:border-[#0A0A0A]"
          />
        </div>
      </div>

      {/* File provenance bar */}
      <div className="flex items-center justify-between px-1 text-[11px] font-mono text-[#6B6B6B]">
        <span>
          File: <strong className="text-[#0A0A0A]">{fileInfo?.fileName}</strong>
          {fileInfo?.sheetCount ? ` • ${fileInfo.sheetCount} sheet(s)` : ''}
          {fileInfo?.pageCount ? ` • ${fileInfo.pageCount} page(s)` : ''}
        </span>
        <span>
          {aiInfo?.used ? `AI Enriched (${aiInfo.provider})` : 'Deterministic Column Mapping'}
        </span>
      </div>

      {/* Product Review Cards */}
      <div className="space-y-3 max-h-[46vh] overflow-y-auto pr-1">
        {visibleProducts.length === 0 && (
          <div className="p-10 rounded-xl text-center border border-dashed border-neutral-300 text-xs text-[#6B6B6B] font-mono">
            No products match the current filter.
          </div>
        )}

        {visibleProducts.map((p) => {
          const isSaved = Boolean(savedMap[p.tempId]);
          const isSelected = selectedIds.includes(p.tempId);
          const isExpanded = expandedId === p.tempId;
          const specsCount = Object.keys(p.specs || {}).length;
          const variantsCount = (p.variants || []).length;
          const canSelect = p.validationStatus !== 'red' && !isSaved;

          const accentStripe = isSaved
            ? 'border-l-emerald-600'
            : p.validationStatus === 'red'
            ? 'border-l-rose-500'
            : p.validationStatus === 'yellow'
            ? 'border-l-amber-400'
            : 'border-l-emerald-500';

          return (
            <div
              key={p.tempId}
              className={`rounded-xl border border-l-4 overflow-hidden bg-white shadow-xs transition-all ${accentStripe} ${
                isSaved
                  ? 'border-emerald-200 bg-emerald-50/15'
                  : p.validationStatus === 'red'
                  ? 'border-rose-200'
                  : 'border-neutral-200 hover:border-neutral-300'
              }`}
            >
              {/* Card Top Header */}
              <div className="px-4 py-3 bg-neutral-50/60 border-b border-neutral-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!canSelect}
                    checked={isSelected}
                    onChange={() => onToggleSelect(p.tempId)}
                    className="w-4 h-4 accent-[#0A0A0A] rounded disabled:opacity-30"
                  />
                  {p.image ? (
                    <img
                      src={p.image}
                      alt=""
                      className="w-7 h-7 rounded-md object-contain bg-white border border-neutral-200 p-0.5"
                    />
                  ) : (
                    <div className="w-7 h-7 rounded-md bg-white border border-neutral-200 flex items-center justify-center text-neutral-400">
                      <Package className="w-3.5 h-3.5" />
                    </div>
                  )}
                  {renderStatusBadge(p.validationStatus, isSaved)}
                  <span className="px-2 py-0.5 rounded-full bg-white border border-neutral-200 text-[10px] font-mono text-[#6B6B6B]">
                    {Math.round((p.confidence ?? 0.85) * 100)}% conf
                  </span>
                  <span className="text-[11px] font-mono text-[#6B6B6B]">
                    {specsCount} spec{specsCount === 1 ? '' : 's'} • {variantsCount} variant{variantsCount === 1 ? '' : 's'}
                  </span>
                  {p.duplicates?.skuConflict && (
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 font-mono text-[10px] font-semibold">
                      SKU Duplicate
                    </span>
                  )}
                  {p.duplicates?.similarProducts?.length > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-mono text-[10px] font-semibold">
                      Similar Product
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : p.tempId)}
                    className="px-2.5 py-1.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-mono text-[#0A0A0A] hover:border-[#0A0A0A] flex items-center gap-1 transition-colors"
                  >
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    Details
                  </button>

                  {!isSaved && (
                    <button
                      type="button"
                      onClick={() => onOpenInDrawer(p)}
                      className="px-3 py-1.5 rounded-lg bg-[#0A0A0A] text-white hover:bg-accent hover:text-accent-contrast text-[11px] font-mono uppercase font-semibold flex items-center gap-1.5 transition-colors"
                    >
                      <ExternalLink className="w-3 h-3" />
                      Open in Form
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onRemoveProduct(p.tempId)}
                    title="Remove from import"
                    className="p-1.5 rounded-lg text-neutral-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Clean Two-Row Editable Grid */}
              <div className="p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
                  <div className="sm:col-span-5">
                    <label className="block text-[10px] font-mono uppercase tracking-wider text-[#6B6B6B] mb-1">
                      Product Name *
                    </label>
                    <input
                      type="text"
                      disabled={isSaved}
                      value={p.name || ''}
                      onChange={(e) => onUpdateProduct(p.tempId, { name: e.target.value })}
                      placeholder="Required product name"
                      className={`w-full px-3 py-1.5 rounded-lg border text-xs font-medium outline-none transition-colors ${
                        !p.name
                          ? 'border-rose-400 bg-rose-50/40'
                          : 'border-neutral-200 focus:border-[#0A0A0A]'
                      }`}
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-mono uppercase tracking-wider text-[#6B6B6B] mb-1">
                      Brand
                    </label>
                    <input
                      type="text"
                      disabled={isSaved}
                      value={p.brand || ''}
                      onChange={(e) => onUpdateProduct(p.tempId, { brand: e.target.value })}
                      placeholder="e.g. Sony"
                      className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs outline-none focus:border-[#0A0A0A]"
                    />
                  </div>

                  <div className="sm:col-span-4">
                    <label className="block text-[10px] font-mono uppercase tracking-wider text-[#6B6B6B] mb-1">
                      Category *
                    </label>
                    <select
                      disabled={isSaved}
                      value={p.category || ''}
                      onChange={(e) => onUpdateProduct(p.tempId, { category: e.target.value || null })}
                      className={`w-full px-2.5 py-1.5 rounded-lg border text-xs bg-white outline-none font-mono ${
                        !p.category
                          ? 'border-rose-400 bg-rose-50/40'
                          : 'border-neutral-200 focus:border-[#0A0A0A]'
                      }`}
                    >
                      <option value="">Select category...</option>
                      {CATEGORIES.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-12 gap-3 text-xs">
                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-mono uppercase tracking-wider text-[#6B6B6B] mb-1">
                      SKU
                    </label>
                    <input
                      type="text"
                      disabled={isSaved}
                      value={p.sku || ''}
                      onChange={(e) => onUpdateProduct(p.tempId, { sku: e.target.value })}
                      placeholder="Auto on save"
                      className={`w-full px-3 py-1.5 rounded-lg border text-xs font-mono outline-none ${
                        p.duplicates?.skuConflict
                          ? 'border-rose-400 bg-rose-50/40'
                          : 'border-neutral-200 focus:border-[#0A0A0A]'
                      }`}
                    />
                  </div>

                  <div className="sm:col-span-3">
                    <label className="block text-[10px] font-mono uppercase tracking-wider text-[#6B6B6B] mb-1">
                      Selling Price (₹) *
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      disabled={isSaved}
                      value={p.price ?? ''}
                      onChange={(e) =>
                        onUpdateProduct(p.tempId, {
                          price: e.target.value === '' ? null : Number(e.target.value)
                        })
                      }
                      placeholder="Required"
                      className={`w-full px-3 py-1.5 rounded-lg border text-xs font-mono font-bold outline-none ${
                        !p.price || p.price <= 0
                          ? 'border-rose-400 bg-rose-50/40'
                          : 'border-neutral-200 focus:border-[#0A0A0A]'
                      }`}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-mono uppercase tracking-wider text-[#6B6B6B] mb-1">
                      MRP (₹)
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="0.01"
                      disabled={isSaved}
                      value={p.mrp ?? ''}
                      onChange={(e) =>
                        onUpdateProduct(p.tempId, {
                          mrp: e.target.value === '' ? null : Number(e.target.value),
                          originalPrice: e.target.value === '' ? null : Number(e.target.value)
                        })
                      }
                      placeholder="—"
                      className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono outline-none focus:border-[#0A0A0A]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-mono uppercase tracking-wider text-[#6B6B6B] mb-1">
                      Stock
                    </label>
                    <input
                      type="number"
                      min="0"
                      disabled={isSaved}
                      value={p.stock ?? ''}
                      onChange={(e) =>
                        onUpdateProduct(p.tempId, {
                          stock: e.target.value === '' ? null : Number(e.target.value)
                        })
                      }
                      placeholder="0"
                      className="w-full px-3 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono outline-none focus:border-[#0A0A0A]"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block text-[10px] font-mono uppercase tracking-wider text-[#6B6B6B] mb-1">
                      Status
                    </label>
                    <select
                      disabled={isSaved}
                      value={p.status || 'draft'}
                      onChange={(e) => onUpdateProduct(p.tempId, { status: e.target.value })}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-neutral-200 text-xs font-mono bg-white outline-none focus:border-[#0A0A0A]"
                    >
                      <option value="draft">Draft</option>
                      <option value="active">Active</option>
                    </select>
                  </div>
                </div>

                {/* Compact Error / Warning / Missing Strip */}
                {!isExpanded && (p.errors?.length > 0 || p.warnings?.length > 0 || p.missingFields?.length > 0) && (
                  <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px]">
                    {p.errors?.[0] && (
                      <span className="text-rose-600 font-medium inline-flex items-center gap-1">
                        <XCircle className="w-3.5 h-3.5" /> {p.errors[0]}
                      </span>
                    )}
                    {p.warnings?.[0] && (
                      <span className="text-amber-700 inline-flex items-center gap-1">
                        <AlertTriangle className="w-3.5 h-3.5" /> {p.warnings[0]}
                      </span>
                    )}
                    {p.errors?.length === 0 && p.missingFields?.length > 0 && (
                      <span className="text-[#6B6B6B] font-mono text-[10px]">
                        Missing: {p.missingFields.slice(0, 4).join(', ')}
                        {p.missingFields.length > 4 ? ` +${p.missingFields.length - 4}` : ''}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {isExpanded && <ImportedProductPreview product={p} />}
            </div>
          );
        })}
      </div>

      {/* Footer Controls */}
      <div className="pt-4 border-t border-neutral-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onBackToUpload}
            className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-mono uppercase hover:border-[#0A0A0A] flex items-center gap-1.5 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Change Document
          </button>

          <button
            type="button"
            onClick={onCancel}
            className="px-3.5 py-2 rounded-xl border border-neutral-200 bg-white text-xs font-mono uppercase text-[#6B6B6B] hover:text-[#0A0A0A] transition-colors"
          >
            Cancel
          </button>
        </div>

        <button
          type="button"
          disabled={selectedIds.length === 0 || isImporting}
          onClick={onBulkImport}
          className="px-6 py-2.5 rounded-xl bg-[#0A0A0A] text-white hover:bg-accent hover:text-accent-contrast disabled:opacity-40 disabled:cursor-not-allowed text-xs font-mono uppercase tracking-wider font-semibold shadow-sm transition-all"
        >
          {isImporting
            ? 'Importing Selected...'
            : `Import Selected (${selectedIds.length})`}
        </button>
      </div>
    </div>
  );
}
