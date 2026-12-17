import { useContext, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { api, type ApiError } from '../../lib/api';
import { supabase } from '../../lib/SupabaseClient';
import { UserContext } from '../../lib/UserProvider';
import './SignIn.css';

/**
 * Where Google sends users back after signing in. Existing users go on to their class;
 * new users finish setting up their account here first.
 */
export default function SignIn() {
    const userCtx = useContext(UserContext);
    const navigate = useNavigate();
    const [step, setStep] = useState<'checking' | 'setup' | 'too-young'>('checking');
    const [dob, setDob] = useState('');
    const [acceptedTerms, setAcceptedTerms] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [attempt, setAttempt] = useState(0);

    const user = userCtx?.user;
    const loading = userCtx?.loading ?? true;

    useEffect(() => {
        if (loading || step !== 'checking') return;
        if (!user) {
            navigate('/', { replace: true });
            return;
        }
        api('/auth/me')
            .then(() => navigate('/user-dashboard', { replace: true }))
            .catch((e: ApiError) => {
                if (e.status === 404) setStep('setup');
                else setError(e.message);
            });
    }, [loading, user, step, attempt, navigate]);

    const retry = () => {
        setError('');
        setAttempt((n) => n + 1);
    };

    const createAccount = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!user) return;
        setSubmitting(true);
        setError('');
        try {
            await api('/auth/sync-user', {
                method: 'POST',
                body: JSON.stringify({
                    name: user.user_metadata?.full_name || user.email,
                    date_of_birth: dob,
                    accepted_terms: acceptedTerms,
                }),
            });
            navigate('/user-dashboard', { replace: true });
        } catch (e) {
            const err = e as ApiError;
            if (err.status === 403) {
                // The backend has already deleted the account.
                setStep('too-young');
                await supabase.auth.signOut();
            } else {
                setError(err.message);
                setSubmitting(false);
            }
        }
    };

    const switchAccount = async () => {
        await supabase.auth.signOut();
        navigate('/');
    };

    return (
        <div className="sign-in">
            <header className="sign-in-top">
                <Link to="/" className="sign-in-logo">GoTutor.ai</Link>
            </header>

            <main className="sign-in-main">
                {step === 'checking' && (
                    error ? (
                        <div className="sign-in-status" role="alert">
                            <p>{error}</p>
                            <button onClick={retry}>Try again</button>
                        </div>
                    ) : (
                        <p className="sign-in-status">Signing you in…</p>
                    )
                )}

                {step === 'setup' && (
                    <form className="sign-in-card" onSubmit={createAccount}>
                        <span className="sign-in-label">Step 2 of 2</span>
                        <h1>Finish setting up</h1>
                        <p className="sign-in-intro">We need your date of birth before you can join a class.</p>

                        {error && <p className="sign-in-error" role="alert">{error}</p>}

                        <label className="sign-in-field-label" htmlFor="dob">Date of birth</label>
                        <input
                            id="dob"
                            className="sign-in-date"
                            type="date"
                            value={dob}
                            onChange={(e) => setDob(e.target.value)}
                            required
                        />
                        <p className="sign-in-hint">You must be 13 or older. Supervisors must be 18 or older.</p>

                        <label className="sign-in-check">
                            <input
                                type="checkbox"
                                checked={acceptedTerms}
                                onChange={(e) => setAcceptedTerms(e.target.checked)}
                            />
                            <span>I agree to the <a href="/terms-of-service" target="_blank" rel="noopener noreferrer">Terms of Service</a></span>
                        </label>

                        <button className="sign-in-primary" type="submit" disabled={!dob || !acceptedTerms || submitting}>
                            {submitting ? 'Creating account…' : 'Create account'}
                        </button>

                        <div className="sign-in-account">
                            <span>{user?.email}</span>
                            <button type="button" onClick={switchAccount}>Use a different account</button>
                        </div>
                    </form>
                )}

                {step === 'too-young' && (
                    <div className="sign-in-card">
                        <div className="sign-in-error" role="alert">
                            <span className="sign-in-label">Can't create account</span>
                            <p>GoTutor.ai is for students 13 and older, so we can't make an account for you yet. We haven't kept any of your details.</p>
                        </div>
                        <Link to="/" className="sign-in-back">Back to home</Link>
                    </div>
                )}
            </main>
        </div>
    );
}
