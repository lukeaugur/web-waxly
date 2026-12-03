# Hybrid Card Scanner & Vision AI

Waxly's **Scan Card** modal (`WebcamScannerModal`) works with a live webcam **or** bulk photo uploads without requiring paid cloud AI services.

## 1. Local OCR + Slab Barcode + Match Picker (Default, Free)
1. **Zone Preprocessing (`/api/scan/preprocess`):** Uses `sharp` to grayscale, normalize, sharpen, and 2× upscale the card title zone, `#cardNumber` zone, and full normalized frame.
2. **OCR (`tesseract.js`):** Extracts card name, set/year, and collector number. In **Batch Mode**, a single Tesseract `"eng"` worker is reused across all photos in the batch.
3. **Slab Barcode Reader (`@zxing/browser`):** Decodes PSA, BGS, and CGC slab barcodes/URLs and auto-queries `/api/catalog/cert` for card metadata and grade.
4. **Top-5 Match Picker (`/api/scan/matches`):** Searches installed `catalog_cards` + Scryfall/Pokémon so you can pick the exact print in one click before saving.

## 2. Configurable Vision AI + Pre-Grade Condition Hints (Optional)
In **Configuration → API Keys & AI**, choose your Vision AI provider from the dropdown (`src/lib/visionProviders.ts`):
- **Google Gemini** (`gemini-2.5-flash`)
- **OpenAI** (`gpt-4o-mini`)
- **Anthropic Claude** (`claude-sonnet-4`)
- **xAI Grok** (`grok-2-vision`)
- **OpenRouter** (multi-model)
- **Groq** (Llama 4 Scout Vision)
- **Mistral** (Pixtral 12B)
- **Ollama** (local vision, no API key required)

When configured, **Scan Card (AI Vision)** (`POST /api/scan/analyze`) identifies raw cards and graded slabs directly from the image and returns optional **`preGrade` hints** (`centering`, `corners`, `edges`, `surface`, `estimatedGrade`, `summary`). You can still run **Local OCR** anytime from the secondary button.

## 3. Batch Photo Queue & Staging Tray
Click **Upload Photos (Batch)** to select up to 50 card images at once:
- Photos are scanned sequentially into `BatchScanStagingTray`.
- Inline-edit **Name**, **Set**, **Card #**, **Condition**, and **Target Binder**, then click **Commit All to Vault**.
