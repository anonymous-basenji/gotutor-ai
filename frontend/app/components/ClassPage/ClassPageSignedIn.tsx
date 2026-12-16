import { useState } from 'react';
import { useNavigate, useOutletContext, useSearchParams } from 'react-router';
import type { ClassData, ClassMember } from '../../routes/class.$classId';
import type { AppLayoutContext } from '../../routes/app-layout';
import { api } from '../../lib/api';
import './ClassPage.css';

function AddMemberForm({ classId, role, onAdded }: { classId: string; role: 'student' | 'supervisor'; onAdded: () => void }) {
    const [email, setEmail] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [message, setMessage] = useState<{ text: string; isError: boolean } | null>(null);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setIsSaving(true);
        try {
            await api('/classes/add-user-by-email', {
                method: 'POST',
                body: JSON.stringify({ class_id: classId, email: email.trim(), role }),
            });
            setMessage({ text: `Added ${email.trim()}.`, isError: false });
            setEmail('');
            onAdded();
        } catch (err) {
            setMessage({ text: (err as Error).message, isError: true });
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <form className='class-add' onSubmit={handleSubmit}>
            <label htmlFor={`add-${role}`} className='class-label'>Add a {role} by email</label>
            <div className='class-add-row'>
                <input
                    id={`add-${role}`}
                    type='email'
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    placeholder='name@example.com'
                    required
                />
                <button type='submit' className='class-primary' disabled={isSaving || !email.trim()}>
                    {isSaving ? 'Adding...' : `Add ${role}`}
                </button>
            </div>
            {message && (
                <p className={message.isError ? 'class-error' : 'class-status'} role={message.isError ? 'alert' : 'status'}>
                    {message.text}
                </p>
            )}
        </form>
    );
}

function Roster({ members, currUserId, action }: {
    members: ClassMember[];
    currUserId: string;
    action?: (member: ClassMember) => React.ReactNode;
}) {
    return (
        <ul className='class-roster'>
            {members.map(member => (
                <li key={member.user_id}>
                    <div className='class-roster-person'>
                        <span>{member.name}{member.user_id === currUserId && ' (you)'}</span>
                        <span className='class-roster-email'>{member.email}</span>
                    </div>
                    {action?.(member)}
                </li>
            ))}
        </ul>
    );
}

const TABS = [
    { id: 'students', label: 'Students' },
    { id: 'supervisors', label: 'Supervisors' },
    { id: 'settings', label: 'Settings' },
] as const;

type Tab = typeof TABS[number]['id'];

function ClassPageSignedIn({ clsData, loadError, isSupervisor, currUserId, onRefresh }: {
    clsData: ClassData;
    /** Set when reloading the class failed, so what's shown may be out of date. */
    loadError: string;
    isSupervisor: boolean;
    currUserId: string;
    onRefresh: () => void;
}) {
    const navigate = useNavigate();
    const { refreshSidebar } = useOutletContext<AppLayoutContext>();
    const [searchParams, setSearchParams] = useSearchParams();
    const [isRenaming, setIsRenaming] = useState(false);
    const [newName, setNewName] = useState('');
    const [error, setError] = useState('');
    const [tab, setTab] = useState<Tab>('students');

    // You first, then everyone else by name.
    const byYouThenName = (a: ClassMember, b: ClassMember) =>
        Number(b.user_id === currUserId) - Number(a.user_id === currUserId) || a.name.localeCompare(b.name);
    const students = [...clsData.students].sort(byYouThenName);
    const supervisors = [...clsData.supervisors].sort(byYouThenName);

    const handleChanged = () => {
        onRefresh();
        refreshSidebar();
    };

    const handleRename = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!window.confirm(`Are you sure you want to rename this class from "${clsData.name}" to "${newName.trim()}"?`)) return;
        try {
            await api('/classes/rename-class', {
                method: 'POST',
                body: JSON.stringify({ class_id: clsData.class_id, new_name: newName.trim() }),
            });
            setError('');
            setIsRenaming(false);
            handleChanged();
        } catch (err) {
            setError((err as Error).message);
        }
    };

    const handleRemove = async (student: ClassMember) => {
        if (!window.confirm(`Remove ${student.name} from ${clsData.name}? Their conversations in this class will be deleted too.`)) return;
        try {
            await api('/classes/remove-user', {
                method: 'DELETE',
                body: JSON.stringify({ class_id: clsData.class_id, user_id: student.user_id }),
            });
        } catch (err) {
            setError((err as Error).message);
            return;
        }
        setError('');
        // The sidebar was showing this student's conversations, which are gone now.
        if (searchParams.get('student') === student.user_id) {
            setSearchParams({});
        }
        handleChanged();
    };

    const handleLeave = async () => {
        if (!window.confirm(`Leave ${clsData.name}? Your own conversations in this class will be deleted.`)) return;
        try {
            await api('/classes/remove-user', {
                method: 'DELETE',
                body: JSON.stringify({ class_id: clsData.class_id, user_id: currUserId }),
            });
            refreshSidebar();
            navigate('/user-dashboard');
        } catch (err) {
            setError((err as Error).message);
        }
    };

    const handleDelete = async () => {
        if (!window.confirm(`Delete ${clsData.name}? Every conversation and message in it will be permanently deleted for all members.`)) return;
        try {
            await api('/classes/delete-class', {
                method: 'DELETE',
                body: JSON.stringify({ class_id: clsData.class_id }),
            });
            refreshSidebar();
            navigate('/user-dashboard');
        } catch (err) {
            setError((err as Error).message);
        }
    };

    // Arrow keys, Home and End move between tabs, as in the standard tabs pattern.
    const handleTabKey = (e: React.KeyboardEvent) => {
        const index = TABS.findIndex(t => t.id === tab);
        const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: TABS.length - 1 }[e.key];
        if (next === undefined) return;
        e.preventDefault();
        const target = TABS[(next + TABS.length) % TABS.length].id;
        setTab(target);
        document.getElementById(`class-tab-${target}`)?.focus();
    };

    // Your name as the class roster has it, so it matches what other members see.
    const yourName = [...supervisors, ...students].find(m => m.user_id === currUserId)?.name;
    const counts: Record<Tab, number | null> = { students: students.length, supervisors: supervisors.length, settings: null };

    return (
        <div className='class-page'>
            <header className='class-header'>
                <div className='class-header-cell class-header-title'>
                    <span className='class-label'>Class</span>
                    {isRenaming ? (
                        <form className='class-rename' onSubmit={handleRename}>
                            <input
                                aria-label='Class name'
                                value={newName}
                                onChange={e => setNewName(e.target.value)}
                                autoFocus
                                required
                            />
                            <button type='submit' className='class-primary' disabled={!newName.trim()}>Save</button>
                            <button type='button' onClick={() => setIsRenaming(false)}>Cancel</button>
                        </form>
                    ) : (
                        <div className='class-title-row'>
                            <h2>{clsData.name}</h2>
                            {isSupervisor && (
                                <button
                                    type='button'
                                    className='class-quiet'
                                    onClick={() => {
                                        setNewName(clsData.name);
                                        setIsRenaming(true);
                                    }}
                                >
                                    Rename
                                </button>
                            )}
                        </div>
                    )}
                </div>
                <div className='class-header-cell'>
                    <span className='class-label'>Your role</span>
                    <b>{isSupervisor ? 'Supervisor' : 'Student'}</b>
                </div>
                <div className='class-header-cell'>
                    <span className='class-label'>Students</span>
                    <b>{students.length}</b>
                </div>
            </header>

            <div className='class-body'>
                {yourName && <h2>Welcome to your class, {yourName}</h2>}
                {(error || loadError) && <p className='class-error' role='alert'>{error || loadError}</p>}

                {isSupervisor ? (
                    <>
                        <div className='class-tabs' role='tablist' aria-label='Manage class' onKeyDown={handleTabKey}>
                            {TABS.map(t => (
                                <button
                                    key={t.id}
                                    type='button'
                                    role='tab'
                                    id={`class-tab-${t.id}`}
                                    aria-controls={`class-panel-${t.id}`}
                                    aria-selected={tab === t.id}
                                    tabIndex={tab === t.id ? 0 : -1}
                                    onClick={() => setTab(t.id)}
                                >
                                    {t.label}
                                    {counts[t.id] !== null && <span className='class-tab-count'>{counts[t.id]}</span>}
                                </button>
                            ))}
                        </div>

                        <section
                            role='tabpanel'
                            id={`class-panel-${tab}`}
                            aria-labelledby={`class-tab-${tab}`}
                            className='class-section'
                        >
                            {tab === 'students' && (
                                <>
                                    <h2>Students</h2>
                                    <p className='class-hint'>
                                        Students chat with the tutor in this class. Pick one in the sidebar to read their conversations.
                                    </p>
                                    <AddMemberForm classId={clsData.class_id} role='student' onAdded={handleChanged} />
                                    {students.length > 0 ? (
                                        <Roster
                                            members={students}
                                            currUserId={currUserId}
                                            action={student => (
                                                <button type='button' className='class-quiet class-danger' onClick={() => handleRemove(student)}>
                                                    Remove
                                                </button>
                                            )}
                                        />
                                    ) : (
                                        <p className='class-empty'>No students yet. Add one by the email they signed up with.</p>
                                    )}
                                </>
                            )}

                            {tab === 'supervisors' && (
                                <>
                                    <h2>Supervisors</h2>
                                    <p className='class-hint'>
                                        Supervisors manage the class and can read every student's conversations. They must be 18 or older.
                                    </p>
                                    <AddMemberForm classId={clsData.class_id} role='supervisor' onAdded={handleChanged} />
                                    <Roster
                                        members={supervisors}
                                        currUserId={currUserId}
                                        action={member => member.user_id === currUserId && supervisors.length > 1 && (
                                            <button type='button' className='class-quiet class-danger' onClick={handleLeave}>
                                                Leave class
                                            </button>
                                        )}
                                    />
                                </>
                            )}

                            {tab === 'settings' && (
                                <>
                                    <h2>Settings</h2>
                                    <h3>Delete class</h3>
                                    {supervisors.length > 1 ? (
                                        <p className='class-hint'>
                                            Only a class's sole supervisor can delete it. The other supervisors need to leave first.
                                        </p>
                                    ) : (
                                        <>
                                            <p className='class-hint'>
                                                Removes the class for everyone, along with all of its conversations. This can't be undone.
                                            </p>
                                            <button type='button' className='class-delete' onClick={handleDelete}>Delete class</button>
                                        </>
                                    )}
                                </>
                            )}
                        </section>
                    </>
                ) : (
                    <section className='class-section' aria-labelledby='class-supervisors'>
                        <h2 id='class-supervisors'>Supervisors</h2>
                        <p className='class-hint'>These people can read your conversations in this class.</p>
                        <Roster members={supervisors} currUserId={currUserId} />
                    </section>
                )}
            </div>
        </div>
    );
}

export default ClassPageSignedIn;
