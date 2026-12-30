import fs from 'node:fs/promises';
import { parseDocument, ImportParseError } from './parser.js';
import { extractProductsFromParsedDoc } from './extractService.js';
import { validateExtractedProducts } from './validationService.js';
import { getAiConfig } from './ai/provider.js';
import { MAX_FILE_SIZE_BYTES, MAX_ROWS_PER_FILE, SUPPORTED_EXTENSIONS } from './schemas.js';

export function getImportStatus(req, res) {
  const aiConfig = getAiConfig();
  return res.json({
    data: {
      maxFileSizeBytes: MAX_FILE_SIZE_BYTES,
      maxRowsPerFile: MAX_ROWS_PER_FILE,
      supportedExtensions: SUPPORTED_EXTENSIONS,
      aiConfigured: aiConfig.configured,
      aiProvider: aiConfig.provider,
      aiModel: aiConfig.model
    },
    error: null
  });
}

export async function handleParseImport(req, res, next) {
  const uploadedFile = req.file;
  if (!uploadedFile) {
    return res.status(400).json({
      data: null,
      error: 'No file uploaded. Please attach an Excel (.xlsx), CSV (.csv), or PDF (.pdf) document.'
    });
  }

  try {
    const parsedDoc = await parseDocument(
      uploadedFile.path,
      uploadedFile.originalname,
      uploadedFile.mimetype,
      uploadedFile.size
    );

    const extracted = await extractProductsFromParsedDoc(parsedDoc);
    const { products, summary } = validateExtractedProducts(extracted.products);

    return res.json({
      data: {
        file: {
          fileName: uploadedFile.originalname,
          fileType: parsedDoc.fileType,
          fileSize: uploadedFile.size,
          sheetCount: parsedDoc.sheetCount,
          pageCount: parsedDoc.pageCount,
          totalRowsDetected: parsedDoc.totalRowsDetected || products.length,
          truncated: Boolean(parsedDoc.truncated)
        },
        ai: extracted.ai,
        summary,
        products,
        parseWarnings: extracted.parseWarnings
      },
      error: null
    });
  } catch (err) {
    if (err instanceof ImportParseError) {
      return res.status(err.status).json({
        data: null,
        error: err.message,
        code: err.code
      });
    }
    return next(err);
  } finally {
    // Always remove temporary uploaded file immediately after processing
    if (uploadedFile?.path) {
      try {
        await fs.unlink(uploadedFile.path);
      } catch {
        // Ignore cleanup error if already removed
      }
    }
  }
}
