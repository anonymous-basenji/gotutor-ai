import { useContext } from 'react';
import { useParams } from 'react-router';
import type { MetaFunction } from 'react-router';
import { UserContext } from '../lib/UserProvider';
import SignedOut from '../components/SignedOut';
import ConversationPage from '../components/Conversation/ConversationPage';

export const meta: MetaFunction = () => [
  { title: "Conversation — GoTutor.ai" },
  { name: "description", content: "Work through your homework with your GoTutor.ai tutor." },
];

export default function ConversationRoute() {
    const { conversationId } = useParams<{ conversationId: string }>();
    const userCtx = useContext(UserContext);
    const user = userCtx?.user;

    if (userCtx?.loading) {
        return <p className='page-message'>Loading conversation...</p>;
    }

    if (!user) {
        return <SignedOut />;
    }

    if (!conversationId) {
        return <p className='page-message'>This conversation doesn't exist.</p>;
    }

    return (
        <ConversationPage key={conversationId} conversationId={conversationId} />
    );
}
