import { useState, useEffect, useRef } from 'react';
import { useOutletContext } from 'react-router';
import { supabase } from '../../lib/SupabaseClient';
import type { AppLayoutContext } from '../../routes/app-layout';
import type { ClassData } from '../../routes/class.$classId';
import ChatBubble from './ChatBubble';
import './ConversationPage.css';

interface MessageItem {
    id: string | number;
    role: 'user' | 'assistant';
    content: string;
    pending?: boolean;
    attachment_url?: string;
    attachment_name?: string;
    attachment_type?: string;
}

/** Who the header strip names: the class, the conversation's owner and the adults who can read it. */
interface ConversationPeople {
    className: string;
    ownerName: string;
    /** Supervisors can't read each other's conversations, so a supervisor's own chat is private. */
    ownerIsSupervisor: boolean;
    /** Supervisor names, with the viewer first as "You". */
    readers: string[];
}

interface ConversationPageProps {
    conversationId: string;
}

function ConversationPage({ conversationId }: ConversationPageProps) {
    const [inputValue, updateInputValue] = useState('');
    const [chatHistory, updateChatHistory] = useState<MessageItem[]>([]);
    const [isLoading, setLoadingStatus] = useState(false);
    const [error, setError] = useState('');
    const [conversationTitle, setConversationTitle] = useState('Conversation');
    const [isReadOnly, setIsReadOnly] = useState(false);
    const [people, setPeople] = useState<ConversationPeople | null>(null);
    const [selectedFile, setSelectedFile] = useState<File | null>(null);

    const streamingMessageRef = useRef('');
    const chatHistoryRef = useRef<HTMLDivElement | null>(null);
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const abortControllerRef = useRef<AbortController | null>(null);
    const { refreshSidebar } = useOutletContext<AppLayoutContext>();

    const handleStopStreaming = () => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort();
            abortControllerRef.current = null;
        }
        setLoadingStatus(false);
    };

    const fetchConversationDetail = async () => {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        const currentUserId = session?.user?.id;

        try {
            const res = await fetch(`${import.meta.env.VITE_BACKEND_URL}/conversations/${conversationId}`, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            if (!res.ok) return;
            const data = await res.json();
            if (data.title) {
                setConversationTitle(data.title);
            }
            if (data.student_id && currentUserId) {
                setIsReadOnly(data.student_id !== currentUserId);
            }

            const classRes = await fetch(`${import.meta.env.VITE_BACKEND_URL}/classes/get-class/${data.class_id}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (!classRes.ok) return;
            const cls: ClassData = await classRes.json();
            const owner = [...cls.supervisors, ...cls.students].find(m => m.user_id === data.student_id);
            const viewerIsSupervisor = cls.supervisors.some(s => s.user_id === currentUserId);
            setPeople({
                className: cls.name,
                ownerName: owner?.name ?? 'Student',
                ownerIsSupervisor: cls.supervisors.some(s => s.user_id === data.student_id),
                readers: [
                    ...(viewerIsSupervisor ? ['You'] : []),
                    ...cls.supervisors.filter(s => s.user_id !== currentUserId).map(s => s.name),
                ],
            });
        } catch (e) {
            console.error('Error fetching conversation detail:', e);
        }
    };

    const fetchMessages = async () => {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;

        try {
            const res = await fetch(`${import.meta.env.VITE_BACKEND_URL}/conversations/${conversationId}/messages`, {
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            });

            if (res.ok) {
                const data = await res.json();
                const mapped: MessageItem[] = await Promise.all(data.map(async (msg: any) => {
                    let url = msg.attachment_url;
                    if (url && !url.startsWith('http')) {
                        const { data: signedData } = await supabase.storage
                            .from('chat-attachments')
                            .createSignedUrl(url, 604800);
                        if (signedData?.signedUrl) {
                            url = signedData.signedUrl;
                        }
                    }
                    return {
                        id: msg.message_id || msg.id || Math.random(),
                        role: msg.role === 'assistant' ? 'assistant' : 'user',
                        content: msg.content,
                        attachment_url: url,
                        attachment_name: msg.attachment_name,
                        attachment_type: msg.attachment_type,
                    };
                }));
                updateChatHistory(mapped);
                setTimeout(() => {
                    if (chatHistoryRef.current) {
                        chatHistoryRef.current.scrollTop = chatHistoryRef.current.scrollHeight;
                    }
                }, 50);
            } else {
                console.error('Failed to fetch messages:', res.status);
            }
        } catch (e) {
            console.error('Error fetching conversation messages:', e);
        }
    };

    useEffect(() => {
        fetchConversationDetail();
        fetchMessages();
    }, [conversationId]);

    // An effect, so a reply still streaming after the user switches chats can't rename the new tab.
    useEffect(() => {
        document.title = `${conversationTitle} - GoTutor.ai`;
    }, [conversationTitle]);

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024;
            if (file.size > MAX_FILE_SIZE_BYTES) {
                setError(`File "${file.name}" exceeds the 50MB size limit.`);
                if (fileInputRef.current) fileInputRef.current.value = '';
                return;
            }
            setError('');
            setSelectedFile(file);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (isLoading || isReadOnly || (!inputValue.trim() && !selectedFile)) return;

        const userText = inputValue.trim();
        setError('');
        setLoadingStatus(true);
        streamingMessageRef.current = '';

        let attachmentUrl: string | undefined;
        let attachmentName: string | undefined;
        let attachmentType: string | undefined;

        if (selectedFile) {
            attachmentName = selectedFile.name;
            attachmentType = selectedFile.type;
            const fileExt = selectedFile.name.split('.').pop();
            const filePath = `attachments/${conversationId}/${Date.now()}_${Math.random().toString(36).substring(2)}.${fileExt}`;

            const { error: uploadErr } = await supabase.storage.from('chat-attachments').upload(filePath, selectedFile);
            if (uploadErr) {
                console.error('Failed to upload attachment:', uploadErr);
                setError('Failed to upload file attachment.');
                setLoadingStatus(false);
                return;
            }

            const { data: signedUrlData, error: signedUrlErr } = await supabase.storage
                .from('chat-attachments')
                .createSignedUrl(filePath, 604800);

            if (signedUrlData?.signedUrl) {
                attachmentUrl = signedUrlData.signedUrl;
            } else {
                console.warn('createSignedUrl failed, falling back to getPublicUrl:', signedUrlErr);
                const { data: publicUrlData } = supabase.storage.from('chat-attachments').getPublicUrl(filePath);
                attachmentUrl = publicUrlData?.publicUrl;
            }
        }

        updateInputValue('');
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';

        const userMessage: MessageItem = {
            id: Date.now(),
            role: 'user',
            content: userText,
            attachment_url: attachmentUrl,
            attachment_name: attachmentName,
            attachment_type: attachmentType,
        };

        const assistantPlaceholderId = Date.now() + 1;
        const initialHistory = [...chatHistory, userMessage];
        
        updateChatHistory([
            ...initialHistory,
            { id: assistantPlaceholderId, role: 'assistant', content: '', pending: true }
        ]);

        setTimeout(() => {
            if (chatHistoryRef.current) {
                chatHistoryRef.current.scrollTop = chatHistoryRef.current.scrollHeight;
            }
        }, 50);

        const controller = new AbortController();
        abortControllerRef.current = controller;
        const cutOffMessage = "The tutor's reply was cut off. Try sending your message again.";
        let streamStarted = false;

        try {
            const { data: { session } } = await supabase.auth.getSession();
            const token = session?.access_token;

            const response = await fetch(`${import.meta.env.VITE_BACKEND_URL}/conversations/${conversationId}/messages`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ 
                    content: userText,
                    attachment_url: attachmentUrl,
                    attachment_name: attachmentName,
                    attachment_type: attachmentType,
                }),
                signal: controller.signal,
            });

            if (!response.ok || !response.body) {
                const errJson = await response.json().catch(() => ({}));
                const fullErrorMsg = errJson.error || `An error occurred and your response could not be completed (Code: ${response.status})`;
                console.error('[Streaming Error Dump] Backend HTTP Status:', response.status, 'Body:', errJson);
                throw new Error(fullErrorMsg);
            }

            const reader = response.body.getReader();
            const decoder = new TextDecoder('utf-8');
            let buffer = '';
            // A failure mid-stream can't change the HTTP status, so the backend closes the
            // connection instead. Only a stream that ends with [DONE] finished normally.
            let receivedDone = false;
            streamStarted = true;

            while (true) {
                const { value, done } = await reader.read();
                if (done) break;

                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split('\n');
                buffer = lines.pop() || '';

                for (const line of lines) {
                    const trimmed = line.trim();
                    if (!trimmed || !trimmed.startsWith('data: ')) continue;
                    const jsonStr = trimmed.replace(/^data:\s*/, '');
                    if (jsonStr === '[DONE]') {
                        receivedDone = true;
                        break;
                    }

                    try {
                        const json = JSON.parse(jsonStr);
                        if (json.title) {
                            setConversationTitle(json.title);
                            refreshSidebar();
                        }
                        if (json.text) {
                            const chunkText = json.text;
                            streamingMessageRef.current += chunkText;

                            updateChatHistory(prev => {
                                const newHistory = [...prev];
                                const lastIdx = newHistory.length - 1;
                                if (lastIdx >= 0 && newHistory[lastIdx].id === assistantPlaceholderId) {
                                    newHistory[lastIdx] = {
                                        ...newHistory[lastIdx],
                                        content: streamingMessageRef.current,
                                        pending: false,
                                    };
                                }
                                return newHistory;
                            });
                        }
                    } catch (err) {
                        // ignore JSON parse error
                    }
                }
            }

            if (!receivedDone) {
                throw new Error(cutOffMessage);
            }
            if (!streamingMessageRef.current) {
                throw new Error("The tutor didn't send a reply. Try sending your message again.");
            }
        } catch (e: any) {
            const isAborted = e.name === 'AbortError' || controller.signal.aborted;
            if (isAborted) {
                console.log('[Streaming Aborted by User]');
                if (!streamingMessageRef.current) {
                    updateChatHistory(prev => prev.filter(m => m.id !== assistantPlaceholderId));
                }
            } else {
                console.error('[Streaming Failure Dump] Detailed error object:', e);
                // fetch and stream reads reject with a TypeError ("network error") when the connection drops.
                if (e instanceof TypeError) {
                    setError(streamStarted ? cutOffMessage : "Couldn't reach the tutor. Check your connection and try again.");
                } else {
                    setError(e.message || 'An error occurred and your response could not be completed.');
                }
                updateChatHistory(prev => prev.filter(m => m.id !== assistantPlaceholderId));
            }
        } finally {
            // Whatever happened, never leave "Thinking" on screen once the request is over.
            updateChatHistory(prev => prev.filter(m => !(m.id === assistantPlaceholderId && m.pending)));
            abortControllerRef.current = null;
            setLoadingStatus(false);
        }
    };

    const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
        // Enter sends, Shift+Enter adds a line. Skip while an IME is composing a character.
        if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.currentTarget.form?.requestSubmit();
        }
    };

    const removeSelectedFile = () => {
        setSelectedFile(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const readers = people?.ownerIsSupervisor ? ['Only you'] : people?.readers ?? [];
    const fileType = selectedFile?.name.includes('.') ? selectedFile.name.split('.').pop() : 'File';

    return (
        <div className='conversation-page'>
            <header className='conversation-header'>
                <div className='conversation-header-cell conversation-header-title'>
                    <span className='conversation-label'>Conversation</span>
                    <h1>{conversationTitle}</h1>
                </div>
                {people && (
                    <>
                        <div className='conversation-header-cell'>
                            <span className='conversation-label'>Class</span>
                            <b>{people.className}</b>
                        </div>
                        {isReadOnly && (
                            <div className='conversation-header-cell'>
                                <span className='conversation-label'>Student</span>
                                <b>{people.ownerName}</b>
                            </div>
                        )}
                        <div className='conversation-header-cell'>
                            <span className='conversation-label'>Can be read by</span>
                            {readers.length <= 2 ? (
                                <b>{readers.join(' and ') || 'No supervisors yet'}</b>
                            ) : (
                                <>
                                    <button type='button' className='readers-button' popoverTarget='conversation-readers'>
                                        {readers[0]} + {readers.length - 1} others
                                    </button>
                                    <div id='conversation-readers' className='readers-popover' popover='auto'>
                                        <span className='conversation-label'>Can be read by</span>
                                        <ul>
                                            {readers.map(name => <li key={name}>{name}</li>)}
                                        </ul>
                                    </div>
                                </>
                            )}
                        </div>
                    </>
                )}
            </header>

            <div className='conversation-scroll' ref={chatHistoryRef}>
                <div className='conversation-column'>
                    {chatHistory.length === 0 ? (
                        <p className='conversation-empty'>
                            {isReadOnly
                                ? 'No messages in this conversation yet.'
                                : 'Paste a problem or attach your assignment. The tutor will help you work through it, one step at a time.'}
                        </p>
                    ) : (
                        chatHistory.map(chatBubble => (
                            <ChatBubble
                                key={chatBubble.id}
                                role={chatBubble.role}
                                message={chatBubble.content}
                                pending={chatBubble.pending}
                                attachmentUrl={chatBubble.attachment_url}
                                attachmentName={chatBubble.attachment_name}
                                attachmentType={chatBubble.attachment_type}
                            />
                        ))
                    )}
                </div>
            </div>

            <div className='conversation-bottom'>
                <div className='conversation-column'>
                    {error && <p className='conversation-error' role='alert'>{error}</p>}

                    {isReadOnly ? (
                        <p className='conversation-read-only'>
                            You're reading {people?.ownerName ?? 'this student'}'s conversation. Only they can send messages here.
                        </p>
                    ) : (
                        <>
                            <form className='composer' onSubmit={handleSubmit}>
                                {selectedFile && (
                                    <div className='composer-file'>
                                        <span className='composer-file-type'>{fileType}</span>
                                        <span className='composer-file-name'>{selectedFile.name}</span>
                                        <button type='button' onClick={removeSelectedFile}>Remove</button>
                                    </div>
                                )}
                                <textarea
                                    name='chat-input'
                                    aria-label='Message'
                                    placeholder='Type your next step'
                                    rows={2}
                                    value={inputValue}
                                    onChange={(e) => updateInputValue(e.target.value)}
                                    onKeyDown={handleComposerKeyDown}
                                />
                                <input
                                    type='file'
                                    // The tutor can read PDFs and plain text, nothing else.
                                    accept='.pdf,.txt,.md,application/pdf,text/plain'
                                    ref={fileInputRef}
                                    hidden
                                    onChange={handleFileSelect}
                                />
                                <div className='composer-actions'>
                                    <button
                                        type='button'
                                        className='composer-attach'
                                        onClick={() => fileInputRef.current?.click()}
                                        disabled={isLoading}
                                    >
                                        Attach a file
                                    </button>
                                    {isLoading ? (
                                        <button type='button' className='composer-stop' onClick={handleStopStreaming}>
                                            Stop
                                        </button>
                                    ) : (
                                        <button
                                            type='submit'
                                            className='composer-send'
                                            disabled={!inputValue.trim() && !selectedFile}
                                        >
                                            Send
                                        </button>
                                    )}
                                </div>
                            </form>
                            {!people?.ownerIsSupervisor && (
                                <p className='conversation-note'>
                                    Your supervisors can read this conversation. Don't share private information.
                                </p>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}

export default ConversationPage;
