import { describe, it, expect } from 'vitest';
import { syncUserSchema } from '../schemas/auth.schemas';
import {
    createClassSchema,
    addUserByEmailSchema,
    removeUserSchema,
    deleteClassSchema,
    renameClassSchema,
} from '../schemas/class.schemas';
import { createConversationSchema, updateConversationSchema, sendMessageSchema } from '../schemas/conversation.schemas';

const firstMessage = (result: { success: boolean; error?: { issues: { message: string }[] } }) =>
    result.error?.issues[0]?.message;

describe('syncUserSchema', () => {
    const valid = { name: 'Ann', date_of_birth: '2000-01-01', accepted_terms: true };

    it('accepts a valid payload', () => {
        expect(syncUserSchema.parse(valid)).toEqual(valid);
    });

    it.each([
        ['empty name', { ...valid, name: '' }, 'Name is required'],
        ['empty date of birth', { ...valid, date_of_birth: '' }, 'Date of birth is required'],
        ['terms not accepted', { ...valid, accepted_terms: false }, 'You must accept the Terms of Service'],
        ['terms missing', { name: 'Ann', date_of_birth: '2000-01-01' }, 'You must accept the Terms of Service'],
        ['terms as the string "true"', { ...valid, accepted_terms: 'true' }, 'You must accept the Terms of Service'],
    ])('rejects %s', (_label, input, message) => {
        const result = syncUserSchema.safeParse(input);
        expect(result.success).toBe(false);
        expect(firstMessage(result)).toBe(message);
    });
});

describe('createClassSchema', () => {
    it('trims the name', () => {
        expect(createClassSchema.parse({ name: '  Math  ' })).toEqual({ name: 'Math' });
    });

    it.each([[''], ['   ']])('rejects the blank name %j', name => {
        const result = createClassSchema.safeParse({ name });
        expect(result.success).toBe(false);
        expect(firstMessage(result)).toBe('Class name is required');
    });

    it('rejects a missing name', () => {
        expect(createClassSchema.safeParse({}).success).toBe(false);
    });
});

describe('addUserByEmailSchema', () => {
    it('coerces a numeric class_id to a string and defaults role to student', () => {
        expect(addUserByEmailSchema.parse({ class_id: 5, email: 'a@x.com' })).toEqual({
            class_id: '5',
            email: 'a@x.com',
            role: 'student',
        });
    });

    it('accepts the supervisor role', () => {
        expect(addUserByEmailSchema.parse({ class_id: 'c1', email: 'a@x.com', role: 'supervisor' }).role).toBe('supervisor');
    });

    it.each([
        ['an empty email', { class_id: 'c1', email: '' }],
        ['a missing email', { class_id: 'c1' }],
        ['an unknown role', { class_id: 'c1', email: 'a@x.com', role: 'admin' }],
        ['a missing class_id', { email: 'a@x.com' }],
    ])('rejects %s', (_label, input) => {
        expect(addUserByEmailSchema.safeParse(input).success).toBe(false);
    });

});

describe('removeUserSchema', () => {
    it('accepts a valid payload', () => {
        expect(removeUserSchema.parse({ class_id: 3, user_id: 'u1' })).toEqual({ class_id: '3', user_id: 'u1' });
    });

    // The service looks up the target's real role, so a client-supplied role must not reach it.
    it('drops a client-supplied role', () => {
        expect(removeUserSchema.parse({ class_id: 'c1', user_id: 'u1', role: 'student' })).toEqual({ class_id: 'c1', user_id: 'u1' });
    });

    it('rejects an empty user_id', () => {
        const result = removeUserSchema.safeParse({ class_id: 'c1', user_id: '' });
        expect(result.success).toBe(false);
        expect(firstMessage(result)).toBe('user_id is required');
    });
});

describe('deleteClassSchema', () => {
    it('accepts and coerces class_id', () => {
        expect(deleteClassSchema.parse({ class_id: 7 })).toEqual({ class_id: '7' });
    });

    it('rejects a missing class_id', () => {
        expect(deleteClassSchema.safeParse({}).success).toBe(false);
    });
});

describe('renameClassSchema', () => {
    it('accepts a valid payload', () => {
        expect(renameClassSchema.parse({ class_id: 'c1', new_name: 'Bio' })).toEqual({ class_id: 'c1', new_name: 'Bio' });
    });

    it('rejects an empty new_name', () => {
        const result = renameClassSchema.safeParse({ class_id: 'c1', new_name: '' });
        expect(result.success).toBe(false);
        expect(firstMessage(result)).toBe('new_name is required');
    });
});

describe('createConversationSchema', () => {
    it('accepts class_id alone and coerces it to a string', () => {
        expect(createConversationSchema.parse({ class_id: 4 })).toEqual({ class_id: '4' });
    });

    it('accepts optional student_id and title', () => {
        const input = { class_id: 'c1', student_id: 'u1', title: 'Hi' };
        expect(createConversationSchema.parse(input)).toEqual(input);
    });

});

describe('class_id validation (shared by every schema that takes a class_id)', () => {
    const schemas = [
        ['addUserByEmailSchema', addUserByEmailSchema, { email: 'a@x.com' }],
        ['removeUserSchema', removeUserSchema, { user_id: 'u1' }],
        ['deleteClassSchema', deleteClassSchema, {}],
        ['renameClassSchema', renameClassSchema, { new_name: 'Bio' }],
        ['createConversationSchema', createConversationSchema, {}],
    ] as const;

    describe.each(schemas)('%s', (_name, schema, rest) => {
        it.each([
            ['an empty string', ''],
            ['a blank string', '   '],
            ['null', null],
            ['a missing value', undefined],
            ['an object', { id: 1 }],
        ])('rejects %s with "class_id is required"', (_label, classId) => {
            const result = schema.safeParse({ ...rest, class_id: classId });
            expect(result.success).toBe(false);
            expect(firstMessage(result)).toBe('class_id is required');
        });

        it('accepts a number and normalizes it to a string', () => {
            expect(schema.parse({ ...rest, class_id: 12 })).toMatchObject({ class_id: '12' });
        });
    });
});

describe('updateConversationSchema', () => {
    it('accepts a title', () => {
        expect(updateConversationSchema.parse({ title: 'Algebra' })).toEqual({ title: 'Algebra' });
    });

    it('rejects an empty title', () => {
        const result = updateConversationSchema.safeParse({ title: '' });
        expect(result.success).toBe(false);
        expect(firstMessage(result)).toBe('title cannot be empty');
    });
});

describe('sendMessageSchema', () => {
    it.each([
        ['content only', { content: 'Hello' }],
        ['an attachment only', { attachment_url: 'https://x.supabase.co/f.pdf' }],
        ['blank content with an attachment', { content: '   ', attachment_url: 'https://x.supabase.co/f.pdf' }],
    ])('accepts %s', (_label, input) => {
        expect(sendMessageSchema.safeParse(input).success).toBe(true);
    });

    it.each([
        ['an empty body', {}],
        ['whitespace-only content', { content: '  \n ' }],
        ['an empty attachment URL', { content: '', attachment_url: '' }],
    ])('rejects %s', (_label, input) => {
        const result = sendMessageSchema.safeParse(input);
        expect(result.success).toBe(false);
        expect(firstMessage(result)).toBe('Either message content or an attachment is required');
    });

    it('rejects a non-string content', () => {
        expect(sendMessageSchema.safeParse({ content: 42 }).success).toBe(false);
    });
});
