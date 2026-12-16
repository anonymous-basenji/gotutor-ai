import { useContext, useEffect, useState } from 'react';
import { Navigate } from 'react-router';
import { type User } from '@supabase/supabase-js';
import { api } from '../../lib/api';
import { UserContext } from '../../lib/UserProvider';
import './UserDashboard.css';

interface ClassItem {
    class_id: string;
}

/** Opens the user's first class, the same one the sidebar selects. With no classes, explains how to get one. */
function UserDashboardSignedIn({ user }: { user: User }) {
    const isAdult = useContext(UserContext)?.isAdult;
    const [classes, setClasses] = useState<ClassItem[] | null>(null);
    const [error, setError] = useState('');

    useEffect(() => {
        let ignore = false;
        api('/auth/check-name', { method: 'POST' }).catch(e => console.error('Error checking user name:', e));
        api<ClassItem[]>('/classes/get-classes')
            .then(data => { if (!ignore) setClasses(data); })
            .catch(e => {
                console.error(e);
                if (!ignore) setError("Couldn't load your classes. Refresh to try again.");
            });
        return () => { ignore = true; };
    }, []);

    if (classes?.[0]) {
        return <Navigate to={`/class/${classes[0].class_id}`} replace />;
    }

    if (!classes) {
        return <p className='dashboard-message' role={error ? 'alert' : undefined}>{error || 'Loading your classes...'}</p>;
    }

    return (
        <div className='dashboard-empty'>
            <h1>You're not in a class yet</h1>
            <p>
                Ask your teacher or parent to add you to their class using your email,{' '}
                <b>{user.email}</b>. Your classes will show up in the sidebar.
            </p>
            {isAdult && (
                <p>Teaching or supervising someone? Create a class with <b>New class</b> in the sidebar.</p>
            )}
        </div>
    );
}

export default UserDashboardSignedIn;
