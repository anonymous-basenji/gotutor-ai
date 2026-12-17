import { supabase } from './SupabaseClient';

/** An error from api(). `status` is the HTTP status, or undefined if the server couldn't be reached. */
export type ApiError = Error & { status?: number };

/**
 * Calls the backend as the signed-in user and returns the parsed JSON.
 * On failure it throws an ApiError whose message can be shown to the user.
 */
export async function api<T>(path: string, init?: RequestInit): Promise<T> {
    const { data: { session } } = await supabase.auth.getSession();
    let response: Response;
    try {
        response = await fetch(`${import.meta.env.VITE_BACKEND_URL}${path}`, {
            ...init,
            headers: {
                'Authorization': `Bearer ${session?.access_token}`,
                'Content-Type': 'application/json',
            },
        });
    } catch {
        throw new Error("Couldn't reach the server. Try again.");
    }
    if (!response.ok) {
        const data = await response.json().catch(() => null);
        const error: ApiError = new Error(data?.error ?? 'Something went wrong. Try again.');
        error.status = response.status;
        throw error;
    }
    return response.json();
}
