# DevTrack

Software teams often manage feature tasks, bug reports, test results, and status updates across scattered spreadsheets, chat threads, and emails. That fragmentation obscures ownership, mixes feature development with bug fixing, and makes project progress difficult to track. DevTrack is a MERN-stack task management, quality assurance, and bug tracking application built to centralize these workflows in one workspace. It enforces project-scoped permissions across Managers, Developers, and Testers so work moves cleanly from assignment through QA verification to final closure.

## Features

- **Manager:** Create and manage projects, set a project testing URL, add registered users by email, assign `developer` or `tester` roles, create development tasks, assign developers and testers to tasks and bugs, review developer submissions, approve and close verified work, and monitor project completion and workload analytics.
- **Developer:** View assigned development tasks in **My Tasks** and assigned bugs in **My Issues** separately, start work, submit completed work for QA with implementation summaries and testing instructions, track submission history in **My Submissions**, and fix returned issues in **Rejected Fixes**.
- **Tester:** Review assigned work in **Testing Queue** (filtered by development testing and bug retesting), create and execute text-based test cases, record test history, verify fixes when required tests pass or reject them with feedback, and report structured, text-based bugs.
- **Core Platform:** HTTP-only JWT cookie authentication with session revocation, an 8-column drag-and-drop Kanban board with type filters, persistent in-app notifications, issue comments, and append-only activity timelines.

## Tech Stack

- **Frontend:** React 18, Vite 6, React Router 6, TanStack Query 5, Axios, React Hook Form, Zod, Tailwind CSS, Lucide React, Recharts, dnd-kit
- **Backend:** Node.js, Express 4, Mongoose 8, JSON Web Tokens, bcryptjs, Helmet, CORS, express-rate-limit, Zod, Morgan
- **Database:** MongoDB / MongoDB Atlas
- **Testing & Tooling:** Vitest, Supertest, mongodb-memory-server, ESLint, Prettier, GitHub Actions

## Architecture

The React SPA communicates with the Express REST API over `/api/v1` using credentialed requests (`withCredentials: true`). Express validates origins, rate limits, JWT session cookies, and Zod schemas before routing requests to service modules that persist data in MongoDB through Mongoose models.

```mermaid
flowchart LR
  Client["React SPA (Vite)"] -->|HTTP /api/v1| API["Express API"]
  API --> Auth["JWT Cookie Auth & Role Guards"]
  Auth --> Services["Controllers & Services"]
  Services --> DB[("MongoDB")]
```

```text
DevTrack/
├── .github/workflows/ci.yml       # CI pipeline (lint, tests, build)
├── client/                        # React + Vite frontend
│   ├── src/
│   │   ├── components/            # UI primitives, Kanban board, issue & chart components
│   │   ├── context/               # AuthContext, WorkspaceContext
│   │   ├── layouts/               # AppShell sidebar, navbar, notifications
│   │   ├── pages/                 # Role-based pages (MyTasks, MyIssues, TestingQueue, etc.)
│   │   ├── services/              # Axios API client and endpoint wrappers
│   │   └── utils/                 # Formatting and lifecycle helpers
│   ├── .env.example
│   └── vercel.json
├── server/                        # Express + Mongoose backend
│   ├── scripts/                   # Legacy data migration script
│   ├── src/
│   │   ├── config/                # Zod environment validation
│   │   ├── controllers/           # HTTP request handlers
│   │   ├── middleware/            # Auth, origin check, validation, error handler
│   │   ├── models/                # User, Project, Issue, Submission, TestCase, Comment, Activity, Notification
│   │   ├── routes/                # Express route definitions
│   │   ├── services/              # Business logic and lifecycle enforcement
│   │   └── validators/            # Zod request and query schemas
│   ├── tests/                     # Vitest + Supertest integration suite
│   └── .env.example
├── docs/                          # API, database, architecture, deployment, and test docs
├── postman/                       # Postman collection
├── render.yaml
└── package.json
```

## Installation

Prerequisites: Node.js 20+ LTS, npm 10+, and a running MongoDB instance (local or MongoDB Atlas).

```powershell
git clone <your-repository-url>
cd DevTrack
npm install
Copy-Item server\.env.example server\.env
Copy-Item client\.env.example client\.env
```

Configure `server/.env` with your values:

```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://127.0.0.1:27017/devtrack
JWT_SECRET=replace-with-a-random-32-plus-character-secret
CLIENT_ORIGIN=http://localhost:5173
```

`client/.env` uses `VITE_API_URL=/api/v1` for local Vite proxy development.

## Running the Application

Start both servers concurrently or in separate terminals:

```powershell
npm run dev
```

Or separately:

```powershell
npm run dev:server
npm run dev:client
```

- Frontend URL: `http://localhost:5173`
- Backend health check: `http://localhost:5000/api/v1/health`

Run linting, automated tests, and the production build:

```powershell
npm run lint
npm test
npm run build
```

All 36 backend integration tests across 6 test files pass against an isolated `mongodb-memory-server` database, and ESLint and `vite build` pass without errors.

**Vercel Deployment:** Deploy `server` and `client` as two Vercel projects from the same repository:
- Backend (`Root Directory: server`): set `NODE_ENV=production`, `MONGODB_URI`, `JWT_SECRET`, and `CLIENT_ORIGIN` (your Vercel frontend URL). `server/server.js` exports the Express app for Vercel's native Express runtime and reuses cached MongoDB connections across invocations.
- Frontend (`Root Directory: client`, `Build Command: npm run build`, `Output Directory: dist`): set `VITE_API_URL=https://<your-backend-project>.vercel.app/api/v1`.

Known limitations: frontend React components and drag-and-drop interactions are verified via ESLint, Vite production builds, and manual browser testing rather than automated browser tests; standalone `mongodb-memory-server` does not run a replica set, so cascade deletes use ordered cleanup fallback in tests; cross-origin deployments rely on Bearer JWT headers when third-party cookies are blocked.

## AI Development Experience — Code0

CodeZero (with GitHub Copilot in VS Code) was used during the core development phases:

1. **Workspace Foundation & Architecture:** While setting up the monorepo, CodeZero scaffolded the npm workspaces, ESLint/Prettier config, Vite + Tailwind frontend, Express/Mongoose entry points, and initial design docs (`db5e0fc`, `8f510c9`). I verified the workspace scripts and initial health check test.
2. **Backend Core & Authentication:** While building user auth, CodeZero implemented the `User` model, bcrypt password hashing, HTTP-only JWT cookies with `sessionVersion` revocation, Origin CSRF checks, rate limiting, and `auth.test.js` (`640ed97`). I verified all 7 auth tests and Zod environment validation.
3. **Projects, Issues & Lifecycle:** While implementing core tracking, CodeZero created the `Project`, `Issue`, and `Activity` models, atomic `issueCounter` ID generation, assignment guards, and `projects.test.js` / `issues.test.js` (`640ed97`). I verified all 17 tests and the cascade-delete fallback behavior.
4. **Frontend Workflows & Kanban:** While building the React UI, CodeZero created protected routing, Axios and TanStack Query integration, `AppShell`, issue/project forms, and the `@dnd-kit` Kanban board (`640ed97`). I verified linting, Vite production builds, and local rendering.
5. **Collaboration & Analytics:** While adding team collaboration and reporting, CodeZero implemented `Comment` CRUD, MongoDB analytics aggregations, Recharts charts, Postman docs, and `collaboration-analytics.test.js` (`640ed97`).
