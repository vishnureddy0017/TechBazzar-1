import React, { useEffect, useRef, useState } from 'react';
import { X, Sparkles } from 'lucide-react';
import adminApi from '@shared/api/adminApi';
import { rupeesToPaise } from '@shared/utils/formatters';
import useToastStore from '@shared/store/toastStore';
import FileUploader from './FileUploader';
import ImportProgress from './ImportProgress';
import ProductExtractionReview from './ProductExtractionReview';
import ImportSummary from './ImportSummary';

const RECOMMENDED_FIELDS = ['brand', 'sku', 'mrp', 'costPrice', 'gstRate', 'stock', 'shortDescription'];

function revalidateProductsList(list) {
  const skuCounts = new Map();
  list.forEach((p) => {
    const s = (p.sku || '').trim().toLowerCase();
    if (s) skuCounts.set(s, (skuCounts.get(s) || 0) + 1);
  });

  return list.map((p) => {
    const errors = [];
    const warnings = (p.warnings || []).filter((w) => !w.startsWith('MRP (₹') && !w.startsWith('Cost price (₹'));
    const missingFields = [];

    if (!p.name || !String(p.name).trim()) {
      errors.push('Product name is required.');
      missingFields.push('name');
    }
    if (p.price === null || p.price === undefined || p.price === '' || Number(p.price) <= 0) {
      errors.push('Selling price must be a positive number.');
      missingFields.push('price');
    }
    if (!p.category) {
      errors.push('Category is required.');
      missingFields.push('category');
    }
    if (p.mrp !== null && p.mrp !== undefined && p.mrp !== '' && Number(p.mrp) < Number(p.price || 0)) {
      warnings.push(`MRP (₹${p.mrp}) is lower than Selling Price (₹${p.price}).`);
    }
    if (p.costPrice !== null && p.costPrice !== undefined && p.costPrice !== '' && Number(p.costPrice) > Number(p.price || 0)) {
      warnings.push(`Cost price (₹${p.costPrice}) exceeds Selling Price (₹${p.price}).`);
    }
    if (p.stock !== null && p.stock !== undefined && p.stock !== '' && Number(p.stock) < 0) {
      errors.push('Stock quantity cannot be negative.');
    }

    const normSku = (p.sku || '').trim().toLowerCase();
    let skuConflict = p.duplicates?.skuConflict || null;
    if (skuConflict?.type === 'database' && skuConflict.sku?.toLowerCase() !== normSku) {
      skuConflict = null;
    }
    if (normSku && (skuCounts.get(normSku) || 0) > 1) {
      skuConflict = { type: 'file', sku: p.sku };
      errors.push(`Duplicate SKU "${p.sku}" appears multiple times in this upload.`);
    } else if (skuConflict?.type === 'database') {
      errors.push(`SKU "${p.sku}" already exists in catalog (${skuConflict.existingName}).`);
    } else if (skuConflict?.type === 'file') {
      skuConflict = null;
    }

    for (const f of RECOMMENDED_FIELDS) {
      if (p[f] === null || p[f] === undefined || p[f] === '') {
        missingFields.push(f);
      }
    }

    let validationStatus = 'green';
    if (errors.length > 0) {
      validationStatus = 'red';
    } else if (warnings.length > 0 || missingFields.length > 0 || (p.aiSuggestedFields?.length > 0)) {
      validationStatus = 'yellow';
    }

    return {
      ...p,
      errors,
      warnings,
      missingFields,
      duplicates: {
        ...(p.duplicates || { similarProducts: [] }),
        skuConflict
      },
      validationStatus
    };
  });
}

function buildCreatePayloadFromImported(p) {
  const pricePaise = rupeesToPaise(p.price);
  const mrpPaise = p.mrp ? rupeesToPaise(p.mrp) : Math.round(pricePaise * 1.25);
  const costPaise = p.costPrice !== null && p.costPrice !== undefined && p.costPrice !== ''
    ? rupeesToPaise(p.costPrice)
    : undefined;

  return {
    name: String(p.name || '').trim(),
    brand: p.brand ? String(p.brand).trim() : 'TechBazaar',
    category: p.category,
    sku: p.sku ? String(p.sku).trim() : undefined,
    shortDescription: p.shortDescription || '',
    status: p.status || 'draft',
    image: p.image || (p.images && p.images[0]) || '/images/image-1.webp',
    images: p.images && p.images.length > 0 ? p.images : (p.image ? [p.image] : ['/images/image-1.webp']),
    price: pricePaise,
    originalPrice: p.originalPrice ? rupeesToPaise(p.originalPrice) : mrpPaise,
    mrp: mrpPaise,
    costPrice: costPaise,
    gstRate: p.gstRate !== null && p.gstRate !== undefined ? Number(p.gstRate) : 18,
    isTaxInclusive: p.isTaxInclusive !== false,
    moq: p.moq ? Number(p.moq) : 10,
    packSize: p.packSize ? Number(p.packSize) : 5,
    tier1Price: p.tier1Price ? rupeesToPaise(p.tier1Price) : pricePaise,
    tier2Price: p.tier2Price ? rupeesToPaise(p.tier2Price) : Math.round(pricePaise * 0.9),
    tier3Price: p.tier3Price ? rupeesToPaise(p.tier3Price) : Math.round(pricePaise * 0.8),
    suggestedRetailPrice: p.suggestedRetailPrice ? rupeesToPaise(p.suggestedRetailPrice) : mrpPaise,
    stock: p.stock !== null && p.stock !== undefined && p.stock !== '' ? Number(p.stock) : 0,
    lowStockThreshold: p.lowStockThreshold ? Number(p.lowStockThreshold) : 3,
    trackInventory: p.trackInventory !== false,
    allowBackorder: Boolean(p.allowBackorder),
    supplier: p.supplier || 'TechBazaar Direct',
    specs: p.specs || {},
    variants: (p.variants || []).map((v) => ({
      name: v.name,
      sku: v.sku || '',
      price: v.price ? rupeesToPaise(v.price) : pricePaise,
      stock: Number(v.stock) || 0
    })),
    isFlashSale: Boolean(p.isFlashSale),
    salePrice: p.salePrice ? rupeesToPaise(p.salePrice) : null,
    isTrending: Boolean(p.isTrending),
    isBestseller: Boolean(p.isBestseller),
    isNew: Boolean(p.isNew),
    isRecommended: Boolean(p.isRecommended),
    featuredHero: Boolean(p.featuredHero),
    seo: p.seo || { title: '', description: '' }
  };
}

export default function ProductImportDialog({
  isOpen,
  onClose,
  onOpenInProductForm,
  onProductsImported
}) {
  const addToast = useToastStore((s) => s.addToast);

  const [step, setStep] = useState('upload'); // upload | processing | review | summary
  const [importStatus, setImportStatus] = useState(null);
  const [selectedFile, setSelectedFile] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  // Processing state
  const [uploadPercent, setUploadPercent] = useState(0);
  const [progressStage, setProgressStage] = useState('uploading');

  // Review state
  const [fileInfo, setFileInfo] = useState(null);
  const [aiInfo, setAiInfo] = useState(null);
  const [parseWarnings, setParseWarnings] = useState([]);
  const [products, setProducts] = useState([]);
  const [selectedIds, setSelectedIds] = useState([]);
  const [savedMap, setSavedMap] = useState({});

  // Bulk import state
  const [isImporting, setIsImporting] = useState(false);
  const [importResults, setImportResults] = useState([]);
  const importingRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return;
    adminApi.getProductImportStatus().then((res) => {
      if (res.data) setImportStatus(res.data);
    }).catch(() => {});
  }, [isOpen]);

  const resetAll = () => {
    setStep('upload');
    setSelectedFile(null);
    setErrorMessage(null);
    setUploadPercent(0);
    setProgressStage('uploading');
    setFileInfo(null);
    setAiInfo(null);
    setParseWarnings([]);
    setProducts([]);
    setSelectedIds([]);
    setSavedMap({});
    setImportResults([]);
    setIsImporting(false);
    importingRef.current = false;
  };

  const handleClose = () => {
    if (isImporting) return;
    resetAll();
    onClose();
  };

  const handleStartParse = async () => {
    if (!selectedFile) return;
    setErrorMessage(null);
    setStep('processing');
    setUploadPercent(0);
    setProgressStage('uploading');

    const stageTimer1 = setTimeout(() => setProgressStage('parsing'), 600);
    const stageTimer2 = setTimeout(() => setProgressStage('extracting'), 1400);
    const stageTimer3 = setTimeout(() => setProgressStage('validating'), 2600);

    try {
      const res = await adminApi.parseProductImportFile(selectedFile, {
        onUploadProgress: (pct) => {
          setUploadPercent(pct);
          if (pct >= 100) setProgressStage('parsing');
        }
      });

      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);
      clearTimeout(stageTimer3);

      if (res.error || !res.data) {
        setStep('upload');
        setErrorMessage(res.error || 'Failed to parse uploaded document.');
        return;
      }

      const extracted = res.data.products || [];
      setFileInfo(res.data.file || null);
      setAiInfo(res.data.ai || null);
      setParseWarnings(res.data.parseWarnings || []);
      setProducts(extracted);
      setSavedMap({});
      // Pre-select valid (green) and reviewable (yellow) rows; never pre-select invalid (red)
      setSelectedIds(
        extracted.filter((p) => p.validationStatus !== 'red').map((p) => p.tempId)
      );
      setStep('review');
    } catch (err) {
      clearTimeout(stageTimer1);
      clearTimeout(stageTimer2);
      clearTimeout(stageTimer3);
      setStep('upload');
      setErrorMessage(err?.message || 'Unexpected error while processing file.');
    }
  };

  const handleUpdateProduct = (tempId, patch) => {
    setProducts((prev) => {
      const updated = prev.map((p) => (p.tempId === tempId ? { ...p, ...patch } : p));
      const revalidated = revalidateProductsList(updated);
      // Automatically deselect if it became invalid
      const target = revalidated.find((p) => p.tempId === tempId);
      if (target?.validationStatus === 'red') {
        setSelectedIds((ids) => ids.filter((id) => id !== tempId));
      }
      return revalidated;
    });
  };

  const handleRemoveProduct = (tempId) => {
    setProducts((prev) => revalidateProductsList(prev.filter((p) => p.tempId !== tempId)));
    setSelectedIds((prev) => prev.filter((id) => id !== tempId));
  };

  const handleToggleSelect = (tempId) => {
    setSelectedIds((prev) =>
      prev.includes(tempId) ? prev.filter((id) => id !== tempId) : [...prev, tempId]
    );
  };

  const handleToggleSelectAllValid = () => {
    const selectable = products
      .filter((p) => p.validationStatus !== 'red' && !savedMap[p.tempId])
      .map((p) => p.tempId);
    const allChecked = selectable.length > 0 && selectable.every((id) => selectedIds.includes(id));
    setSelectedIds(allChecked ? [] : selectable);
  };

  const handleSetAllStatus = (nextStatus) => {
    setProducts((prev) =>
      prev.map((p) => (savedMap[p.tempId] ? p : { ...p, status: nextStatus }))
    );
  };

  const handleOpenInDrawer = (product) => {
    onOpenInProductForm(product, (savedInfo) => {
      setSavedMap((prev) => ({ ...prev, [product.tempId]: savedInfo }));
      setSelectedIds((prev) => prev.filter((id) => id !== product.tempId));
    });
  };

  const handleBulkImport = async () => {
    if (importingRef.current) return;
    const toImport = products.filter(
      (p) => selectedIds.includes(p.tempId) && p.validationStatus !== 'red' && !savedMap[p.tempId]
    );
    if (toImport.length === 0) return;

    importingRef.current = true;
    setIsImporting(true);

    const results = [];
    const newlySaved = {};

    for (const p of toImport) {
      const payload = buildCreatePayloadFromImported(p);
      const res = await adminApi.createProduct(payload);
      if (res.error) {
        results.push({
          tempId: p.tempId,
          name: p.name || 'Unnamed product',
          status: 'error',
          error: res.error
        });
      } else {
        newlySaved[p.tempId] = { id: res.data?.id, sku: res.data?.sku };
        results.push({
          tempId: p.tempId,
          name: p.name,
          status: 'success',
          id: res.data?.id,
          sku: res.data?.sku,
          savedStatus: payload.status
        });
      }
    }

    setSavedMap((prev) => ({ ...prev, ...newlySaved }));
    setSelectedIds((prev) => prev.filter((id) => !newlySaved[id]));
    setImportResults(results);
    setIsImporting(false);
    importingRef.current = false;
    setStep('summary');

    const successCount = results.filter((r) => r.status === 'success').length;
    if (successCount > 0) {
      addToast({
        type: 'success',
        message: `Imported ${successCount} product${successCount === 1 ? '' : 's'} into catalog.`
      });
      if (onProductsImported) onProductsImported();
    }
  };

  if (!isOpen) return null;

  const stepperIndex = step === 'upload' || step === 'processing' ? 0 : step === 'review' ? 1 : 2;
  const stepperItems = [
    { label: 'Upload Catalog', num: 1 },
    { label: 'Review & Map', num: 2 },
    { label: 'Import Summary', num: 3 }
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-5">
      <div className="w-full max-w-6xl bg-white rounded-2xl border border-neutral-200 shadow-2xl flex flex-col max-h-[92vh] overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 bg-[#0A0A0A] text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center">
              <Sparkles className="w-4 h-4 text-accent" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-bold font-mono uppercase tracking-tight">
                AI Product Import Assistant
              </h2>
              <p className="text-[11px] text-neutral-400 font-mono">
                Extract products from supplier Excel, CSV & PDF catalogs into TechBazaar
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isImporting}
            onClick={handleClose}
            className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 disabled:opacity-30 transition-colors"
            aria-label="Close import dialog"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* 3-Step Visual Stepper */}
        <div className="px-6 py-3 bg-neutral-50 border-b border-neutral-200 flex items-center justify-center gap-2 sm:gap-6 shrink-0">
          {stepperItems.map((item, idx) => {
            const isCompleted = idx < stepperIndex;
            const isCurrent = idx === stepperIndex;
            return (
              <React.Fragment key={item.num}>
                <div className="flex items-center gap-2">
                  <span
                    className={`w-6 h-6 rounded-full text-[11px] font-mono font-bold flex items-center justify-center transition-colors ${
                      isCompleted
                        ? 'bg-emerald-600 text-white'
                        : isCurrent
                        ? 'bg-[#0A0A0A] text-white'
                        : 'bg-neutral-200 text-neutral-500'
                    }`}
                  >
                    {item.num}
                  </span>
                  <span
                    className={`text-xs font-mono uppercase tracking-wider ${
                      isCurrent ? 'font-bold text-[#0A0A0A]' : isCompleted ? 'text-emerald-700 font-semibold' : 'text-neutral-400'
                    }`}
                  >
                    {item.label}
                  </span>
                </div>
                {idx < stepperItems.length - 1 && (
                  <div className={`h-px w-8 sm:w-14 ${idx < stepperIndex ? 'bg-emerald-500' : 'bg-neutral-300'}`} />
                )}
              </React.Fragment>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 bg-white">
          {step === 'upload' && (
            <FileUploader
              selectedFile={selectedFile}
              onSelectFile={(file) => {
                setSelectedFile(file);
                setErrorMessage(null);
              }}
              onRemoveFile={() => setSelectedFile(null)}
              onStartImport={handleStartParse}
              importStatus={importStatus}
              errorMessage={errorMessage}
            />
          )}

          {step === 'processing' && (
            <ImportProgress
              fileName={selectedFile?.name || 'document'}
              uploadPercent={uploadPercent}
              stage={progressStage}
              aiConfigured={Boolean(importStatus?.aiConfigured)}
            />
          )}

          {step === 'review' && (
            <ProductExtractionReview
              fileInfo={fileInfo}
              aiInfo={aiInfo}
              parseWarnings={parseWarnings}
              products={products}
              selectedIds={selectedIds}
              savedMap={savedMap}
              onToggleSelect={handleToggleSelect}
              onToggleSelectAllValid={handleToggleSelectAllValid}
              onUpdateProduct={handleUpdateProduct}
              onSetAllStatus={handleSetAllStatus}
              onRemoveProduct={handleRemoveProduct}
              onOpenInDrawer={handleOpenInDrawer}
              onBackToUpload={() => {
                setStep('upload');
                setErrorMessage(null);
              }}
              onCancel={handleClose}
              onBulkImport={handleBulkImport}
              isImporting={isImporting}
            />
          )}

          {step === 'summary' && (
            <ImportSummary
              results={importResults}
              onRetryFailed={() => setStep('review')}
              onDone={() => {
                if (onProductsImported) onProductsImported();
                handleClose();
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
}
