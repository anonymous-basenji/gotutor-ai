import { describe, it, expect, vi, beforeEach, afterEach, type Mocked } from 'vitest';
import { ConversationService } from '../services/conversation.service';
import { AppError, ForbiddenError, NotFoundError } from '../errors/AppError';
import type { ConversationRepository } from '../repositories/conversation.repository';
import type { MembershipRepository } from '../repositories/membership.repository';
import type { MessageRepository } from '../repositories/message.repository';

// 'student' owns conversation 1 in class 'c1'; 'sup' and 'sup2' are supervisors of 'c1'.
// 'sup3' supervises a different class, 'c2', and has no role in 'c1'.
const studentConversation = { conversation_id: 1, student_id: 'student', class_id: 'c1', title: 'Algebra' };
const supervisorConversation = { conversation_id: 2, student_id: 'sup2', class_id: 'c1', title: 'Notes' };
const roles: Record<string, Record<string, string>> = {
    c1: { sup: 'supervisor', sup2: 'supervisor', student: 'student', student2: 'student' },
    c2: { sup3: 'supervisor' },
};

// Typed against the real repositories, so renaming or retyping a repository method breaks these tests at compile time.
let conversationRepo: Mocked<Pick<ConversationRepository, 'create' | 'findById' | 'updateTitle' | 'findByStudentAndClass' | 'deleteById'>>;
let membershipRepo: Mocked<Pick<MembershipRepository, 'isSupervisor' | 'getMemberRole'>>;
let messageRepo: Mocked<Pick<MessageRepository, 'create' | 'findByConversationId' | 'deleteByConversationIds'>>;
let service: ConversationService;
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
    conversationRepo = {
        create: vi.fn().mockResolvedValue({ conversation_id: 1 }),
        findById: vi.fn(async id => (id === 1 ? studentConversation : id === 2 ? supervisorConversation : null) as any),
        updateTitle: vi.fn().mockResolvedValue({ conversation_id: 1 }),
        findByStudentAndClass: vi.fn().mockResolvedValue([]),
        deleteById: vi.fn(),
    };
    membershipRepo = {
        isSupervisor: vi.fn(async (userId, classId) => roles[classId]?.[userId] === 'supervisor'),
        getMemberRole: vi.fn(async (userId, classId) => roles[classId]?.[userId] ?? null),
    };
    messageRepo = {
        create: vi.fn(),
        findByConversationId: vi.fn().mockResolvedValue([]),
        deleteByConversationIds: vi.fn(),
    };

    service = new ConversationService(
        conversationRepo as unknown as ConversationRepository,
        membershipRepo as unknown as MembershipRepository,
        messageRepo as unknown as MessageRepository,
    );

    // Guard: no test may reach the network (LLM API or attachment downloads).
    fetchMock = vi.fn(() => Promise.reject(new Error('Network access is not allowed in tests')));
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
});

describe('createConversation', () => {
    it('rejects creating a conversation on behalf of another user', async () => {
        await expect(service.createConversation('sup', 'student', 'c1')).rejects.toBeInstanceOf(ForbiddenError);
        expect(conversationRepo.create).not.toHaveBeenCalled();
    });

    it('rejects non-members of the class', async () => {
        await expect(service.createConversation('outsider', 'outsider', 'c1')).rejects.toBeInstanceOf(ForbiddenError);
        expect(conversationRepo.create).not.toHaveBeenCalled();
    });

    it('creates a conversation with the default title for a member', async () => {
        await service.createConversation('student', 'student', 'c1');

        expect(conversationRepo.create).toHaveBeenCalledWith('New Conversation', 'student', 'c1', expect.any(String));
    });

    it('uses a custom title when given', async () => {
        await service.createConversation('student', 'student', 'c1', 'Fractions');

        expect(conversationRepo.create).toHaveBeenCalledWith('Fractions', 'student', 'c1', expect.any(String));
    });
});

describe('getConversations', () => {
    it("returns the requester's own conversations when no target is given", async () => {
        await service.getConversations('student', 'c1');

        expect(membershipRepo.isSupervisor).not.toHaveBeenCalled();
        expect(conversationRepo.findByStudentAndClass).toHaveBeenCalledWith('student', 'c1');
    });

    it("rejects a student reading another student's conversations", async () => {
        await expect(service.getConversations('student2', 'c1', 'student')).rejects.toBeInstanceOf(ForbiddenError);
        expect(conversationRepo.findByStudentAndClass).not.toHaveBeenCalled();
    });

    it("lets a supervisor read a student's conversations", async () => {
        await service.getConversations('sup', 'c1', 'student');

        expect(conversationRepo.findByStudentAndClass).toHaveBeenCalledWith('student', 'c1');
    });

    it("rejects a supervisor reading another supervisor's conversations", async () => {
        const err = await service.getConversations('sup', 'c1', 'sup2').catch(e => e);

        expect(err).toBeInstanceOf(ForbiddenError);
        expect(err.message).toBe('Access denied: Supervisors cannot view conversations of other supervisors');
        expect(conversationRepo.findByStudentAndClass).not.toHaveBeenCalled();
    });

    it('rejects a supervisor of a different class', async () => {
        await expect(service.getConversations('sup3', 'c1', 'student')).rejects.toBeInstanceOf(ForbiddenError);
        await expect(service.getConversations('sup', 'c2', 'student')).rejects.toBeInstanceOf(ForbiddenError);
        expect(conversationRepo.findByStudentAndClass).not.toHaveBeenCalled();
    });
});

describe('getConversationDetail and getMessages', () => {
    it('throws NotFoundError for a missing conversation', async () => {
        await expect(service.getConversationDetail('student', 999)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('returns the conversation to its owner', async () => {
        expect(await service.getConversationDetail('student', 1)).toBe(studentConversation);
    });

    it("lets a class supervisor read a student's conversation and messages", async () => {
        messageRepo.findByConversationId.mockResolvedValue([{ role: 'user', content: 'hi' }]);

        expect(await service.getConversationDetail('sup', 1)).toBe(studentConversation);
        expect(await service.getMessages('sup', 1)).toEqual([{ role: 'user', content: 'hi' }]);
    });

    it("rejects another student reading the conversation or its messages", async () => {
        await expect(service.getConversationDetail('student2', 1)).rejects.toBeInstanceOf(ForbiddenError);
        await expect(service.getMessages('student2', 1)).rejects.toBeInstanceOf(ForbiddenError);
        expect(messageRepo.findByConversationId).not.toHaveBeenCalled();
    });

    it('rejects a supervisor of a different class reading the conversation or its messages', async () => {
        await expect(service.getConversationDetail('sup3', 1)).rejects.toBeInstanceOf(ForbiddenError);
        await expect(service.getMessages('sup3', 1)).rejects.toBeInstanceOf(ForbiddenError);
        expect(messageRepo.findByConversationId).not.toHaveBeenCalled();
    });

    it("rejects a supervisor reading another supervisor's conversation or its messages by ID", async () => {
        const err = await service.getConversationDetail('sup', 2).catch(e => e);

        expect(err).toBeInstanceOf(ForbiddenError);
        expect(err.message).toBe('Access denied: Supervisors cannot view conversations of other supervisors');
        await expect(service.getMessages('sup', 2)).rejects.toBeInstanceOf(ForbiddenError);
        expect(messageRepo.findByConversationId).not.toHaveBeenCalled();
    });
});

describe('updateConversationTitle', () => {
    it('throws NotFoundError for a missing conversation', async () => {
        await expect(service.updateConversationTitle('student', 999, 'x')).rejects.toBeInstanceOf(NotFoundError);
    });

    it('lets the owner rename the conversation', async () => {
        await service.updateConversationTitle('student', 1, 'New title');
        expect(conversationRepo.updateTitle).toHaveBeenCalledWith(1, 'New title');
    });

    it("lets a class supervisor rename a student's conversation", async () => {
        await service.updateConversationTitle('sup', 1, 'New title');
        expect(conversationRepo.updateTitle).toHaveBeenCalledWith(1, 'New title');
    });

    it('rejects another student', async () => {
        await expect(service.updateConversationTitle('student2', 1, 'x')).rejects.toBeInstanceOf(ForbiddenError);
        expect(conversationRepo.updateTitle).not.toHaveBeenCalled();
    });

    it('rejects a supervisor of a different class', async () => {
        await expect(service.updateConversationTitle('sup3', 1, 'x')).rejects.toBeInstanceOf(ForbiddenError);
        expect(conversationRepo.updateTitle).not.toHaveBeenCalled();
    });

    it("rejects a supervisor renaming another supervisor's conversation", async () => {
        await expect(service.updateConversationTitle('sup', 2, 'x')).rejects.toBeInstanceOf(ForbiddenError);
        expect(conversationRepo.updateTitle).not.toHaveBeenCalled();
    });
});

describe('deleteConversation', () => {
    it('throws NotFoundError for a missing conversation', async () => {
        await expect(service.deleteConversation('student', 999)).rejects.toBeInstanceOf(NotFoundError);
    });

    it('lets the owner delete it, removing messages before the conversation', async () => {
        const result = await service.deleteConversation('student', 1);

        expect(messageRepo.deleteByConversationIds).toHaveBeenCalledWith([1]);
        expect(conversationRepo.deleteById).toHaveBeenCalledWith(1);
        expect(messageRepo.deleteByConversationIds.mock.invocationCallOrder[0])
            .toBeLessThan(conversationRepo.deleteById.mock.invocationCallOrder[0]);
        expect(result).toEqual({ message: 'Conversation deleted successfully' });
    });

    it("lets a class supervisor delete a student's conversation", async () => {
        await service.deleteConversation('sup', 1);
        expect(conversationRepo.deleteById).toHaveBeenCalledWith(1);
    });

    it('rejects another student', async () => {
        await expect(service.deleteConversation('student2', 1)).rejects.toBeInstanceOf(ForbiddenError);
        expect(messageRepo.deleteByConversationIds).not.toHaveBeenCalled();
        expect(conversationRepo.deleteById).not.toHaveBeenCalled();
    });

    it('rejects a supervisor of a different class', async () => {
        await expect(service.deleteConversation('sup3', 1)).rejects.toBeInstanceOf(ForbiddenError);
        expect(messageRepo.deleteByConversationIds).not.toHaveBeenCalled();
        expect(conversationRepo.deleteById).not.toHaveBeenCalled();
    });

    it("rejects a supervisor deleting another supervisor's conversation", async () => {
        const err = await service.deleteConversation('sup', 2).catch(e => e);

        expect(err).toBeInstanceOf(ForbiddenError);
        expect(err.message).toBe('Access denied: Supervisors cannot delete conversations belonging to another supervisor');
        expect(conversationRepo.deleteById).not.toHaveBeenCalled();
    });
});

describe('sendMessageStream permission and attachment checks', () => {
    const onChunk = () => {};

    it('throws NotFoundError for a missing conversation', async () => {
        await expect(service.sendMessageStream('student', 999, 'hi', onChunk)).rejects.toBeInstanceOf(NotFoundError);
    });

    it("rejects a supervisor posting in a student's conversation", async () => {
        const err = await service.sendMessageStream('sup', 1, 'hi', onChunk).catch(e => e);

        expect(err).toBeInstanceOf(ForbiddenError);
        expect(err.message).toBe('Access denied: Only the owner of this conversation can send messages');
        expect(messageRepo.create).not.toHaveBeenCalled();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects a supervisor of a different class posting', async () => {
        await expect(service.sendMessageStream('sup3', 1, 'hi', onChunk)).rejects.toBeInstanceOf(ForbiddenError);
        expect(messageRepo.create).not.toHaveBeenCalled();
    });

    it('rejects another student posting', async () => {
        await expect(service.sendMessageStream('student2', 1, 'hi', onChunk)).rejects.toBeInstanceOf(ForbiddenError);
        expect(messageRepo.create).not.toHaveBeenCalled();
    });

    it.each([
        ['a malformed URL', 'not a url', 'Invalid attachment URL format'],
        ['a non-HTTPS URL', 'http://abc.supabase.co/file.png', 'Only HTTPS attachment URLs are allowed'],
        ['a non-Supabase host', 'https://evil.example.com/file.png', 'Attachment URL must point to trusted Supabase storage'],
        ['a lookalike host', 'https://supabase.co.evil.com/file.png', 'Attachment URL must point to trusted Supabase storage'],
        ['localhost', 'https://localhost/file.png', 'Attachment URL must point to trusted Supabase storage'],
        ['the cloud metadata IP', 'https://169.254.169.254/latest', 'Attachment URL must point to trusted Supabase storage'],
    ])('rejects %s as an attachment with a 400', async (_label, url, message) => {
        const err = await service.sendMessageStream('student', 1, 'hi', onChunk, url, 'f.png', 'image/png').catch(e => e);

        expect(err).toBeInstanceOf(AppError);
        expect(err.statusCode).toBe(400);
        expect(err.message).toBe(message);
        expect(messageRepo.create).not.toHaveBeenCalled();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    describe('with a configured Supabase URL', () => {
        beforeEach(() => {
            vi.stubEnv('VITE_SUPABASE_URL', 'https://storage.gotutor.example');
            // Stops the call right after the user message is saved, before any LLM request.
            vi.stubEnv('OPENROUTER_API_KEY', '');
        });

        it('still rejects a host that is neither the configured one nor *.supabase.co', async () => {
            const err = await service
                .sendMessageStream('student', 1, 'hi', onChunk, 'https://evil.example.com/f.png', 'f.png', 'image/png')
                .catch(e => e);

            expect(err).toBeInstanceOf(AppError);
            expect(err.statusCode).toBe(400);
            expect(err.message).toBe('Attachment URL must point to trusted Supabase storage');
            expect(messageRepo.create).not.toHaveBeenCalled();
        });

        it('accepts an attachment on the configured host', async () => {
            const url = 'https://storage.gotutor.example/f.png';

            const err = await service.sendMessageStream('student', 1, 'hi', onChunk, url, 'f.png', 'image/png').catch(e => e);

            expect(err.message).toBe('OpenRouter API key missing');
            expect(messageRepo.create).toHaveBeenCalledWith(1, 'user', 'hi', url, 'f.png', 'image/png');
        });
    });

    // The blocklist is a backstop: it only takes effect when the configured host is itself private,
    // since no blocked host can end in .supabase.co.
    it.each(['localhost', '127.0.0.1', '10.0.0.5', '192.168.1.10', '172.16.0.1', '169.254.169.254'])(
        'rejects the blocked host %s even when it is the configured Supabase host',
        async host => {
            vi.stubEnv('VITE_SUPABASE_URL', `https://${host}`);
            vi.stubEnv('OPENROUTER_API_KEY', '');

            const err = await service
                .sendMessageStream('student', 1, 'hi', onChunk, `https://${host}/f.png`, 'f.png', 'image/png')
                .catch(e => e);

            expect(err).toBeInstanceOf(AppError);
            expect(err.statusCode).toBe(400);
            expect(err.message).toBe('Attachment URL must point to trusted Supabase storage');
            expect(messageRepo.create).not.toHaveBeenCalled();
        },
    );

    describe('50MB document size limit', () => {
        const LIMIT = 50 * 1024 * 1024;
        const url = 'https://abc.supabase.co/notes.txt';
        const send = () => service.sendMessageStream('student', 1, 'hi', onChunk, url, 'notes.txt', 'text/plain');
        const respond = (bytes: number, headers: Record<string, string> = {}) => {
            const arrayBuffer = vi.fn(async () => new Uint8Array(bytes).fill(0x61).buffer);
            fetchMock.mockResolvedValueOnce({ ok: true, headers: new Headers(headers), arrayBuffer });
            return arrayBuffer;
        };

        beforeEach(() => {
            vi.stubEnv('OPENROUTER_API_KEY', '');
        });

        it('rejects a declared Content-Length over 50MB without downloading the body', async () => {
            const arrayBuffer = respond(1, { 'content-length': String(LIMIT + 1) });

            const err = await send().catch(e => e);

            expect(err).toBeInstanceOf(AppError);
            expect(err.statusCode).toBe(400);
            expect(err.message).toBe('File "notes.txt" exceeds the 50MB size limit.');
            expect(arrayBuffer).not.toHaveBeenCalled();
            expect(messageRepo.create).not.toHaveBeenCalled();
        });

        it('rejects a body over 50MB when no Content-Length is sent', async () => {
            respond(LIMIT + 1);

            const err = await send().catch(e => e);

            expect(err.statusCode).toBe(400);
            expect(err.message).toBe('File "notes.txt" exceeds the 50MB size limit.');
            expect(messageRepo.create).not.toHaveBeenCalled();
        });

        it('accepts a body of exactly 50MB', async () => {
            respond(LIMIT, { 'content-length': String(LIMIT) });

            const err = await send().catch(e => e);

            expect(err.message).toBe('OpenRouter API key missing');
            expect(messageRepo.create).toHaveBeenCalledOnce();
        });
    });
});
