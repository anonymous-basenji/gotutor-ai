import { useContext, useEffect, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router';
import { supabase } from '../../lib/SupabaseClient';
import { UserContext } from '../../lib/UserProvider';
import './Home.css';

type Audience = 'supervisor' | 'student';

// Remembered in localStorage so a returning student lands on the student view.
// The server always renders the supervisor view; the browser switches after hydration.
const AUDIENCE_KEY = 'home-audience';
const audienceListeners = new Set<() => void>();

function subscribeAudience(listener: () => void) {
    audienceListeners.add(listener);
    return () => { audienceListeners.delete(listener); };
}

// Used when the browser blocks localStorage, so the switch still works for this visit.
let audienceInMemory: Audience = 'supervisor';

function readAudience(): Audience {
    try {
        return localStorage.getItem(AUDIENCE_KEY) === 'student' ? 'student' : 'supervisor';
    } catch {
        return audienceInMemory;
    }
}

function saveAudience(next: Audience) {
    audienceInMemory = next;
    try {
        localStorage.setItem(AUDIENCE_KEY, next);
    } catch {
        // Storage blocked: the choice lasts until the page is reloaded.
    }
    audienceListeners.forEach((listener) => listener());
}

async function signInWithGoogle() {
    const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: { redirectTo: `${import.meta.env.VITE_FRONTEND_URL}/sign-in` },
    });
    if (error) console.error('Error signing in with Google', error);
}

function GoogleButton({ label }: { label: string }) {
    return (
        <button className="home-primary" onClick={signInWithGoogle}>
            <svg className="home-google" viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9 3.6l6.7-6.7C35.6 2.4 30.2 0 24 0 14.6 0 6.6 5.4 2.6 13.3l7.8 6C12.3 13.6 17.7 9.5 24 9.5z" />
                <path fill="#4285F4" d="M46.1 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.4c-.5 2.9-2.2 5.3-4.6 6.9l7.4 5.7c4.3-4 6.9-9.9 6.9-17.1z" />
                <path fill="#FBBC05" d="M10.4 28.7A14.5 14.5 0 0 1 9.5 24c0-1.6.3-3.2.8-4.7l-7.8-6A24 24 0 0 0 0 24c0 3.9.9 7.5 2.6 10.7l7.8-6z" />
                <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.4-5.7c-2.1 1.4-4.8 2.3-8.5 2.3-6.3 0-11.7-4.1-13.6-9.8l-7.8 6C6.6 42.6 14.6 48 24 48z" />
            </svg>
            {label}
        </button>
    );
}

export default function Home() {
    const userCtx = useContext(UserContext);
    const navigate = useNavigate();
    const user = userCtx?.user;
    const audience = useSyncExternalStore(subscribeAudience, readAudience, () => 'supervisor' as const);

    // Signed-in visitors skip the landing page; /sign-in sends them on to their class or to setup.
    useEffect(() => {
        if (user) navigate('/sign-in', { replace: true });
    }, [user, navigate]);

    const isStudent = audience === 'student';

    return (
        <div className="home">
            <header className="home-top">
                <span className="home-logo">GoTutor.ai</span>
                <div className="home-top-actions">
                    <div className="home-switch" role="group" aria-label="Show the page for">
                        <button aria-pressed={!isStudent} onClick={() => saveAudience('supervisor')}>Parents &amp; teachers</button>
                        <button aria-pressed={isStudent} onClick={() => saveAudience('student')}>Students</button>
                    </div>
                    <button className="home-ghost" onClick={signInWithGoogle}>Sign in</button>
                </div>
            </header>

            <main>
                <section className="home-hero">
                    {isStudent ? (
                        <div>
                            <span className="home-label">For students</span>
                            <h1>Stuck on homework?<span>Get unstuck, one step at a time.</span></h1>
                            <p className="home-lead">Paste the problem or attach the assignment. Your tutor helps you work it out yourself, so you're ready for your next test.</p>
                            <GoogleButton label="Continue with Google" />
                            <p className="home-fine">13 or older. A parent or teacher adds you to their class and can read your chats.</p>
                        </div>
                    ) : (
                        <div>
                            <span className="home-label">For parents and teachers</span>
                            <h1>Your students are already using AI to do their homework.<span>Give them a tutor that won't.</span></h1>
                            <p className="home-lead">GoTutor.ai guides students through their homework with questions, not answers. You set up the class, and you can read every conversation your students have with the tutor.</p>
                            <div className="home-actions">
                                <GoogleButton label="Continue with Google" />
                                <button className="home-secondary" onClick={() => saveAudience('student')}>I'm a student</button>
                            </div>
                            <p className="home-fine">Supervisors must be 18 or older.</p>
                        </div>
                    )}

                    {/* Sample conversation, decorative */}
                    <div className="home-sheet" aria-hidden="true">
                        {isStudent ? (
                            <div className="home-sheet-header">
                                <div><span className="home-label">Algebra II</span><b>Factoring x² + 5x + 6</b></div>
                                <div><span className="home-label">Can be read by</span><b>Ms. Lee</b></div>
                            </div>
                        ) : (
                            <div className="home-sheet-header">
                                <div><span className="home-label">Student · Algebra II</span><b>Sam Rivera</b></div>
                                <div><span className="home-label">Can be read by</span><b>You</b></div>
                            </div>
                        )}
                        <div className="home-sheet-body">
                            <p className="home-you">How do I factor x² + 5x + 6?</p>
                            <p className="home-tutor"><b>Tutor</b>You want two numbers that multiply to one thing and add to another. Looking at the expression, what should they multiply to?</p>
                            <p className="home-you">6, and add to 5</p>
                            <p className="home-tutor"><b>Tutor</b>Right. Which pair of numbers multiplies to 6 and adds to 5?</p>
                        </div>
                    </div>
                </section>

                {!isStudent && (
                    <section className="home-steps" aria-label="How it works">
                        <div>
                            <span className="home-label">01</span>
                            <h2>Create a class</h2>
                            <p>One for each subject, or one for your whole household. Add other parents or teachers as co-supervisors.</p>
                        </div>
                        <div>
                            <span className="home-label">02</span>
                            <h2>Add your students</h2>
                            <p>Have them sign up with Google, then add them by email. Each gets their own tutor in the class.</p>
                        </div>
                        <div>
                            <span className="home-label">03</span>
                            <h2>See how they got there</h2>
                            <p>Read any of their conversations. The tutor won't confirm an answer without the reasoning behind it, so the work shows.</p>
                        </div>
                    </section>
                )}
            </main>
        </div>
    );
}
