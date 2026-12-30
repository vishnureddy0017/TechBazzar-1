// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { formatINR, rupeesToPaise, paiseToRupees } from '@shared/utils/formatters';
import ProductImportDialog from '@features/admin/components/products/import/ProductImportDialog';
import adminApi from '@shared/api/adminApi';

vi.mock('@shared/api/adminApi', () => ({
  default: {
    getProductImportStatus: vi.fn(),
    parseProductImportFile: vi.fn(),
    createProduct: vi.fn()
  }
}));

describe('Money Conversion Helpers (Rupees <-> Paise)', () => {
  it('converts ₹1,499 consistently between rupees, paise, and formatted INR', () => {
    const paise = rupeesToPaise(1499);
    expect(paise).toBe(149900);
    expect(paiseToRupees(paise)).toBe(1499);
    expect(formatINR(paise)).toBe('₹1,499');
  });

  it('handles fractional rupees safely without floating-point drift', () => {
    expect(rupeesToPaise(199.99)).toBe(19999);
    expect(paiseToRupees(19999)).toBe(199.99);
    expect(formatINR(19999)).toBe('₹199.99');
  });
});

describe('ProductImportDialog — Review, Drawer Handoff & Partial Bulk Import', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    adminApi.getProductImportStatus.mockResolvedValue({
      data: {
        maxFileSizeBytes: 10 * 1024 * 1024,
        maxRowsPerFile: 200,
        supportedExtensions: ['.xlsx', '.csv', '.pdf'],
        aiConfigured: false,
        aiProvider: null,
        aiModel: null
      },
      error: null
    });
  });

  it('previews extracted products, supports Open in Form, and handles partial bulk import with paise conversion', async () => {
    adminApi.parseProductImportFile.mockResolvedValue({
      data: {
        file: { fileName: 'catalog.csv', fileType: 'csv', fileSize: 512, totalRowsDetected: 2 },
        ai: { used: false, provider: null, model: null, notice: 'Deterministic mode' },
        parseWarnings: [],
        products: [
          {
            tempId: 'imp-1',
            name: 'Sony WH-1000XM5',
            brand: 'Sony',
            category: 'Headphones',
            sku: 'SONY-XM5',
            price: 25999,
            mrp: 34990,
            costPrice: null,
            gstRate: null,
            stock: 10,
            status: 'draft',
            specs: { 'Battery Life': '30 hours' },
            variants: [],
            confidence: 0.92,
            validationStatus: 'yellow',
            missingFields: ['costPrice', 'gstRate'],
            warnings: [],
            errors: [],
            duplicates: { skuConflict: null, similarProducts: [] },
            source: { fileName: 'catalog.csv', row: 2 }
          },
          {
            tempId: 'imp-2',
            name: 'Apple AirPods Pro 2',
            brand: 'Apple',
            category: 'Earbuds',
            sku: 'AP-PRO-2',
            price: 22999,
            mrp: 24900,
            costPrice: 18000,
            gstRate: 18,
            stock: 5,
            status: 'draft',
            specs: {},
            variants: [],
            confidence: 0.95,
            validationStatus: 'green',
            missingFields: [],
            warnings: [],
            errors: [],
            duplicates: { skuConflict: null, similarProducts: [] },
            source: { fileName: 'catalog.csv', row: 3 }
          }
        ]
      },
      error: null
    });

    // Simulate partial bulk success: first succeeds, second fails
    adminApi.createProduct
      .mockResolvedValueOnce({ data: { id: 'tb-1', sku: 'SONY-XM5' }, error: null })
      .mockResolvedValueOnce({ data: null, error: 'A product with SKU "AP-PRO-2" already exists.' });

    const onOpenInProductForm = vi.fn();
    const onProductsImported = vi.fn();

    render(
      <ProductImportDialog
        isOpen={true}
        onClose={vi.fn()}
        onOpenInProductForm={onOpenInProductForm}
        onProductsImported={onProductsImported}
      />
    );

    const fileInput = screen.getByTestId('product-import-file-input');
    const csvFile = new File(['Name,Price\nSony,25999'], 'catalog.csv', { type: 'text/csv' });
    fireEvent.change(fileInput, { target: { files: [csvFile] } });

    fireEvent.click(screen.getByRole('button', { name: /analyze & extract/i }));

    await waitFor(() => {
      expect(screen.getByDisplayValue('Sony WH-1000XM5')).toBeInTheDocument();
      expect(screen.getByDisplayValue('Apple AirPods Pro 2')).toBeInTheDocument();
    });

    // Clicking "Open in Form" passes extracted product to ProductFormDrawer integration
    const openButtons = screen.getAllByRole('button', { name: /open in form/i });
    fireEvent.click(openButtons[0]);
    expect(onOpenInProductForm).toHaveBeenCalledTimes(1);
    expect(onOpenInProductForm.mock.calls[0][0].name).toBe('Sony WH-1000XM5');

    // Trigger Bulk Import Selected (2 items)
    fireEvent.click(screen.getByRole('button', { name: /import selected \(2\)/i }));

    await waitFor(() => {
      expect(screen.getByText(/Products Created/i)).toBeInTheDocument();
      expect(screen.getByText(/Failed \/ Needs Fix/i)).toBeInTheDocument();
    });

    // Verify integer paise conversion and draft default on POST /api/admin/products
    expect(adminApi.createProduct).toHaveBeenCalledTimes(2);
    expect(adminApi.createProduct.mock.calls[0][0].price).toBe(2599900);
    expect(adminApi.createProduct.mock.calls[0][0].status).toBe('draft');
    expect(onProductsImported).toHaveBeenCalledTimes(1);
  }, 15000);
});
