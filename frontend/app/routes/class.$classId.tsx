import { useState, useContext, useEffect, useCallback } from 'react';
import { useNavigate, useParams } from 'react-router';
import type { MetaFunction } from 'react-router';
import { UserContext } from '../lib/UserProvider';
import { api } from '../lib/api';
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
    const [error, setError] = useState('');
    const { classId } = useParams<{ classId: string }>();
    const userCtx = useContext(UserContext);
    const navigate = useNavigate();
    const user = userCtx?.user;

    const getClassData = useCallback(async() => {
        try {
            setClsData(await api<ClassData>(`/classes/get-class/${classId}`));
            setError('');
        } catch (e) {
            console.error('Failed to fetch class data', e);
            setError("Couldn't load this class. Refresh to try again.");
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

    if (!clsData) {
        return <p className='class-page-message' role={error ? 'alert' : undefined}>{error || 'Loading class...'}</p>;
    }

    return (
        <ClassPageSignedIn
            clsData={clsData}
            loadError={error}
            isSupervisor={clsData.supervisors.some(s => s.user_id === user.id)}
            currUserId={user.id}
            onRefresh={getClassData}
        />
    );
}
