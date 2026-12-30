import { VALID_CATEGORIES, VALID_GST_RATES } from './schemas.js';

const HEADER_SYNONYMS = {
  name: [
    'product name', 'name', 'item', 'item name', 'product title', 'title',
    'product', 'model name', 'item title', 'product_name', 'item_name'
  ],
  brand: [
    'brand', 'brand name', 'manufacturer', 'make', 'oem', 'company', 'brand_name'
  ],
  category: [
    'category', 'product category', 'cat', 'type', 'department', 'segment', 'product_category'
  ],
  sku: [
    'sku', 'product code', 'item code', 'code', 'part number', 'part no',
    'model number', 'model no', 'sku code', 'product_code', 'item_code', 'ean', 'upc', 'barcode'
  ],
  shortDescription: [
    'short description', 'description', 'product description', 'summary',
    'highlights', 'features', 'overview', 'details', 'short_description'
  ],
  price: [
    'selling price', 'sale price', 'price', 'unit price', 'offer price',
    'dealer price', 'dp', 'rate', 'sp', 'retail price', 'selling_price', 'b2c price', 'net price'
  ],
  mrp: [
    'mrp', 'max retail price', 'maximum retail price', 'list price',
    'strike price', 'original price', 'msrp', 'original_price', 'retail mrp'
  ],
  costPrice: [
    'cost price', 'cost', 'purchase price', 'buy price', 'landing cost',
    'cp', 'cost_price', 'wholesale cost'
  ],
  gstRate: [
    'gst', 'gst rate', 'gst %', 'gst percentage', 'tax', 'tax rate', 'tax %', 'igst', 'gst_rate'
  ],
  isTaxInclusive: [
    'tax inclusive', 'gst inclusive', 'inclusive of tax', 'is_tax_inclusive', 'price inclusive of gst'
  ],
  stock: [
    'stock', 'available quantity', 'available qty', 'qty', 'quantity',
    'inventory', 'available stock', 'in stock', 'units', 'stock qty', 'stock_quantity'
  ],
  lowStockThreshold: [
    'low stock', 'low stock threshold', 'reorder level', 'min stock', 'low_stock_threshold'
  ],
  moq: [
    'moq', 'min order qty', 'minimum order quantity', 'min qty', 'minimum order'
  ],
  packSize: [
    'pack size', 'case pack', 'master carton', 'carton qty', 'step size', 'pack_size'
  ],
  tier1Price: ['tier 1 price', 'tier1 price', 'tier1_price', 'wholesale price', 'b2b price'],
  tier2Price: ['tier 2 price', 'tier2 price', 'tier2_price', '50+ price'],
  tier3Price: ['tier 3 price', 'tier3 price', 'tier3_price', '100+ price'],
  suggestedRetailPrice: ['suggested retail price', 'srp', 'reseller msrp', 'suggested_retail_price'],
  supplier: ['supplier', 'vendor', 'distributor', 'wholesaler', 'supplier name'],
  image: ['image', 'image url', 'photo', 'thumbnail', 'picture', 'primary image', 'image_url'],
  images: ['images', 'image urls', 'gallery', 'gallery images'],
  status: ['status', 'catalog status']
};

const CATEGORY_ALIASES = {
  'earbud': 'Earbuds',
  'earbuds': 'Earbuds',
  'tws': 'Earbuds',
  'true wireless': 'Earbuds',
  'in-ear': 'Earbuds',
  'earphones': 'Earbuds',
  'headphone': 'Headphones',
  'headphones': 'Headphones',
  'headset': 'Headphones',
  'over-ear': 'Headphones',
  'smartwatch': 'Smartwatches',
  'smartwatches': 'Smartwatches',
  'smart watch': 'Smartwatches',
  'watch': 'Smartwatches',
  'wearable': 'Smartwatches',
  'fitness band': 'Smartwatches',
  'speaker': 'Speakers',
  'speakers': 'Speakers',
  'soundbar': 'Speakers',
  'bluetooth speaker': 'Speakers',
  'audio': 'Speakers',
  'smartphone': 'Smartphones',
  'smartphones': 'Smartphones',
  'mobile': 'Smartphones',
  'phone': 'Smartphones',
  'laptop': 'Laptops',
  'laptops': 'Laptops',
  'notebook': 'Laptops',
  'macbook': 'Laptops',
  'power bank': 'Power Banks',
  'power banks': 'Power Banks',
  'powerbank': 'Power Banks',
  'charger': 'Chargers and Cables',
  'chargers': 'Chargers and Cables',
  'cable': 'Chargers and Cables',
  'cables': 'Chargers and Cables',
  'chargers and cables': 'Chargers and Cables',
  'chargers & cables': 'Chargers and Cables',
  'adapter': 'Chargers and Cables',
  'accessory': 'Accessories',
  'accessories': 'Accessories',
  'case': 'Accessories',
  'cover': 'Accessories',
  'stand': 'Accessories',
  'hub': 'Accessories',
  'camera': 'Cameras and CCTV',
  'cameras': 'Cameras and CCTV',
  'cctv': 'Cameras and CCTV',
  'cameras and cctv': 'Cameras and CCTV',
  'cameras & cctv': 'Cameras and CCTV',
  'security camera': 'Cameras and CCTV',
  'gaming': 'Gaming',
  'gaming mouse': 'Gaming',
  'gaming keyboard': 'Gaming',
  'controller': 'Gaming'
};

export function normalizeHeaderName(header) {
  return String(header || '')
    .toLowerCase()
    .replace(/[()[\]{}]/g, ' ')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function resolveFieldFromHeader(header) {
  const norm = normalizeHeaderName(header);
  if (!norm) return null;

  for (const [field, synonyms] of Object.entries(HEADER_SYNONYMS)) {
    if (synonyms.includes(norm)) {
      return field;
    }
  }

  // Secondary stripped-symbol check (e.g. "Selling Price (INR)" -> "selling price")
  const stripped = norm.replace(/\b(inr|rs|rupees|₹|qty|nos|pcs)\b/g, '').replace(/\s+/g, ' ').trim();
  if (stripped && stripped !== norm) {
    for (const [field, synonyms] of Object.entries(HEADER_SYNONYMS)) {
      if (synonyms.includes(stripped)) {
        return field;
      }
    }
  }

  return null;
}

export function parseNumericValue(raw) {
  if (raw === null || raw === undefined || raw === '') {
    return { value: null, invalid: false };
  }
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? { value: raw, invalid: false } : { value: null, invalid: true };
  }
  const str = String(raw).trim();
  if (!str) return { value: null, invalid: false };

  // Reject explicit N/A / TBD markers as missing rather than invalid
  if (/^(n\/a|na|tbd|null|none|-|—)$/i.test(str)) {
    return { value: null, invalid: false };
  }

  // Strip currency prefixes, commas, trailing "/-" and percent signs
  const cleaned = str
    .replace(/^(inr|rs\.?|₹)\s*/i, '')
    .replace(/\/-\s*$/, '')
    .replace(/%$/, '')
    .replace(/,/g, '')
    .trim();

  if (!/^-?\d+(\.\d+)?$/.test(cleaned)) {
    return { value: null, invalid: true, raw: str };
  }

  const num = Number(cleaned);
  return Number.isFinite(num) ? { value: num, invalid: false } : { value: null, invalid: true, raw: str };
}

export function parseBooleanValue(raw, defaultValue = null) {
  if (raw === null || raw === undefined || raw === '') return defaultValue;
  if (typeof raw === 'boolean') return raw;
  const s = String(raw).trim().toLowerCase();
  if (['true', 'yes', 'y', '1', 'inclusive', 'incl'].includes(s)) return true;
  if (['false', 'no', 'n', '0', 'exclusive', 'excl'].includes(s)) return false;
  return defaultValue;
}

export function matchCategory(rawCategory) {
  if (!rawCategory) return null;
  const s = String(rawCategory).trim();
  if (!s) return null;

  const exact = VALID_CATEGORIES.find((c) => c.toLowerCase() === s.toLowerCase());
  if (exact) return exact;

  const lower = s.toLowerCase();
  if (CATEGORY_ALIASES[lower]) return CATEGORY_ALIASES[lower];

  for (const [alias, canonical] of Object.entries(CATEGORY_ALIASES)) {
    if (lower.includes(alias)) {
      return canonical;
    }
  }
  return null;
}

export function sanitizeImageUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/images/')) return trimmed;
  try {
    const u = new URL(trimmed);
    if (u.protocol === 'https:' || u.protocol === 'http:') {
      return u.toString();
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Deterministically map a parsed spreadsheet row to a normalized TechBazaar import product.
 */
export function mapRowDeterministically(rowEntry, index) {
  const { rawRow, source } = rowEntry;
  const warnings = [];
  const invalidNumericFields = [];
  const specs = {};

  const mapped = {
    tempId: `imp-${index + 1}`,
    name: null,
    brand: null,
    category: null,
    sku: null,
    shortDescription: null,
    status: 'draft',
    image: null,
    images: [],
    price: null,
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
    confidence: 0.9,
    aiSuggestedFields: [],
    warnings: [],
    errors: [],
    missingFields: [],
    invalidNumericFields: [],
    rawCategory: null,
    source
  };

  const numericFields = new Set([
    'price', 'mrp', 'costPrice', 'gstRate', 'stock', 'lowStockThreshold',
    'moq', 'packSize', 'tier1Price', 'tier2Price', 'tier3Price', 'suggestedRetailPrice'
  ]);

  for (const [header, val] of Object.entries(rawRow)) {
    if (val === null || val === undefined || String(val).trim() === '') continue;

    const field = resolveFieldFromHeader(header);
    if (!field) {
      specs[header.trim()] = String(val).trim();
      continue;
    }

    if (numericFields.has(field)) {
      const parsed = parseNumericValue(val);
      if (parsed.invalid) {
        invalidNumericFields.push({ field, raw: parsed.raw || String(val), header });
        warnings.push(`Invalid numeric value "${val}" in column "${header}" for ${field}.`);
      } else if (parsed.value !== null) {
        if (field === 'gstRate' && !VALID_GST_RATES.includes(parsed.value)) {
          warnings.push(`Unusual GST rate ${parsed.value}% (standard slabs: 0, 5, 12, 18, 28%).`);
        }
        mapped[field] = parsed.value;
      }
      continue;
    }

    if (field === 'isTaxInclusive') {
      const b = parseBooleanValue(val, true);
      if (b !== null) mapped.isTaxInclusive = b;
      continue;
    }

    if (field === 'category') {
      mapped.rawCategory = String(val).trim();
      const matched = matchCategory(val);
      if (matched) {
        mapped.category = matched;
      } else {
        warnings.push(`Unrecognized category "${val}" — please select a TechBazaar category.`);
      }
      continue;
    }

    if (field === 'image') {
      const cleanUrl = sanitizeImageUrl(String(val));
      if (cleanUrl) {
        mapped.image = cleanUrl;
        if (!mapped.images.includes(cleanUrl)) mapped.images.unshift(cleanUrl);
      } else {
        warnings.push(`Ignored invalid image path/URL "${val}".`);
      }
      continue;
    }

    if (field === 'images') {
      const parts = String(val).split(/[,;\n]/).map((s) => s.trim()).filter(Boolean);
      for (const part of parts) {
        const cleanUrl = sanitizeImageUrl(part);
        if (cleanUrl && !mapped.images.includes(cleanUrl)) {
          mapped.images.push(cleanUrl);
        }
      }
      if (!mapped.image && mapped.images.length > 0) {
        mapped.image = mapped.images[0];
      }
      continue;
    }

    if (field === 'status') {
      // AI/document imports always default to draft unless explicitly changed on review
      continue;
    }

    // Standard string fields
    mapped[field] = String(val).trim();
  }

  if (mapped.mrp !== null && mapped.originalPrice === null) {
    mapped.originalPrice = mapped.mrp;
  }

  mapped.specs = specs;
  mapped.warnings = warnings;
  mapped.invalidNumericFields = invalidNumericFields;

  return mapped;
}
