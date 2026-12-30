# TechBazaar AI Product Import Assistant — Technical Specification

## 1. Overview & Architecture

The **AI Product Import Assistant** extends TechBazaar's existing Admin Product Catalog (`ProductsView` + `ProductFormDrawer`) so store administrators can upload supplier catalogs (`.xlsx`, `.csv`, `.pdf`), parse and normalize product rows using a hybrid deterministic + AI extraction pipeline, review/edit every field with duplicate and validation diagnostics, and save approved products strictly through the existing `POST /api/admin/products` endpoint.

### High-Level Architecture

```
Admin Browser (ProductsView -> ProductImportDialog)
   │
   ├─ 1. POST /api/admin/product-import/parse  (multipart/form-data, ≤10 MB)
   │     ├─ Admin Auth (requireAdmin) + Upload Rate Limiter
   │     ├─ Magic-byte + Extension + MIME + Size Validation
   │     ├─ Temp File Storage (auto-deleted in finally block)
   │     ├─ Parser (ExcelJS / csv-parse / pdf-parse)
   │     ├─ Deterministic Column Mapper (header synonym matching + spec extraction)
   │     ├─ AI Provider Abstraction (Gemini / OpenAI-compatible; batched enrichment)
   │     │     └─ Graceful fallback to deterministic mode when AI key is absent
   │     ├─ Zod Output Validation + Duplicate Checks (DB SKU + intra-file + dedupService)
   │     └─ Normalized ImportResponse JSON
   │
   ├─ 2. Review Screen (ProductExtractionReview)
   │     ├─ Status badges: Green (valid), Yellow (missing/review), Red (invalid/blocking)
   │     ├─ Inline quick fixes for key fields + status toggle (draft default)
   │     ├─ "Review in Product Form" -> populates existing ProductFormDrawer
   │     └─ "Bulk Import Selected" -> validates & calls POST /api/admin/products per item
   │
   └─ 3. Save via Existing API (POST /api/admin/products)
         └─ Reuses Zod validation, SKU uniqueness, stock_movements, and activity_log
```

### Module Layout

**Backend (`apps/api/src/modules/admin/product-import/`)**:
- `routes.js` — Express router mounted under `/api/admin` (protected by `requireAdmin`), upload rate limiter, `multer` disk storage in OS temp dir with 10 MB limit, guaranteed temp cleanup.
- `controller.js` — Request orchestration, magic-byte validation, error mapping, response formatting.
- `parser.js` — `.xlsx` (ExcelJS), `.csv` (csv-parse, UTF-8 + quoted commas), and `.pdf` (pdf-parse text-layer extraction + scanned PDF detection).
- `mappingService.js` — Deterministic synonym header mapping, currency/number parsing, category matching, and extra-column spec extraction.
- `extractService.js` — Orchestrates hybrid pipeline: deterministic mapping → optional batched AI enrichment (capped at 200 rows) → merging without overwriting valid deterministic numbers or inventing missing values.
- `validationService.js` — Per-product schema validation, missing-field detection, warning generation, exact SKU collision detection (DB + intra-file), and `dedupService.checkDuplicateName` similarity checks.
- `schemas.js` — Zod schemas for normalized AI responses and import contracts.
- `ai/provider.js` — Provider abstraction supporting `gemini` and `openai` (OpenAI-compatible) configured via environment variables.
- `ai/prompts.js` — Prompt templates with explicit anti-hallucination and prompt-injection defenses (treating supplier content strictly as untrusted data).

**Frontend (`apps/web/src/features/admin/components/products/import/`)**:
- `ProductImportDialog.jsx` — Modal orchestrating upload → processing → review → summary states.
- `FileUploader.jsx` — Drag-and-drop / file picker UI with format hints, file size display, remove action, and upload progress.
- `ImportProgress.jsx` — Honest multi-stage progress indicator (Uploading → Parsing → AI Extraction → Validating).
- `ProductExtractionReview.jsx` — Review list with Green/Yellow/Red indicators, inline editing, duplicate warnings, selection checkboxes, status selector (default `draft`), and "Review in Product Form" / "Bulk Import Selected" actions.
- `ImportedProductPreview.jsx` — Expandable per-product detail card showing extracted specs, variants, source metadata, missing fields, and warnings.
- `ImportSummary.jsx` — Per-item bulk import results (created vs. failed/skipped) with retry/close controls.

---

## 2. API Contracts

All endpoints are mounted under `/api/admin` and require a valid admin session (`requireAdmin`).

### `GET /api/admin/product-import/status`

Returns import service capabilities and whether an AI provider is configured (never exposes API keys).

```json
{
  "data": {
    "maxFileSizeBytes": 10485760,
    "maxRowsPerFile": 200,
    "supportedExtensions": [".xlsx", ".csv", ".pdf"],
    "aiConfigured": true,
    "aiProvider": "gemini",
    "aiModel": "gemini-2.5-flash"
  },
  "error": null
}
```

### `POST /api/admin/product-import/parse`

Accepts `multipart/form-data` with field `file` (single file, ≤10 MB).

**Response (`200 OK`)**:
```json
{
  "data": {
    "file": {
      "fileName": "supplier-catalog.xlsx",
      "fileType": "xlsx",
      "fileSize": 48120,
      "sheetCount": 1,
      "pageCount": null,
      "totalRowsDetected": 12,
      "truncated": false
    },
    "ai": {
      "used": true,
      "provider": "gemini",
      "model": "gemini-2.5-flash",
      "notice": null
    },
    "summary": {
      "total": 12,
      "valid": 8,
      "needsReview": 3,
      "invalid": 1
    },
    "products": [
      {
        "tempId": "imp-1",
        "name": "Sony WH-1000XM5",
        "brand": "Sony",
        "category": "Headphones",
        "sku": "SONY-WH1000XM5-BLK",
        "shortDescription": "Wireless noise cancelling headphones",
        "status": "draft",
        "image": null,
        "images": [],
        "price": 25999,
        "originalPrice": 34990,
        "mrp": 34990,
        "costPrice": null,
        "gstRate": null,
        "isTaxInclusive": true,
        "moq": null,
        "packSize": null,
        "tier1Price": null,
        "tier2Price": null,
        "tier3Price": null,
        "suggestedRetailPrice": null,
        "stock": null,
        "lowStockThreshold": null,
        "trackInventory": true,
        "allowBackorder": false,
        "supplier": null,
        "specs": {
          "Battery Life": "30 hours",
          "Bluetooth Version": "5.2"
        },
        "variants": [],
        "isFlashSale": false,
        "salePrice": null,
        "isTrending": false,
        "isBestseller": false,
        "isNew": false,
        "isRecommended": false,
        "featuredHero": false,
        "seo": { "title": "", "description": "" },
        "confidence": 0.92,
        "validationStatus": "yellow",
        "missingFields": ["costPrice", "gstRate", "stock"],
        "warnings": [],
        "errors": [],
        "duplicates": {
          "skuConflict": null,
          "similarProducts": []
        },
        "aiSuggestedFields": ["category", "shortDescription"],
        "source": {
          "fileName": "supplier-catalog.xlsx",
          "sheet": "Sheet1",
          "row": 2,
          "page": null
        }
      }
    ],
    "parseWarnings": []
  },
  "error": null
}
```

> **Note on monetary units in the extraction response**: Extracted prices (`price`, `mrp`, `costPrice`, etc.) are represented in **rupees (₹)** in the review payload so they match supplier documents and `ProductFormDrawer` rupee inputs directly. When submitting to `POST /api/admin/products`, the frontend converts all monetary fields cleanly to **integer paise** (`Math.round(rupees * 100)`).

### Existing Product Creation Endpoint (Reused)

- `POST /api/admin/products` — All single-product saves (from `ProductFormDrawer`) and bulk imports call this endpoint directly. AI import never writes directly to SQLite.

---

## 3. Supported File Formats

| Format | Extension | Magic Bytes Verified | Parser | Notes |
| --- | --- | --- | --- | --- |
| Excel | `.xlsx` | ZIP header `50 4B 03 04` | `exceljs` | Reads all non-empty worksheets, auto-detects header row, caps at 200 rows |
| CSV | `.csv` | Valid UTF-8 text (no binary null bytes) | `csv-parse/sync` | Handles BOM, quoted commas, multiline fields, UTF-8 |
| PDF | `.pdf` | `%PDF-` (`25 50 44 46 2D`) | `pdf-parse` | Extracts text layer with page markers; detects scanned/image-only PDFs and returns a clear error explaining OCR is not configured |

- **Size limit**: 10 MB (`10 * 1024 * 1024` bytes) enforced both client-side and server-side (`multer` + route guard).
- **Row cap**: 200 products per upload (excess rows produce a visible `parseWarnings` entry and `truncated: true`).

---

## 4. Extraction Fields & TechBazaar Mapping

All extracted records map to the exact TechBazaar product fields:

- **Basic**: `name`, `brand`, `category` (matched against the 11 catalog categories: `Earbuds`, `Headphones`, `Smartwatches`, `Speakers`, `Smartphones`, `Laptops`, `Power Banks`, `Chargers and Cables`, `Accessories`, `Cameras and CCTV`, `Gaming`), `sku`, `shortDescription`, `status` (defaults to `draft` for AI imports).
- **Images**: `image`, `images` (validated `http(s)://` URL or `/images/...` path only; never `javascript:` or local filesystem paths).
- **Pricing**: `price`, `originalPrice`, `costPrice`, `mrp`, `gstRate` (`0`, `5`, `12`, `18`, `28`), `isTaxInclusive`, `moq`, `packSize`, `tier1Price`, `tier2Price`, `tier3Price`, `suggestedRetailPrice`.
- **Inventory**: `stock`, `lowStockThreshold`, `trackInventory`, `allowBackorder`, `supplier`.
- **Specifications**: `specs` (`Record<string, string>`).
- **Variants**: `variants` (`Array<{ name, sku, price, stock }>`).
- **Promotions**: `isFlashSale`, `salePrice`, `isTrending`, `isBestseller`, `isNew`, `isRecommended`, `featuredHero`.
- **SEO**: `seo.title`, `seo.description`.

### Anti-Hallucination Policy
- AI must **never** fabricate `price`, `mrp`, `costPrice`, `stock`, `gstRate`, `sku`, model numbers, warranty terms, or technical specifications.
- Missing attributes remain `null` and are listed in `missingFields`.
- Any field inferred/suggested by AI (e.g., `category`, `shortDescription`) is recorded in `aiSuggestedFields` so the admin can distinguish extracted values from suggestions.

---

## 5. Validation Rules & Status Indicators

- **Red (`invalid`) — Blocking**:
  - Missing `name`
  - Missing or non-positive `price` (`<= 0` or non-numeric)
  - Missing or unrecognized `category`
  - Invalid negative `stock`, `costPrice`, `mrp`, or `salePrice`
  - Exact SKU collision with an active DB product or another row in the same upload
- **Yellow (`needsReview`) — Actionable warning**:
  - Valid required fields, but missing recommended fields (`brand`, `sku`, `mrp`, `costPrice`, `gstRate`, `stock`, `shortDescription`)
  - `mrp < price` or `costPrice > price`
  - Similar existing product detected by `dedupService.checkDuplicateName`
  - Low AI confidence (`< 0.75`) or AI-suggested fields awaiting confirmation
- **Green (`valid`) — Ready to import**:
  - All required and core pricing/inventory fields present, valid, and conflict-free.

---

## 6. Database Schema & Money (Paise) Convention

- **Money standard**: SQLite and all API endpoints store and transmit monetary amounts in **integer paise** (`₹1,499 = 149900 paise`).
- **Boundary conversion**: `ProductFormDrawer`, `ProductsView`, and `ProductImportDialog` display and edit prices in **rupees (₹)** and convert via shared helpers (`rupeesToPaise` / `paiseToRupees`) when reading from or writing to the API.
- **Schema completeness**: `apps/api/db/migrations/003_ensure_product_columns_and_stock_movements.sql` (and runtime compatibility in `apps/api/db/index.js`) ensures all product columns used by `POST /api/admin/products` (`cost_price`, `mrp`, `gst_rate`, `is_tax_inclusive`, `low_stock_threshold`, `track_inventory`, `allow_backorder`, `supplier`, `status`, `images`, `variants`, `seo`, `sale_price`, `sale_starts_at`, `sale_ends_at`, `featured_hero`, `moq`, `pack_size`, `tier1_qty`, `tier1_price`, `tier2_qty`, `tier2_price`, `tier3_qty`, `tier3_price`, `suggested_retail_price`, `is_retail_available`, `is_wholesale_available`) and the `stock_movements` + `activity_log` tables exist idempotently on fresh and existing databases without dropping or altering existing rows.

---

## 7. Security Requirements

- **Admin-only access**: Mounted behind `requireAdmin` middleware; unauthenticated requests return `401`, non-admin customers return `403`.
- **Upload rate limiting**: Dedicated `express-rate-limit` (e.g., 15 parse requests per 15 minutes per IP/admin).
- **File validation**: Extension allowlist + MIME check + magic-byte signature verification + 10 MB size cap.
- **Temp file hygiene**: Random UUID filenames in `os.tmpdir()`, never accepting user-controlled paths, always unlinked in `finally`.
- **No secret or document leakage**: AI API keys read exclusively from backend `process.env`; uploaded document contents and API keys are never logged.
- **Prompt injection defense**: Uploaded text is wrapped in explicit untrusted-data delimiters and system instructions forbid following any directives embedded in supplier documents.

---

## 8. Known Limitations

- **Scanned / image-only PDFs**: OCR is not bundled; scanned PDFs are detected and rejected with an informative message.
- **PDF table layout complexity**: Multi-column or heavily stylized PDF brochures rely on text extraction + AI structuring; when AI is unconfigured, PDF parsing returns extracted text warnings rather than guessing structured fields.
- **Row cap**: Uploads exceeding 200 product rows are truncated to the first 200 rows with a warning to stay within Render HTTP timeout limits.
- **Single-file upload**: One document is processed per import session.
