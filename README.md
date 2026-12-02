# CareerOS — Your Career, Connected.

**From career uncertainty to a structured, actionable career journey.**

CareerOS is an AI-powered career development platform built for **Hack2Skill × Prompt War**, developed using **Google AI Studio and Gemini**.

Instead of treating career development as a collection of disconnected tasks, CareerOS brings career discovery, skill development, project building, opportunity exploration, professional branding, and job preparation into one personalized workspace.

The goal is simple: help users understand where they stand, identify where they want to go, and figure out what they should do next.

## 1. The Problem

Most conventional job portals are designed around a relatively narrow objective: connecting candidates with job listings. But finding a suitable job is only one part of building a career.

Students and early-career professionals need answers to questions long before they are ready to apply: which direction suits them, what skills they lack, what to learn, what to build, where to find opportunities, how to present themselves, and whether they are ready to apply.

These questions are interconnected, but most platforms address them separately. This creates a gap between knowing what a career requires and having a practical system to work towards it.

## 2. Our Approach

CareerOS approaches career development as a continuous process rather than a one-time job search. It is built around three principles:

- **Personalization over generic recommendations:** Career guidance should consider a person's academic background, skills, interests, experience, and goals.
- **Action over information overload:** Recommendations should translate into practical next steps, milestones, learning activities, projects, and opportunities.
- **One connected ecosystem:** Progress in one area should inform the others. A target career influences the roadmap, skill gaps influence learning, and projects contribute to professional identity and job readiness.

CareerOS connects these stages into a single workflow.

## 3. The Eight Pillars of CareerOS

### 01 — Discover | Where should I start?

Career discovery helps users explore potential directions based on their background, interests, skills, and goals. Users can generate AI-assisted career recommendations, explore roles and domains, understand why a path may suit their profile, compare requirements, and identify relevant skills.

### 02 — Roadmap | What's next?

The Roadmap turns career direction into a structured plan. Users can view milestones, organize goals into manageable horizons, track effort and completion, add personal milestones, adjust plans as goals change, and generate daily actions based on available time.

### 03 — Learn & Upskill | What should I learn?

Learning recommendations are connected to the user's career direction and existing skills. Users can track current skills, identify improvement areas, explore and filter learning resources, save activities, and track progress. The aim is intentional learning rather than collecting courses without a clear purpose.

### 04 — Build & Showcase | What can I create?

Build & Showcase turns skills into tangible proof of work. Users can manage project records, document descriptions and technology stacks, attach repository and live-demo links, connect GitHub to import repository information, generate AI-assisted project suggestions, and maintain work samples for professional presentation.

### 05 — Opportunities | Where can I participate?

Career development extends beyond internships and full-time jobs. Users can explore hackathons, open-source programs, coding competitions, fellowships, scholarships, research opportunities, and technical events. They can search, filter, and bookmark opportunities, with external sources integrated where supported.

### 06 — Professional Identity | How do I present myself?

This module helps users communicate what they know, what they have built, and what they can contribute. It includes professional profile management, resume information, AI-assisted resume analysis, job-description alignment, LinkedIn profile content, professional links, and public portfolio capabilities.

### 07 — Internships & Jobs | How do I get selected?

This module combines job discovery with application preparation and tracking. Users can explore external listings, search roles, analyze profile fit against job descriptions, identify skill gaps, generate preparation guidance, track applications through stages such as Saved, Preparing, Applied, Assessment, Interview, Selected, and Rejected, and practice interview questions.

The focus is not simply on applying to more jobs, but on making applications informed and preparation targeted.

### 08 — Your AI Career Agent | Make everything connected.

The AI Career Agent acts as a conversational layer across the CareerOS ecosystem. It uses career context to help users think through career direction, skill gaps, priorities, projects, professional development, and interview preparation. Its purpose is to connect the eight pillars through one context-aware assistant.

## 4. How CareerOS Works

1. **Secure access:** Users create an account or sign in. CareerOS integrates Firebase Authentication for supported sign-in flows, including Google authentication. Email-based account access is also supported through the application's authentication backend.
2. **Career profile:** Onboarding captures relevant details such as academic background, university, degree, year, branch, skills, interests, preferred industries, target role, and career goals.
3. **Career intelligence:** Gemini-powered workflows analyze career-related information and generate structured recommendations, which can include career paths, roadmaps, skill requirements, learning suggestions, project ideas, resume improvements, job-match analysis, and interview preparation.
4. **Personal workspace:** Users explore recommendations, edit plans, add milestones, track skills, save opportunities, document projects, manage applications, and improve their professional identity.
5. **Progress and recalibration:** As users complete milestones, build projects, improve skills, and apply for opportunities, their workspace evolves. CareerOS calculates readiness using multiple development signals rather than treating applications as the only measure.
6. **AI assistance:** The Career Agent uses the user's career context to support decisions and actions across the platform.

## 5. AI Implementation and Application Logic

CareerOS uses Google's Gemini models through the `@google/genai` SDK. The AI layer is implemented on the server side and supports career-specific workflows.

| AI capability | Purpose |
|---|---|
| Career discovery | Generate career directions based on user context. |
| Career planning | Build and adjust personalized roadmaps. |
| Skill analysis | Identify relevant skills and development gaps. |
| Project guidance | Suggest projects and provide improvement feedback. |
| Resume analysis | Evaluate resume content and alignment. |
| LinkedIn optimization | Improve professional profile presentation. |
| Job matching | Compare a user's profile against job descriptions. |
| Interview preparation | Generate and evaluate interview practice. |
| Career Agent | Provide context-aware conversational assistance. |

The frontend handles user interaction and displays results, while the Express backend manages API requests, database operations, authentication checks, external integrations, and Gemini communication. This separation helps keep sensitive credentials on the server and makes individual AI workflows easier to maintain.

## 6. Security and Data Management

Career information can include personal and professional details, so access control and data handling are important parts of the application.

- **Authentication:** Firebase Authentication supports Google sign-in and session handling. Email-based account access is also supported through the backend.
- **Protected API routes:** Authenticated endpoints use server-side authentication middleware.
- **Token handling:** Firebase ID tokens are retrieved for authenticated requests and maintained in React memory rather than browser local storage.
- **Password security:** Email-based account passwords are hashed by the backend.
- **User-specific data:** Career records and workspace information are associated with user accounts.
- **Server-side AI credentials:** Gemini API credentials are configured through environment variables and used by backend services.
- **OAuth integrations:** External integrations use server-side callback handling and stored integration records.

Personal career data is accessed through authenticated application flows rather than being treated as public information.

## 7. Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React 19, TypeScript |
| Build tool | Vite |
| Styling | Tailwind CSS v4 |
| UI components | Lucide React |
| Motion | Motion |
| Data visualization | Recharts |
| Backend | Node.js, Express |
| Runtime | TSX |
| Database | PostgreSQL |
| ORM | Drizzle ORM |
| Authentication | Firebase Authentication, Firebase Admin, backend session authentication |
| AI | Google Gemini, `@google/genai` |
| Integrations | GitHub OAuth and external opportunity, job, and learning sources |

## 8. Application Architecture

~~~text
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
        +-------------+-------------+
        |             |             |
        v             v             v
     Gemini AI    PostgreSQL   External APIs
     Services     + Drizzle    & Integrations
        |             |             |
        +-------------+-------------+
                      |
                      v
             PERSONALIZED CAREER
                  WORKSPACE
                      |
        +-------------+-------------+
        |             |             |
     Discover      Roadmap        Learn
        |             |             |
      Build      Opportunities  Identity
        |             |             |
       Jobs        AI Agent      Progress
~~~

## 9. Run CareerOS Locally

### Prerequisites

- Node.js
- npm
- PostgreSQL database
- Google AI Studio / Gemini API key
- Firebase project with the required authentication providers configured

### Installation

Clone the repository:

~~~bash
git clone https://github.com/AnjaniBeesu/Career-OS.git
cd Career-OS
~~~

Install dependencies:

~~~bash
npm install
~~~

Configure environment variables:

~~~bash
cp .env.example .env
~~~

Update `.env` with the required credentials and configuration. At minimum, configure the Gemini API key, database connection, and Firebase/server authentication settings required by the application.

### Start the development server

~~~bash
npm run dev
~~~

The application server runs at `http://localhost:3000`.

### Build for production

~~~bash
npm run build
~~~

### TypeScript validation

~~~bash
npm run lint
~~~

## 10. Assumptions and Design Decisions

1. **Career development starts before job applications.** Students and early-career professionals need direction, learning plans, projects, and opportunities before they are ready to apply.
2. **A single recommendation cannot fit every user.** Guidance should adapt to academic background, interests, skills, experience, and goals.
3. **Progress needs to be measurable.** A career plan should contain milestones and trackable activities rather than only broad recommendations.
4. **Practical experience matters.** Projects, open-source contributions, competitions, and other opportunities help users demonstrate their abilities.
5. **AI should assist decision-making, not replace it.** Gemini-generated recommendations support users; users remain responsible for evaluating opportunities and making final decisions.
6. **External information can change.** Listings and resources may become unavailable. Users should verify availability and requirements at the original source before applying.
7. **Career readiness is multidimensional.** Readiness cannot be represented only by a resume or application count. CareerOS considers multiple development signals.

## 11. Future Scope

Potential extensions include:

- More integrations with recruitment and learning platforms.
- Improved verification and freshness checks for external opportunities.
- Advanced analytics for skill development and career readiness.
- Calendar-based planning and deadline reminders.
- More detailed progress insights across all eight modules.
- Expanded mock interview experiences.
- Additional professional portfolio customization.
- More AI-assisted workflows across the career journey.

## 12. Built For

**Hack2Skill × Prompt War**

CareerOS was created using Google AI Studio, with Gemini powering its AI-driven career workflows. The project explores how AI can move beyond answering isolated questions and become part of a practical, personalized system that helps people make progress towards their professional goals.

**CareerOS — Don't just search for a career. Build towards one.**