import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import bcrypt from 'bcryptjs';

let app;
let db;
let adminCookie;
let customerCookie;
let tmpDir;

async function createSampleXlsx(filePath, rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Catalog');
  rows.forEach((r) => ws.addRow(r));
  await wb.xlsx.writeFile(filePath);
}

async function createSamplePdf(filePath, text) {
  await new Promise((resolve, reject) => {
    const doc = new PDFDocument();
    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', async () => {
      try {
        await fs.writeFile(filePath, Buffer.concat(chunks));
        resolve();
      } catch (e) {
        reject(e);
      }
    });
    doc.on('error', reject);
    if (text) {
      doc.fontSize(12).text(text);
    }
    doc.end();
  });
}

beforeAll(async () => {
  tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'tb-import-fixtures-'));
  process.env.TECHBAZAAR_DB_PATH = path.join(tmpDir, 'test-import.db');
  process.env.NODE_ENV = 'test';

  const dbMod = await import('../db/index.js');
  db = dbMod.default;
  const appMod = await import('../src/app.js');
  app = appMod.default;

  // Ensure deterministic admin & customer accounts for auth tests
  const adminHash = bcrypt.hashSync('AdminPass123!', 4);
  const custHash = bcrypt.hashSync('CustomerPass123!', 4);

  db.prepare(`
    INSERT INTO users (email, password_hash, name, role, must_change_password, token_version)
    VALUES ('import-admin@techbazaar.com', ?, 'Import Admin', 'admin', 0, 0)
    ON CONFLICT(email) DO UPDATE SET password_hash = excluded.password_hash, role = 'admin', must_change_password = 0
  `).run(adminHash);

  db.prepare(`
    INSERT INTO users (email, password_hash, name, role, must_change_password, token_version)
    VALUES ('import-customer@techbazaar.com', ?, 'Import Customer', 'customer', 0, 0)
    ON CONFLICT(email) DO UPDATE SET password_hash = excluded.password_hash, role = 'customer'
  `).run(custHash);

  const adminLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'import-admin@techbazaar.com', password: 'AdminPass123!' });
  adminCookie = adminLogin.headers['set-cookie'];

  const custLogin = await request(app)
    .post('/api/auth/login')
    .send({ email: 'import-customer@techbazaar.com', password: 'CustomerPass123!' });
  customerCookie = custLogin.headers['set-cookie'];
}, 30000);

afterAll(async () => {
  try {
    db?.close();
  } catch {}
  try {
    await fs.rm(tmpDir, { recursive: true, force: true });
  } catch {}
});

describe('AI Product Import Assistant — Backend', () => {
  describe('Authorization & Security', () => {
    it('rejects unauthenticated requests with 401', async () => {
      const res = await request(app).get('/api/admin/product-import/status');
      expect(res.status).toBe(401);
    });

    it('rejects non-admin customer requests with 403', async () => {
      const res = await request(app)
        .get('/api/admin/product-import/status')
        .set('Cookie', customerCookie);
      expect(res.status).toBe(403);
    });

    it('allows admin to query import status without exposing secrets', async () => {
      const res = await request(app)
        .get('/api/admin/product-import/status')
        .set('Cookie', adminCookie);
      expect(res.status).toBe(200);
      expect(res.body.data.supportedExtensions).toEqual(['.xlsx', '.csv', '.pdf']);
      expect(res.body.data.maxFileSizeBytes).toBe(10 * 1024 * 1024);
      expect(res.body.data.apiKey).toBeUndefined();
    });

    it('rejects invalid file extensions (.txt / .exe)', async () => {
      const badFile = path.join(tmpDir, 'malware.exe');
      await fs.writeFile(badFile, 'MZ fake executable');

      const res = await request(app)
        .post('/api/admin/product-import/parse')
        .set('Cookie', adminCookie)
        .attach('file', badFile);

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/unsupported file format/i);
    });

    it('rejects fake .xlsx files with invalid magic bytes', async () => {
      const fakeXlsx = path.join(tmpDir, 'fake.xlsx');
      await fs.writeFile(fakeXlsx, 'not a zip workbook');

      const res = await request(app)
        .post('/api/admin/product-import/parse')
        .set('Cookie', adminCookie)
        .attach('file', fakeXlsx);

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/invalid file signature/i);
    });

    it('rejects oversized files (> 10 MB) with 413', async () => {
      const bigCsv = path.join(tmpDir, 'oversized.csv');
      const chunk = 'Product Name,Price,Category\n' + 'A,100,Earbuds\n'.repeat(800000);
      await fs.writeFile(bigCsv, chunk);

      const res = await request(app)
        .post('/api/admin/product-import/parse')
        .set('Cookie', adminCookie)
        .attach('file', bigCsv);

      expect(res.status).toBe(413);
      expect(res.body.error).toMatch(/10 MB/i);
    });
  });

  describe('XLSX, CSV & PDF Parsing, Mapping & Validation', () => {
    it('parses XLSX with synonym column names, multiple products, specs, and missing fields', async () => {
      const xlsxPath = path.join(tmpDir, 'supplier-catalog.xlsx');
      await createSampleXlsx(xlsxPath, [
        ['Supplier Catalog Q4'],
        ['Product Name', 'Brand Name', 'Category', 'Product Code', 'Selling Price', 'MRP', 'Available Quantity', 'Battery Life'],
        ['Sony WH-1000XM5', 'Sony', 'Headphones', 'IMPORT-XM5-001', '₹25,999', '34990', '15', '30 hours'],
        ['Anker MagGo 10K', 'Anker', 'Power Bank', 'IMPORT-ANK-002', 4999, 6499, '', '10000 mAh']
      ]);

      const res = await request(app)
        .post('/api/admin/product-import/parse')
        .set('Cookie', adminCookie)
        .attach('file', xlsxPath);

      expect(res.status).toBe(200);
      expect(res.body.data.file.fileType).toBe('xlsx');
      expect(res.body.data.products).toHaveLength(2);

      const [first, second] = res.body.data.products;
      expect(first.name).toBe('Sony WH-1000XM5');
      expect(first.brand).toBe('Sony');
      expect(first.category).toBe('Headphones');
      expect(first.sku).toBe('IMPORT-XM5-001');
      expect(first.price).toBe(25999);
      expect(first.mrp).toBe(34990);
      expect(first.stock).toBe(15);
      expect(first.specs['Battery Life']).toBe('30 hours');
      expect(first.status).toBe('draft');
      // Never invents missing costPrice or gstRate
      expect(first.costPrice).toBeNull();
      expect(first.gstRate).toBeNull();
      expect(first.missingFields).toContain('costPrice');
      expect(first.missingFields).toContain('gstRate');

      expect(second.category).toBe('Power Banks');
      expect(second.stock).toBeNull();
      expect(second.missingFields).toContain('stock');
    });

    it('parses CSV with quoted commas, UTF-8 symbols, and flags invalid prices & intra-file duplicate SKUs', async () => {
      const csvPath = path.join(tmpDir, 'utf8-catalog.csv');
      const csvContent = [
        'Item,Manufacturer,Category,SKU,Sale Price,Stock',
        '"JBL Flip 6, Portable Waterproof Speaker",JBL,Speakers,DUP-CSV-1,"₹9,999",12',
        '"Bad Price Earbuds",boAt,Earbuds,DUP-CSV-1,not-a-price,5'
      ].join('\n');
      await fs.writeFile(csvPath, '\uFEFF' + csvContent, 'utf-8');

      const res = await request(app)
        .post('/api/admin/product-import/parse')
        .set('Cookie', adminCookie)
        .attach('file', csvPath);

      expect(res.status).toBe(200);
      expect(res.body.data.file.fileType).toBe('csv');
      expect(res.body.data.products).toHaveLength(2);

      const [p1, p2] = res.body.data.products;
      expect(p1.name).toBe('JBL Flip 6, Portable Waterproof Speaker');
      expect(p1.price).toBe(9999);

      expect(p2.validationStatus).toBe('red');
      expect(p2.errors.some((e) => /invalid/i.test(e))).toBe(true);
      expect(p2.duplicates.skuConflict?.type).toBe('file');
    });

    it('detects database SKU duplicates and similar existing products', async () => {
      // Create a product through the existing API first
      const createRes = await request(app)
        .post('/api/admin/products')
        .set('Cookie', adminCookie)
        .send({
          name: 'Logitech MX Master 3S Wireless Mouse',
          brand: 'Logitech',
          category: 'Accessories',
          sku: 'EXISTING-MX3S-01',
          price: 899900,
          mrp: 1099500,
          stock: 8,
          status: 'active'
        });
      expect(createRes.status).toBe(201);

      const csvPath = path.join(tmpDir, 'dup-check.csv');
      const csvContent = [
        'Product Name,Brand,Category,SKU,Price',
        'Logitech MX Master 3S,Logitech,Accessories,EXISTING-MX3S-01,8999',
        'Logitech MX Master 3S Mouse,Logitech,Accessories,UNIQUE-MX3S-99,8999'
      ].join('\n');
      await fs.writeFile(csvPath, csvContent, 'utf-8');

      const res = await request(app)
        .post('/api/admin/product-import/parse')
        .set('Cookie', adminCookie)
        .attach('file', csvPath);

      expect(res.status).toBe(200);
      const [skuDup, nameDup] = res.body.data.products;
      expect(skuDup.validationStatus).toBe('red');
      expect(skuDup.duplicates.skuConflict?.type).toBe('database');

      expect(nameDup.duplicates.similarProducts.length).toBeGreaterThan(0);
      expect(nameDup.validationStatus).toBe('yellow');
    });

    it('extracts text from text-based PDFs and detects scanned/empty PDFs', async () => {
      const textPdf = path.join(tmpDir, 'catalog.pdf');
      await createSamplePdf(
        textPdf,
        'TechBazaar Supplier Price List\nSamsung Galaxy Buds 3 Pro - INR 19,999\nOnePlus Watch 2R - Rs. 17,999\nAll prices in INR.'
      );

      const textRes = await request(app)
        .post('/api/admin/product-import/parse')
        .set('Cookie', adminCookie)
        .attach('file', textPdf);

      expect(textRes.status).toBe(200);
      expect(textRes.body.data.file.fileType).toBe('pdf');
      expect(textRes.body.data.file.pageCount).toBeGreaterThanOrEqual(1);
      expect(textRes.body.data.products.length).toBeGreaterThanOrEqual(1);
      expect(textRes.body.data.products[0].source.page).toBe(1);

      const scannedPdf = path.join(tmpDir, 'scanned-empty.pdf');
      await createSamplePdf(scannedPdf, '');

      const scannedRes = await request(app)
        .post('/api/admin/product-import/parse')
        .set('Cookie', adminCookie)
        .attach('file', scannedPdf);

      expect(scannedRes.status).toBe(422);
      expect(scannedRes.body.code).toBe('SCANNED_PDF_OCR_REQUIRED');
      expect(scannedRes.body.error).toMatch(/OCR is not configured/i);
    }, 20000);
  });

  describe('AI Provider Abstraction & Error Handling', () => {
    it('handles invalid AI JSON responses gracefully without crashing or inventing data', async () => {
      const { createAiProvider } = await import('../src/modules/admin/product-import/ai/provider.js');
      const { extractProductsFromParsedDoc } = await import('../src/modules/admin/product-import/extractService.js');

      const brokenAiProvider = createAiProvider({
        env: { AI_PROVIDER: 'openai', OPENAI_API_KEY: 'test-key-not-real' },
        fetchImpl: async () => ({
          ok: true,
          json: async () => ({
            choices: [{ message: { content: 'NOT VALID JSON {{{' } }]
          })
        })
      });

      const result = await extractProductsFromParsedDoc(
        {
          fileType: 'csv',
          rows: [
            {
              rawRow: { 'Product Name': 'boAt Airdopes 141', Price: '1299', Category: 'Earbuds' },
              headers: ['Product Name', 'Price', 'Category'],
              source: { fileName: 'test.csv', sheet: null, row: 2, page: null }
            }
          ],
          parseWarnings: []
        },
        { aiProvider: brokenAiProvider }
      );

      expect(result.products).toHaveLength(1);
      expect(result.products[0].name).toBe('boAt Airdopes 141');
      expect(result.products[0].price).toBe(1299);
      expect(result.ai.used).toBe(false);
      expect(result.parseWarnings.some((w) => /invalid json/i.test(w))).toBe(true);
    });
  });

  describe('Existing Product Creation API & Paise Integrity', () => {
    it('saves imported products via POST /api/admin/products with integer paise, logs stock_movements, and handles partial bulk success', async () => {
      const items = [
        { name: 'Bulk Item One', brand: 'Sony', category: 'Headphones', sku: 'BULK-OK-1', price: 149900, mrp: 199900, stock: 5, status: 'draft' },
        { name: 'Bulk Item Dup', brand: 'Sony', category: 'Headphones', sku: 'BULK-OK-1', price: 149900, mrp: 199900, stock: 5, status: 'draft' },
        { name: 'Bulk Item Two', brand: 'Apple', category: 'Earbuds', sku: 'BULK-OK-2', price: 249900, mrp: 299900, stock: 3, status: 'draft' }
      ];

      const results = [];
      for (const item of items) {
        const res = await request(app)
          .post('/api/admin/products')
          .set('Cookie', adminCookie)
          .send(item);
        results.push({ status: res.status, body: res.body });
      }

      expect(results[0].status).toBe(201);
      expect(results[1].status).toBe(409); // Duplicate SKU fails cleanly without breaking others
      expect(results[2].status).toBe(201);

      const savedRow = db.prepare('SELECT * FROM products WHERE sku = ?').get('BULK-OK-1');
      expect(savedRow.price).toBe(149900);
      expect(savedRow.status).toBe('draft');

      const movement = db.prepare('SELECT * FROM stock_movements WHERE product_id = ?').get(savedRow.id);
      expect(movement).toBeTruthy();
      expect(movement.quantity_change).toBe(5);

      // Verify existing product editing still works
      const patchRes = await request(app)
        .patch(`/api/admin/products/${savedRow.id}`)
        .set('Cookie', adminCookie)
        .send({ price: 159900, status: 'active' });
      expect(patchRes.status).toBe(200);
      expect(patchRes.body.data.product.price).toBe(159900);
    });
  });
});
