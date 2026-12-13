# CyberShield AI

**CyberShield AI** is a browser-based cybersecurity workbench built with React and Vite for phishing detection, email header forensics, OSINT footprint triage, password breach verification, optical webcam privacy auditing, and interactive incident investigation.

Designed with an accessible dark blue/cyan enterprise interface (with dark/light theme support), CyberShield runs privacy-preserving client-side analysis directly in the browser and pairs deterministic local heuristics with real public REST and browser hardware APIs.

---

## Table of Contents

- [Key Features](#key-features)
  - [Core Security & Phishing Modules](#core-security--phishing-modules)
  - [Web Security, Password & Incident Modules](#web-security-password--incident-modules)
  - [Disabled / Reversible Modules](#disabled--reversible-modules)
- [Technology Stack](#technology-stack)
- [Project Architecture](#project-architecture)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation & Local Development](#installation--local-development)
  - [Environment Variables](#environment-variables)
- [Available Scripts](#available-scripts)
- [API Integrations & Transparency Boundaries](#api-integrations--transparency-boundaries)
- [Testing, Code Quality & Performance Practices](#testing-code-quality--performance-practices)
- [GitHub Repository & Team Collaboration](#github-repository--team-collaboration)

---

## Key Features

### Core Security & Phishing Modules

- **Landing, Authentication & Profile Management** (`/`, `/login`, `/signup`, `/forgot-password`, `/app/profile`)
  - Protected routing with React Router, controlled form validation, password visibility toggles, accessible error linkage (`aria-invalid` / `aria-describedby`), duplicate-submit prevention, toast notifications, and `localStorage`-backed session persistence.
- **Security Dashboard** (`/app/dashboard`)
  - Displays security posture metrics, `Recharts` visualizations (`WeeklyThreatsChart`, `MonthlyScansChart`, `RiskDistributionChart`), quick action navigation cards, and dynamic **Redux Toolkit** updates reflecting Phishing Simulator accuracy and completed scenario counts.
- **Screenshot Phishing Analyzer** (`/app/screenshot-analyzer`)
  - Drag-and-drop or file-picker upload (PNG, JPG, JPEG, WEBP up to 10 MB) with client-side OCR via `tesseract.js` and deterministic phishing keyword, urgency, credential-harvesting, and suspicious URL heuristics.
- **Visual Phishing Detection Lab** (`/app/visual-phishing`)
  - Evaluates screenshots and built-in training scenarios using multi-rule heuristics, an interactive `EvidenceMatrix`, zoomable `ImageInspectionViewer`, session `AnalysisHistory` (`OCR_FAILED`, `INSUFFICIENT_EVIDENCE`, and scored verdicts), and printable reports.
- **Email Forensics Lab & Email Account Discovery** (`/app/email-forensics`, `/app/email-account-discovery`)
  - **Email Forensics:** Client-side RFC 5322 header parser checking SPF/DKIM/DMARC `Authentication-Results`, `From`/`Reply-To` mismatches, relay hop delays, suspicious links, and filterable forensic findings.
  - **Email Account Discovery:** Runs concurrent OSINT lookups with `AbortSignal` cancellation and rate-limit handling across Gravatar, OpenPGP, and GitHub, clearly separating live API evidence from local domain heuristics and marking unavailable checks (such as paid HIBP v3 breach endpoints and LinkedIn) honestly as `UNAVAILABLE`.
- **Interactive Phishing Simulator** (`/app/phishing-simulator`)
  - Scenario-based phishing decision drills with sender/link/message inspection panels, instant explanations, and global **Redux Toolkit** (`phishingSlice`) + `localStorage` progress tracking synced to the Dashboard.
- **Webcam Security Lab** (`/app/webcam-security`)
  - Requires explicit user action before requesting camera access (`navigator.mediaDevices.getUserMedia`), handles permission/hardware/unsupported-browser errors, enforces single-flight startup and full `MediaStreamTrack` cleanup on stop or unmount, computes local frame motion/brightness/contrast/stability telemetry on an off-screen HTML5 `<canvas>`, runs browser Permissions API and `enumerateDevices()` audits, and keeps captured snapshots strictly in RAM unless explicitly downloaded.
- **AI Security Copilot** (`/app/coming-soon/ai-copilot`)
  - Interactive `SIMULATED DEMO` assistant supporting multi-session `localStorage` chat history, `.eml`/screenshot attachment handoffs across modules, progressive 4-stage artifact scan demonstrations, keyboard-accessible dialogs (`Escape` dismissal), and optional browser Web Speech API voice commands (`voiceNavigationService.js`).

### Web Security, Password & Incident Modules

- **Password Security Lab** (`/app/password-lab`, `/app/password-security`): Local entropy/crack-time estimation paired with live k-Anonymity Have I Been Pwned (HIBP) SHA-1 prefix lookups, timeouts, `429` rate-limit handling, and retry controls.
- **Incident Command Center & Investigation Workspace** (`/app/incidents`, `/app/incidents/investigate`, `/app/incidents/report`): Incident triage backed by Redux Toolkit (`sampleCasesSlice`) and `localStorage`, plus live **BoundaryDNS** domain reputation lookups with validation, cancellation, and retry support.
- **Additional Shared / Teammate Modules**: Smart URL Scanner (`/web-security/url-scanner`), QR Security Scanner (`/web-security/qr-scanner`), Fake Website Challenge (`/web-security/challenge`), Phishing Challenge (`/app/phishing-challenge`), CyberRescue Assistant (`/app/cyber-rescue`), Security Command Center (`/app/security-center`), and Settings (`/app/settings`).

### Disabled / Reversible Modules

- **Real-Time Threat Intelligence & Live Cyber Threat Map** (`/app/coming-soon/threat-intel`, `/app/coming-soon/threat-map`) are currently gated behind `ENABLE_THREAT_INTEL = false` and `ENABLE_THREAT_MAP = false` in [ComingSoonFeature.jsx](src/pages/features/ComingSoonFeature.jsx) and redirect to `/` in [App.jsx](src/App.jsx). Their components remain lazy-split so inactive bundles are not downloaded.

---

## Technology Stack

| Layer | Technologies |
|---|---|
| **Framework & Language** | React `19.2`, Vite `8.2`, JavaScript (`ES6+` modules) |
| **Routing** | React Router DOM `7.18` (nested, dynamic, and protected routes + `React.lazy`/`Suspense`) |
| **State Management** | Redux Toolkit `2.13`, React Redux `9.3`, React Context API (`AuthContext`, `ThemeContext`, `ToastContext`, `CyberRescueContext`) |
| **Styling & Motion** | Tailwind CSS `4.3` (`@tailwindcss/postcss`), CSS3 custom properties, Framer Motion `13.1`, React Icons `5.7` |
| **Client-Side Analysis & Charts** | Tesseract.js `7.0` (OCR), Recharts `3.10`, `jsqr` `1.4`, `@yudiel/react-qr-scanner` `2.6`, Web Crypto / MediaDevices / Canvas / Speech APIs |
| **Testing & Tooling** | Vitest `5.1`, React Testing Library `16.3`, `@testing-library/user-event`, `@testing-library/jest-dom`, `jsdom`, ESLint `10.8` |
| **Serverless Proxy / Deployment** | Vercel Node serverless handler (`api/urlhaus-feed.js`, `vercel.json`) + Vite dev middleware |

---

## Project Architecture

```text
CyberShield/
├── api/
│   └── urlhaus-feed.js             # Serverless threat feed proxy (URLhaus + TweetFeed fallback)
├── public/                         # Static assets
├── src/
│   ├── components/
│   │   ├── auth/                   # Auth split layout
│   │   ├── charts/                 # Recharts dashboard cards and chart components
│   │   ├── common/                 # Reusable Button, Card, Input, Loader, Table, RouteErrorBoundary
│   │   ├── dashboard/              # StatCard, QuickActions, RecentActivity
│   │   ├── layout/                 # ProtectedRoute, DashboardLayout, Sidebar, DashboardHeader, Navbar, Footer
│   │   └── security/               # AICopilotChat, CameraViewport, email-forensics/, email-discovery/, visual-phishing/, threat-intel/, threat-map/
│   ├── constants/
│   │   └── routes.js               # Route paths and sidebar/navigation definitions
│   ├── context/                    # AuthContext, ThemeContext, ToastContext, CyberRescueContext
│   ├── data/                       # Mock datasets (mockDashboard, mockUser, phishingChallengeData)
│   ├── hooks/                      # Custom hooks (useCountUp, useOnScreen)
│   ├── modules/                    # Shared Web Security & challenge modules (qr-security, fake-website-challenge, phishing-challenge)
│   ├── pages/
│   │   ├── features/               # Primary CyberShield labs & scanners + ComingSoonFeature shell
│   │   └── ...                     # Landing, Login, SignUp, ForgotPassword, Dashboard, Profile, Settings, PasswordSecurity, Incident*
│   ├── security/                   # URL parsing and rule-engine modules
│   ├── services/                   # visionService, emailDiscoveryService, threatIntelService, aiCopilotService, voiceNavigationService, etc.
│   ├── store/                      # Redux store (store.js), phishingSlice.js, sampleCasesSlice.js
│   ├── test/
│   │   └── setup.js                # Shared Vitest/RTL setup
│   ├── utils/                      # phishingHeuristics, visionUtils, email/incident storage, md5, passwordCrackingEstimator
│   ├── App.jsx                     # Router, providers, Suspense & RouteErrorBoundary composition
│   ├── index.css                   # Tailwind theme variables, dark/light mode styles, print styles
│   └── main.jsx                    # Application entry point
├── .env.example                    # Example environment configuration
├── eslint.config.js                # ESLint flat config (JS/JSX + Vitest globals)
├── package.json                    # Dependencies and npm scripts
├── vercel.json                     # Vercel rewrites for /api/urlhaus-feed and SPA routing
└── vite.config.js                  # Vite, dev threat-feed middleware, and Vitest jsdom config
```

---

## Getting Started

### Prerequisites

- **Node.js** (v18+ or v20+ LTS recommended)
- **npm** (included with Node.js)

### Installation & Local Development

1. Clone the repository and switch into the project directory:
   ```bash
   git clone https://github.com/radhika200gupta-tech/CyberShield.git
   cd CyberShield
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. *(Optional)* Create a `.env` file from `.env.example` if you want to configure an optional URLhaus key for the proxy:
   ```bash
   cp .env.example .env
   ```
4. Start the development server:
   ```bash
   npm run dev
   ```
   Open the local URL printed by Vite (default: `http://localhost:5173`).

### Environment Variables

See `.env.example`:

| Variable | Required | Purpose |
|---|---|---|
| `URLHAUS_AUTH_KEY` | No (optional) | Free abuse.ch personal Auth-Key used only server-side by `/api/urlhaus-feed` and the Vite dev middleware (`vite.config.js`). Never exposed to client code. When omitted, the threat feed falls back to public TweetFeed telemetry. |
| `PORT` | No (optional) | Local development server port reference (default `5173`). |

> Never commit real `.env` credentials to version control.

---

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Starts the Vite development server with the local `/api/urlhaus-feed` proxy middleware. |
| `npm run build` | Builds the optimized production bundle into `dist/` with route- and panel-level code splitting. |
| `npm run preview` | Serves the built `dist/` bundle locally to preview production output. |
| `npm run test` | Runs the full Vitest test suite once (`vitest run`) using `jsdom`. |
| `npm run test:watch` | Runs Vitest in interactive watch mode. |
| `npm run lint` | Runs ESLint across the repository (`eslint .`). |

---

## API Integrations & Transparency Boundaries

CyberShield explicitly distinguishes real external/browser APIs from simulated or heuristic-only workflows:

| Workflow | Integration Type | Details & Limitations |
|---|---|---|
| **Password Breach Check** (`PasswordSecurity.jsx`) | **Real External REST API** | Computes SHA-1 locally via Web Crypto (`crypto.subtle`) and queries `https://api.pwnedpasswords.com/range/{prefix}` (k-Anonymity; full password never leaves the browser). |
| **Domain Reputation Check** (`InvestigationWorkspace.jsx`) | **Real External REST API** | Queries `https://dns.boundarylogiclabs.com/check?name={domain}` with an `8s` `AbortController` timeout, `429` handling, and Retry UI. |
| **Email Account Discovery** (`emailDiscoveryService.js`) | **Hybrid (Real OSINT + Local Heuristics)** | Performs live client checks against Gravatar MD5 avatars, OpenPGP (`keys.openpgp.org`), and GitHub public user search (`api.github.com/search/users` with `403`/`429` handling). Email subaddressing and consumer-domain indicators are labeled as local heuristics; HIBP v3 breach lookup and LinkedIn checks are explicitly labeled `UNAVAILABLE` rather than mocked. |
| **Threat Intel Feed Proxy** (`api/urlhaus-feed.js`, `threatIntelService.js`) | **Real External REST API (Route Disabled by Default)** | Queries `/api/urlhaus-feed` (with `8s` upstream timeouts) and falls back to public TweetFeed CSV telemetry; IP enrichment (`geoThreatService.js`) uses `freeipapi.com`. Currently disabled in UI routing (`ENABLE_THREAT_INTEL = false`, `ENABLE_THREAT_MAP = false`). |
| **Authentication & Profile** (`AuthContext.jsx`) | **Local Demo Auth (`localStorage`)** | Uses `mockUser` and `localStorage` (`cybershield-user`) as a frontend Phase 1 session layer without a live backend auth database. |
| **Dashboard Charts & Phishing Simulator** (`mockDashboard.js`, `phishingSlice.js`) | **Mock Telemetry + Live Redux State** | Baseline chart metrics use static sample data while Phishing Simulator stats reflect live user completions stored via Redux Toolkit + `localStorage`. |
| **Screenshot Analyzer, Visual Phishing Lab & Email Forensics** | **Client-Side Computation (OCR + Rules)** | Runs `tesseract.js` OCR and RFC 5322/phishing heuristics locally in the browser; does not upload screenshots or raw email headers to a backend server. |
| **Webcam Security Lab** (`visionService.js`) | **Browser Hardware & Permissions APIs** | Uses `navigator.mediaDevices.getUserMedia`, `enumerateDevices()`, `navigator.permissions.query`, and local HTML5 canvas processing; browser sandboxes cannot audit OS-level background processes. |
| **AI Security Copilot** (`AICopilotChat.jsx`, `aiCopilotService.js`) | **Simulated Demo + Browser Speech API** | Labeled `SIMULATED DEMO`; generates structured responses and progressive scan demos client-side without external LLM keys, plus optional Web Speech API voice commands/TTS in supported browsers. |

---

## Testing, Code Quality & Performance Practices

- **Automated Testing (Vitest + React Testing Library):**
  - 15 test suites (`64` automated tests) covering Redux Toolkit state transitions (`phishingSlice.test.js`), phishing heuristics (`phishingHeuristics.test.js`), Visual Phishing UI (`VisualPhishingComponents.test.jsx`), Screenshot Analyzer validation/drag-drop/OCR error flows (`ScreenshotAnalyzer.test.jsx`), Email Forensics & Discovery (`emailForensics.test.js`, `emailDiscoveryService.test.js`, `EmailDiscoveryAndForensics.test.jsx`), HIBP & BoundaryDNS & Threat Intel async workflows (`PasswordSecurity.test.jsx`, `InvestigationWorkspace.test.jsx`, `threatIntelService.test.js`), Webcam `MediaStream` lifecycle (`WebcamSecurityLab.test.jsx`), Profile form accessibility (`Profile.test.jsx`), layout/Copilot keyboard dialogs (`AccessibilityAndResponsive.test.jsx`), and lazy panel splitting (`ComingSoonFeature.test.jsx`).
  - Browser hardware, OCR, and external REST endpoints are deterministically mocked in `jsdom`; live browser testing across physical devices requires manual verification in Chrome/Edge.
- **Code Splitting & Error Recovery:**
  - Protected page routes in `App.jsx` and heavy embedded panels inside `ComingSoonFeature.jsx` use `React.lazy()` and `<Suspense>` fallbacks alongside `RouteErrorBoundary` for resilient chunk error recovery.
- **ESLint Scope Note:**
  - All primary Phishing, Email Forensics/Discovery, Webcam Security, Security Copilot, Dashboard, Profile, and Auth modules pass targeted ESLint checks cleanly. Repository-wide `npm run lint` (`eslint .`) still reports pre-existing lint issues in shared/teammate Web Security and Security Command modules, disabled threat modules, unused legacy files, and one-off scripts in `scratch/`.

---

## GitHub Repository & Team Collaboration

- **Repository:** [radhika200gupta-tech/CyberShield](https://github.com/radhika200gupta-tech/CyberShield)
- **Active Development Branch:** `feat/eval3-improvements`
- **Module Organization:** Built as a collaborative multi-module college frontend project combining Phishing Investigation, Email Security, Webcam Privacy Auditing, and Security Copilot features with teammate Web Security, Password Security, CyberRescue, and Incident Command Center modules.
