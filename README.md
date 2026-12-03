# CareerOS — From Career Confusion to Career Clarity .

![Codecov](https://codecov.io/gh/AnjaniBeesu/Career-OS/branch/main/graph/badge.svg)

**From career uncertainty to a structured, actionable career journey.**

CareerOS is an AI-powered career development platform built for **Hack2Skill × Prompt War**, developed using **Google AI Studio and Gemini**.

Instead of treating career development as a collection of disconnected tasks, CareerOS brings career discovery, skill development, project building, opportunity exploration, professional branding, and job preparation into one personalized workspace.

The goal is simple: help users understand where they stand, identify where they want to go, and figure out what they should do next.

live link : https://careeros-8827-838428006372.asia-southeast1.run.app/

---

## 1. The Problem

Most conventional job portals are designed around a relatively narrow objective: connecting candidates with job listings.

But finding a suitable job is only one part of building a career.

A student or early-career professional may have questions long before they are ready to apply:

- Which career direction actually suits my interests and abilities?
- What skills am I missing for my target role?
- How should I organize my learning?
- What projects can demonstrate my abilities?
- Where can I find hackathons, open-source programs, internships, and other opportunities?
- How do I communicate my experience through a resume or professional profile?
- Am I genuinely ready to apply for a particular position?

These questions are interconnected, but most platforms address them separately.

This creates a gap between knowing what a career requires and having a practical system to work towards it.

## 2. Our Approach

CareerOS approaches career development as a continuous process rather than a one-time job search.

The platform is built around eight connected areas, each addressing a specific question in the user's career journey.

Our approach follows three principles:

**Personalization over generic recommendations**

Career guidance should consider a person's academic background, skills, interests, experience, projects, and career goals instead of giving everyone the same recommendations.

**Action over information overload**

Recommendations should translate into practical next steps, milestones, learning activities, projects, and opportunities that users can actually work on.

**One connected ecosystem**

Progress in one area should inform the others. For example, a user's target career influences their roadmap, their skill gaps influence learning recommendations, and their projects contribute to their professional identity and job readiness.

CareerOS is designed to connect these stages into a single workflow.

---

## 3. The Eight Pillars of CareerOS

CareerOS connects eight essential stages of career development:

### 01 — Discover
Explore AI-recommended career paths based on your interests, skills, and goals.

### 02 — Roadmap
Turn career goals into prioritized milestones and actionable daily plans.

### 03 — Learn & Upskill
Identify skill gaps, discover relevant learning resources, and track progress.

### 04 — Build & Showcase
Create projects, connect GitHub repositories, and build a portfolio of practical work.

### 05 — Opportunities
Discover and bookmark hackathons, open-source programs, fellowships, scholarships, and other opportunities.

### 06 — Professional Identity
Build your professional profile, manage and analyze resumes, optimize LinkedIn content, and showcase your work.

### 07 — Internships & Jobs
Explore job listings, assess role fit, track applications, and prepare for interviews.

### 08 — AI Career Agent
Get career guidance grounded in your profile, goals, and progress across CareerOS.

**Together, these pillars turn disconnected career tasks into one personalized, actionable journey.**

---

## 4. How CareerOS Works

The application follows a profile-to-progress workflow.

### Step 1 — Secure Access

Users begin by creating an account or signing in.

CareerOS integrates Firebase Authentication for supported sign-in flows, including Google authentication. Email-based account access is also supported through the application's authentication backend.

Authenticated requests are used to access personal career information and workspace features.

### Step 2 — Build Your Career Profile

After entering the platform, users complete onboarding.

The profile captures relevant information such as:
- Name and academic background
- University and degree
- Academic year and branch
- Existing skills
- Areas of interest
- Preferred industries
- Target career role
- Career goals and professional information

This information becomes the foundation for personalized recommendations.

### Step 3 — Generate Career Intelligence

CareerOS uses Gemini-powered AI functionality to analyze career-related information and generate structured recommendations.

Depending on the workflow, this can include career paths, roadmaps, skill requirements, learning suggestions, project ideas, resume improvements, job-match analysis, and interview preparation.

### Step 4 — Work Across the Eight Modules

The generated information becomes part of the user's workspace.

Users can explore recommendations, edit their plans, add milestones, track skills, save opportunities, document projects, manage applications, and improve their professional identity.

### Step 5 — Track Progress and Recalibrate

Career development is not static.

As users complete milestones, build projects, improve skills, and apply for opportunities, their workspace evolves.

CareerOS includes a readiness calculation that considers multiple areas of career development, including profile completion, skills, milestones, projects, learning activities, resumes, applications, and career paths.

This provides a broader view of progress instead of treating job applications as the only measure of readiness.

### Step 6 — Use the AI Career Agent

The AI Career Agent provides an additional layer of assistance by using the user's career context to support decisions and actions across the platform.

The result is a connected career-development workflow rather than eight isolated tools.

---

## 5. System Architecture and Project Structure

CareerOS uses a layered client-server architecture. The React application handles the user interface and client-side state, while the Express server exposes API routes and coordinates authentication, business logic, persistence, AI requests, and external integrations.

### System architecture

```text
                         USER
                           |
                           v
              REACT + TYPESCRIPT FRONTEND
                 (Vite application)
                           |
              Firebase sign-in / session
                           |
                 Authenticated API calls
                           |
                           v
                 NODE.JS + EXPRESS API
                           |
        +------------------+-------------------+
        |                  |                   |
        v                  v                   v
  AUTH & MIDDLEWARE   APPLICATION SERVICES   INTEGRATIONS
  Token validation    Career workflows       GitHub OAuth
  Route protection    Readiness logic        External APIs
  Session checks      AI orchestration       Opportunity data
        |                  |
        |             Gemini services
        |                  |
        +------------------+-------------------+
                           |
                           v
                   DRIZZLE ORM
                           |
                           v
                      POSTGRESQL
             Users, profiles and career data

                           |
                           v
                 PERSONALIZED WORKSPACE
          Discover | Roadmap | Learn | Build
        Opportunities | Identity | Jobs | AI Agent
```

**Request flow:** The frontend sends requests to the Express API. Authentication middleware validates the request before protected route handlers invoke application services. Services coordinate database operations through Drizzle ORM and call server-side Gemini or external integration modules when required. Results are returned to the frontend and reflected in the user's workspace.

**Data and credential boundary:** PostgreSQL stores persistent application data. Gemini credentials and OAuth client secrets are used by server-side code and should be supplied through environment variables rather than exposed in the browser.

### REST API Endpoints

All application API routes are mounted under the `/api` prefix. Protected endpoints require an authenticated session unless noted otherwise.

| Method | Endpoint | Purpose |
|---|---|---|
| `GET` | `/api/health` | Check API service health. |
| `POST` | `/api/auth/register` | Register an account and initiate email verification. |
| `POST` | `/api/auth/login` | Authenticate with email and password. |
| `POST` | `/api/auth/logout` | Revoke the current session and clear the session cookie. |
| `GET` | `/api/auth/verify-email` | Display the email-verification confirmation page. |
| `POST` | `/api/auth/verify-email` | Verify an account using its email token. |
| `GET` | `/api/dashboard` | Retrieve the user's dashboard and career progress data. |
| `POST` | `/api/onboarding/parse-resume` | Extract profile information from an uploaded resume. |
| `POST` | `/api/onboarding/complete` | Save onboarding details and initialize the career workspace. |
| `PATCH` | `/api/profile` | Update the user's career profile. |
| `GET` | `/api/discover` | Retrieve the user's saved career paths. |
| `POST` | `/api/discover/generate` | Generate AI-assisted career path recommendations. |
| `PATCH` | `/api/discover/:id/primary` | Set a career path as the user's primary direction. |
| `PATCH` | `/api/discover/:id/compare` | Update a career path's comparison selection. |
| `DELETE` | `/api/discover/:id` | Remove a saved career path. |
| `GET` | `/api/roadmap` | Retrieve the user's career milestones. |
| `POST` | `/api/roadmap/milestones` | Create a roadmap milestone. |
| `PATCH` | `/api/roadmap/milestones/:id` | Update milestone details or progress. |
| `DELETE` | `/api/roadmap/milestones/:id` | Delete a roadmap milestone. |
| `POST` | `/api/roadmap/daily-plan` | Generate a daily action plan for the available time. |
| `POST` | `/api/roadmap/recalibrate` | Recalibrate the roadmap using updated goals or constraints. |
| `GET` | `/api/skills` | List the user's skills. |
| `POST` | `/api/skills` | Add a skill to the user's profile. |
| `PATCH` | `/api/skills/:id` | Update skill proficiency, status, or verification. |
| `DELETE` | `/api/skills/:id` | Remove a skill. |
| `GET` | `/api/learn/catalog` | Retrieve available learning resources. |
| `GET` | `/api/learn/items` | List the user's saved learning activities. |
| `POST` | `/api/learn/items` | Save a learning activity. |
| `PATCH` | `/api/learn/items/:id` | Update learning progress or details. |
| `DELETE` | `/api/learn/items/:id` | Remove a saved learning activity. |
| `GET` | `/api/projects` | List the user's portfolio projects. |
| `POST` | `/api/projects` | Create a project record. |
| `PATCH` | `/api/projects/:id` | Update project details and portfolio status. |
| `DELETE` | `/api/projects/:id` | Delete a project. |
| `POST` | `/api/projects/ai-suggest` | Generate AI-assisted project suggestions. |
| `POST` | `/api/projects/:id/ai-review` | Generate AI feedback for a saved project. |
| `GET` | `/api/opportunities/discover` | Discover external opportunities and curated ecosystem links. |
| `GET` | `/api/opportunities/saved` | List bookmarked opportunities. |
| `POST` | `/api/opportunities/saved` | Bookmark an opportunity. |
| `PATCH` | `/api/opportunities/saved/:id` | Update a saved opportunity's status or reminder. |
| `DELETE` | `/api/opportunities/saved/:id` | Remove a saved opportunity. |
| `GET` | `/api/resumes` | List the user's saved resumes. |
| `POST` | `/api/resumes` | Create a resume record. |
| `PATCH` | `/api/resumes/:id` | Update resume content or metadata. |
| `DELETE` | `/api/resumes/:id` | Delete a saved resume. |
| `POST` | `/api/resumes/:id/ats-analyze` | Analyze a resume for ATS alignment. |
| `POST` | `/api/identity/linkedin-bio` | Generate or improve LinkedIn profile content. |
| `GET` | `/api/jobs/discover` | Retrieve external job listings. |
| `GET` | `/api/jobs/applications` | List the user's tracked job applications. |
| `POST` | `/api/jobs/applications` | Add a job application to the tracker. |
| `PATCH` | `/api/jobs/applications/:id` | Update an application's status or details. |
| `DELETE` | `/api/jobs/applications/:id` | Remove an application from the tracker. |
| `POST` | `/api/jobs/match-analyze` | Analyze a job description against the user's profile. |
| `POST` | `/api/jobs/interview-prep` | Generate tailored interview preparation. |
| `GET` | `/api/agent/conversations` | List the user's AI Career Agent conversations. |
| `POST` | `/api/agent/conversations` | Create an AI Career Agent conversation. |
| `GET` | `/api/agent/conversations/:id/messages` | Retrieve messages for a conversation. |
| `POST` | `/api/agent/chat` | Send a message to the context-aware AI Career Agent. |
| `GET` | `/api/integrations` | List connected external integrations. |
| `GET` | `/api/integrations/github/oauth-url` | Start the GitHub OAuth connection flow. |
| `POST` | `/api/integrations/github/sync` | Sync GitHub repository information. |
| `POST` | `/api/integrations/connect` | Save or update an integration connection. |
| `DELETE` | `/api/integrations/:provider` | Disconnect an integration provider. |
| `PATCH` | `/api/notifications/read-all` | Mark all notifications as read. |
| `GET` | `/api/search` | Search across the user's CareerOS workspace. |

The GitHub OAuth callback is handled separately by `GET /auth/github/callback` (outside the `/api` prefix). Route definitions are maintained in `src/server/routes/` and registered through `src/server/routes.ts`.

---

### Project file structure

The following is a high-level map of the repository. It highlights the main application boundaries rather than listing every individual file.

```text
Career-OS/
├── .github/
│   └── workflows/          # Manually triggered CI and browser workflows
├── docs/                   # Project documentation and API specifications
├── scripts/                # Development and maintenance scripts
├── src/
│   ├── components/
│   │   ├── modules/        # Eight CareerOS workspace modules
│   │   ├── AuthScreen.tsx
│   │   ├── OnboardingWizard.tsx
│   │   └── WorkspaceShell.tsx
│   ├── context/            # Authentication, theme and toast state
│   ├── db/                 # Drizzle schema, database access and config
│   ├── lib/                # Firebase clients, OAuth state and encryption
│   ├── middleware/         # Authentication and request middleware
│   ├── server/
│   │   ├── ai/             # Gemini agent, context and career services
│   │   ├── routes/         # Feature-specific API route handlers
│   │   ├── ai.ts
│   │   ├── authEmail.ts
│   │   ├── integrations.ts
│   │   ├── readiness.ts
│   │   └── securityStore.ts
│   ├── types/              # Shared TypeScript domain types
│   ├── App.tsx             # Main application composition
│   └── main.tsx            # Frontend entry point
├── tests/
│   ├── e2e/                # Playwright browser journeys
│   └── *.test.ts           # Unit, integration and contract tests
├── .env.example            # Environment variable template
├── package.json            # Scripts and dependencies
├── server.ts               # Express server entry point
├── vite.config.ts          # Vite configuration
├── tsconfig.json           # TypeScript configuration
└── README.md
```

**Directory responsibilities**

| Path | Responsibility |
|---|---|
| `src/components/` | Reusable UI, onboarding, workspace shell and feature views. |
| `src/context/` | Shared client-side authentication, theme and notification state. |
| `src/db/` | PostgreSQL connection, Drizzle schema and database configuration. |
| `src/lib/` | Shared infrastructure utilities, Firebase setup, OAuth state and secret encryption. |
| `src/middleware/` | Request authentication and access-control middleware. |
| `src/server/ai/` | Gemini client-facing workflows, career services and agent context. |
| `src/server/routes/` | API endpoints grouped by application feature. |
| `src/types/` | Shared application and domain-level TypeScript types. |
| `tests/` | Unit, integration, API contract, security, accessibility and browser tests. |
| `.github/workflows/` | GitHub Actions workflow definitions. |

---

## 6. AI Implementation and Application Logic

CareerOS uses Google's Gemini models through the `@google/genai` SDK.

The AI layer is implemented on the server side and supports multiple career-specific workflows.

Some of the key capabilities include:

| AI Capability | Purpose |
|---|---|
| Career Discovery | Generate career directions based on user context. |
| Career Planning | Build and adjust personalized roadmaps. |
| Skill Analysis | Identify relevant skills and development gaps. |
| Project Guidance | Suggest projects and provide improvement feedback. |
| Resume Analysis | Evaluate resume content and alignment. |
| LinkedIn Optimization | Improve professional profile presentation. |
| Job Matching | Compare a user's profile against job descriptions. |
| Interview Preparation | Generate and evaluate interview practice. |
| Career Agent | Provide context-aware conversational assistance. |

### Why this architecture?

The AI functionality is separated from the presentation layer.

The React frontend handles user interaction and displays results, while the Express backend manages API requests, database operations, authentication checks, external integrations, and Gemini communication.

This separation helps keep sensitive credentials on the server and makes individual AI workflows easier to maintain.

---

## 7. Security and Data Management

Career information can include personal and professional details, so access control and data handling are important parts of the application.

CareerOS implements several measures:

- **Authentication:** Firebase Authentication supports Google sign-in and session handling. The backend also provides email-based registration and login functionality.
- **Protected API routes:** Authenticated endpoints use server-side authentication middleware.
- **Token handling:** Firebase ID tokens are retrieved for authenticated requests and maintained in React memory rather than browser local storage.
- **Password security:** Email-based account passwords are hashed by the backend.
- **User-specific data:** Career records and workspace information are associated with user accounts.
- **Server-side AI credentials:** Gemini API credentials are configured through environment variables and used by backend services.
- **OAuth integrations:** External integrations use server-side callback handling and stored integration records.

The intention is to ensure that personal career data is accessed through authenticated application flows rather than being treated as public information.

For vulnerability reporting instructions, supported-version information, and the responsible disclosure process, see the repository's [Security Policy](SECURITY.md).


---

## 7.1 Engineering Scorecard

This scorecard maps the implementation to the project's six evaluation areas. It describes verifiable engineering practices and the current validation state; it does not claim independent certification or a perfect score.

| **Criterion** | **What is implemented** | **Evidence / files** |
|---|---|---|
| **Code Quality** | TypeScript 6 with `strict: true`; React components and server-side TypeScript; ESLint 9 with the TypeScript ESLint integration and zero-warning policy; Prettier formatting checks; explicit TypeScript validation in CI; shared backend routes, services, database access, and UI components are organized into separate modules. | `tsconfig.json`, `package.json`, `eslint.config.js`, `src/`, `.github/workflows/ci.yml` |
| **Security** | Firebase identity verification and protected API middleware; server-side handling of Gemini and OAuth credentials; password hashing for email-based accounts; encrypted integration secrets; OAuth state validation; server-side session checks/revocation; database-backed rate limits and AI quotas; security headers and production CSP configuration. | `src/server/`, `src/lib/secretEncryption.ts`, `src/lib/oauthState.ts`, `src/db/`, `tests/` |
| **Efficiency** | Vite production builds; route/view-level lazy loading; memoized dashboard calculations; bounded AI request retries and deadlines; database-backed quotas and rate limiting; bundle-size enforcement through Size Limit; Lighthouse CI configured for performance, accessibility, and SEO checks. | `vite.config.ts`, `src/`, `package.json`, `.size-limit.json`, `.github/workflows/ci.yml` |
| **Testing** | Node test-runner suites cover unit, HTTP integration, API contract, and security regression behavior; an authenticated Playwright journey exercises representative persistence workflows across all eight pillars; axe checks cover key browser states; enforced LCOV thresholds currently apply only to `src/lib/oauthState.ts`. AI output quality, external provider availability, and every module branch are not covered by this journey. | `tests/*.test.ts`, `tests/e2e/career-journey.spec.ts`, `tests/e2e/accessibility.spec.ts`, `playwright.config.ts`, `package.json`, `.github/workflows/ci.yml`, `.github/workflows/e2e.yml` |
| **Accessibility** | Automated Playwright accessibility checks using axe; keyboard and interaction coverage for key flows; semantic UI patterns and accessible controls are included in the frontend. Accessibility is tested as part of the browser workflow, but a full WCAG 2.2 AA audit has not been independently established. | `tests/e2e/accessibility.spec.ts`, `src/`, `playwright.config.ts`, `.github/workflows/e2e.yml` |
| **Problem Statement Alignment** | Goes beyond static job listings by connecting career discovery, personalized roadmaps, skill development, project evidence, opportunities, professional identity, job preparation, and a context-aware AI career agent in one workflow. User profile and progress data inform recommendations across the eight pillars. | `src/`, `README.md` — The Eight Pillars and How CareerOS Works |

## Feature implementation and test traceability

This matrix connects CareerOS capabilities to their implementation and the automated evidence currently in the repository. Test references describe what the tests actually exercise; a workflow smoke test does not prove every branch, AI response, or external provider has been validated.

| Expected capability | CareerOS implementation | Key files | Automated evidence |
|---|---|---|---|
| Personalized career discovery | Retrieves saved career paths and enriches them with profile-related keywords; supports generating, comparing, selecting, and removing paths. | `src/components/modules/DiscoverView.tsx`, `src/server/routes/discoverRoutes.ts`, `src/server/ai/context.ts`, `src/server/ai/careerServices.ts` | `tests/e2e/career-journey.spec.ts` — authenticated Discover retrieval and response-shape assertion. AI career-generation quality and primary-path selection do not yet have dedicated feature tests. |
| Actionable career roadmap | Creates, lists, updates, and deletes milestones; supports daily plans and AI-assisted roadmap recalibration. | `src/components/modules/RoadmapView.tsx`, `src/server/routes/roadmapRoutes.ts`, `src/server/ai/careerServices.ts` | `tests/e2e/career-journey.spec.ts` — authenticated milestone creation; `tests/http.integration.test.ts` — unauthenticated access rejection. Daily-plan generation and recalibration lack dedicated feature tests. |
| Skill development and learning tracking | Maintains a user skill inventory, exposes a learning catalog, saves learning resources, tracks progress, and syncs completed learning to skills. | `src/components/modules/LearnView.tsx`, `src/server/routes/skillsRoutes.ts`, `src/server/routes/learningRoutes.ts`, `src/server/integrations.ts` | `tests/e2e/career-journey.spec.ts` — skill and learning-item create/update/delete. External catalog freshness and learning-to-skill synchronization are not independently tested. |
| Project building and portfolio evidence | Stores project descriptions, technology stacks, repository/demo links and status; supports AI project suggestions and reviews. | `src/components/modules/BuildView.tsx`, `src/server/routes/projectsRoutes.ts`, `src/server/ai/careerServices.ts`, `src/server/integrations.ts` | `tests/e2e/career-journey.spec.ts` — project create/update/delete. AI review output and live GitHub repository synchronization are not covered by this workflow. |
| Opportunity discovery and bookmarking | Retrieves external opportunity listings and ecosystem launchers; supports saving, updating, and removing bookmarks. | `src/components/modules/OpportunitiesView.tsx`, `src/server/routes/opportunitiesRoutes.ts`, `src/server/integrations.ts` | `tests/e2e/career-journey.spec.ts` — saved-opportunity create/update/delete. External-source availability and discovery ranking are not covered. |
| Professional identity and resume management | Stores resume content, supports editing and deletion, provides AI-assisted ATS analysis and profile optimization, and exposes a public portfolio view. | `src/components/modules/IdentityView.tsx`, `src/components/PublicPortfolioView.tsx`, `src/server/routes/identityRoutes.ts`, `src/server/ai/careerServices.ts` | `tests/e2e/career-journey.spec.ts` — resume create/update/delete. ATS scoring, resume parsing, profile optimization, and public-portfolio rendering need dedicated tests. |
| Internship and job search workflow | Retrieves external job listings, calculates a quick skill-match indicator, tracks applications, and offers AI job analysis and interview preparation. | `src/components/modules/JobsView.tsx`, `src/server/routes/jobsRoutes.ts`, `src/server/integrations.ts`, `src/server/ai/careerServices.ts` | `tests/e2e/career-journey.spec.ts` — application create/update/delete. External job retrieval, match analysis, and interview-prep output are not covered by this workflow. |
| Context-aware AI Career Agent | Maintains user-owned conversations and messages; routes chat requests through career-context assembly and agent orchestration. | `src/components/modules/AgentView.tsx`, `src/server/routes/agentRoutes.ts`, `src/server/ai/agent.ts`, `src/server/ai/context.ts` | `tests/e2e/career-journey.spec.ts` — conversation create/read and E2E-mode chat response; `tests/http.integration.test.ts` — unauthenticated chat rejection. Real Gemini tool execution and response quality are not covered. |
| Cross-module career readiness | Aggregates profile completeness, acquired skills, completed milestones, projects, learning, resume score, applications, and career paths into a readiness score. | `src/server/readiness.ts`, `src/server/routes/dashboardRoutes.ts`, `src/components/modules/DashboardView.tsx` | The module workflow exercises several underlying mutations, but no dedicated test currently asserts readiness calculations or cross-module weighting. |
| Authentication and account lifecycle | Supports registration, email verification, login, authenticated sessions, logout, and protected API access. | `src/components/AuthScreen.tsx`, `src/context/AuthContext.tsx`, `src/server/routes/authRoutes.ts`, `src/middleware/auth.ts` | `tests/e2e/career-journey.spec.ts` — registration, email verification, login, and logout; `tests/emailVerification.test.ts`, `tests/http.integration.test.ts` — focused email and HTTP validation. |
| Integration and credential security | Uses browser-bound OAuth state, encrypted stored integration secrets, authenticated API routes, database-backed rate limits and AI quotas. | `src/lib/oauthState.ts`, `src/lib/secretEncryption.ts`, `src/server/routes/integrationRoutes.ts`, `src/server/securityStore.ts`, `src/server/routes/routeUtils.ts` | `tests/oauth-state.test.ts`, `tests/secret-encryption.test.ts`, `tests/security.test.ts`, `tests/securityStore.integration.test.ts`, `tests/oauth.mock.test.ts`. |
| Accessibility and browser reliability | Uses semantic frontend controls and automated browser accessibility checks across key application states. | `src/components/WorkspaceShell.tsx`, `src/components/CommandPalette.tsx`, `src/index.css`, `tests/e2e/` | `tests/accessibility.test.ts`, `tests/e2e/accessibility.spec.ts`, and axe checks in `tests/e2e/career-journey.spec.ts`. This is automated coverage, not independent WCAG certification. |
| API contracts and deployment quality gates | Documents API contracts and separates non-browser quality checks from Playwright browser checks; both workflows are manually triggered. | `docs/api/openapi.json`, `docs/testing/README.md`, `.github/workflows/ci.yml`, `.github/workflows/e2e.yml`, `package.json` | `tests/api.contract.test.ts`; workflow definitions. Workflow success must be established from an actual run, not inferred from configuration. |

**Test scope and limitations:** The authenticated Playwright journey performs representative create/update/delete operations for roadmap milestones, skills, learning items, projects, saved opportunities, resumes, and job applications. It also checks Discover retrieval and AI-agent conversation handling. The journey uses the application's E2E test mode for chat; it does not establish live Gemini output quality, verify every third-party integration, or cover every module interaction. Dedicated deterministic service tests and additional browser scenarios remain appropriate next steps.

Coverage thresholds are currently enforced only for `src/lib/oauthState.ts`. See [the testing strategy](docs/testing/README.md) for commands and workflow responsibilities.


### Quality gates

The repository defines repeatable commands for the main engineering checks:

| **Check** | **Command** |
|---|---|
| Lint (zero warnings) | `bun run lint` |
| Formatting | `bun run format:check` |
| TypeScript strict validation | `bun run typecheck` |
| Focused OAuth-state unit tests with coverage thresholds | `bun run test:unit` |
| Complete non-browser test suite (unit, integration, contract, security) | `bun run test:ci` |
| Browser and accessibility tests | `bun run test:e2e` |
| Production build | `bun run build` |
| Bundle-size budget | `bun run size` |
| Quality workflow (lint, tests, typecheck, build, size, Lighthouse) | GitHub Actions — CareerOS quality checks (manual trigger) |
| Browser workflow (Playwright and axe) | GitHub Actions — CareerOS browser tests (manual trigger) |

---

## 8. Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript |
| Build Tool | Vite |
| Styling | Tailwind CSS v4 |
| UI Components | Lucide React |
| Motion | Motion |
| Data Visualization | Recharts |
| Backend | Node.js, Express |
| Runtime | TSX |
| Database | PostgreSQL |
| ORM | Drizzle ORM |
| Authentication | Firebase Authentication, Firebase Admin, backend session authentication |
| AI | Google Gemini, `@google/genai` |
| Integrations | GitHub OAuth and external opportunity/job/learning sources |

---

## 9. Run CareerOS Locally

### Prerequisites

- Node.js
- npm
- PostgreSQL database
- Google AI Studio / Gemini API key
- Firebase project with the required authentication providers configured

### Installation

Clone the repository:

```bash
git clone https://github.com/AnjaniBeesu/Career-OS.git
cd Career-OS
```

Install dependencies:

```bash
npm install
```

Configure environment variables:

```bash
cp .env.example .env
```

Update `.env` with the required credentials and configuration.

At minimum, configure the Gemini API key, database connection, and Firebase/server authentication settings required by the application.

### Start the development server

```bash
npm run dev
```

The application server runs on:

```text
http://localhost:3000
```

### Build for production

```bash
npm run build
```

### TypeScript validation

```bash
npm run lint
```

---

## 10. Assumptions and Design Decisions

CareerOS was developed with the following assumptions:

**1. Career development starts before job applications.**

Students and early-career professionals need direction, learning plans, projects, and opportunities before they are ready to apply for jobs.

**2. A single recommendation cannot fit every user.**

Career guidance should adapt to differences in academic background, interests, existing skills, experience, and career goals.

**3. Progress needs to be measurable.**

A career plan should contain milestones and trackable activities rather than only broad recommendations.

**4. Practical experience matters.**

Projects, open-source contributions, competitions, and other opportunities can help users demonstrate their abilities.

**5. AI should assist decision-making, not replace it.**

Gemini-generated recommendations are intended to support users. Users remain responsible for evaluating opportunities, choosing career paths, and making final decisions.

**6. External information can change.**

Job listings, learning resources, and opportunities may become unavailable or change over time. External integrations are therefore used where supported, and availability should be verified at the original source before applying.

**7. Career readiness is multidimensional.**

A user's readiness cannot be represented only by their resume or the number of applications they submit. CareerOS considers multiple development signals to provide a broader picture.

---

## 11. Current Scope and Future Possibilities

CareerOS brings several career-development workflows into one application. The platform can be extended further through:

- More integrations with recruitment and learning platforms.
- Improved verification and freshness checks for external opportunities.
- Advanced analytics for skill development and career readiness.
- Calendar-based planning and deadline reminders.
- More detailed progress insights across all eight modules.
- Expanded mock interview experiences.
- Additional professional portfolio customization.
- More AI-assisted workflows across the career journey.

---

## 12. License

CareerOS is released under the [MIT License](LICENSE). You may use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the software subject to the terms and conditions in the license.

## 13. Built For

**Hack2Skill × Prompt War**

CareerOS was created using Google AI Studio, with Gemini powering its AI-driven career workflows.

The project explores how AI can move beyond answering isolated questions and become part of a practical, personalized system that helps people make progress towards their professional goals.

**CareerOS — Don't just search for a career. Build towards one.**
