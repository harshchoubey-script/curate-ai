# Curate AI — Phase 1 Production Platform

> **Try it. Share it. Decide together.**  
> AI-powered virtual try-on, MyTray look organizer, privacy-controlled family & partner rooms, multilingual voice feedback (Hindi / English / Hinglish), and one-tap AI opinion summaries.

---

## Architecture Highlights

- **Backend:** Laravel 13 + PHP 8.4/8.5, Policies, Signed Private Media Delivery, EXIF Metadata Stripping, Privacy Audit Logs, Automated Retention Purge (`curate:purge-expired`).
- **Frontend:** Inertia.js + React 19 + TypeScript + Tailwind CSS v4 + Bilingual English / हिंदी UI.
- **Real-Time & Async:** Laravel Reverb WebSockets + Redis/Database Queues (`GenerateLookPreviewJob`, `TranscribeVoiceMessageJob`) with polling fallback.
- **AI Adapter Layer (`config/curate.php`):**
  - **Virtual Try-On:** `GeminiTryOnProvider`, `FashnTryOnProvider`, or deterministic `MockTryOnProvider` (`auto` falls back to mock cleanly when keys are unset).
  - **Voice STT (Hindi/English/Hinglish):** `SarvamSttProvider` (`saaras:v2`), `GeminiSttProvider`, or `MockSttProvider`.
  - **Opinion Summaries (3 Scopes):** `GeminiOpinionSummarizer` (JSON Schema structured output) or `MockOpinionSummarizer`, with **strict SQL room-level ACL enforcement before any message reaches the LLM**.

---

## Quick Start (Docker — Recommended, No Local Node.js Needed)

1. Start **Docker Desktop**.
2. Set any optional AI keys (`GEMINI_API_KEY`, `FASHN_API_KEY`, `SARVAM_API_KEY`) in `.env`.
3. Build & start the full production stack (Nginx + PHP-FPM + Postgres + Redis + Reverb + Queue + Scheduler):
   ```bash
   docker compose up -d --build
   docker compose exec app php artisan migrate --seed
   ```
4. Open `http://localhost:8000` (Demo Bride login: `ananya@curateai.in` / `password`).

---

## Local Development (Laravel Herd + Node.js)

```bash
composer install
php artisan migrate --seed
npm install
npm run build   # or npm run dev
php artisan serve
php artisan queue:listen
```

---

## Verification & Automated Tests

```bash
php artisan test
```
