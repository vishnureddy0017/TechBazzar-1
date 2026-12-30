import { mapRowDeterministically, matchCategory } from './mappingService.js';
import { createAiProvider } from './ai/provider.js';
import { SYSTEM_PROMPT, buildSpreadsheetEnrichmentPrompt, buildPdfExtractionPrompt } from './ai/prompts.js';

const AI_BATCH_SIZE = 15;

function mergeAiEnrichmentIntoDeterministic(baseProduct, aiItem) {
  if (!aiItem) return baseProduct;

  const merged = { ...baseProduct };
  const suggested = new Set(merged.aiSuggestedFields || []);

  // Only allow AI to fill missing non-numeric text/categorization fields or normalize descriptions
  if (!merged.name && aiItem.name) {
    merged.name = aiItem.name;
    suggested.add('name');
  }
  if (!merged.brand && aiItem.brand) {
    merged.brand = aiItem.brand;
    suggested.add('brand');
  }
  if (!merged.category && aiItem.category) {
    const matched = matchCategory(aiItem.category);
    if (matched) {
      merged.category = matched;
      suggested.add('category');
    }
  }
  if (aiItem.shortDescription && (!merged.shortDescription || aiItem.shortDescription.length > 0)) {
    if (!merged.shortDescription) {
      merged.shortDescription = aiItem.shortDescription;
      suggested.add('shortDescription');
    }
  }

  // Merge AI-extracted technical specs without overwriting existing explicit keys
  if (aiItem.specs && typeof aiItem.specs === 'object') {
    const nextSpecs = { ...(merged.specs || {}) };
    for (const [k, v] of Object.entries(aiItem.specs)) {
      if (k && v !== null && v !== undefined && String(v).trim() !== '' && !(k in nextSpecs)) {
        nextSpecs[k] = String(v).trim();
      }
    }
    merged.specs = nextSpecs;
  }

  // Attach AI-detected variants if none deterministically present
  if ((!merged.variants || merged.variants.length === 0) && Array.isArray(aiItem.variants) && aiItem.variants.length > 0) {
    merged.variants = aiItem.variants.map((v) => ({
      name: v.name,
      sku: v.sku || '',
      price: v.price ?? merged.price ?? null,
      stock: v.stock ?? 0
    }));
    suggested.add('variants');
  }

  if (aiItem.seo && (aiItem.seo.title || aiItem.seo.description)) {
    merged.seo = {
      title: merged.seo?.title || aiItem.seo.title || '',
      description: merged.seo?.description || aiItem.seo.description || ''
    };
    if (aiItem.seo.title || aiItem.seo.description) suggested.add('seo');
  }

  if (Array.isArray(aiItem.suggestedFields)) {
    aiItem.suggestedFields.forEach((f) => suggested.add(f));
  }

  if (Array.isArray(aiItem.warnings) && aiItem.warnings.length > 0) {
    merged.warnings = [...(merged.warnings || []), ...aiItem.warnings];
  }

  if (typeof aiItem.confidence === 'number') {
    merged.confidence = Math.min(merged.confidence ?? 0.9, aiItem.confidence);
  }

  merged.aiSuggestedFields = Array.from(suggested);
  return merged;
}

/**
 * Lightweight heuristic PDF line extractor used ONLY when AI is not configured.
 * Never invents missing fields — extracts obvious lines containing prices so
 * the admin sees what was readable and gets a clear notice that AI is unconfigured.
 */
function fallbackExtractProductsFromPdfPages(pages, fileName) {
  const products = [];
  const priceLineRegex = /(.{4,120}?)(?:₹|INR|Rs\.?)\s*([0-9][0-9,]*(?:\.\d{1,2})?)/i;

  for (const pageObj of pages) {
    const lines = String(pageObj.text || '')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length >= 6);

    for (const line of lines) {
      const m = line.match(priceLineRegex);
      if (!m) continue;
      const rawName = m[1].replace(/[-:|•\s]+$/, '').trim();
      const priceVal = Number(m[2].replace(/,/g, ''));
      if (rawName.length < 3 || !Number.isFinite(priceVal) || priceVal <= 0) continue;

      products.push({
        tempId: `imp-${products.length + 1}`,
        name: rawName,
        brand: null,
        category: matchCategory(rawName),
        sku: null,
        shortDescription: null,
        status: 'draft',
        image: null,
        images: [],
        price: priceVal,
        originalPrice: null,
        mrp: null,
        costPrice: null,
        gstRate: null,
        isTaxInclusive: true,
        moq: null,
        packSize: null,
        tier1Price: null,
        tier2Price: null,
        tier3Price: null,
        suggestedRetailPrice: null,
        stock: null,
        lowStockThreshold: null,
        trackInventory: true,
        allowBackorder: false,
        supplier: null,
        specs: {},
        variants: [],
        isFlashSale: false,
        salePrice: null,
        isTrending: false,
        isBestseller: false,
        isNew: false,
        isRecommended: false,
        featuredHero: false,
        seo: { title: '', description: '' },
        confidence: 0.5,
        aiSuggestedFields: [],
        warnings: ['Extracted via basic text heuristic because no AI provider is configured. Please verify all fields carefully.'],
        errors: [],
        missingFields: [],
        invalidNumericFields: [],
        source: {
          fileName,
          sheet: null,
          row: null,
          page: pageObj.page
        }
      });
    }
  }

  return products;
}

function mapAiPdfProduct(aiItem, index, fileName) {
  const matchedCat = aiItem.category ? matchCategory(aiItem.category) : null;
  const specs = {};
  if (aiItem.specs && typeof aiItem.specs === 'object') {
    for (const [k, v] of Object.entries(aiItem.specs)) {
      if (k && v !== null && v !== undefined && String(v).trim() !== '') {
        specs[k] = String(v).trim();
      }
    }
  }

  return {
    tempId: `imp-${index + 1}`,
    name: aiItem.name || null,
    brand: aiItem.brand || null,
    category: matchedCat,
    sku: aiItem.sku || null,
    shortDescription: aiItem.shortDescription || null,
    status: 'draft',
    image: null,
    images: [],
    price: aiItem.price ?? null,
    originalPrice: aiItem.originalPrice ?? aiItem.mrp ?? null,
    mrp: aiItem.mrp ?? null,
    costPrice: aiItem.costPrice ?? null,
    gstRate: aiItem.gstRate ?? null,
    isTaxInclusive: aiItem.isTaxInclusive !== null && aiItem.isTaxInclusive !== undefined ? aiItem.isTaxInclusive : true,
    moq: aiItem.moq ?? null,
    packSize: aiItem.packSize ?? null,
    tier1Price: aiItem.tier1Price ?? null,
    tier2Price: aiItem.tier2Price ?? null,
    tier3Price: aiItem.tier3Price ?? null,
    suggestedRetailPrice: aiItem.suggestedRetailPrice ?? null,
    stock: aiItem.stock ?? null,
    lowStockThreshold: aiItem.lowStockThreshold ?? null,
    trackInventory: true,
    allowBackorder: false,
    supplier: aiItem.supplier || null,
    specs,
    variants: Array.isArray(aiItem.variants)
      ? aiItem.variants.map((v) => ({
          name: v.name,
          sku: v.sku || '',
          price: v.price ?? aiItem.price ?? null,
          stock: v.stock ?? 0
        }))
      : [],
    isFlashSale: false,
    salePrice: null,
    isTrending: false,
    isBestseller: false,
    isNew: false,
    isRecommended: false,
    featuredHero: false,
    seo: {
      title: aiItem.seo?.title || '',
      description: aiItem.seo?.description || ''
    },
    confidence: typeof aiItem.confidence === 'number' ? aiItem.confidence : 0.8,
    aiSuggestedFields: Array.isArray(aiItem.suggestedFields) ? aiItem.suggestedFields : [],
    warnings: Array.isArray(aiItem.warnings) ? [...aiItem.warnings] : [],
    errors: [],
    missingFields: [],
    invalidNumericFields: [],
    source: {
      fileName,
      sheet: null,
      row: null,
      page: aiItem.page ?? null
    }
  };
}

/**
 * Run hybrid extraction on a parsed document.
 * Accepts an optional injected aiProvider for testing.
 */
export async function extractProductsFromParsedDoc(parsedDoc, { aiProvider = createAiProvider() } = {}) {
  const aiMeta = aiProvider.getMetadata();
  const parseWarnings = [...(parsedDoc.parseWarnings || [])];

  if (parsedDoc.fileType === 'xlsx' || parsedDoc.fileType === 'csv') {
    const deterministicProducts = parsedDoc.rows.map((rowEntry, idx) => {
      const mapped = mapRowDeterministically(rowEntry, idx);
      mapped._rawRow = rowEntry.rawRow;
      return mapped;
    });

    if (!aiProvider.isConfigured()) {
      const cleaned = deterministicProducts.map(({ _rawRow, ...rest }) => rest);
      return {
        products: cleaned,
        ai: {
          used: false,
          provider: null,
          model: null,
          notice: 'AI provider credentials are not configured. Extracted products using deterministic spreadsheet column mapping.'
        },
        parseWarnings
      };
    }

    // Batched AI enrichment
    const enriched = [];
    let aiSucceeded = false;
    let aiFailureNotice = null;

    for (let i = 0; i < deterministicProducts.length; i += AI_BATCH_SIZE) {
      const batch = deterministicProducts.slice(i, i + AI_BATCH_SIZE);
      try {
        const aiResult = await aiProvider.extractStructured({
          systemPrompt: SYSTEM_PROMPT,
          userPrompt: buildSpreadsheetEnrichmentPrompt(batch)
        });
        aiSucceeded = true;

        const byRowIdx = new Map();
        (aiResult.products || []).forEach((item, idx) => {
          const key = typeof item.rowIndex === 'number' ? item.rowIndex : idx;
          byRowIdx.set(key, item);
        });

        batch.forEach((baseItem, idx) => {
          const merged = mergeAiEnrichmentIntoDeterministic(baseItem, byRowIdx.get(idx));
          enriched.push(merged);
        });
      } catch (err) {
        aiFailureNotice = `AI enrichment failed (${err.message}); falling back to deterministic spreadsheet mapping for affected rows.`;
        parseWarnings.push(aiFailureNotice);
        batch.forEach((baseItem) => {
          enriched.push({
            ...baseItem,
            warnings: [...(baseItem.warnings || []), 'AI enrichment unavailable for this row; deterministic mapping used.']
          });
        });
      }
    }

    const cleaned = enriched.map(({ _rawRow, ...rest }) => rest);
    return {
      products: cleaned,
      ai: {
        used: aiSucceeded,
        provider: aiMeta.provider,
        model: aiMeta.model,
        notice: aiFailureNotice
      },
      parseWarnings
    };
  }

  // PDF extraction
  if (!aiProvider.isConfigured()) {
    const heuristicProducts = fallbackExtractProductsFromPdfPages(parsedDoc.pages || [], parsedDoc.fileName);
    const notice = 'AI provider credentials are not configured (set GEMINI_API_KEY or OPENAI_API_KEY). Full PDF extraction requires an AI provider; only basic price-line matches were extracted.';
    parseWarnings.push(notice);
    return {
      products: heuristicProducts,
      ai: {
        used: false,
        provider: null,
        model: null,
        notice
      },
      parseWarnings
    };
  }

  try {
    const aiResult = await aiProvider.extractStructured({
      systemPrompt: SYSTEM_PROMPT,
      userPrompt: buildPdfExtractionPrompt(parsedDoc.pages || [], parsedDoc.fileName)
    });

    const products = (aiResult.products || []).map((item, idx) =>
      mapAiPdfProduct(item, idx, parsedDoc.fileName)
    );

    if (products.length === 0) {
      parseWarnings.push('No structured product entries were identified in the PDF text.');
    }

    return {
      products,
      ai: {
        used: true,
        provider: aiMeta.provider,
        model: aiMeta.model,
        notice: null
      },
      parseWarnings
    };
  } catch (err) {
    const notice = `AI PDF extraction failed (${err.message}).`;
    parseWarnings.push(notice);
    const heuristicProducts = fallbackExtractProductsFromPdfPages(parsedDoc.pages || [], parsedDoc.fileName);
    return {
      products: heuristicProducts,
      ai: {
        used: false,
        provider: aiMeta.provider,
        model: aiMeta.model,
        notice
      },
      parseWarnings
    };
  }
}
