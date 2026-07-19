# 🤖 ReviewerAI - Autonomous AI Code Reviewer for GitHub Pull Requests

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![Node.js](https://img.shields.io/badge/Node.js-v18%2B-green.svg)](https://nodejs.org/)
[![React](https://img.shields.io/badge/React-v19-61dafb.svg)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-v6-646cff.svg)](https://vitejs.dev/)
[![TailwindCSS](https://img.shields.io/badge/TailwindCSS-v4-38bdf8.svg)](https://tailwindcss.com/)
[![Google Gemini](https://img.shields.io/badge/AI-Google_Gemini-4285f4.svg)](https://ai.google.dev/)

**ReviewerAI** is a production-ready, full-stack AI developer assistant designed to automate code reviews on GitHub Pull Requests. Built with **React 19**, **Node.js/Express**, **MongoDB**, and **Google Gemini**, ReviewerAI parses raw git diff patches, detects security vulnerabilities, performance bottlenecks, and syntax errors, and automatically publishes structured inline code comments directly onto GitHub PRs as an automated bot.

---

## 📌 Table of Contents

- [Overview](#-overview)
- [Key Features](#-key-features)
- [UI Screenshots](#-ui-screenshots)
- [System Architecture](#-system-architecture)
- [Tech Stack](#-tech-stack)
- [Directory Structure](#-directory-structure)
- [Environment Variables](#-environment-variables)
- [Installation & Local Setup](#-installation--local-setup)
- [Authentication Flow](#-authentication-flow)
- [GitHub App & Webhook Flow](#-github-app--webhook-flow)
- [AI Review Engine & Failover](#-ai-review-engine--failover)
- [Production Deployment Guide](#-production-deployment-guide)
- [API Endpoints](#-api-endpoints)
- [Future Enhancements](#-future-enhancements)
- [License](#-license)

---

## 💡 Overview

Manual code reviews take hours of developer time and often miss critical edge cases or subtle performance leaks. **ReviewerAI** solves this problem by integrating directly into developer workflows:

1. Developers sign in securely via **GitHub OAuth**.
2. Repositories and active Pull Requests are loaded directly using GitHub REST APIs.
3. ReviewerAI fetches PR diff patches and passes them through a structured **Google Gemini** prompt matrix.
4. Line-by-line review comments and a holistic Quality Score (0–100) are generated.
5. The findings are published directly back to GitHub PRs via a **GitHub App Bot** using short-lived installation access tokens.

---

## 🚀 Key Features

- **🔑 Dual Authentication Pipeline**:
  - Stateless **GitHub OAuth** for user authentication and repository discovery.
  - Server-to-server **GitHub App RSA key pairing** to post comments on behalf of `ReviewerAI[bot]`.
- **⚡ Real-Time Repository Discovery**: Fetches public and private repositories directly with OAuth `repo` scope permissions.
- **🎨 Premium Dark-Mode UI**: Built with React 19, Tailwind CSS v4, Lucide icons, and interactive diff visualizers.
- **🧠 Resilient Gemini AI Engine**:
  - Structured JSON schema outputs for deterministic parsing.
  - Iterative exponential backoff retries (2s, 4s, 8s) on HTTP 503 service spikes.
  - Automatic model failover (`gemini-flash-latest` → `gemini-flash-lite-latest`).
- **💬 Direct GitHub PR Publishing**: Submits inline review comments mapped to exact file paths and line numbers, alongside an overall PR Summary comment.
- **⚡ Webhook Integration**: Listens for `pull_request.opened` and `pull_request.synchronize` events for headless automated reviews.

---

## 📷 UI Screenshots

> *Placeholder: Add your application screenshots here*

| Landing & OAuth Login | Repository Browser |
| :---: | :---: |
| ![Landing Page Placeholder](https://via.placeholder.com/600x350/0f172a/38bdf8?text=ReviewerAI+Landing+Page) | ![Repos Page Placeholder](https://via.placeholder.com/600x350/0f172a/38bdf8?text=Repository+Browser) |

| Pull Request Diff Visualizer | Published GitHub Review Comments |
| :---: | :---: |
| ![PR Details Placeholder](https://via.placeholder.com/600x350/0f172a/38bdf8?text=Interactive+PR+Diff+Review) | ![GitHub PR Comments Placeholder](https://via.placeholder.com/600x350/0f172a/38bdf8?text=Published+GitHub+Comments) |

---

## 🏗️ System Architecture

```mermaid
sequenceDiagram
    autonumber
    actor Developer
    participant Client as React 19 Frontend
    participant Server as Express Backend
    participant Auth as GitHub OAuth
    participant App as GitHub App (Octokit)
    participant Gemini as Google Gemini AI

    Developer->>Client: Click "Sign In with GitHub"
    Client->>Auth: Redirect to GitHub OAuth Authorize
    Auth-->>Server: Callback code -> /api/auth/github/callback
    Server->>Auth: Exchange code for OAuth Access Token (ghu_...)
    Server-->>Client: Generate JWT and redirect to /auth/callback
    
    Developer->>Client: Select Repository & Pull Request
    Client->>Server: GET /api/github/repos/:owner/:repo/pulls/:num/diff
    Server->>Auth: Fetch raw Git Patch Diff
    Auth-->>Server: Return Diff Content

    Developer->>Client: Click "Run AI Review"
    Client->>Server: POST /api/reviews/repos/:owner/:repo/pulls/:num
    Server->>Gemini: Prompt with Git Patch (Retry & Failover Queue)
    Gemini-->>Server: Return Structured JSON Review findings
    Server-->>Client: Display Quality Score & Inline Findings

    Developer->>Client: Click "Publish Review to GitHub"
    Client->>Server: POST /api/reviews/.../publish
    Server->>App: Mint short-lived Installation Access Token via RSA Key
    App->>Auth: POST /repos/:owner/:repo/pulls/:num/reviews as ReviewerAI[bot]
    Auth-->>Client: Success Status (200 OK)
```

---

## 🛠️ Tech Stack

### **Frontend**
- **Framework**: React 19 with Vite 6
- **Styling**: Tailwind CSS v4, Lucide React Icons
- **State & Data Fetching**: TanStack Query v5 (React Query), Axios
- **Routing**: React Router DOM v6
- **UI Components**: Radix UI primitives, Custom Skeletons & Error States

### **Backend**
- **Runtime**: Node.js v18+ with Express
- **Database**: MongoDB & Mongoose ODM
- **Security & JWT**: jsonwebtoken, CORS middleware
- **Logging & Diagnostics**: Winston Logger
- **GitHub Integration**: Octokit SDK, GitHub App JWT auth

### **AI Engine**
- **Model**: `@google/genai` (Google Gemini 2.5 / 1.5 Flash)
- **Resilience**: Exponential Backoff Retry Strategy & Model Failover

---

## 📁 Directory Structure

```
ai-code-review/
├── backend/
│   ├── src/
│   │   ├── config/             # Config loaders (githubApp.js, jwt.js, logger.js)
│   │   ├── middlewares/        # Express auth & validation middlewares
│   │   ├── models/             # Mongoose MongoDB schemas (User, Review)
│   │   ├── routes/             # REST routes (auth.js, github.js, reviews.js, webhooks.js)
│   │   ├── services/           # Business logic (ai.js, github.js)
│   │   ├── tests/              # Vitest unit & integration test suites
│   │   └── server.js           # Express app entry point
│   ├── .env.example            # Backend environment template
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── components/         # Reusable UI components (Button, Card, DiffViewer)
│   │   ├── context/            # React AuthContext provider
│   │   ├── features/           # Feature pages (Landing, Repos, PRs, Dashboard)
│   │   ├── services/           # Axios API service configured with import.meta.env
│   │   ├── App.jsx             # Route definitions
│   │   └── main.jsx
│   ├── .env.example            # Frontend environment template
│   ├── vercel.json             # SPA rewrite configuration for Vercel
│   └── package.json
└── README.md
```

---

## ⚙️ Environment Variables

### **Backend (`backend/.env`)**

```env
PORT=5000
NODE_ENV=development
FRONTEND_URL=http://localhost:5173

# Database Connection
MONGODB_URI=mongodb://localhost:27017/ai-code-review

# Stateless Authentication
JWT_SECRET=your_super_secret_jwt_key_32_chars

# Google Gemini API
GEMINI_API_KEY=your_google_gemini_api_key
GEMINI_MODEL=gemini-flash-latest

# GitHub App (For Posting Bot Comments)
GITHUB_APP_ID=123456
GITHUB_APP_PRIVATE_KEY="-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----"
# Alternatively for local dev: GITHUB_PRIVATE_KEY_PATH=./private-key.pem
GITHUB_WEBHOOK_SECRET=your_webhook_secret

# GitHub OAuth App (For User Login)
GITHUB_CLIENT_ID=your_github_client_id
GITHUB_CLIENT_SECRET=your_github_client_secret
```

### **Frontend (`frontend/.env`)**

```env
VITE_API_URL=http://localhost:5000
```

---

## 📥 Installation & Local Setup

### **1. Clone the Repository**
```bash
git clone https://github.com/your-username/reviewer-ai.git
cd ai-code-review
```

### **2. Install Dependencies**
```bash
# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### **3. Configure Environment Files**
Copy `.env.example` to `.env` in both folders and fill in your credentials.

---

## 🏃 Local Execution

Start both the backend server and frontend client in separate terminal windows:

```bash
# Terminal 1: Start Backend (Runs on http://localhost:5000)
cd backend
npm run dev

# Terminal 2: Start Frontend (Runs on http://localhost:5173)
cd frontend
npm run dev
```

Run unit tests:
```bash
cd backend
npm run test
```

---

## 🚀 Production Deployment Guide

### **Frontend Deployment (Vercel)**
1. Connect your GitHub repository to Vercel.
2. Set **Root Directory** to `frontend`.
3. Set Environment Variable:
   - `VITE_API_URL` = `https://your-render-backend.onrender.com`
4. Deploy! (`vercel.json` will automatically handle SPA rewrites).

### **Backend Deployment (Render Web Service)**
1. Connect your repository to Render.
2. Set **Root Directory** to `backend`.
3. Set Environment Variables:
   - `NODE_ENV` = `production`
   - `FRONTEND_URL` = `https://your-app.vercel.app`
   - `MONGODB_URI` = `mongodb+srv://... (MongoDB Atlas URI)`
   - `JWT_SECRET`, `GEMINI_API_KEY`, `GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`, `GITHUB_APP_ID`
   - `GITHUB_APP_PRIVATE_KEY` = Raw RSA Private Key string (Render handles multiline escaped `\n` automatically).
4. Build Command: `npm install`
5. Start Command: `npm start`

---

## 🔌 API Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Server health status check |
| `GET` | `/api/auth/github` | Public | Redirects user to GitHub OAuth login |
| `GET` | `/api/auth/github/callback` | Public | Handles OAuth code exchange and mints JWT |
| `GET` | `/api/auth/profile` | Authenticated | Fetches current user profile from JWT |
| `GET` | `/api/github/repos` | Authenticated | Lists all accessible user repositories |
| `GET` | `/api/github/repos/:owner/:repo/pulls` | Authenticated | Lists open Pull Requests in a repository |
| `GET` | `/api/github/repos/:owner/:repo/pulls/:num/diff` | Authenticated | Fetches raw Git Patch diff for a PR |
| `POST` | `/api/reviews/repos/:owner/:repo/pulls/:num` | Authenticated | Triggers Gemini AI code analysis |
| `POST` | `/api/reviews/repos/:owner/:repo/pulls/:num/publish` | Authenticated | Publishes review findings as `ReviewerAI[bot]` |
| `POST` | `/api/webhooks/github` | Webhook Signature | Processes GitHub Webhook events |

---

## 🔮 Future Enhancements

- [ ] **Multi-Model Selector**: Support OpenAI GPT-4o and Anthropic Claude 3.5 Sonnet alongside Gemini.
- [ ] **Custom Style Guide Upload**: Allow teams to upload `.eslintrc` or custom markdown coding guidelines for Gemini to enforce.
- [ ] **Slack & Discord Notifications**: Send real-time instant alerts when a PR quality score drops below threshold.

---

## 📄 License

Distributed under the **MIT License**. See `LICENSE` for more information.
