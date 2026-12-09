# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Students (primary):** middle and high school students and college students working on their own homework, often tired, often late in the day. They paste a problem, or attach a PDF or text file, and work through it with the tutor until they've solved it themselves. Students must be 13 or older.
- **Supervisors:** adults (18+) who run a class and can read their students' conversations. For younger students that's usually a parent or teacher. College students may use the product with little or no supervision.
- **Homeschool families (smaller market):** a homeschooling parent supervises their own children's classes.

One account can be a supervisor in one class and a student in another.

## Product Purpose

GoTutor.ai gives each student a personal AI tutor for every class they're in. The tutor helps them solve their own homework without doing it for them. Success means the student leaves with an answer they produced and never feels stuck, stonewalled, or interrogated along the way.

## Positioning

Two things together:

1. **The tutor never gives the answer.** It guides with small questions and nudges, explains a concept plainly when the student doesn't know it, and won't confirm a bare answer given without reasoning. The rules are in `backend/prompts/tutor.txt`.
2. **Adults can see what the student is doing.** Supervisors can read the conversations of the students in their classes, so a parent or teacher can trust that the tool is used for learning, not answer-copying.

## Operating Context

- Work is organized as **classes**. A student has separate conversations per class, and each class has one or more supervisors.
- A conversation is a chat thread. The tutor's reply streams in, and the title is generated from the student's first message. Attachments (PDF or plain text, up to 50 MB) are read so the tutor can see the assignment.
- Supervisors create classes, add students or other supervisors by email, rename or delete classes, and open students' conversations.
- Signed-in users are logged out after a period of inactivity.

## Capabilities and Constraints

- **Ages:** students must be 13+. Supervisors must be 18+, checked from the date of birth at signup.
- **AI accuracy:** answers come from a general LLM (via OpenRouter) and can be wrong. The product presents itself as an educational aid, not a replacement for human instruction.
- **Terms:** students must accept the Terms of Service at signup. The current Terms page is a placeholder marked "NULL - DO NOT USE" and is not final legal text.
- **Pricing (open decision):** not final. The likely plan is a free tier funded by ads and a premium tier at $7/month that removes ads, sold to individual accounts only. Supervisors sponsoring students for ad-free use has also been floated. Don't present any pricing, plan or ad experience as live.
- **Terms used in the product:** "class", "supervisor", "student", "conversation", "tutor".

## Brand Commitments

- Name: **GoTutor.ai**.
- Current tagline: "Your private tutor, on demand."
- Tutor voice, as set in the system prompt: plain words, short messages, one question at a time, no lecturing, no fake praise. A plainly wrong step is called wrong, kindly.

## Evidence on Hand

None yet: no users, testimonials, learning outcomes, school partners, press or usage numbers. Don't make any of these up.

## Product Principles

1. **The student does the thinking.** No feature should become a shortcut to the answer.
2. **Never leave a student stuck.** When they struggle, the next step gets smaller, never harder.
3. **Easy for a tired student.** Every screen and message should be quick to read and act on late at night.
4. **Oversight earns trust; it isn't surveillance.** Supervisors can see the work, and students know they can.
5. **Honest about AI.** Don't overclaim accuracy or results.
