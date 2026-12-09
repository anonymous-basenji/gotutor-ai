import { describe, it, expect, vi, beforeAll, afterAll, beforeEach, afterEach, type Mock } from 'vitest';
import type { Server } from 'http';
import type { AddressInfo } from 'net';

// API integration test of the main journey through the real Express app: routes, auth middleware,
// controllers, Zod schemas, services, error handling and SSE streaming. Only the edges are faked:
// Supabase (auth lookup and the five repositories, backed by in-memory tables) and OpenRouter.

type Row = Record<string, any>;

const db = vi.hoisted(() => ({
    users: [] as Row[],
    classes: [] as Row[],
    members: [] as Row[],
    conversations: [] as Row[],
    messages: [] as Row[],
    nextId: 1,
    // Bearer token -> Supabase auth user
    sessions: {} as Record<string, { id: string; email: string }>,
}));

// Ids arrive as numbers from the fake inserts and as strings from request params, like Postgres.
const same = (a: unknown, b: unknown) => String(a) === String(b);
// A foreign key column stores the referenced row's numeric id, even when the query passed a string.
const classKey = (classId: unknown) => db.classes.find(c => same(c.class_id, classId))?.class_id ?? classId;

vi.mock('../db', () => ({
    supabase: {
        auth: {
            getUser: async (token: string) => {
                const user = db.sessions[token];
                return user ? { data: { user }, error: null } : { data: { user: null }, error: { message: 'invalid JWT' } };
            },
        },
    },
}));

vi.mock('../repositories/user.repository', () => ({
    UserRepository: class {
        async upsert(user_id: string, email: string, name: string, date_of_birth: string) {
            if (db.users.some(u => u.user_id === user_id)) return [];
            const row = { user_id, email, name, date_of_birth };
            db.users.push(row);
            return [row];
        }
        async findByEmail(email: string) {
            const u = db.users.find(u => u.email === email);
            return u ? { user_id: u.user_id, date_of_birth: u.date_of_birth } : null;
        }
        async findById(userId: string) {
            const u = db.users.find(u => u.user_id === userId);
            return u ? { name: u.name, date_of_birth: u.date_of_birth, email: u.email } : null;
        }
        async deleteById(userId: string) {
            db.users = db.users.filter(u => u.user_id !== userId);
        }
        async updateName(userId: string, name: string) {
            db.users.filter(u => u.user_id === userId).forEach(u => (u.name = name));
        }
    },
}));

vi.mock('../repositories/class.repository', () => ({
    ClassRepository: class {
        async create(name: string) {
            const row = { class_id: db.nextId++, name };
            db.classes.push(row);
            return [row];
        }
        async findById(classId: string) {
            const c = db.classes.find(c => same(c.class_id, classId));
            return c ? { name: c.name } : null;
        }
        async rename(classId: string, newName: string) {
            db.classes.filter(c => same(c.class_id, classId)).forEach(c => (c.name = newName));
        }
        async deleteById(classId: string) {
            db.classes = db.classes.filter(c => !same(c.class_id, classId));
        }
    },
}));

vi.mock('../repositories/membership.repository', () => ({
    MembershipRepository: class {
        private find(userId: string, classId: string) {
            return db.members.find(m => m.user_id === userId && same(m.class_id, classId));
        }
        private userJoin(userId: string) {
            const u = db.users.find(u => u.user_id === userId);
            return u ? { name: u.name, email: u.email } : null;
        }
        async isSupervisor(userId: string, classId: string) {
            return this.find(userId, classId)?.role === 'supervisor';
        }
        async getMemberRole(userId: string, classId: string) {
            return this.find(userId, classId)?.role ?? null;
        }
        async getUserMemberships(userId: string) {
            return db.members
                .filter(m => m.user_id === userId)
                .map(m => ({
                    class_id: m.class_id,
                    role: m.role,
                    Class: { name: db.classes.find(c => same(c.class_id, m.class_id))?.name },
                }));
        }
        async getSupervisorsForClasses(classIds: string[]) {
            return db.members
                .filter(m => m.role === 'supervisor' && classIds.some(id => same(id, m.class_id)))
                .map(m => ({ class_id: m.class_id, User: { name: this.userJoin(m.user_id)?.name } }));
        }
        async getClassMembers(classId: string) {
            return db.members
                .filter(m => same(m.class_id, classId))
                .map(m => ({ role: m.role, user_id: m.user_id, User: this.userJoin(m.user_id) }));
        }
        async addMember(user_id: string, class_id: string, role: string) {
            if (this.find(user_id, class_id)) return [];
            const row = { user_id, class_id: classKey(class_id), role };
            db.members.push(row);
            return [row];
        }
        async removeMember(userId: string, classId: string, role: string) {
            db.members = db.members.filter(m => !(m.user_id === userId && same(m.class_id, classId) && m.role === role));
        }
        async getSupervisorCount(classId: string) {
            return db.members.filter(m => same(m.class_id, classId) && m.role === 'supervisor').length;
        }
        async removeAllByClass(classId: string) {
            db.members = db.members.filter(m => !same(m.class_id, classId));
        }
    },
}));

vi.mock('../repositories/conversation.repository', () => ({
    ConversationRepository: class {
        async create(title: string, student_id: string, class_id: string, started_at: string) {
            const row = { conversation_id: db.nextId++, title, student_id, class_id: classKey(class_id), started_at, summary: null };
            db.conversations.push(row);
            return row;
        }
        async findById(conversationId: number | string) {
            return db.conversations.find(c => same(c.conversation_id, conversationId)) ?? null;
        }
        async updateTitle(conversationId: number | string, title: string) {
            const c = db.conversations.find(c => same(c.conversation_id, conversationId));
            c!.title = title;
            return c;
        }
        async updateSummary(conversationId: number | string, summary: string) {
            const c = db.conversations.find(c => same(c.conversation_id, conversationId));
            if (c) c.summary = summary;
            return c ?? null;
        }
        async touchLastActive(conversationId: number | string) {
            const c = db.conversations.find(c => same(c.conversation_id, conversationId));
            if (c) c.last_active_at = new Date().toISOString();
        }
        async findByStudentAndClass(studentId: string, classId: string) {
            return db.conversations.filter(c => c.student_id === studentId && same(c.class_id, classId));
        }
        async findByClass(classId: string) {
            return db.conversations
                .filter(c => same(c.class_id, classId))
                .map(c => ({ conversation_id: c.conversation_id }));
        }
        async deleteById(conversationId: number | string) {
            db.conversations = db.conversations.filter(c => !same(c.conversation_id, conversationId));
        }
        async deleteByIds(conversationIds: number[]) {
            db.conversations = db.conversations.filter(c => !conversationIds.some(id => same(id, c.conversation_id)));
        }
    },
}));

vi.mock('../repositories/message.repository', () => ({
    MessageRepository: class {
        async findByConversationId(conversationId: number | string) {
            return db.messages.filter(m => same(m.conversation_id, conversationId));
        }
        async create(
            conversation_id: number | string,
            role: string,
            content: string,
            attachment_url?: string,
            attachment_name?: string,
            attachment_type?: string,
        ) {
            const row = {
                message_id: db.nextId++,
                conversation_id,
                role,
                content,
                attachment_url: attachment_url || null,
                attachment_name: attachment_name || null,
                attachment_type: attachment_type || null,
            };
            db.messages.push(row);
            return row;
        }
        async deleteByConversationIds(conversationIds: (number | string)[]) {
            db.messages = db.messages.filter(m => !conversationIds.some(id => same(id, m.conversation_id)));
        }
    },
}));

import { app } from '../index';

const supervisor = { id: 'sup-1', email: 'teacher@school.test', token: 'token-sup', name: 'Ms. Rivera', dob: '1985-04-02' };
const student = { id: 'stu-1', email: 'sam@school.test', token: 'token-stu', name: 'Sam', dob: '2011-01-01' };
const outsider = { id: 'out-1', email: 'other@school.test', token: 'token-out', name: 'Pat', dob: '1990-07-20' };

const realFetch = globalThis.fetch;
let baseUrl: string;
let server: Server;
let openRouter: Mock<(url: string, init: RequestInit) => Promise<Response>>;

const api = (token: string | null, method: string, path: string, body?: unknown) =>
    realFetch(`${baseUrl}${path}`, {
        method,
        headers: {
            'Content-Type': 'application/json',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
    });

const json = async (res: Response) => ({ status: res.status, body: await res.json() });

const sseResponse = (events: string[]) => {
    const encoder = new TextEncoder();
    return new Response(
        new ReadableStream({
            start(controller) {
                events.forEach(e => controller.enqueue(encoder.encode(e)));
                controller.close();
            },
        }),
        { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
    );
};

beforeAll(async () => {
    server = app.listen(0);
    await new Promise(resolve => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
    await new Promise(resolve => server.close(resolve));
});

beforeEach(() => {
    Object.assign(db, { users: [], classes: [], members: [], conversations: [], messages: [], nextId: 1 });
    db.sessions = Object.fromEntries([supervisor, student, outsider].map(u => [u.token, { id: u.id, email: u.email }]));

    vi.stubEnv('OPENROUTER_API_KEY', 'test-key');
    vi.spyOn(console, 'log').mockImplementation(() => {});

    // The tutor reply streams in two chunks; the title model answers with a quoted title.
    openRouter = vi.fn(async (_url: string, init: RequestInit) => {
        const body = JSON.parse(init.body as string);
        if (body.stream) {
            return sseResponse([
                'data: {"choices":[{"delta":{"content":"\\nWhat do you"}}]}\n\n',
                'data: {"choices":[{"delta":{"content":" do first?"}}]}\n\n',
                'data: [DONE]\n\n',
            ]);
        }
        return new Response(JSON.stringify({ choices: [{ message: { content: '"linear equations"' } }] }));
    });
    vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
        if (!String(url).startsWith('https://openrouter.ai/')) {
            throw new Error(`Unexpected outbound request to ${url}`);
        }
        return openRouter(url, init);
    });
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe('main journey: sign in, join a class, chat with the tutor', () => {
    it('works end to end for a supervisor and a student, and keeps others out', async () => {
        // 1. Both sign in and accept the terms.
        for (const user of [supervisor, student, outsider]) {
            const res = await api(user.token, 'POST', '/auth/sync-user', {
                name: user.name,
                date_of_birth: user.dob,
                accepted_terms: true,
            });
            expect(res.status).toBe(200);
        }
        expect((await json(await api(supervisor.token, 'GET', '/auth/me'))).body.isAdult).toBe(true);
        expect((await json(await api(student.token, 'GET', '/auth/me'))).body.isAdult).toBe(false);

        // 2. A student can't create a class; the supervisor can.
        expect((await api(student.token, 'POST', '/classes/create-class', { name: 'Algebra 1' })).status).toBe(403);

        const created = await json(await api(supervisor.token, 'POST', '/classes/create-class', { name: 'Algebra 1' }));
        expect(created.status).toBe(201);
        const classId = created.body[0].class_id;

        // 3. The supervisor adds the student by email, and the student sees the class.
        const added = await json(await api(supervisor.token, 'POST', '/classes/add-user-by-email', {
            class_id: classId,
            email: student.email,
        }));
        expect(added).toEqual({ status: 201, body: { message: 'Student successfully added' } });

        expect((await json(await api(student.token, 'GET', '/classes/get-classes'))).body).toEqual([
            { class_id: classId, role: 'student', name: 'Algebra 1', supervisor: 'Ms. Rivera' },
        ]);

        // 4. The student starts a conversation.
        const conv = await json(await api(student.token, 'POST', '/conversations', { class_id: classId }));
        expect(conv.status).toBe(201);
        expect(conv.body.title).toBe('New Conversation');
        const conversationId = conv.body.conversation_id;

        // 5. The student sends a message and gets the tutor's reply as a stream, then a generated title.
        const sent = await api(student.token, 'POST', `/conversations/${conversationId}/messages`, {
            content: 'How do I solve 2x + 3 = 7?',
        });
        expect(sent.status).toBe(200);
        expect(sent.headers.get('content-type')).toContain('text/event-stream');

        const events = (await sent.text())
            .split('\n\n')
            .filter(Boolean)
            .map(line => line.replace(/^data: /, ''));
        expect(events).toEqual([
            JSON.stringify({ text: 'What do you' }),
            JSON.stringify({ text: ' do first?' }),
            JSON.stringify({ title: 'Linear Equations' }),
            '[DONE]',
        ]);

        // The model got the system prompt first and the student's message last.
        const modelRequest = JSON.parse(openRouter.mock.calls[0][1].body as string);
        expect(modelRequest.messages[0].role).toBe('system');
        expect(modelRequest.messages.at(-1)).toEqual({ role: 'user', content: 'How do I solve 2x + 3 = 7?' });

        // 6. Both messages were saved, and the title was updated.
        const expectedMessages = [
            expect.objectContaining({ role: 'user', content: 'How do I solve 2x + 3 = 7?' }),
            expect.objectContaining({ role: 'assistant', content: 'What do you do first?' }),
        ];
        expect((await json(await api(student.token, 'GET', `/conversations/${conversationId}/messages`))).body)
            .toEqual(expectedMessages);

        // 7. The supervisor can find the conversation and read it.
        const list = await json(await api(
            supervisor.token, 'GET', `/conversations?class_id=${classId}&student_id=${student.id}`,
        ));
        expect(list.body).toEqual([expect.objectContaining({ conversation_id: conversationId, title: 'Linear Equations' })]);
        expect((await json(await api(supervisor.token, 'GET', `/conversations/${conversationId}/messages`))).body)
            .toEqual(expectedMessages);

        // 8. The supervisor can't post in the student's conversation, and an outsider can't read it.
        expect((await api(supervisor.token, 'POST', `/conversations/${conversationId}/messages`, { content: 'hi' })).status)
            .toBe(403);
        expect((await api(outsider.token, 'GET', `/conversations/${conversationId}/messages`)).status).toBe(403);
        expect((await api(outsider.token, 'GET', `/classes/get-class/${classId}`)).status).toBe(403);

        // 9. Removing the student deletes their conversation and messages, and the class disappears for them.
        const removed = await json(await api(supervisor.token, 'DELETE', '/classes/remove-user', {
            class_id: classId,
            user_id: student.id,
        }));
        expect(removed).toEqual({ status: 200, body: { message: 'Student successfully removed' } });
        expect(db.conversations).toEqual([]);
        expect(db.messages).toEqual([]);
        expect((await json(await api(student.token, 'GET', '/classes/get-classes'))).body).toEqual([]);
        expect((await api(student.token, 'GET', `/conversations/${conversationId}/messages`)).status).toBe(404);
    });

    it.each([
        ['no token', null],
        ['an invalid token', 'not-a-real-token'],
    ])('rejects requests with %s', async (_label, token) => {
        const res = await json(await api(token, 'GET', '/classes/get-classes'));

        expect(res.status).toBe(401);
        expect(res.body.error).toMatch(/No token provided|Invalid or expired token/);
    });
});
