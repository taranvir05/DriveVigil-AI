# DriveVigil AI

Real-time, browser-based driver drowsiness, distraction, phone-use, and overspeed detection web application (UI title: **DriveSafe — Driver Drowsiness Detection System 2.0**). All video processing and AI inference run directly in the browser on your laptop or phone — no video is uploaded.

## Live Demo

- **Production URL:** [https://drive-vigil-ai.vercel.app/](https://drive-vigil-ai.vercel.app/)
- **Live Monitor:** [https://drive-vigil-ai.vercel.app/live](https://drive-vigil-ai.vercel.app/live)
- **Repository:** [https://github.com/taranvir05/DriveVigil-AI](https://github.com/taranvir05/DriveVigil-AI)

> **Note:** On your first visit to `/live`, the browser downloads ~41 MB of self-hosted AI model and WebAssembly files (MediaPipe + YOLO11n ONNX). Allow a moment for **`face model loading`** to switch to **`face model ready`** before clicking **Start Trip**. Subsequent visits load much faster from browser cache.

---

## Features

- **Eye Fatigue & Drowsiness Detection:** Uses MediaPipe `FaceLandmarker` (478 landmarks) with per-trip personal calibration to measure EAR, continuous eye closure, blink rate, and PERCLOS.
- **Yawn Detection:** Tracks Mouth Aspect Ratio (MAR) with personal baseline calibration and yawns per 10 minutes.
- **Head Pose & Attention Monitoring:** Tracks yaw, pitch, and roll relative to the calibrated road pose to detect off-road distraction, with selectable driver seat (`auto`, `left`, or `right`).
- **In-Browser Phone Detection:** Runs pretrained `yolo11n.onnx` via ONNX Runtime Web (single-threaded WASM) alongside gaze/proximity checks (`phone visible + looking away` or `phone near face`).
- **Camera Health Checks:** Detects low lighting and missing-face conditions so monitoring does not fail silently.
- **Simulated Speed Monitoring:** Demo speed slider compared against a configurable speed limit and tolerance.
- **Multimodal Risk Engine & Alerts:** Combines all signals into a 0–100 risk score (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`) with voice warnings and a continuous alarm at `CRITICAL`.
- **Trip History & Reports:** Saves trips locally in `localStorage`, renders visual trip reports and charts, and supports exporting trip data.
- **Research Test Mode & Results:** Includes guided test sessions (`Settings → Research → Test mode`) and a per-detector evaluation metrics table on `/results`. On deployed builds, session logs fall back to browser file downloads.
- **Browser-Only by Default:** Supabase integration code is retained in `app/src/core/db.ts` and `supabase/schema.sql`, but left unconfigured with no credentials — data stays in the browser unless you explicitly add environment variables.

---

## App Routes

| Route | Description |
| --- | --- |
| `/` | Home overview and risk level guide |
| `/live` | Live camera monitoring, AI detection, risk ring, demo controls, and trip recording |
| `/history` | Saved trips stored in browser `localStorage` |
| `/report` / `/report/:id` | Detailed trip report with summary metrics and Recharts visualizations |
| `/results` | Evaluation metrics (accuracy, precision, recall, F1) from recorded test trials |
| `/settings` | Driver seat, speed limit, voice, demo mode, data management, and Test Mode setup |

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, Tailwind CSS v4, React Router 7
- **Visualization & Motion:** Recharts, GSAP, Lucide Icons
- **On-Device AI:** `@mediapipe/tasks-vision` (`FaceLandmarker`), `onnxruntime-web` (WASM backend, YOLO11n)
- **Optional Cloud Sync:** `@supabase/supabase-js` (unconfigured by default)
- **Hosting:** Vercel (static SPA with route rewrites in `app/vercel.json`)

---

## Project Structure

```text
DriveVigil-AI/
├── app/
│   ├── public/
│   │   ├── favicon.svg
│   │   └── models/                  # Self-hosted models & WASM (~49.6 MB; must stay committed)
│   │       ├── face_landmarker.task
│   │       ├── yolo11n.onnx
│   │       ├── ort/
│   │       │   └── ort-wasm-simd-threaded.wasm
│   │       └── wasm/
│   │           ├── vision_wasm_internal.js
│   │           ├── vision_wasm_internal.wasm
│   │           ├── vision_wasm_nosimd_internal.js
│   │           └── vision_wasm_nosimd_internal.wasm
│   ├── src/
│   │   ├── animations/
│   │   ├── components/
│   │   ├── core/                    # Detection, risk engine, calibration, storage, optional DB client
│   │   └── pages/                   # Home, LiveMonitor, History, TripReport, TestResults, Settings
│   ├── index.html
│   ├── package.json
│   ├── vercel.json                  # SPA rewrites excluding /models/ and /assets/
│   └── vite.config.ts
├── baseline/
│   └── drowsyfinal.py               # Python baseline implementation
├── evaluation/                      # Sample test events and trial CSV files
├── supabase/
│   └── schema.sql                   # Optional database schema (not connected by default)
└── README.md
```

---

## Local Development

**Prerequisites:** Node.js `^20.19.0 || >=22.12.0` and npm.

```bash
cd app
npm install
npm run dev
```

Open `http://localhost:5173` in a desktop browser (camera access is allowed on `localhost`).

### Other Scripts (run inside `app/`)

| Command | Purpose |
| --- | --- |
| `npm run dev:phone` | Starts HTTPS dev server exposed on local Wi-Fi for mobile camera testing (self-signed cert via `@vitejs/plugin-basic-ssl`) |
| `npm run build` | Type-checks (`tsc -b`) and builds production bundle into `app/dist/` |
| `npm run preview` | Serves the built `app/dist/` bundle locally |
| `npm run lint` | Runs `oxlint` |

---

## Deployment (Vercel)

The live deployment uses these Vercel project settings:

| Setting | Value |
| --- | --- |
| **Root Directory** | `app` |
| **Framework Preset** | `Vite` |
| **Build Command** | `npm run build` |
| **Output Directory** | `dist` |
| **Environment Variables** | None (Supabase cloud sync left unconfigured) |

- **SPA Routing:** `app/vercel.json` rewrites client-side routes (`/live`, `/history`, `/report`, `/results`, `/settings`) to `/index.html` while excluding `/models/*` and `/assets/*`.
- **HTTPS & Camera Access:** Vercel serves the site over HTTPS automatically, enabling `navigator.mediaDevices.getUserMedia` on desktop and mobile browsers.
- **No COOP/COEP Headers Needed:** `onnxruntime-web` runs with `numThreads = 1` (`app/src/core/phoneDetector.ts`), so `SharedArrayBuffer` headers are not required.

### Optional Supabase Cloud Sync

No Supabase credentials are configured in this repository. Without environment variables, **Settings → Your data** shows:

> `stored only in this browser, nothing is uploaded.`

To enable cloud syncing in your own project later, create a Supabase project using `supabase/schema.sql` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in your local `app/.env` or Vercel Environment Variables.
