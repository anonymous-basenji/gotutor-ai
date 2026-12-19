import { useContext, useEffect, useState } from 'react';
import type { MetaFunction } from 'react-router';
import { UserContext } from '../lib/UserProvider';
import { supabase } from '../lib/SupabaseClient';
import SignedOut from '../components/SignedOut';
import UserDashboardSignedIn from '../components/UserDashboard/UserDashboardSignedIn';
import '../components/UserDashboard/UserDashboard.css';

export const meta: MetaFunction = () => [
  { title: "Dashboard — GoTutor.ai" },
  { name: "description", content: "Open your GoTutor.ai classes." },
];

export default function UserDashboard() {
    const userCtx = useContext(UserContext);

    const [hasProfile, setHasProfile] = useState<boolean | null>(null);

    useEffect(() => {
        if (userCtx?.user) {
            supabase.auth.getSession().then(({ data: { session } }) => {
                const token = session?.access_token;
                if (!token) {
                    setHasProfile(false);
                    return;
                }
                fetch(`${import.meta.env.VITE_BACKEND_URL}/auth/me`, {
                    headers: { 'Authorization': `Bearer ${token}` }
                }).then(res => {
                    setHasProfile(res.ok);
                }).catch(() => {
                    setHasProfile(false);
                });
            });
        } else if (!userCtx?.loading) {
            setHasProfile(false);
        }
    }, [userCtx?.user, userCtx?.loading]);

    if (userCtx?.loading || (userCtx?.user && hasProfile === null)) {
        return <p className='page-message'>Loading dashboard...</p>;
    }

    return(
        <div>
            {userCtx?.user ? (
                <UserDashboardSignedIn user={userCtx.user}/>
            ) : 
                <SignedOut />
            }
        </div>
    ); 
}
