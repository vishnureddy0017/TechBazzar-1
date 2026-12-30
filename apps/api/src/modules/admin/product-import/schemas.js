import { z } from 'zod';

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_ROWS_PER_FILE = 200;
export const SUPPORTED_EXTENSIONS = ['.xlsx', '.csv', '.pdf'];

export const VALID_CATEGORIES = [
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

export const VALID_GST_RATES = [0, 5, 12, 18, 28];

const nullableNumber = z.preprocess((val) => {
  if (val === '' || val === undefined || val === null) return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}, z.number().nullable());

const nullableString = z.preprocess((val) => {
  if (val === undefined || val === null) return null;
  const s = String(val).trim();
  return s.length > 0 ? s : null;
}, z.string().nullable());

export const aiVariantSchema = z.object({
  name: z.string().min(1).max(120),
  sku: nullableString.optional().default(null),
  price: nullableNumber.optional().default(null),
  stock: nullableNumber.optional().default(null)
});

export const aiProductSchema = z.object({
  rowIndex: z.number().int().nonnegative().optional(),
  name: nullableString.optional().default(null),
  brand: nullableString.optional().default(null),
  category: nullableString.optional().default(null),
  sku: nullableString.optional().default(null),
  shortDescription: nullableString.optional().default(null),
  price: nullableNumber.optional().default(null),
  originalPrice: nullableNumber.optional().default(null),
  mrp: nullableNumber.optional().default(null),
  costPrice: nullableNumber.optional().default(null),
  gstRate: nullableNumber.optional().default(null),
  isTaxInclusive: z.boolean().nullable().optional().default(null),
  moq: nullableNumber.optional().default(null),
  packSize: nullableNumber.optional().default(null),
  tier1Price: nullableNumber.optional().default(null),
  tier2Price: nullableNumber.optional().default(null),
  tier3Price: nullableNumber.optional().default(null),
  suggestedRetailPrice: nullableNumber.optional().default(null),
  stock: nullableNumber.optional().default(null),
  lowStockThreshold: nullableNumber.optional().default(null),
  supplier: nullableString.optional().default(null),
  specs: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional().default({}),
  variants: z.array(aiVariantSchema).optional().default([]),
  seo: z.object({
    title: z.string().optional().default(''),
    description: z.string().optional().default('')
  }).optional().default({ title: '', description: '' }),
  confidence: z.number().min(0).max(1).optional().default(0.8),
  warnings: z.array(z.string()).optional().default([]),
  suggestedFields: z.array(z.string()).optional().default([]),
  page: z.number().int().positive().nullable().optional().default(null)
});

export const aiExtractionResponseSchema = z.object({
  products: z.array(aiProductSchema).default([])
});
