import db from '../../../../db/index.js';
import { checkDuplicateName } from '../products/dedupService.js';
import { VALID_CATEGORIES, VALID_GST_RATES } from './schemas.js';

const RECOMMENDED_FIELDS = ['brand', 'sku', 'mrp', 'costPrice', 'gstRate', 'stock', 'shortDescription'];

function findExistingBySku(sku) {
  if (!sku || !String(sku).trim()) return null;
  try {
    return db.prepare(`
      SELECT id, name, sku, brand, price, stock
      FROM products
      WHERE LOWER(sku) = LOWER(?) AND deleted_at IS NULL
      LIMIT 1
    `).get(String(sku).trim());
  } catch {
    return null;
  }
}

/**
 * Validate extracted products, detect missing fields, compute warnings/errors,
 * and check for both database and intra-file duplicates.
 */
export function validateExtractedProducts(products) {
  const seenSkusInFile = new Map();
  const validated = [];

  for (const rawProduct of products) {
    const p = { ...rawProduct };
    const errors = [...(p.errors || [])];
    const warnings = [...(p.warnings || [])];
    const missingFields = [];
    const duplicates = {
      skuConflict: null,
      similarProducts: []
    };

    // 1. Required fields
    if (!p.name || String(p.name).trim().length === 0) {
      errors.push('Product name is required.');
      missingFields.push('name');
    }

    const hasInvalidPriceInput = (p.invalidNumericFields || []).some((f) => f.field === 'price');
    if (hasInvalidPriceInput) {
      errors.push('Selling price is invalid (non-numeric value in source document).');
    } else if (p.price === null || p.price === undefined) {
      errors.push('Selling price is required.');
      missingFields.push('price');
    } else if (typeof p.price !== 'number' || !Number.isFinite(p.price) || p.price <= 0) {
      errors.push('Selling price must be a positive number.');
    }

    if (!p.category) {
      errors.push('Category is required — select one of TechBazaar’s catalog categories.');
      missingFields.push('category');
    } else if (!VALID_CATEGORIES.includes(p.category)) {
      errors.push(`Category "${p.category}" is not a valid TechBazaar category.`);
    }

    // 2. Numeric sanity checks
    if (p.mrp !== null && p.mrp !== undefined) {
      if (p.mrp <= 0) {
        errors.push('MRP must be a positive number.');
      } else if (typeof p.price === 'number' && p.price > 0 && p.mrp < p.price) {
        warnings.push(`MRP (₹${p.mrp}) is lower than Selling Price (₹${p.price}).`);
      }
    }

    if (p.costPrice !== null && p.costPrice !== undefined) {
      if (p.costPrice < 0) {
        errors.push('Cost price cannot be negative.');
      } else if (typeof p.price === 'number' && p.price > 0 && p.costPrice > p.price) {
        warnings.push(`Cost price (₹${p.costPrice}) exceeds Selling Price (₹${p.price}).`);
      }
    }

    if (p.stock !== null && p.stock !== undefined) {
      if (!Number.isInteger(p.stock) || p.stock < 0) {
        errors.push('Stock quantity must be a non-negative whole number.');
      }
    }

    if (p.gstRate !== null && p.gstRate !== undefined && !VALID_GST_RATES.includes(p.gstRate)) {
      warnings.push(`GST rate ${p.gstRate}% is not a standard Indian GST slab (0, 5, 12, 18, 28%).`);
    }

    // 3. Recommended missing fields
    for (const field of RECOMMENDED_FIELDS) {
      const val = p[field];
      if (val === null || val === undefined || val === '') {
        missingFields.push(field);
      }
    }

    // 4. Duplicate SKU detection (DB + intra-file)
    if (p.sku && String(p.sku).trim()) {
      const normalizedSku = String(p.sku).trim().toLowerCase();
      const dbMatch = findExistingBySku(p.sku);
      if (dbMatch) {
        duplicates.skuConflict = {
          type: 'database',
          existingId: dbMatch.id,
          existingName: dbMatch.name,
          sku: dbMatch.sku
        };
        errors.push(`SKU "${p.sku}" already exists in catalog (${dbMatch.name}).`);
      } else if (seenSkusInFile.has(normalizedSku)) {
        const firstTempId = seenSkusInFile.get(normalizedSku);
        duplicates.skuConflict = {
          type: 'file',
          existingTempId: firstTempId,
          sku: p.sku
        };
        errors.push(`Duplicate SKU "${p.sku}" appears multiple times in this upload.`);
      } else {
        seenSkusInFile.set(normalizedSku, p.tempId);
      }
    }

    // 5. Similar product name/brand detection via existing dedupService
    if (p.name && String(p.name).trim().length >= 3) {
      try {
        const dupCheck = checkDuplicateName(String(p.name).trim(), p.brand || '');
        if (dupCheck.exists && dupCheck.matches.length > 0) {
          duplicates.similarProducts = dupCheck.matches.map((m) => ({
            id: m.id,
            name: m.name,
            brand: m.brand,
            sku: m.sku,
            similarity: m.similarity,
            reason: m.reason
          }));
          warnings.push(`Similar catalog product found: "${dupCheck.matches[0].name}" (${dupCheck.matches[0].sku}).`);
        }
      } catch {
        // Ignore dedup lookup errors on minimal test DBs
      }
    }

    // 6. Status badge calculation
    let validationStatus = 'green';
    if (errors.length > 0) {
      validationStatus = 'red';
    } else if (
      warnings.length > 0 ||
      missingFields.length > 0 ||
      (p.aiSuggestedFields && p.aiSuggestedFields.length > 0) ||
      (typeof p.confidence === 'number' && p.confidence < 0.75)
    ) {
      validationStatus = 'yellow';
    }

    const { invalidNumericFields: _invalidNumericFields, rawCategory: _rawCategory, ...cleanProduct } = p;
    validated.push({
      ...cleanProduct,
      status: 'draft',
      errors,
      warnings,
      missingFields: Array.from(new Set(missingFields)),
      duplicates,
      validationStatus
    });
  }

  const summary = {
    total: validated.length,
    valid: validated.filter((p) => p.validationStatus === 'green').length,
    needsReview: validated.filter((p) => p.validationStatus === 'yellow').length,
    invalid: validated.filter((p) => p.validationStatus === 'red').length
  };

  return { products: validated, summary };
}
