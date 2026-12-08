import { describe, it, expect, vi, beforeEach, afterEach, type Mocked } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import { AuthService } from '../services/auth.service';
import { BadRequestError, ForbiddenError, NotFoundError } from '../errors/AppError';
import type { UserRepository } from '../repositories/user.repository';

const NOW = new Date(2026, 5, 15, 12, 0, 0); // June 15, 2026, local time

// Typed against the real repository, so renaming or retyping a method breaks these tests at compile time.
let userRepo: Mocked<Pick<UserRepository, 'upsert' | 'findById' | 'deleteById' | 'updateName'>>;
let supabaseAdmin: { deleteUser: ReturnType<typeof vi.fn>; getUserById: ReturnType<typeof vi.fn> };
let service: AuthService;

beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);

    userRepo = {
        upsert: vi.fn(async (user_id, email, name, date_of_birth) => [{ user_id, email, name, date_of_birth }]),
        findById: vi.fn(),
        deleteById: vi.fn(),
        updateName: vi.fn(),
    };
    supabaseAdmin = { deleteUser: vi.fn(), getUserById: vi.fn() };

    service = new AuthService(
        userRepo as unknown as UserRepository,
        { auth: { admin: supabaseAdmin } } as unknown as SupabaseClient,
    );
});

afterEach(() => {
    vi.useRealTimers();
});

describe('syncUser', () => {
    it.each([
        ['an unparsable date', 'not-a-date'],
        ['a future date', '2030-01-01'],
    ])('rejects %s with BadRequestError', async (_label, dob) => {
        const err = await service.syncUser('u1', 'a@x.com', 'Ann', dob).catch(e => e);

        expect(err).toBeInstanceOf(BadRequestError);
        expect(err.statusCode).toBe(400);
        expect(userRepo.upsert).not.toHaveBeenCalled();
        expect(userRepo.deleteById).not.toHaveBeenCalled();
    });

    it('deletes an under-13 user from the database and Supabase auth, then throws ForbiddenError', async () => {
        const err = await service.syncUser('u1', 'a@x.com', 'Kid', '2016-01-01').catch(e => e);

        expect(err).toBeInstanceOf(ForbiddenError);
        expect(err.message).toBe('User must be 13 or older');
        expect(userRepo.deleteById).toHaveBeenCalledWith('u1');
        expect(supabaseAdmin.deleteUser).toHaveBeenCalledWith('u1');
        expect(userRepo.upsert).not.toHaveBeenCalled();
    });

    it('treats a user whose 13th birthday is tomorrow as under 13', async () => {
        await expect(service.syncUser('u1', 'a@x.com', 'Kid', '2013-06-16')).rejects.toBeInstanceOf(ForbiddenError);
        expect(supabaseAdmin.deleteUser).toHaveBeenCalledWith('u1');
    });

    it('accepts a user whose 13th birthday is today', async () => {
        const result = await service.syncUser('u1', 'a@x.com', 'Teen', '2013-06-15');

        expect(userRepo.upsert).toHaveBeenCalledWith('u1', 'a@x.com', 'Teen', '2013-06-15');
        expect(result).toEqual([{ user_id: 'u1', email: 'a@x.com', name: 'Teen', date_of_birth: '2013-06-15' }]);
        expect(userRepo.deleteById).not.toHaveBeenCalled();
        expect(supabaseAdmin.deleteUser).not.toHaveBeenCalled();
    });
});

describe('getProfile', () => {
    it('throws NotFoundError when the user has no profile', async () => {
        userRepo.findById.mockResolvedValue(null);
        await expect(service.getProfile('u1')).rejects.toBeInstanceOf(NotFoundError);
    });

    it.each([
        ['2008-06-15', true],  // 18 today
        ['2008-06-16', false], // 18 tomorrow
        ['1990-01-01', true],
        ['2011-01-01', false],
    ])('sets isAdult for date of birth %s to %s', async (dob, isAdult) => {
        userRepo.findById.mockResolvedValue({ name: 'Ann', email: 'a@x.com', date_of_birth: dob });

        expect(await service.getProfile('u1')).toEqual({ name: 'Ann', email: 'a@x.com', date_of_birth: dob, isAdult });
    });
});

describe('checkName', () => {
    it('throws NotFoundError when the auth record is missing', async () => {
        supabaseAdmin.getUserById.mockResolvedValue({ data: { user: null }, error: { message: 'nope' } });
        await expect(service.checkName('u1')).rejects.toBeInstanceOf(NotFoundError);
    });

    it('throws NotFoundError when the database profile is missing', async () => {
        supabaseAdmin.getUserById.mockResolvedValue({ data: { user: { email: 'a@x.com', user_metadata: {} } }, error: null });
        userRepo.findById.mockResolvedValue(null);
        await expect(service.checkName('u1')).rejects.toBeInstanceOf(NotFoundError);
    });

    it('updates the stored name when the auth full_name differs', async () => {
        supabaseAdmin.getUserById.mockResolvedValue({
            data: { user: { email: 'a@x.com', user_metadata: { full_name: 'Ann Lee', name: 'Ann' } } },
            error: null,
        });
        userRepo.findById.mockResolvedValue({ name: 'Old', email: 'a@x.com', date_of_birth: '1990-01-01' });

        expect(await service.checkName('u1')).toEqual({ updated: true, name: 'Ann Lee' });
        expect(userRepo.updateName).toHaveBeenCalledWith('u1', 'Ann Lee');
    });

    it('falls back to the email when no name metadata exists', async () => {
        supabaseAdmin.getUserById.mockResolvedValue({ data: { user: { email: 'a@x.com', user_metadata: {} } }, error: null });
        userRepo.findById.mockResolvedValue({ name: 'Old', email: 'a@x.com', date_of_birth: '1990-01-01' });

        expect(await service.checkName('u1')).toEqual({ updated: true, name: 'a@x.com' });
    });

    it('does not update when the name already matches', async () => {
        supabaseAdmin.getUserById.mockResolvedValue({
            data: { user: { email: 'a@x.com', user_metadata: { name: 'Ann' } } },
            error: null,
        });
        userRepo.findById.mockResolvedValue({ name: 'Ann', email: 'a@x.com', date_of_birth: '1990-01-01' });

        expect(await service.checkName('u1')).toEqual({ updated: false, name: 'Ann' });
        expect(userRepo.updateName).not.toHaveBeenCalled();
    });
});
