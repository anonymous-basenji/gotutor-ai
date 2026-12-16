import { supabase } from './SupabaseClient';

/**
 * Calls the backend as the signed-in user and returns the parsed JSON.
 * On failure it throws an Error whose message can be shown to the user.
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
        throw new Error(data?.error ?? 'Something went wrong. Try again.');
    }
    return response.json();
}
