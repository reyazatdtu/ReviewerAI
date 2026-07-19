# ReviewerAI - Developer & Architecture Guide

Welcome to the **ReviewerAI Developer Handbook**. This document serves as the master reference for the system architecture, database design, API specification, deployment process, and engineering practices of the AI-Powered GitHub Code Review Assistant.

---

## 1. System Architecture

ReviewerAI is built on a decoupled, three-tier architecture designed for multi-tenancy, security, and scalability.

```text
    ┌──────────────────────────┐      HTTPS      ┌─────────────────────────┐
    │  React Frontend (Vite)   │ ◄─────────────► │   Node.js Backend       │
    │  (Hosted on Vercel)      │                 │   (Hosted on Render)    │
    └──────────────────────────┘                 └────────────┬────────────┘
                                                              │
                                            Mongoose/TCP      │      HTTPS
                                                              ▼
                                                 ┌─────────────────────────┐
                                                 │   MongoDB Database      │
                                                 │   (Atlas Cloud / Local) │
                                                 └─────────────────────────┘
```

### Authentication Sequence Flow
This diagram details the User-to-Server OAuth 2.0 flow used to securely authenticate developers and assign stateless JWT sessions:

```mermaid
sequenceDiagram
    autonumber
    actor Dev as Developer
    participant FE as React Frontend (Vite)
    participant BE as Express Backend
    participant GH as GitHub OAuth
    
    Dev->>FE: Click "Sign In with GitHub"
    FE->>BE: GET /api/auth/github
    BE->>GH: Redirect to authorization screen
    GH-->>Dev: Present OAuth consent screen
    Dev->>GH: Approve scopes
    GH-->>BE: Redirect to /api/auth/github/callback?code=CODE
    BE->>GH: POST /login/oauth/access_token (Exchange Code)
    GH-->>BE: Return User Access Token
    BE->>GH: GET /user (Fetch Profile details)
    GH-->>BE: Return profile JSON
    BE->>BE: Generate stateless JWT (encodes User Token)
    BE-->>FE: Redirect with JWT (?token=JWT)
    FE->>FE: Store JWT in LocalStorage & update AuthContext
```

### Webhook Event Auto-Review Sequence Flow
The diagram below shows the headless event flow triggered when GitHub sends a `pull_request` webhook:

```mermaid
sequenceDiagram
    autonumber
    participant GH as GitHub Webhook Hook
    participant BE as Express Backend
    participant DB as MongoDB
    participant AI as Gemini LLM Engine

    GH->>BE: POST /api/webhooks (with x-hub-signature-256)
    Note over BE: Verifies HMAC-SHA256 signature<br/>Checks Event Deduplication ID
    
    alt Event is duplicate
        BE-->>GH: 202 Accepted (skips processing)
    else Event is unique
        BE-->>GH: 202 Accepted (processes asynchronously)
        BE->>BE: Sign App JWT (RS256 with .pem private key)
        BE->>GH: POST /app/installations/{id}/access_tokens
        GH-->>BE: Return Installation Access Token (IAT)
        BE->>GH: GET /repos/{owner}/{repo}/pulls/{number} (Accept: diff)
        GH-->>BE: Return unified patch diff text
        BE->>AI: reviewCode(diff)
        AI-->>BE: Return structured review JSON
        BE->>DB: Save Review history record
        BE->>GH: POST /repos/{owner}/{repo}/pulls/{number}/reviews (Post Comments as Bot)
        GH-->>BE: Published comments under ReviewerAI[bot]
    end
```

---

## 2. Database Schema Specifications

ReviewerAI uses MongoDB for historical persistence and webhook deduplication. 

### User Schema (`User.js`)
Stores authenticated user profile cache summaries.
- **`githubId`** (Number, Unique, Index): Unique ID from GitHub user profile.
- **`login`** (String, Required): GitHub username.
- **`name`** (String): Display name.
- **`avatarUrl`** (String): Path to the user profile avatar.
- **`lastLogin`** (Date, Default: Date.now): Audit timestamp of last session.

### Review Schema (`Review.js`)
Persists the findings returned by the Gemini AI Engine.
- **`owner`** (String, Required): Repo owner username/organization.
- **`repo`** (String, Required): Repository name.
- **`pullNumber`** (Number, Required): Pull Request number.
- **`qualityScore`** (Number, Required): Code quality assessment metric (0-100).
- **`summary`** (String, Required): Summary of findings in Markdown format.
- **`reviews`** (Array): Individual line findings matching:
  - `file` (String, file path)
  - `line` (Number, 1-indexed code line)
  - `severity` (String: critical/warning/info)
  - `title` (String, title of check)
  - `description` (String, explanation)
  - `suggestedFix` (String, fix suggestion)
  - `exampleCode` (String, complete fix example)
- **`createdAt`** (Date, Default: Date.now): Audit timestamp of review generation.

### ProcessedWebhook Schema (`ProcessedWebhook.js`)
Prevents double-reviews by logging processed webhook events. Uses a MongoDB TTL index to clean up logs automatically.
- **`eventId`** (String, Unique, Required, Index): The `x-github-delivery` header uuid.
- **`processedAt`** (Date, Default: Date.now, Expires: 3600): Evicts log entry automatically after 1 hour.

---

## 3. Project Directory Structure

```text
ai-code-review/
├── .github/workflows/ci.yml # CI automation pipeline configuration
├── docs/
│   ├── openapi.yaml         # Swagger / OpenAPI specification
│   └── developer_guide.md   # System manual (this file)
├── backend/
│   ├── src/
│   │   ├── config/          # Configurations & initializers
│   │   │   ├── db.js
│   │   │   ├── jwt.js
│   │   │   ├── logger.js    # Winston multi-level logging configuration
│   │   │   ├── githubApp.js # Octokit App PEM credential initialization
│   │   │   ├── webhooks.js  # HMAC validations & deduplications
│   │   │   └── configValidator.js
│   │   ├── middlewares/     # Middleware validators
│   │   │   └── auth.js
│   │   ├── models/          # Mongoose database models
│   │   ├── routes/          # API route definitions
│   │   ├── services/        # Business logic services
│   │   └── tests/           # Integration tests
│   ├── eslint.config.js     # ESLint configuration
│   ├── vitest.config.js     # Vitest configuration
│   └── package.json
└── frontend/
    ├── src/
    │   ├── context/         # Auth contexts
    │   ├── pages/           # Pages & Dashboards
    │   └── tests/           # React component tests
    ├── vite.config.js
    └── package.json
```

---

## 4. Setup & Installation Guide

### Prerequisites
- **Node.js**: v18+ or v20+ recommended.
- **MongoDB**: A local instance running on `localhost:27017` or a MongoDB Atlas connection URI.

### Step 1: Clone and Install Dependencies
Navigate into each workspace subdirectory to install local dependencies:
```bash
# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

### Step 2: Configure Environment Settings
Create a `.env` file inside the `backend/` directory:
```env
PORT=5000
NODE_ENV=development
JWT_SECRET=your_jwt_secret_key_minimum_32_chars
MONGODB_URI=mongodb://localhost:27017/ai-code-review
FRONTEND_URL=http://localhost:5173

# Configure GitHub App
GITHUB_APP_ID=your_github_app_id
GITHUB_CLIENT_ID=your_github_client_id
GITHUB_CLIENT_SECRET=your_github_client_secret
GITHUB_WEBHOOK_SECRET=your_github_webhook_secret
GITHUB_PRIVATE_KEY_PATH=C:/Users/Reyaz/.gemini/antigravity/scratch/ai-code-review/backend/private-key.pem

# Configure Gemini
GEMINI_API_KEY=your_gemini_api_key
```

### Step 3: Run the Test Suite
Ensure the test suites execute and pass:
```bash
cd backend
npm run test:coverage
```

### Step 4: Run the Application
Open two terminals to launch development servers simultaneously:
```bash
# Terminal 1: Launch Backend API
cd backend
npm run dev

# Terminal 2: Launch Frontend Client
cd frontend
npm run dev
```
Open **`http://localhost:5173`** in your browser to start using ReviewerAI.

---

## 5. Security & Troubleshooting Checklist

### Troubleshooting Guide
- **MongoDB connection errors**: If MongoDB is not running locally, the server logs a warning and runs in stateless mode. Start your MongoDB daemon (`mongod`) to enable review histories saving.
- **Webhook HMAC-SHA256 signature verification fails**: Verify that `GITHUB_WEBHOOK_SECRET` matches the string configured in your GitHub App dashboard.
- **Cannot GET / on port 5000**: This is the backend API URL. Make sure to visit **`http://localhost:5173`** for the frontend application.

### Security Best Practices
1. **Stateless JWT Rotation**: User tokens are encrypted on the backend and stored in the frontend's local storage. In production, JWTs are signed with a secure HS256 key, expire in 24 hours, and can be rotated by changing `JWT_SECRET`.
2. **Webhook Signature Matching**: All webhook request payloads are cryptographically checked using HMAC-SHA256 signatures before processing.
3. **Bot Comments Scopes**: We request the narrowest possible permission scopes (Metadata: Read-only, Pull Requests: Read & Write) to minimize security risks.
