import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AuthRetryableFetchError } from '@supabase/supabase-js';
import { requireAuth } from '../middleware/auth.middleware';
import { errorHandler } from '../middleware/errorHandler.middleware';
import { AppError, ForbiddenError, UnauthorizedError } from '../errors/AppError';
import { supabase } from '../db';

// db.ts creates a real Supabase client from env vars at import time, so replace it entirely.
vi.mock('../db', () => ({
    supabase: { auth: { getUser: vi.fn() } },
}));

const getUser = vi.mocked(supabase.auth.getUser);

afterEach(() => {
    vi.restoreAllMocks();
});

describe('requireAuth', () => {
    const run = async (authorization?: string) => {
        const req = { headers: { authorization } } as Request;
        const next = vi.fn();
        const error = await requireAuth(req, {} as Response, next).then(() => undefined, e => e);
        return { req, next, error };
    };

    beforeEach(() => {
        getUser.mockReset();
    });

    it.each([
        ['a missing header', undefined],
        ['a non-Bearer scheme', 'Basic abc123'],
        ['"Bearer" with no space before the token', 'Bearerabc123'],
        ['a bare "Bearer"', 'Bearer'],
        ['"Bearer" followed only by spaces', 'Bearer    '],
    ])('rejects %s with 401 without calling Supabase', async (_label, header) => {
        const { next, error } = await run(header);

        expect(error).toBeInstanceOf(UnauthorizedError);
        expect(error.statusCode).toBe(401);
        expect(error.message).toBe('No token provided');
        expect(getUser).not.toHaveBeenCalled();
        expect(next).not.toHaveBeenCalled();
    });

    it('sets userId and userEmail and calls next for a valid token', async () => {
        getUser.mockResolvedValue({ data: { user: { id: 'u1', email: 'a@x.com' } }, error: null } as any);

        const { req, next, error } = await run('Bearer good-token');

        expect(error).toBeUndefined();
        expect(getUser).toHaveBeenCalledWith('good-token');
        expect(req.userId).toBe('u1');
        expect(req.userEmail).toBe('a@x.com');
        expect(next).toHaveBeenCalledOnce();
    });

    it('defaults userEmail to an empty string when the user has no email', async () => {
        getUser.mockResolvedValue({ data: { user: { id: 'u1' } }, error: null } as any);

        const { req } = await run('Bearer good-token');

        expect(req.userEmail).toBe('');
    });

    it('rejects a token Supabase reports as invalid', async () => {
        getUser.mockResolvedValue({ data: { user: null }, error: { message: 'expired' } } as any);

        const { next, error } = await run('Bearer bad-token');

        expect(error).toBeInstanceOf(UnauthorizedError);
        expect(error.message).toBe('Invalid or expired token');
        expect(next).not.toHaveBeenCalled();
    });

    it('rejects a token when Supabase reports an error even if it also returns a user', async () => {
        getUser.mockResolvedValue({ data: { user: { id: 'u1', email: 'a@x.com' } }, error: { message: 'expired' } } as any);

        const { req, next, error } = await run('Bearer bad-token');

        expect(error).toBeInstanceOf(UnauthorizedError);
        expect(error.message).toBe('Invalid or expired token');
        expect(req.userId).toBeUndefined();
        expect(next).not.toHaveBeenCalled();
    });

    // An auth outage must not look like a bad token, or clients would treat users as signed out.
    it.each([
        ['returns a retryable fetch error', () => getUser.mockResolvedValue(
            { data: { user: null }, error: new AuthRetryableFetchError('fetch failed', 0) } as any,
        )],
        ['throws unexpectedly', () => getUser.mockRejectedValue(new Error('network down'))],
    ])('responds 503 when Supabase %s', async (_label, setup) => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        setup();

        const { next, error } = await run('Bearer some-token');

        expect(error).toBeInstanceOf(AppError);
        expect(error).not.toBeInstanceOf(UnauthorizedError);
        expect(error.statusCode).toBe(503);
        expect(error.message).toBe('Authentication service unavailable');
        expect(next).not.toHaveBeenCalled();
    });
});

describe('errorHandler', () => {
    const run = (err: Error) => {
        const res = { status: vi.fn(), json: vi.fn() };
        res.status.mockReturnValue(res);
        errorHandler(err, {} as Request, res as unknown as Response, vi.fn() as NextFunction);
        return res;
    };

    it('uses the status code and message of an AppError', () => {
        const res = run(new ForbiddenError('Nope'));

        expect(res.status).toHaveBeenCalledWith(403);
        expect(res.json).toHaveBeenCalledWith({ error: 'Nope' });
    });

    it('handles a plain AppError with a custom status', () => {
        const res = run(new AppError('Upstream failed', 502));

        expect(res.status).toHaveBeenCalledWith(502);
        expect(res.json).toHaveBeenCalledWith({ error: 'Upstream failed' });
    });

    it('returns 400 with the joined issue messages for a ZodError', () => {
        const schema = z.object({ a: z.string().min(1, 'a is required'), b: z.string().min(1, 'b is required') });
        const zodError = schema.safeParse({ a: '', b: '' }).error!;

        const res = run(zodError);

        expect(res.status).toHaveBeenCalledWith(400);
        expect(res.json).toHaveBeenCalledWith({ error: 'a is required, b is required' });
    });

    it('returns a generic 500 for unknown errors without leaking the message', () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});

        const res = run(new Error('secret internal detail'));

        expect(res.status).toHaveBeenCalledWith(500);
        expect(res.json).toHaveBeenCalledWith({ error: 'Unexpected server error' });
    });
});
