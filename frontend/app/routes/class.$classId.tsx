import { useState, useContext, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router';
import type { MetaFunction } from 'react-router';
import { UserContext } from '../lib/UserProvider';
import { supabase } from '../lib/SupabaseClient';
import SignedOut from '../components/SignedOut';
import ClassPageSignedIn from '../components/ClassPage/ClassPageSignedIn';

export interface ClassMember {
    user_id: string;
    name: string;
    email: string;
}

export interface ClassData {
    class_id: string;
    name: string;
    supervisors: ClassMember[];
    students: ClassMember[];
}

export const meta: MetaFunction = () => [
  { title: "Class — GoTutor.ai" },
  { name: "description", content: "View your GoTutor.ai class details, members, and conversations." },
];

// The key gives each class a fresh page, so a slow response for one class can't show up on another.
export default function ClassRoute() {
    const { classId } = useParams<{ classId: string }>();
    return <ClassPage key={classId} />;
}

function ClassPage() {
    const [clsData, setClsData] = useState<ClassData | null>(null);
    const { classId } = useParams<{ classId: string }>();
    const userCtx = useContext(UserContext);
    const navigate = useNavigate();
    const user = userCtx?.user;

    const getClassData = useCallback(async() => {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        try {
            const response = await fetch(
                `${import.meta.env.VITE_BACKEND_URL}/classes/get-class/${classId}`,
                {
                    method: 'GET',
                    headers: {
                        'Authorization': `Bearer ${token}`,
                        'Content-Type': 'application/json'
                    }
                }
            );

            if (response.ok) {
                const data: ClassData = await response.json();
                setClsData(data);
            }
        } catch (error) {
            console.error('Failed to fetch class data', error);
        }
    }, [classId]);

    useEffect(() => {
        if (user) {
            getClassData();
        }
    }, [user, classId, getClassData]);

    useEffect(() => {
        if (clsData) {
            document.title = `${clsData.name} - GoTutor.ai`;
        }
    }, [clsData]);

    if (userCtx?.loading) {
        return <div className="loading-screen">Loading class...</div>;
    }

    if (!user) {
        return <SignedOut nav={navigate} />;
    }

    const name = user.user_metadata?.full_name || user.email || "User";
    const isSupervisor = clsData?.supervisors.some(s => s.user_id === user.id) || false;

    return (
        <div>
            <ClassPageSignedIn 
                clsData={clsData} 
                userName={name} 
                isSupervisor={isSupervisor} 
                currUserId={user.id}
                onRefresh={getClassData}
            />
        </div>
    );
}
