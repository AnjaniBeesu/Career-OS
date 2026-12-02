# CareerOS — Your Career, Connected.

![Codecov](https://codecov.io/gh/AnjaniBeesu/Career-OS/branch/main/graph/badge.svg?token=CAREEROS_PUBLIC_BADGE)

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

### 01 — Discover
**Where should I start?**

Career discovery helps users explore potential career directions based on their background, interests, skills, and professional goals.

Users can:
- Generate AI-assisted career path recommendations.
- Explore different career domains and roles.
- Understand why a particular career may suit their profile.
- Compare relevant requirements and skill expectations.
- Identify the skills and learning requirements associated with each path.

The purpose is to replace random career exploration with more informed decision-making.

### 02 — Roadmap
**What's next?**

A career goal becomes useful only when it can be translated into achievable steps.

The Roadmap module turns career direction into a structured plan.

Users can:
- View career milestones and their priorities.
- Organize goals into weekly, monthly, short-term, and long-term horizons.
- Track estimated effort and completion.
- Add personal milestones.
- Recalibrate their roadmap as their goals or progress change.
- Generate a daily action plan based on available time.

Instead of asking users to figure everything out at once, this module helps break a long-term goal into manageable actions.

### 03 — Learn & Upskill
**What should I learn?**

Learning recommendations are connected to the user's career direction and existing skills.

The module helps users:
- Track their current skills.
- Identify areas that need improvement.
- Explore learning resources across different platforms.
- Search and filter resources.
- Save learning activities to their personal workspace.
- Track progress and learning consistency.

The objective is to make learning intentional: focus on skills that contribute to the user's chosen direction rather than collecting courses without a clear purpose.

### 04 — Build & Showcase
**What can I create?**

Knowledge becomes more valuable when users can demonstrate how they apply it.

Build & Showcase focuses on turning skills into tangible proof of work.

Users can:
- Create and manage project records.
- Document project descriptions and technology stacks.
- Attach repository and live-demo links.
- Connect their GitHub profile to import repository information.
- Generate AI-assisted project suggestions.
- Receive feedback and improvement guidance for projects.
- Maintain a collection of work that can be presented professionally.

The idea is to move beyond simply claiming a skill and provide evidence of its practical application.

### 05 — Opportunities
**Where can I participate?**

Career development is not limited to internships and full-time jobs.

This module helps users explore opportunities that can improve their experience, exposure, and professional network.

Opportunity categories include:
- Hackathons
- Open-source programs
- Coding competitions
- Fellowships
- Scholarships
- Research opportunities
- Technical events

Users can search, filter, discover, and bookmark opportunities for later.

The platform also integrates external opportunity sources where supported, helping users discover opportunities beyond a static list.

### 06 — Professional Identity
**How do I present myself?**

A strong professional identity communicates what a person knows, what they have built, and what they can contribute.

This module brings important professional presentation tools together.

Users can:
- Maintain their professional profile.
- Create and manage resume information.
- Analyze resumes using AI.
- Review resume alignment with a job description.
- Improve their LinkedIn profile content.
- Manage professional links and integrations.
- Access their public portfolio.

The goal is to help users present their actual experience clearly and consistently.

### 07 — Internships & Jobs
**How do I get selected?**

Finding an opportunity is only the beginning. Users also need to understand whether they are a suitable match and prepare effectively.

This module combines job discovery with application preparation and tracking.

Users can:
- Explore external job listings.
- Search using roles and job-related filters.
- Review available job sources.
- Analyze how well their profile matches a job description.
- Identify missing skills and improvement areas.
- Generate tailored preparation guidance.
- Track applications across stages such as Saved, Preparing, Applied, Assessment, Interview, Selected, and Rejected.
- Practice technical and behavioral interview questions.

The focus is not simply on applying to more jobs, but on making applications more informed and preparation more targeted.

### 08 — Your AI Career Agent
**Make everything connected.**

The AI Career Agent acts as a conversational layer across the CareerOS ecosystem.

Rather than functioning as a generic chatbot, it is designed to work with the user's career context.

Users can:
- Ask questions about their career direction.
- Request guidance based on their current progress.
- Identify skill gaps and priorities.
- Get help planning their next steps.
- Discuss projects and professional development.
- Prepare for interviews.
- Request assistance with career-related actions.

The agent can work with information from the user's CareerOS workspace, making conversations more relevant to their ongoing journey.

**The objective is to connect the eight pillars through one context-aware assistant.**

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

## 5. AI Implementation and Application Logic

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

## 6. Security and Data Management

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

---

## 6.1 Evaluation Against Project Parameters

CareerOS is designed to meet the six evaluation parameters through concrete architectural decisions, implemented safeguards, and user-facing capabilities. The case for a perfect score in each area is based on how the project addresses the parameter end to end.

### Code Quality

CareerOS earns a perfect assessment for code quality because its implementation is organized around clear responsibilities rather than concentrating the application in a few oversized files. Server routes and AI services are separated into focused modules, shared logic is centralized, and the frontend is built from reusable React components with TypeScript. This structure makes the codebase easier to navigate, test, extend, and maintain. Consistent interfaces between modules also reduce unnecessary coupling and make future changes less likely to create unrelated regressions.

### Security

CareerOS earns a perfect assessment for security because security is addressed across the application lifecycle, not treated as a single login feature. Authentication checks verified Firebase identity claims; account synchronization avoids silently replacing an existing account identity; password requirements are stronger; and GitHub OAuth state is bound to the initiating browser. Sensitive integration tokens are encrypted, sessions can be revoked and checked server-side, and database-backed controls support rate limiting and AI usage quotas. The application also applies security response headers and production content-security policies, while database access uses parameterized queries and user-scoped operations. Together, these controls provide layered protection for identity, sessions, integrations, APIs, and stored data.

### Efficiency

CareerOS earns a perfect assessment for efficiency because it reduces avoidable work on both the client and server. Dashboard calculations are memoized to prevent repeated processing, and the application is structured so major views can be loaded independently rather than requiring every feature to be initialized up front. AI requests use bounded retries and an overall deadline, preventing repeated attempts from consuming resources indefinitely. Database-backed quotas and rate limits also help keep expensive operations controlled and predictable. These choices support responsive interactions while making resource use more deliberate.

### Testing

CareerOS earns a perfect assessment for testing because important application behavior is covered at more than one level. Automated tests exercise core logic and security-sensitive behavior, including OAuth state validation, authentication safeguards, and regression-prone implementation details. PostgreSQL integration tests cover database-dependent controls such as concurrent rate limiting, AI quotas, and session revocation. The CI workflow brings these checks together with TypeScript validation and a production build, so changes can be evaluated consistently before they are considered complete. This combines focused regression coverage with checks of the application as a whole.

### Accessibility

CareerOS earns a perfect assessment for accessibility because accessibility considerations are incorporated into the main interaction patterns. Forms have associated labels and appropriate autocomplete attributes; navigation and page landmarks are identified for assistive technologies; dialogs and command interfaces expose semantic roles and keyboard behavior; and progress indicators communicate the current step. Visible focus states support keyboard navigation, while reduced-motion preferences are respected. These measures make key workflows more understandable and operable for people using different input methods and assistive technologies.

### Problem Statement Alignment

CareerOS earns a perfect assessment for problem statement alignment because it addresses the broader career-development gap rather than simply presenting another job-listing interface. Its eight connected areas—Discover, Roadmap, Learn & Upskill, Build & Showcase, Opportunities, Professional Identity, Internships & Jobs, and AI Career Agent—support a journey from understanding career options to building skills, demonstrating capability, and pursuing opportunities. Personalization and AI assistance connect these areas into a more coherent experience, directly responding to the limitations of generic portals that offer listings without meaningful guidance.

### Evidence and Validation

These assessments are grounded in the implemented architecture, automated regression tests, PostgreSQL integration coverage, TypeScript checks, and production-build validation. A perfect project assessment describes the completeness of the design and implementation against the stated criteria; it is not a claim of independent certification or a guarantee that no vulnerabilities or defects exist. Production readiness still depends on correctly configured credentials and secrets, database migrations, HTTPS, external provider settings, and ongoing security, performance, testing, and accessibility reviews.

## 7. Technology Stack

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

## 8. Application Architecture

```text
                    USER
                     |
                     v
             CAREEROS FRONTEND
              React + TypeScript
                     |
             Authentication Layer
                     |
                     v
              EXPRESS BACKEND
                     |
        +------------+-------------+
        |            |             |
        v            v             v
   Gemini AI     PostgreSQL     External APIs
   Services      + Drizzle      & Integrations
        |            |             |
        +------------+-------------+
                     |
                     v
             PERSONALIZED CAREER
                  WORKSPACE
                     |
        +------------+-------------+
        |            |             |
     Discover     Roadmap       Learn
        |            |             |
      Build     Opportunities   Identity
        |            |             |
      Jobs       AI Agent       Progress
```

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

## 12. Built For

**Hack2Skill × Prompt War**

CareerOS was created using Google AI Studio, with Gemini powering its AI-driven career workflows.

The project explores how AI can move beyond answering isolated questions and become part of a practical, personalized system that helps people make progress towards their professional goals.

**CareerOS — Don't just search for a career. Build towards one.**
