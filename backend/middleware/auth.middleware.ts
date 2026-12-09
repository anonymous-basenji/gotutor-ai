import { Request, Response, NextFunction } from 'express';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { supabase } from '../db';
import { AppError, UnauthorizedError } from '../errors/AppError';

declare global {
    namespace Express {
        interface Request {
            userId: string;
            userEmail: string;
        }
    }
}

export const requireAuth = async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    const authHeader = req.headers.authorization;

    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice('Bearer '.length).trim() : '';
    if (!token) {
        throw new UnauthorizedError('No token provided');
    }

    // Supabase returns network and 5xx failures as an AuthRetryableFetchError rather than throwing.
    // Those mean the auth service is down, not that the token is bad, so they must not become a 401.
    let result;
    try {
        result = await supabase.auth.getUser(token);
    } catch (e) {
        console.error('Supabase auth request failed:', e);
        throw new AppError('Authentication service unavailable', 503);
    }

    const { data: { user }, error: authError } = result;
    if (isAuthRetryableFetchError(authError)) {
        console.error('Supabase auth request failed:', authError);
        throw new AppError('Authentication service unavailable', 503);
    }
    if (authError || !user) {
        throw new UnauthorizedError('Invalid or expired token');
    }

    req.userId = user.id;
    req.userEmail = user.email ?? '';
    next();
};
