import fs from 'node:fs/promises';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { parse as parseCsvSync } from 'csv-parse/sync';
import { MAX_FILE_SIZE_BYTES, MAX_ROWS_PER_FILE, SUPPORTED_EXTENSIONS } from './schemas.js';

const XLSX_SIGNATURES = [
  [0x50, 0x4b, 0x03, 0x04], // Standard ZIP
  [0x50, 0x4b, 0x05, 0x06]  // Empty ZIP
];
const PDF_SIGNATURE = [0x25, 0x50, 0x44, 0x46, 0x2d]; // %PDF-

const ALLOWED_MIMES_BY_EXT = {
  '.xlsx': new Set([
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'application/octet-stream',
    'application/zip'
  ]),
  '.csv': new Set([
    'text/csv',
    'application/csv',
    'text/plain',
    'application/vnd.ms-excel',
    'application/octet-stream'
  ]),
  '.pdf': new Set([
    'application/pdf',
    'application/octet-stream'
  ])
};

function startsWithBytes(buffer, sig) {
  if (!buffer || buffer.length < sig.length) return false;
  for (let i = 0; i < sig.length; i += 1) {
    if (buffer[i] !== sig[i]) return false;
  }
  return true;
}

export class ImportParseError extends Error {
  constructor(message, status = 400, code = 'IMPORT_PARSE_ERROR') {
    super(message);
    this.name = 'ImportParseError';
    this.status = status;
    this.code = code;
    this.isPublic = true;
  }
}

/**
 * Validate extension, file size, MIME type, and actual file magic bytes.
 * Never trusts browser-supplied MIME type alone.
 */
export async function validateUploadedFile(filePath, originalName, mimeType, fileSize) {
  const safeBaseName = path.basename(originalName || 'upload');
  const ext = path.extname(safeBaseName).toLowerCase();

  if (!SUPPORTED_EXTENSIONS.includes(ext)) {
    throw new ImportParseError(
      `Unsupported file format "${ext || 'unknown'}". Please upload an Excel (.xlsx), CSV (.csv), or PDF (.pdf) file.`,
      400,
      'UNSUPPORTED_FILE_TYPE'
    );
  }

  if (!fileSize || fileSize <= 0) {
    throw new ImportParseError('Uploaded file is empty.', 400, 'EMPTY_FILE');
  }

  if (fileSize > MAX_FILE_SIZE_BYTES) {
    throw new ImportParseError(
      `File exceeds the ${Math.round(MAX_FILE_SIZE_BYTES / (1024 * 1024))} MB size limit.`,
      413,
      'FILE_TOO_LARGE'
    );
  }

  const normalizedMime = (mimeType || '').toLowerCase().split(';')[0].trim();
  if (normalizedMime && ALLOWED_MIMES_BY_EXT[ext] && !ALLOWED_MIMES_BY_EXT[ext].has(normalizedMime)) {
    throw new ImportParseError(
      `File MIME type "${normalizedMime}" does not match extension "${ext}".`,
      400,
      'MIME_MISMATCH'
    );
  }

  const handle = await fs.open(filePath, 'r');
  let headerBuf;
  try {
    const sampleSize = Math.min(fileSize, 4096);
    headerBuf = Buffer.alloc(sampleSize);
    await handle.read(headerBuf, 0, sampleSize, 0);
  } finally {
    await handle.close();
  }

  if (ext === '.xlsx') {
    const isZip = XLSX_SIGNATURES.some((sig) => startsWithBytes(headerBuf, sig));
    if (!isZip) {
      throw new ImportParseError(
        'File does not appear to be a valid .xlsx Excel workbook (invalid file signature).',
        400,
        'INVALID_XLSX_SIGNATURE'
      );
    }
    return { fileType: 'xlsx', safeBaseName };
  }

  if (ext === '.pdf') {
    if (!startsWithBytes(headerBuf, PDF_SIGNATURE)) {
      throw new ImportParseError(
        'File does not appear to be a valid PDF document (missing %PDF signature).',
        400,
        'INVALID_PDF_SIGNATURE'
      );
    }
    return { fileType: 'pdf', safeBaseName };
  }

  // .csv validation: reject binary signatures and null bytes
  const hasNullByte = headerBuf.includes(0x00);
  const looksLikeZip = XLSX_SIGNATURES.some((sig) => startsWithBytes(headerBuf, sig));
  const looksLikePdf = startsWithBytes(headerBuf, PDF_SIGNATURE);
  if (hasNullByte || looksLikeZip || looksLikePdf) {
    throw new ImportParseError(
      'File appears to be binary rather than a valid UTF-8 CSV text file.',
      400,
      'INVALID_CSV_CONTENT'
    );
  }

  return { fileType: 'csv', safeBaseName };
}

function extractExcelCellText(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value.trim();
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Date) return value.toISOString().split('T')[0];
  if (typeof value === 'object') {
    if (Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text || '').join('').trim();
    }
    if (value.result !== undefined && value.result !== null) {
      return extractExcelCellText(value.result);
    }
    if (value.text !== undefined) {
      return String(value.text).trim();
    }
    if (value.hyperlink) {
      return String(value.text || value.hyperlink).trim();
    }
  }
  return String(value).trim();
}

function isRowEmpty(values) {
  return !values || values.every((v) => v === '' || v === null || v === undefined);
}

function detectHeaderRowIndex(rows) {
  const maxScan = Math.min(rows.length, 10);
  const headerKeywords = [
    'name', 'product', 'item', 'title', 'sku', 'code', 'price', 'mrp',
    'brand', 'category', 'stock', 'qty', 'quantity', 'gst', 'cost', 'description'
  ];

  let bestIndex = 0;
  let bestScore = -1;

  for (let i = 0; i < maxScan; i += 1) {
    const row = rows[i] || [];
    const nonEmpty = row.filter((cell) => String(cell ?? '').trim().length > 0);
    if (nonEmpty.length < 2) continue;

    let score = 0;
    let stringCount = 0;
    for (const cell of nonEmpty) {
      const str = String(cell).trim().toLowerCase();
      if (isNaN(Number(str.replace(/[₹$,]/g, '')))) {
        stringCount += 1;
      }
      if (headerKeywords.some((kw) => str.includes(kw))) {
        score += 3;
      }
    }
    score += stringCount;
    if (score > bestScore) {
      bestScore = score;
      bestIndex = i;
    }
  }

  return bestIndex;
}

function normalizeHeaders(headerRow) {
  const seen = new Map();
  return headerRow.map((cell, idx) => {
    const raw = String(cell ?? '').trim() || `Column_${idx + 1}`;
    const key = raw.toLowerCase();
    const count = seen.get(key) || 0;
    seen.set(key, count + 1);
    return count > 0 ? `${raw} (${count + 1})` : raw;
  });
}

export async function parseXlsx(filePath, fileName) {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.readFile(filePath);
  } catch (err) {
    throw new ImportParseError(
      `Failed to read Excel workbook: ${err.message || 'Malformed .xlsx file'}`,
      400,
      'MALFORMED_XLSX'
    );
  }

  const allRows = [];
  const parseWarnings = [];
  let totalRowsDetected = 0;
  let truncated = false;
  let nonEmptySheets = 0;

  for (const worksheet of workbook.worksheets) {
    const matrix = [];
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      const vals = [];
      const colCount = Math.max(row.cellCount, worksheet.columnCount || 0);
      for (let c = 1; c <= colCount; c += 1) {
        vals.push(extractExcelCellText(row.getCell(c).value));
      }
      if (!isRowEmpty(vals)) {
        matrix.push({ rowNumber, vals });
      }
    });

    if (matrix.length < 2) {
      if (matrix.length === 1) {
        parseWarnings.push(`Sheet "${worksheet.name}" contains only a header row and no product rows.`);
      }
      continue;
    }

    nonEmptySheets += 1;
    const headerIdx = detectHeaderRowIndex(matrix.map((m) => m.vals));
    const headers = normalizeHeaders(matrix[headerIdx].vals);

    for (let i = headerIdx + 1; i < matrix.length; i += 1) {
      const entry = matrix[i];
      if (isRowEmpty(entry.vals)) continue;
      totalRowsDetected += 1;

      if (allRows.length >= MAX_ROWS_PER_FILE) {
        truncated = true;
        continue;
      }

      const record = {};
      for (let c = 0; c < headers.length; c += 1) {
        const val = entry.vals[c];
        if (val !== '' && val !== null && val !== undefined) {
          record[headers[c]] = val;
        }
      }

      if (Object.keys(record).length > 0) {
        allRows.push({
          rawRow: record,
          headers,
          source: {
            fileName,
            sheet: worksheet.name,
            row: entry.rowNumber,
            page: null
          }
        });
      }
    }
  }

  if (truncated) {
    parseWarnings.push(
      `Document contains ${totalRowsDetected} product rows. Only the first ${MAX_ROWS_PER_FILE} rows were processed in this import.`
    );
  }

  if (allRows.length === 0) {
    throw new ImportParseError(
      'No product rows were found in the Excel workbook. Ensure the sheet has a header row followed by product data.',
      400,
      'NO_ROWS_FOUND'
    );
  }

  return {
    fileType: 'xlsx',
    sheetCount: nonEmptySheets,
    pageCount: null,
    totalRowsDetected,
    truncated,
    rows: allRows,
    parseWarnings
  };
}

export async function parseCsv(filePath, fileName) {
  let content = await fs.readFile(filePath, 'utf-8');
  // Strip UTF-8 BOM if present
  if (content.charCodeAt(0) === 0xfeff) {
    content = content.slice(1);
  }

  let matrix;
  try {
    matrix = parseCsvSync(content, {
      columns: false,
      skip_empty_lines: true,
      relax_column_count: true,
      relax_quotes: true,
      trim: true
    });
  } catch (err) {
    throw new ImportParseError(
      `Failed to parse CSV file: ${err.message || 'Malformed CSV syntax'}`,
      400,
      'MALFORMED_CSV'
    );
  }

  const nonEmpty = matrix
    .map((vals, idx) => ({ rowNumber: idx + 1, vals }))
    .filter((entry) => !isRowEmpty(entry.vals));

  if (nonEmpty.length < 2) {
    throw new ImportParseError(
      'CSV file must include a header row and at least one product row.',
      400,
      'NO_ROWS_FOUND'
    );
  }

  const headerIdx = detectHeaderRowIndex(nonEmpty.map((m) => m.vals));
  const headers = normalizeHeaders(nonEmpty[headerIdx].vals);

  const allRows = [];
  const parseWarnings = [];
  let totalRowsDetected = 0;
  let truncated = false;

  for (let i = headerIdx + 1; i < nonEmpty.length; i += 1) {
    const entry = nonEmpty[i];
    if (isRowEmpty(entry.vals)) continue;
    totalRowsDetected += 1;

    if (allRows.length >= MAX_ROWS_PER_FILE) {
      truncated = true;
      continue;
    }

    const record = {};
    for (let c = 0; c < headers.length; c += 1) {
      const val = entry.vals[c];
      if (val !== '' && val !== null && val !== undefined) {
        record[headers[c]] = val;
      }
    }

    if (Object.keys(record).length > 0) {
      allRows.push({
        rawRow: record,
        headers,
        source: {
          fileName,
          sheet: null,
          row: entry.rowNumber,
          page: null
        }
      });
    }
  }

  if (truncated) {
    parseWarnings.push(
      `CSV contains ${totalRowsDetected} product rows. Only the first ${MAX_ROWS_PER_FILE} rows were processed in this import.`
    );
  }

  if (allRows.length === 0) {
    throw new ImportParseError('No product data rows found in CSV.', 400, 'NO_ROWS_FOUND');
  }

  return {
    fileType: 'csv',
    sheetCount: null,
    pageCount: null,
    totalRowsDetected,
    truncated,
    rows: allRows,
    parseWarnings
  };
}

async function extractPdfTextWithLibrary(buffer) {
  const mod = await import('pdf-parse');

  // pdf-parse v2 exports { PDFParse } class; v1 exports default function
  if (typeof mod.PDFParse === 'function') {
    const parser = new mod.PDFParse({ data: buffer });
    try {
      const result = await parser.getText();
      const pages = Array.isArray(result.pages)
        ? result.pages.map((p, i) => ({
            page: p.num || i + 1,
            text: (p.text || '').trim()
          }))
        : [{ page: 1, text: (result.text || '').trim() }];
      return {
        numPages: result.total || pages.length || 1,
        text: result.text || pages.map((p) => p.text).join('\n\n'),
        pages
      };
    } finally {
      if (typeof parser.destroy === 'function') {
        await parser.destroy();
      }
    }
  }

  const pdfParseFn = mod.default || mod;
  const pages = [];
  const data = await pdfParseFn(buffer, {
    pagerender: async (pageData) => {
      const textContent = await pageData.getTextContent();
      const pageText = textContent.items.map((item) => item.str).join(' ').replace(/\s+/g, ' ').trim();
      pages.push({ page: pageData.pageIndex + 1, text: pageText });
      return pageText;
    }
  });

  const sortedPages = pages.length > 0
    ? pages.sort((a, b) => a.page - b.page)
    : [{ page: 1, text: (data.text || '').trim() }];

  return {
    numPages: data.numpages || sortedPages.length || 1,
    text: data.text || sortedPages.map((p) => p.text).join('\n\n'),
    pages: sortedPages
  };
}

export async function parsePdf(filePath, fileName) {
  const buffer = await fs.readFile(filePath);
  let extracted;
  try {
    extracted = await extractPdfTextWithLibrary(buffer);
  } catch (err) {
    throw new ImportParseError(
      `Failed to read PDF document: ${err.message || 'Corrupted or encrypted PDF'}`,
      400,
      'MALFORMED_PDF'
    );
  }

  const cleanedAlphaNum = (extracted.text || '').replace(/[^a-zA-Z0-9]/g, '');
  const avgCharsPerPage = extracted.numPages > 0 ? cleanedAlphaNum.length / extracted.numPages : 0;

  // Detect scanned / image-only PDFs
  if (cleanedAlphaNum.length < 30 || (extracted.numPages > 0 && avgCharsPerPage < 15)) {
    throw new ImportParseError(
      'Scanned or image-only PDF detected (no readable text layer found). OCR is not configured on this server — please upload a text-based PDF, Excel (.xlsx), or CSV (.csv) catalog.',
      422,
      'SCANNED_PDF_OCR_REQUIRED'
    );
  }

  return {
    fileType: 'pdf',
    sheetCount: null,
    pageCount: extracted.numPages,
    totalRowsDetected: 0,
    truncated: false,
    pages: extracted.pages,
    fullText: extracted.text,
    fileName,
    parseWarnings: []
  };
}

export async function parseDocument(filePath, originalName, mimeType, fileSize) {
  const { fileType, safeBaseName } = await validateUploadedFile(filePath, originalName, mimeType, fileSize);
  if (fileType === 'xlsx') {
    return parseXlsx(filePath, safeBaseName);
  }
  if (fileType === 'csv') {
    return parseCsv(filePath, safeBaseName);
  }
  return parsePdf(filePath, safeBaseName);
}
