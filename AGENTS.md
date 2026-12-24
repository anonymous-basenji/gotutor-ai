# AGENTS.md

Guidance for coding agents working in this repo.

## What this is

GoTutor.ai is an AI tutoring app. Students chat with a personal AI tutor in each class they belong to. Supervisors (18+) manage a class and can read their students' conversations. One user can be a supervisor in one class and a student in another.

- **Frontend:** React 19 + React Router 7 (framework mode, SSR on), Vite, TypeScript
- **Backend:** Express 5 + TypeScript, Zod 4, run with `tsx` (no build step)
- **Database / Auth / Storage:** Supabase (Postgres, Supabase Auth, Supabase Storage)
- **AI:** OpenRouter chat completions API, called with `fetch`

## Repo layout

```
gotutor-ai/
├── package.json            # Root: `npm run dev` starts backend and frontend together (concurrently)
├── .env                    # Shared env file for both apps (never read or print it)
├── backend/                # Express API on port 3000
├── supabase/migrations/    # SQL that creates the database schema and storage bucket
└── frontend/               # React Router app on port 5173
```

Each app has its own `package.json` and `node_modules`. Run npm commands inside `backend/` or `frontend/`, or use `--prefix`.

## Commands

| Where      | Command          | What it does                                  |
| ---------- | ---------------- | --------------------------------------------- |
| root       | `npm run dev`    | Backend and frontend in watch mode            |
| `backend`  | `npm run dev`    | `tsx watch --env-file=../.env index.ts`       |
| `backend`  | `npm test`       | Vitest, all tests in `backend/tests/`         |
| `backend`  | `npx tsc --noEmit` | Type check (no build output is used)        |
| `frontend` | `npm run dev`    | React Router dev server                       |
| `frontend` | `npm run build`  | Production build                              |
| `frontend` | `npm run lint`   | ESLint                                        |

The frontend has no tests.

## Backend

### Layout

```
backend/
├── index.ts                 # Composition root: builds repos → services → controllers, CORS, mounts routes, error handler
├── db.ts                    # Supabase client using the service-role key (bypasses RLS)
├── routes/                  # Express routers; every route uses requireAuth
├── controllers/             # Parse and validate input with Zod, call a service, send JSON or SSE
├── services/                # Business logic and ALL authorization checks
├── repositories/            # Supabase queries, one class per table
├── schemas/                 # Zod schemas and DTO types for request bodies
├── middleware/
│   ├── auth.middleware.ts   # requireAuth: verifies Bearer JWT with supabase.auth.getUser, sets req.userId / req.userEmail
│   └── errorHandler.middleware.ts  # AppError → its status, ZodError → 400, anything else → 500
├── errors/AppError.ts       # AppError plus BadRequest/Unauthorized/Forbidden/NotFound/Conflict subclasses
├── interfaces/models.ts     # TypeScript row types
├── prompts/tutor.txt        # Tutor system prompt (falls back to the SYSTEM_PROMPT env var)
├── utils/age.ts             # calculateAge (dates of birth are "YYYY-MM-DD", read as UTC)
└── tests/                   # Vitest unit and integration tests
```

### Request flow and conventions

`route → requireAuth → controller → service → repository → Supabase`

- Wiring is manual dependency injection in `index.ts`. A new repository or service has to be constructed and passed in there.
- **Authorization lives in services, not the database.** The backend uses the service-role key, so RLS doesn't protect anything. Every service method that touches class or conversation data must check membership or role through `MembershipRepository`.
- Throw `AppError` subclasses for expected failures. Express 5 forwards rejected async handlers to `errorHandler`, so controllers don't need try/catch.
- Validate request bodies with a schema in `schemas/`. Use `classIdSchema` for `class_id`, since ids arrive as strings or numbers.
- CORS only allows `http://localhost:5173` (hardcoded in `index.ts`).

### Routes

All routes require `Authorization: Bearer <Supabase JWT>`.

| Method | Path                                   | Purpose |
| ------ | -------------------------------------- | ------- |
| POST   | `/auth/sync-user`                      | Create the `User` row after signup. Requires terms acceptance; deletes accounts under 13 |
| GET    | `/auth/me`                             | Profile plus computed `isAdult` |
| POST   | `/auth/check-name`                     | Name check/update used by the dashboard |
| POST   | `/classes/create-class`                | Create a class; the creator becomes its supervisor |
| GET    | `/classes/get-classes`                 | The user's classes with role and supervisor name |
| GET    | `/classes/get-class/:id`               | Class detail and roster (members only) |
| POST   | `/classes/add-user-by-email`           | Supervisor adds a student or supervisor (supervisors must be 18+) |
| DELETE | `/classes/remove-user`                 | Remove a member; can't remove the last supervisor |
| DELETE | `/classes/delete-class`                | The sole supervisor deletes a class and its conversations, messages and memberships (refused while other supervisors remain) |
| POST   | `/classes/rename-class`                | Supervisor renames a class |
| GET    | `/conversations?class_id=&student_id=` | List conversations (own, or a student's for a supervisor) |
| POST   | `/conversations` (also `/create-conversation`) | Create a conversation |
| GET    | `/conversations/:conversationId`       | Conversation detail |
| PATCH  | `/conversations/:conversationId`       | Rename |
| DELETE | `/conversations/:conversationId`       | Delete |
| GET    | `/conversations/:conversationId/messages` | Message history |
| POST   | `/conversations/:conversationId/messages` | Send a message; streams the tutor reply as SSE |

`GET /` is a health check.

### Chat pipeline (`services/conversation.service.ts`)

1. Only the conversation's owner can send messages. Optional attachments must be HTTPS URLs on Supabase Storage (SSRF check), 50 MB max. PDFs go through `pdf-parse`; other files are decoded as UTF-8 text.
2. The user message is saved, then the last 25 messages plus the conversation `summary` and system prompt go to OpenRouter with `stream: true`.
3. Chunks go to the client as `data: {"text": ...}`, then the full reply is saved. If the title is still the default, a title is generated and sent as `data: {"title": ...}`. The stream ends with `data: [DONE]`.
4. Past 25 messages, a background job refreshes `Conversation.summary` every 5 messages.

Models: `OPENROUTER_MODEL` (default `openai/gpt-6-luna`), `OPENROUTER_TITLE_MODEL` (default `google/gemma-3-4b-it`), `OPENROUTER_MAX_TOKENS` (default 800).

### Environment variables (names only)

Both apps read the root `.env`. Backend: `VITE_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`, `OPENROUTER_TITLE_MODEL`, `OPENROUTER_MAX_TOKENS`, `VITE_FRONTEND_URL`, `SYSTEM_PROMPT`. Frontend: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_BACKEND_URL`.

Note: `backend/README.md` calls the service key `VITE_SUPABASE_SERVICE_ROLE_KEY`, but `db.ts` reads `SUPABASE_SERVICE_ROLE_KEY`.

### Tests

- Vitest, in `backend/tests/`. Service tests mock the repositories.
- `api.integration.test.ts` runs the real Express app (routes, middleware, controllers, schemas, services, SSE) with `../db` and all five repositories mocked by in-memory tables, and `fetch` to OpenRouter stubbed. If you change a repository's method signatures, update its fake there too.

## Database schema

Supabase Postgres, `public` schema. `supabase/migrations/` creates this schema in a new project (run the files in order in the SQL Editor, or use `supabase db push`). It was written from this document, not dumped from the live database, so the dashboard is still the source of truth for the live project. Schema changes go in a new migration file. Table names are PascalCase and need quoting in raw SQL (`"User"`, `"Class"`, ...).

Every id is a `uuid`. `interfaces/models.ts` types `conversation_id` as a number and gives `Message` an `id`; both are wrong. Treat ids as strings.

```
User ──< UserClass >── Class
 │                      │
 └──< Conversation >────┘
          │
          └──< Message
```

Columns are NOT NULL unless marked nullable.

### `User`
| Column          | Type | Notes |
| --------------- | ---- | ----- |
| `user_id`       | uuid | PK. The backend writes the Supabase Auth user id here (`req.userId`) |
| `email`         | text | Unique (a duplicate raises `23505`, which becomes a 409) |
| `name`          | text | |
| `date_of_birth` | date | `YYYY-MM-DD`; drives the 13+ signup and 18+ supervisor rules |
| `supabase_uid`  | uuid | Nullable, unique, FK → `auth.users.id`. The backend doesn't set it |

### `Class`
| Column     | Type | Notes |
| ---------- | ---- | ----- |
| `class_id` | uuid | PK |
| `name`     | text | |

### `UserClass` (membership)
| Column     | Type | Notes |
| ---------- | ---- | ----- |
| `user_id`  | uuid | PK part, FK → `User.user_id` |
| `class_id` | uuid | PK part, FK → `Class.class_id` |
| `role`     | text | `'supervisor'` or `'student'` |

Composite PK `(user_id, class_id)`, so a user has one role per class.

### `Conversation`
| Column            | Type        | Notes |
| ----------------- | ----------- | ----- |
| `conversation_id` | uuid        | PK |
| `student_id`      | uuid        | FK → `User.user_id` (the owner) |
| `class_id`        | uuid        | FK → `Class.class_id` |
| `started_at`      | timestamp   | |
| `title`           | text        | Nullable. The backend sets `"New Conversation"` until a title is generated |
| `summary`         | text        | Nullable. Running summary of older messages |
| `last_active_at`  | timestamptz | Nullable. Updated on activity and summary refresh |

### `Message`
| Column            | Type      | Notes |
| ----------------- | --------- | ----- |
| `message_id`      | uuid      | PK |
| `conversation_id` | uuid      | FK → `Conversation.conversation_id` |
| `role`            | text      | `'user'` or `'assistant'` |
| `content`         | text      | |
| `timestamp`       | timestamp | Messages are ordered by this |
| `attachment_url`  | text      | Nullable. Public Supabase Storage URL |
| `attachment_name` | text      | Nullable |
| `attachment_type` | text      | Nullable. MIME type |

Deletes are done in application code, children first (`ClassService.deleteClass`: messages → conversations → memberships → class). Don't assume `ON DELETE CASCADE`.

### Storage

Bucket `chat-attachments`. The frontend uploads files there and passes the public URL to the backend.

## Frontend

```
frontend/app/
├── root.tsx                 # Document shell and providers
├── routes.ts                # Route table
├── routes/                  # Thin route modules: home, sign-in, terms, user-dashboard, class.$classId, conversation.$conversationId
├── components/              # Feature folders, each with its .tsx and .css (ClassPage, Conversation, SignIn, UserDashboard, ...)
├── lib/
│   ├── api.ts               # api(): backend calls with the Supabase access token
│   ├── SupabaseClient.ts    # Browser Supabase client (anon key)
│   ├── UserProvider.tsx     # Auth session plus /auth/me profile context
│   └── useIdleTimer.ts      # Inactivity sign-out timer
└── styles/                  # Global CSS
```

- Call the backend with `api()` from `lib/api.ts`. It sends the Supabase access token as a Bearer header, returns the parsed JSON, and throws an `Error` whose message can be shown to the user. Older code (chat page, dashboard, sign-in, `UserProvider`) still calls `fetch` directly; move it to `api()` when you touch them.
- Styling is plain CSS files next to their components, with no CSS framework.
- Tutor replies are rendered from Markdown with `marked` and sanitized with DOMPurify.
