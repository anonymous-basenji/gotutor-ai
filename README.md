# GoTutor.ai

> ⚠️ **License: Creative Commons Attribution-NonCommercial (CC BY-NC 4.0)**
> You are free to view, explore, and use this project for personal or educational purposes. You may **not** use it for commercial purposes or profit without explicit written permission from the owner. See [LICENSE](./LICENSE) for details.

An AI-powered tutoring platform where students get a personal AI tutor for each class, and supervisors (aged 18+) can monitor student conversations within their classes.

## Overview

- **Students** join classes and chat with a personal AI tutor powered by OpenRouter
- **Supervisors** oversee a class and can monitor student conversations
- A single user can be a supervisor in one class and a student in another
- Supervisors can sponsor students for an ad-free experience, or students can subscribe themselves

## Tech Stack

- **Frontend:** React + TypeScript (React Router)
- **Backend:** Node.js + TypeScript, Express 5, Zod validation
- **Database:** PostgreSQL via Supabase
- **Auth:** Supabase Auth (JWTs verified on the server)
- **AI:** OpenRouter API (chat replies, titles, and summaries)

---

## Project Structure

```
gotutor-ai/
├── frontend/          # React Router + TypeScript client
└── backend/           # Express 5 + TypeScript API
    ├── controllers/   # HTTP request and response handling
    ├── services/      # Business logic and authorization checks
    ├── repositories/  # Supabase database queries
    ├── routes/        # Route definitions
    ├── schemas/       # Zod validation schemas
    ├── middleware/    # JWT auth and error handling
    └── index.ts       # App setup, CORS, route mounting
```

---

## Prerequisites

- [Node.js](https://nodejs.org/) (v18 or higher)
- [npm](https://www.npmjs.com/) or [yarn](https://yarnpkg.com/)
- A [Supabase](https://supabase.com/) project
- An [OpenRouter](https://openrouter.ai/) API key

---

## Setup

This is a private project. Setup instructions are available internally only (if you are a recruiter please request at andrew.v.sklyarov@gmail.com). At a high level the stack requires:

- A Supabase project for the PostgreSQL database
- An OpenRouter API key for the AI tutor
- Environment variables configured for both the client and server

---

## Architecture

The backend uses a Controller → Service → Repository layout:

- **Controllers** handle HTTP: they validate input with Zod, then return JSON or stream a response.
- **Services** hold business logic and authorization checks, such as "only the conversation owner can send messages" and "supervisors can view student conversations in their class."
- **Repositories** run the Supabase queries.

The frontend sends the Supabase JWT with each request, and `requireAuth` verifies it with Supabase Auth.

The backend uses the Supabase service-role key, which bypasses Row-Level Security. Access control is enforced in the service layer, not in the database.

## Sending a Message

1. The frontend `POST`s to `/conversations/:conversationId/messages` with the message text and an optional attachment.
2. The service checks that the requester owns the conversation. If there is an attachment, it validates the storage URL and extracts its text. The user message is saved to Supabase.
3. The backend loads the last 25 messages and the conversation summary, prepends the system prompt, and streams a completion from OpenRouter.
4. Each chunk is forwarded to the browser as a server-sent event (`data: {"text": ...}`). When the stream finishes, the full reply is saved.
5. If the conversation still has its default title, a title is generated from the first user message and sent as `data: {"title": ...}`. The stream ends with `data: [DONE]`.

## Context Management

- The database keeps the full conversation. Only the last 25 messages are sent to the model.
- Once a conversation passes 25 messages, the backend refreshes a running summary of the older messages every 5 messages, in the background. The summary is included in later prompts.
- Title generation runs after a reply while the title is still the default. It uses a small model, `google/gemma-3-4b-it` by default, configurable with `OPENROUTER_TITLE_MODEL`.

## Notes

- All AI conversation history is stored per student per class, so each student has their own personal tutor context
- Supervisors must be 18 or older (enforced during signup)
