import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../../lib/SupabaseClient';
import type { ClassData } from '../../routes/class.$classId';
import './Sidebar.css';

interface ClassItem {
    class_id: string;
    name: string;
}

interface Conversation {
    conversation_id: string;
    class_id: string;
    student_id: string;
    title: string | null;
    started_at: string;
}

interface ConversationList {
    classId: string;
    /** Set when a supervisor is viewing one of their students. */
    studentName: string | null;
    items: Conversation[];
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
    const { data: { session } } = await supabase.auth.getSession();
    const response = await fetch(`${import.meta.env.VITE_BACKEND_URL}${path}`, {
        ...init,
        headers: {
            'Authorization': `Bearer ${session?.access_token}`,
            'Content-Type': 'application/json',
        },
    });
    if (!response.ok) {
        throw new Error(`${path} failed with status ${response.status}`);
    }
    return response.json();
}

async function loadConversations(classId: string, studentId: string, userId: string): Promise<ConversationList> {
    const isOwn = studentId === userId;
    const [items, cls] = await Promise.all([
        api<Conversation[]>(`/conversations?class_id=${classId}&student_id=${studentId}`),
        isOwn ? null : api<ClassData>(`/classes/get-class/${classId}`),
    ]);
    return {
        classId,
        studentName: isOwn ? null : cls?.students.find(s => s.user_id === studentId)?.name ?? 'Student',
        items: items.sort((a, b) => b.started_at.localeCompare(a.started_at)),
    };
}

function Sidebar({ user, version }: { user: User; version: number }) {
    const { classId, conversationId } = useParams();
    const [searchParams] = useSearchParams();
    const studentId = searchParams.get('student') ?? user.id;
    const location = useLocation();
    const navigate = useNavigate();
    const ref = useRef<HTMLElement>(null);

    const [classes, setClasses] = useState<ClassItem[] | null>(null);
    const [list, setList] = useState<ConversationList | null>(null);
    const [error, setError] = useState('');
    const [isCreating, setIsCreating] = useState(false);
    const [isDark, setIsDark] = useState(() => document.documentElement.dataset.theme === 'dark');

    useEffect(() => {
        let ignore = false;
        api<ClassItem[]>('/classes/get-classes')
            .then(data => { if (!ignore) setClasses(data); })
            .catch(e => {
                console.error(e);
                if (!ignore) setError("Couldn't load your classes. Refresh to try again.");
            });
        return () => { ignore = true; };
    }, [version]);

    useEffect(() => {
        if (!classId && !conversationId) return;

        let ignore = false;
        const load = async () => {
            if (classId) return loadConversations(classId, studentId, user.id);
            const open = await api<Conversation>(`/conversations/${conversationId}`);
            return loadConversations(open.class_id, open.student_id, user.id);
        };
        load()
            .then(data => {
                if (ignore) return;
                setList(data);
                setError('');
            })
            .catch(e => {
                console.error(e);
                if (!ignore) setError("Couldn't load conversations. Refresh to try again.");
            });
        return () => { ignore = true; };
    }, [classId, conversationId, studentId, user.id, version]);

    // On phones the sidebar is a popover; close it once the user has gone somewhere.
    useEffect(() => {
        if (ref.current?.matches(':popover-open')) {
            ref.current.hidePopover();
        }
    }, [location]);

    const handleNewConversation = async (forClassId: string) => {
        setIsCreating(true);
        try {
            const created = await api<Conversation>('/conversations', {
                method: 'POST',
                body: JSON.stringify({ class_id: forClassId }),
            });
            navigate(`/conversation/${created.conversation_id}`);
        } catch (e) {
            console.error(e);
            setError("Couldn't start a conversation. Try again.");
        } finally {
            setIsCreating(false);
        }
    };

    const handleToggleTheme = () => {
        const theme = isDark ? 'light' : 'dark';
        document.documentElement.dataset.theme = theme;
        localStorage.setItem('theme', theme);
        setIsDark(!isDark);
    };

    const handleSignOut = async () => {
        await supabase.auth.signOut();
        navigate('/sign-in');
    };

    // Hide the list on the dashboard, and while another class's list is loading.
    const visibleList = list && (conversationId || list.classId === classId) ? list : null;
    const currentClassId = classId ?? visibleList?.classId;

    return (
        <aside id='sidebar' className='sidebar' popover='auto' ref={ref}>
            <Link to='/user-dashboard' className='sidebar-logo'>GoTutor.ai</Link>

            <nav className='sidebar-section' aria-labelledby='sidebar-classes'>
                <h2 id='sidebar-classes'>Classes</h2>
                {classes?.map(cls => (
                    <Link
                        key={cls.class_id}
                        to={`/class/${cls.class_id}`}
                        className='sidebar-item'
                        aria-current={cls.class_id === currentClassId ? 'true' : undefined}
                    >
                        {cls.name}
                    </Link>
                ))}
                {classes?.length === 0 && <p>No classes yet.</p>}
            </nav>

            {visibleList && (
                <>
                    <nav className='sidebar-section sidebar-conversations' aria-labelledby='sidebar-conversations'>
                        <h2 id='sidebar-conversations'>
                            {visibleList.studentName ? `${visibleList.studentName}'s conversations` : 'Conversations'}
                        </h2>
                        {visibleList.items.map(c => (
                            <NavLink key={c.conversation_id} to={`/conversation/${c.conversation_id}`} className='sidebar-item'>
                                {c.title || 'New Conversation'}
                            </NavLink>
                        ))}
                        {visibleList.items.length === 0 && <p>No conversations yet.</p>}
                    </nav>
                    {visibleList.studentName ? (
                        <Link to={`/class/${visibleList.classId}`} className='sidebar-action'>Back to your conversations</Link>
                    ) : (
                        <button
                            type='button'
                            className='sidebar-action'
                            onClick={() => handleNewConversation(visibleList.classId)}
                            disabled={isCreating}
                        >
                            {isCreating ? 'Starting...' : 'New conversation'}
                        </button>
                    )}
                </>
            )}

            {error && <p className='sidebar-error' role='alert'>{error}</p>}

            <div className='sidebar-footer'>
                <button type='button' className='sidebar-item' onClick={handleToggleTheme}>
                    {isDark ? 'Light mode' : 'Dark mode'}
                </button>
                <div className='sidebar-user'>
                    <span>{user.user_metadata?.full_name || user.email || 'User'}</span>
                    <button type='button' className='sidebar-item' onClick={handleSignOut}>Sign out</button>
                </div>
            </div>
        </aside>
    );
}

export default Sidebar;
