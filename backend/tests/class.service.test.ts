import { describe, it, expect, vi, beforeEach, afterEach, type Mocked } from 'vitest';
import { ClassService } from '../services/class.service';
import { AppError, ForbiddenError, NotFoundError } from '../errors/AppError';
import type { ClassRepository } from '../repositories/class.repository';
import type { MembershipRepository } from '../repositories/membership.repository';
import type { UserRepository } from '../repositories/user.repository';
import type { ConversationRepository } from '../repositories/conversation.repository';
import type { MessageRepository } from '../repositories/message.repository';

const NOW = new Date(2026, 5, 15, 12, 0, 0); // June 15, 2026, local time

// Typed against the real repositories, so renaming or retyping a repository method breaks these tests at compile time.
let classRepo: Mocked<Pick<ClassRepository, 'create' | 'findById' | 'deleteById' | 'rename'>>;
let membershipRepo: Mocked<Pick<MembershipRepository,
    'isSupervisor' | 'getMemberRole' | 'getUserMemberships' | 'getSupervisorsForClasses' | 'getClassMembers'
    | 'addMember' | 'removeMember' | 'getSupervisorCount' | 'removeAllByClass'>>;
let userRepo: Mocked<Pick<UserRepository, 'findById' | 'findByEmail'>>;
let conversationRepo: Mocked<Pick<ConversationRepository, 'findByStudentAndClass' | 'findByClass' | 'deleteByIds'>>;
let messageRepo: Mocked<Pick<MessageRepository, 'deleteByConversationIds'>>;
let service: ClassService;

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    classRepo = {
        create: vi.fn(),
        findById: vi.fn(),
        deleteById: vi.fn(),
        rename: vi.fn(),
    };
    membershipRepo = {
        isSupervisor: vi.fn().mockResolvedValue(false),
        getMemberRole: vi.fn().mockResolvedValue(null),
        getUserMemberships: vi.fn().mockResolvedValue([]),
        getSupervisorsForClasses: vi.fn().mockResolvedValue([]),
        getClassMembers: vi.fn().mockResolvedValue([]),
        addMember: vi.fn(),
        removeMember: vi.fn(),
        getSupervisorCount: vi.fn().mockResolvedValue(1),
        removeAllByClass: vi.fn(),
    };
    userRepo = {
        findById: vi.fn().mockResolvedValue({ name: 'Ann', email: 'a@x.com', date_of_birth: '1990-01-01' }),
        findByEmail: vi.fn(),
    };
    conversationRepo = {
        findByStudentAndClass: vi.fn().mockResolvedValue([]),
        findByClass: vi.fn().mockResolvedValue([]),
        deleteByIds: vi.fn(),
    };
    messageRepo = {
        deleteByConversationIds: vi.fn(),
    };

    service = new ClassService(
        classRepo as unknown as ClassRepository,
        membershipRepo as unknown as MembershipRepository,
        userRepo as unknown as UserRepository,
        conversationRepo as unknown as ConversationRepository,
        messageRepo as unknown as MessageRepository,
    );
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
});

describe('createClass', () => {
    it('creates the class and adds the creator as supervisor', async () => {
        classRepo.create.mockResolvedValue([{ class_id: 'c1', name: 'Math' }]);

        const result = await service.createClass('u1', 'Math');

        expect(userRepo.findById).toHaveBeenCalledWith('u1');
        expect(classRepo.create).toHaveBeenCalledWith('Math');
        expect(membershipRepo.addMember).toHaveBeenCalledWith('u1', 'c1', 'supervisor');
        expect(result).toEqual([{ class_id: 'c1', name: 'Math' }]);
    });

    it('does not add a membership when the created class has no id', async () => {
        classRepo.create.mockResolvedValue([]);

        await service.createClass('u1', 'Math');

        expect(membershipRepo.addMember).not.toHaveBeenCalled();
    });

    it('accepts a creator whose 18th birthday is today', async () => {
        userRepo.findById.mockResolvedValue({ name: 'Ann', email: 'a@x.com', date_of_birth: '2008-06-15' });
        classRepo.create.mockResolvedValue([{ class_id: 'c1', name: 'Math' }]);

        await service.createClass('u1', 'Math');

        expect(membershipRepo.addMember).toHaveBeenCalledWith('u1', 'c1', 'supervisor');
    });

    it.each([
        ['a user under 18', { name: 'Kid', email: 'k@x.com', date_of_birth: '2012-01-01' }],
        ['a user whose 18th birthday is tomorrow', { name: 'Kid', email: 'k@x.com', date_of_birth: '2008-06-16' }],
        ['a user with no date of birth', { name: 'Kid', email: 'k@x.com', date_of_birth: null }],
        ['a user with no profile', null],
    ])('rejects class creation by %s', async (_label, user) => {
        userRepo.findById.mockResolvedValue(user);

        const err = await service.createClass('u1', 'Math').catch(e => e);

        expect(err).toBeInstanceOf(ForbiddenError);
        expect(err.message).toBe('You must be 18 or older to create a class');
        expect(classRepo.create).not.toHaveBeenCalled();
        expect(membershipRepo.addMember).not.toHaveBeenCalled();
    });
});

describe('getUserClasses', () => {
    it('returns an empty list without querying supervisors when the user has no classes', async () => {
        expect(await service.getUserClasses('u1')).toEqual([]);
        expect(membershipRepo.getSupervisorsForClasses).not.toHaveBeenCalled();
    });

    it('maps memberships with class names and supervisor names, with fallbacks', async () => {
        // Supabase types joined rows (Class, User) as arrays, but a many-to-one join returns an object at
        // runtime, which is what the service reads. Hence the casts on these fixtures.
        membershipRepo.getUserMemberships.mockResolvedValue([
            { class_id: 'c1', role: 'student', Class: { name: 'Math' } },
            { class_id: 'c2', role: 'supervisor', Class: null },
        ] as any);
        membershipRepo.getSupervisorsForClasses.mockResolvedValue([
            { class_id: 'c1', User: { name: 'Ms. Smith' } },
        ] as any);

        const result = await service.getUserClasses('u1');

        expect(membershipRepo.getSupervisorsForClasses).toHaveBeenCalledWith(['c1', 'c2']);
        expect(result).toEqual([
            { class_id: 'c1', role: 'student', name: 'Math', supervisor: 'Ms. Smith' },
            { class_id: 'c2', role: 'supervisor', name: 'Unnamed Class', supervisor: 'Unknown' },
        ]);
    });
});

describe('getClassDetail', () => {
    it('throws ForbiddenError for non-members', async () => {
        await expect(service.getClassDetail('u1', 'c1')).rejects.toBeInstanceOf(ForbiddenError);
        expect(classRepo.findById).not.toHaveBeenCalled();
    });

    it('throws NotFoundError when the class does not exist', async () => {
        membershipRepo.getMemberRole.mockResolvedValue('student');
        classRepo.findById.mockResolvedValue(null);

        const err = await service.getClassDetail('u1', 'c1').catch(e => e);
        expect(err).toBeInstanceOf(NotFoundError);
        expect(err.statusCode).toBe(404);
    });

    it('splits members into supervisors and students', async () => {
        membershipRepo.getMemberRole.mockResolvedValue('student');
        classRepo.findById.mockResolvedValue({ name: 'Math' });
        membershipRepo.getClassMembers.mockResolvedValue([
            { role: 'supervisor', user_id: 's1', User: { name: 'Sup', email: 'sup@x.com' } },
            { role: 'student', user_id: 'u1', User: { name: 'Stu', email: 'stu@x.com' } },
            { role: 'student', user_id: 'u2', User: null },
        ] as any); // joined User is an object at runtime; see getUserClasses

        expect(await service.getClassDetail('u1', 'c1')).toEqual({
            class_id: 'c1',
            name: 'Math',
            supervisors: [{ user_id: 's1', name: 'Sup', email: 'sup@x.com' }],
            students: [
                { user_id: 'u1', name: 'Stu', email: 'stu@x.com' },
                { user_id: 'u2', name: 'Unknown', email: 'Unknown' },
            ],
        });
    });
});

describe('addUserByEmail', () => {
    it('throws ForbiddenError when the requester is not a supervisor', async () => {
        const err = await service.addUserByEmail('u1', 'c1', 'a@x.com', 'student').catch(e => e);

        expect(err).toBeInstanceOf(ForbiddenError);
        expect(err.statusCode).toBe(403);
        expect(userRepo.findByEmail).not.toHaveBeenCalled();
        expect(membershipRepo.addMember).not.toHaveBeenCalled();
    });

    it('throws NotFoundError when no user has that email', async () => {
        membershipRepo.isSupervisor.mockResolvedValue(true);
        userRepo.findByEmail.mockResolvedValue(null);

        await expect(service.addUserByEmail('s1', 'c1', 'a@x.com', 'student')).rejects.toBeInstanceOf(NotFoundError);
        expect(membershipRepo.addMember).not.toHaveBeenCalled();
    });

    it('adds a student regardless of age', async () => {
        membershipRepo.isSupervisor.mockResolvedValue(true);
        userRepo.findByEmail.mockResolvedValue({ user_id: 'u2', date_of_birth: '2012-01-01' });

        const result = await service.addUserByEmail('s1', 'c1', 'a@x.com', 'student');

        expect(membershipRepo.addMember).toHaveBeenCalledWith('u2', 'c1', 'student');
        expect(result).toEqual({ message: 'Student successfully added' });
    });

    it('adds an adult as supervisor', async () => {
        membershipRepo.isSupervisor.mockResolvedValue(true);
        userRepo.findByEmail.mockResolvedValue({ user_id: 'u2', date_of_birth: '1990-01-01' });

        const result = await service.addUserByEmail('s1', 'c1', 'a@x.com', 'supervisor');

        expect(membershipRepo.addMember).toHaveBeenCalledWith('u2', 'c1', 'supervisor');
        expect(result).toEqual({ message: 'Supervisor successfully added' });
    });

    it.each([
        ['a 17-year-old', '2009-01-01'],
        ['a user whose 18th birthday is tomorrow', '2008-06-16'],
        ['a user with no date of birth', ''],
    ])('rejects %s as supervisor', async (_label, dob) => {
        membershipRepo.isSupervisor.mockResolvedValue(true);
        userRepo.findByEmail.mockResolvedValue({ user_id: 'u2', date_of_birth: dob });

        const err = await service.addUserByEmail('s1', 'c1', 'a@x.com', 'supervisor').catch(e => e);

        expect(err).toBeInstanceOf(ForbiddenError);
        expect(err.message).toBe('User must be 18 or older to be added as a supervisor');
        expect(membershipRepo.addMember).not.toHaveBeenCalled();
    });

    it('accepts a user whose 18th birthday is today as supervisor', async () => {
        membershipRepo.isSupervisor.mockResolvedValue(true);
        userRepo.findByEmail.mockResolvedValue({ user_id: 'u2', date_of_birth: '2008-06-15' });

        await service.addUserByEmail('s1', 'c1', 'a@x.com', 'supervisor');

        expect(membershipRepo.addMember).toHaveBeenCalledWith('u2', 'c1', 'supervisor');
    });
});

describe('removeUser', () => {
    // 's1' and 's2' supervise 'c1'; 'u2' is a student in 'c1'.
    const roles: Record<string, string> = { s1: 'supervisor', s2: 'supervisor', u2: 'student' };

    beforeEach(() => {
        membershipRepo.isSupervisor.mockImplementation(async userId => roles[userId] === 'supervisor');
        membershipRepo.getMemberRole.mockImplementation(async userId => roles[userId] ?? null);
    });

    const expectNothingDeleted = () => {
        expect(messageRepo.deleteByConversationIds).not.toHaveBeenCalled();
        expect(conversationRepo.deleteByIds).not.toHaveBeenCalled();
        expect(membershipRepo.removeMember).not.toHaveBeenCalled();
    };

    it('throws ForbiddenError when the requester is not a supervisor', async () => {
        const err = await service.removeUser('u2', 'u2', 'c1').catch(e => e);

        expect(err).toBeInstanceOf(ForbiddenError);
        expect(err.message).toBe('Access denied: Only supervisors can remove users from a class');
        expect(conversationRepo.findByStudentAndClass).not.toHaveBeenCalled();
        expectNothingDeleted();
    });

    it('throws NotFoundError when the target is not a member of the class', async () => {
        await expect(service.removeUser('s1', 'stranger', 'c1')).rejects.toBeInstanceOf(NotFoundError);
        expectNothingDeleted();
    });

    it("deletes a student's messages and conversations in that class, then the membership", async () => {
        conversationRepo.findByStudentAndClass.mockResolvedValue([
            { conversation_id: 10 },
            { conversation_id: 11 },
        ]);

        const result = await service.removeUser('s1', 'u2', 'c1');

        expect(conversationRepo.findByStudentAndClass).toHaveBeenCalledWith('u2', 'c1');
        expect(messageRepo.deleteByConversationIds).toHaveBeenCalledWith([10, 11]);
        expect(conversationRepo.deleteByIds).toHaveBeenCalledWith([10, 11]);
        expect(membershipRepo.removeMember).toHaveBeenCalledWith('u2', 'c1', 'student');
        expect(result).toEqual({ message: 'Student successfully removed' });

        // Messages go before conversations, and both before the membership.
        const msgOrder = messageRepo.deleteByConversationIds.mock.invocationCallOrder[0];
        const convOrder = conversationRepo.deleteByIds.mock.invocationCallOrder[0];
        const memberOrder = membershipRepo.removeMember.mock.invocationCallOrder[0];
        expect(msgOrder).toBeLessThan(convOrder);
        expect(convOrder).toBeLessThan(memberOrder);
    });

    it('skips message and conversation deletion when the student has no conversations', async () => {
        conversationRepo.findByStudentAndClass.mockResolvedValue([]);

        await service.removeUser('s1', 'u2', 'c1');

        expect(messageRepo.deleteByConversationIds).not.toHaveBeenCalled();
        expect(conversationRepo.deleteByIds).not.toHaveBeenCalled();
        expect(membershipRepo.removeMember).toHaveBeenCalledWith('u2', 'c1', 'student');
    });

    it("uses the target's stored role, so a co-supervisor cannot be removed or have their chats wiped", async () => {
        conversationRepo.findByStudentAndClass.mockResolvedValue([{ conversation_id: 20 }]);

        const err = await service.removeUser('s1', 's2', 'c1').catch(e => e);

        expect(err).toBeInstanceOf(ForbiddenError);
        expect(err.message).toBe('Access denied: Only a supervisor can remove themselves from a class');
        expectNothingDeleted();
    });

    it('throws ForbiddenError when the last supervisor tries to leave', async () => {
        membershipRepo.getSupervisorCount.mockResolvedValue(1);

        const err = await service.removeUser('s1', 's1', 'c1').catch(e => e);

        expect(err).toBeInstanceOf(ForbiddenError);
        expect(err.message).toBe('Cannot leave class: A class must have at least one supervisor');
        expectNothingDeleted();
    });

    it("lets a supervisor leave when another remains, deleting their own conversations in that class", async () => {
        membershipRepo.getSupervisorCount.mockResolvedValue(2);
        conversationRepo.findByStudentAndClass.mockResolvedValue([{ conversation_id: 30 }]);

        const result = await service.removeUser('s1', 's1', 'c1');

        expect(conversationRepo.findByStudentAndClass).toHaveBeenCalledWith('s1', 'c1');
        expect(messageRepo.deleteByConversationIds).toHaveBeenCalledWith([30]);
        expect(conversationRepo.deleteByIds).toHaveBeenCalledWith([30]);
        expect(membershipRepo.removeMember).toHaveBeenCalledWith('s1', 'c1', 'supervisor');
        expect(result).toEqual({ message: 'Supervisor successfully removed' });
    });
});

describe('deleteClass', () => {
    it('throws ForbiddenError when the requester is not a supervisor', async () => {
        await expect(service.deleteClass('u1', 'c1')).rejects.toBeInstanceOf(ForbiddenError);
        expect(conversationRepo.findByClass).not.toHaveBeenCalled();
        expect(classRepo.deleteById).not.toHaveBeenCalled();
    });

    it('throws ForbiddenError when the class has other supervisors', async () => {
        membershipRepo.isSupervisor.mockResolvedValue(true);
        membershipRepo.getSupervisorCount.mockResolvedValue(2);

        await expect(service.deleteClass('s1', 'c1')).rejects.toBeInstanceOf(ForbiddenError);
        expect(conversationRepo.findByClass).not.toHaveBeenCalled();
        expect(classRepo.deleteById).not.toHaveBeenCalled();
    });

    it('deletes messages, conversations, memberships and then the class', async () => {
        membershipRepo.isSupervisor.mockResolvedValue(true);
        conversationRepo.findByClass.mockResolvedValue([{ conversation_id: 1 }, { conversation_id: 2 }]);

        const result = await service.deleteClass('s1', 'c1');

        expect(messageRepo.deleteByConversationIds).toHaveBeenCalledWith([1, 2]);
        expect(conversationRepo.deleteByIds).toHaveBeenCalledWith([1, 2]);
        expect(membershipRepo.removeAllByClass).toHaveBeenCalledWith('c1');
        expect(classRepo.deleteById).toHaveBeenCalledWith('c1');
        expect(result).toEqual({ message: 'Class successfully deleted' });
        expect(messageRepo.deleteByConversationIds.mock.invocationCallOrder[0])
            .toBeLessThan(conversationRepo.deleteByIds.mock.invocationCallOrder[0]);
        expect(membershipRepo.removeAllByClass.mock.invocationCallOrder[0])
            .toBeLessThan(classRepo.deleteById.mock.invocationCallOrder[0]);
    });

    it('wraps repository failures in a 500 AppError', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        membershipRepo.isSupervisor.mockResolvedValue(true);
        conversationRepo.findByClass.mockRejectedValue(new Error('db down'));

        const err = await service.deleteClass('s1', 'c1').catch(e => e);

        expect(err).toBeInstanceOf(AppError);
        expect(err.statusCode).toBe(500);
        expect(classRepo.deleteById).not.toHaveBeenCalled();
    });
});

describe('renameClass', () => {
    it('throws ForbiddenError when the requester is not a supervisor', async () => {
        await expect(service.renameClass('u1', 'c1', 'New')).rejects.toBeInstanceOf(ForbiddenError);
        expect(classRepo.rename).not.toHaveBeenCalled();
    });

    it('renames the class for a supervisor', async () => {
        membershipRepo.isSupervisor.mockResolvedValue(true);

        expect(await service.renameClass('s1', 'c1', 'New')).toEqual({ message: 'Class successfully renamed' });
        expect(classRepo.rename).toHaveBeenCalledWith('c1', 'New');
    });
});
