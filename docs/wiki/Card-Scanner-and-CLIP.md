# Hybrid Card Scanner & Local CLIP Matching

Waxly's **Scan Card** modal (`WebcamScannerModal`) works with a live webcam **or** bulk photo uploads without requiring paid cloud AI services.

## 1. Local OCR + Slab Barcode Pipeline (Default, Free)
1. **Zone Preprocessing (`/api/scan/preprocess`):** Uses `sharp` to grayscale, normalize, sharpen, and 2× upscale the card title zone, `#cardNumber` zone, and full normalized frame.
2. **OCR (`tesseract.js`):** Extracts card name, set/year, and collector number. In **Batch Mode**, a single Tesseract `"eng"` worker is reused across all photos in the batch.
3. **Slab Barcode Reader (`@zxing/browser`):** Decodes PSA, BGS, and CGC slab barcodes/URLs and auto-queries `/api/catalog/cert` for card metadata and grade.
4. **Catalog Auto-Fill:** Matches MTG cards against `/api/catalog/scryfall` to fill set, number, year, and USD market value.

## 2. Local CPU Visual Matching (CLIP)
- **Button:** **Visual Match (CLIP)** in the scanner modal (`POST /api/scan/clip`).
- **How it works:** Runs `Xenova/clip-vit-base-patch32` (`q8` ONNX via `@huggingface/transformers`) on CPU — no GPU required — and compares cosine similarity against thumbnails of your installed `catalog_cards`.
- **Storage & Speed:** Embeddings are stored as compact binary `Float32Array` `BLOB`s in SQLite (`catalog_card_embeddings`) and cached in memory (`WeakMap`).
- **Pre-Indexing:** On `/settings` under **Local Set Catalog**, click **Pre-Index CLIP Visuals** (queued via `/api/jobs`) to pre-compute embeddings for your installed sets.

## 3. Optional Vision AI + Pre-Grade Condition Hints
When `GEMINI_API_KEY` or `OPENAI_API_KEY` is configured:
- **AI Vision Scan** (`POST /api/scan/analyze`) identifies raw cards and graded slabs directly from the image.
- For raw cards, it returns optional **`preGrade` hints** (`centering`, `corners`, `edges`, `surface`, `estimatedGrade`, `summary`) displayed in `AddEditCardModal` and `BatchScanStagingTray`.

## 4. Batch Photo Queue & Staging Tray
Click **Upload Photos (Batch)** to select up to 50 card images at once:
- Photos are scanned sequentially into `BatchScanStagingTray`.
- Inline-edit **Name**, **Set**, **Card #**, **Condition**, and **Target Binder**, then click **Commit All to Vault**.
