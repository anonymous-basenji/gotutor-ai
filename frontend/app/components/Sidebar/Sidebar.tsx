import { useContext, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../../lib/SupabaseClient';
import { api } from '../../lib/api';
import { UserContext } from '../../lib/UserProvider';
import type { ClassData, ClassMember } from '../../routes/class.$classId';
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

/** The selected class, and the conversations of the person whose list is shown. */
interface ClassView {
    classId: string;
    /** Whose conversations are listed: the user, or a student their supervisor is viewing. */
    studentId: string;
    cls: ClassData;
    items: Conversation[];
}

// Students past this many go in the "more" menu.
const SHOWN_STUDENTS = 5;

async function loadClassView(classId: string, studentId: string): Promise<ClassView> {
    const [items, cls] = await Promise.all([
        api<Conversation[]>(`/conversations?class_id=${classId}&student_id=${studentId}`),
        api<ClassData>(`/classes/get-class/${classId}`),
    ]);
    return {
        classId,
        studentId,
        cls,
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
    const moreRef = useRef<HTMLDivElement>(null);
    const isAdult = useContext(UserContext)?.isAdult;

    const [classes, setClasses] = useState<ClassItem[] | null>(null);
    const [view, setView] = useState<ClassView | null>(null);
    const [error, setError] = useState('');
    const [isCreating, setIsCreating] = useState(false);
    // null while the new class form is closed.
    const [newClassName, setNewClassName] = useState<string | null>(null);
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

    // With no class in the URL (the dashboard), the first class is selected.
    const defaultClassId = classes?.[0]?.class_id;

    useEffect(() => {
        let load: Promise<ClassView>;
        if (conversationId) {
            load = api<Conversation>(`/conversations/${conversationId}`)
                .then(open => loadClassView(open.class_id, open.student_id));
        } else if (classId) {
            load = loadClassView(classId, studentId);
        } else if (defaultClassId) {
            load = loadClassView(defaultClassId, user.id);
        } else {
            return;
        }

        let ignore = false;
        load
            .then(data => {
                if (ignore) return;
                setView(data);
                setError('');
            })
            .catch(e => {
                console.error(e);
                if (!ignore) setError("Couldn't load this class. Refresh to try again.");
            });
        return () => { ignore = true; };
    }, [classId, conversationId, defaultClassId, studentId, user.id, version]);

    // On phones the sidebar is a popover; close it, and the students menu, once the user has gone somewhere.
    useEffect(() => {
        for (const popover of [moreRef.current, ref.current]) {
            if (popover?.matches(':popover-open')) {
                popover.hidePopover();
            }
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

    const handleDeleteConversation = async (conversation: Conversation, shown: ClassView) => {
        const title = conversation.title || 'New Conversation';
        if (!window.confirm(`Delete "${title}"? Its messages will be permanently deleted.`)) return;
        try {
            await api(`/conversations/${conversation.conversation_id}`, { method: 'DELETE' });
            setView({ ...shown, items: shown.items.filter(c => c.conversation_id !== conversation.conversation_id) });
            setError('');
            if (conversation.conversation_id === conversationId) {
                const student = shown.studentId === user.id ? '' : `?student=${shown.studentId}`;
                navigate(`/class/${shown.classId}${student}`);
            }
        } catch (e) {
            console.error(e);
            setError((e as Error).message);
        }
    };

    const handleNewClass = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsCreating(true);
        let createdId: string | null = null;
        try {
            const [created] = await api<ClassItem[]>('/classes/create-class', {
                method: 'POST',
                body: JSON.stringify({ name: newClassName?.trim() }),
            });
            createdId = created.class_id;
            setClasses(await api<ClassItem[]>('/classes/get-classes'));
            setError('');
            navigate(`/class/${createdId}`);
        } catch (e) {
            console.error(e);
            // The class was made but the list didn't reload. Delete it, so trying again can't make a duplicate.
            if (createdId) {
                await api('/classes/delete-class', {
                    method: 'DELETE',
                    body: JSON.stringify({ class_id: createdId }),
                }).catch(console.error);
            }
            setError((e as Error).message);
        } finally {
            setNewClassName(null);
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

    // Hide the class while another class or student is loading. Moving between conversations in
    // the same list keeps it up, so the sidebar doesn't blank on every click.
    const isCurrent = view && (conversationId
        ? view.items.some(c => c.conversation_id === conversationId)
        : view.classId === (classId ?? defaultClassId) && view.studentId === (classId ? studentId : user.id));
    const visibleView = isCurrent ? view : null;
    const currentClassId = classId ?? (conversationId ? visibleView?.classId : defaultClassId);

    const isSupervisor = visibleView?.cls.supervisors.some(s => s.user_id === user.id) ?? false;
    const students = [...(visibleView?.cls.students ?? [])].sort((a, b) => a.name.localeCompare(b.name));
    const viewedStudent = visibleView && visibleView.studentId !== user.id
        ? students.find(s => s.user_id === visibleView.studentId) ?? { name: 'Student' }
        : null;

    const studentLink = (student: ClassMember, shown: ClassView) => (
        <Link
            key={student.user_id}
            to={`/class/${shown.classId}?student=${student.user_id}`}
            className='sidebar-item'
            aria-current={student.user_id === shown.studentId ? 'true' : undefined}
        >
            {student.name}
        </Link>
    );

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
                {isAdult && (newClassName === null ? (
                    <button type='button' className='sidebar-item sidebar-new-class' onClick={() => setNewClassName('')}>
                        + New class
                    </button>
                ) : (
                    <form className='sidebar-class-form' onSubmit={handleNewClass}>
                        <input
                            aria-label='Class name'
                            placeholder='Class name'
                            value={newClassName}
                            onChange={e => setNewClassName(e.target.value)}
                            autoFocus
                            required
                        />
                        <div>
                            <button type='button' className='sidebar-item' onClick={() => setNewClassName(null)}>Cancel</button>
                            <button type='submit' className='sidebar-create' disabled={isCreating || !newClassName.trim()}>
                                {isCreating ? 'Creating...' : 'Create'}
                            </button>
                        </div>
                    </form>
                ))}
            </nav>

            {visibleView && isSupervisor && (
                <nav className='sidebar-section' aria-labelledby='sidebar-students'>
                    <h2 id='sidebar-students'>Students</h2>
                    {students.slice(0, SHOWN_STUDENTS).map(s => studentLink(s, visibleView))}
                    {students.length > SHOWN_STUDENTS && (
                        <>
                            <button type='button' className='sidebar-item sidebar-more' popoverTarget='sidebar-more-students'>
                                {students.length - SHOWN_STUDENTS} more
                            </button>
                            <div id='sidebar-more-students' className='sidebar-menu' popover='auto' ref={moreRef}>
                                {students.slice(SHOWN_STUDENTS).map(s => studentLink(s, visibleView))}
                            </div>
                        </>
                    )}
                    {students.length === 0 && <p>No students yet.</p>}
                </nav>
            )}

            {visibleView && (
                <>
                    <nav className='sidebar-section sidebar-conversations' aria-labelledby='sidebar-conversations'>
                        <h2 id='sidebar-conversations'>
                            {viewedStudent ? `${viewedStudent.name}'s conversations` : isSupervisor ? 'Your conversations' : 'Conversations'}
                        </h2>
                        {visibleView.items.map(c => (
                            <div key={c.conversation_id} className='sidebar-conversation'>
                                <NavLink to={`/conversation/${c.conversation_id}`} className='sidebar-item'>
                                    {c.title || 'New Conversation'}
                                </NavLink>
                                <button
                                    type='button'
                                    className='sidebar-delete'
                                    aria-label={`Delete ${c.title || 'New Conversation'}`}
                                    title='Delete conversation'
                                    onClick={() => handleDeleteConversation(c, visibleView)}
                                >
                                    <svg viewBox='0 0 16 16' width='14' height='14' aria-hidden='true'>
                                        <path d='M3 4.5h10M6.5 4.5V3h3v1.5M4.5 4.5l.5 8.5h6l.5-8.5' fill='none' stroke='currentColor' strokeWidth='1.3' strokeLinecap='round' strokeLinejoin='round' />
                                    </svg>
                                </button>
                            </div>
                        ))}
                        {visibleView.items.length === 0 && <p>No conversations yet.</p>}
                    </nav>
                    {viewedStudent ? (
                        <Link to={`/class/${visibleView.classId}`} className='sidebar-action'>Back to your conversations</Link>
                    ) : (
                        <button
                            type='button'
                            className='sidebar-action'
                            onClick={() => handleNewConversation(visibleView.classId)}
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
