import { useMemo } from 'react';
import DOMPurify from 'isomorphic-dompurify';
import { marked } from 'marked';
import './ChatBubble.css';

interface ChatBubbleProps {
    role: 'user' | 'assistant' | 'model';
    message: string;
    /** The tutor's reply hasn't started streaming yet. */
    pending?: boolean;
    attachmentUrl?: string;
    attachmentName?: string;
    attachmentType?: string;
}

function ChatBubble({ role, message, pending, attachmentUrl, attachmentName, attachmentType }: ChatBubbleProps) {
    const isUser = role === 'user';
    const isImage = attachmentType?.startsWith('image/') || (attachmentUrl && /\.(png|jpe?g|gif|webp|svg)$/i.test(attachmentUrl));
    const fileType = attachmentName?.includes('.') ? attachmentName.split('.').pop() : 'File';

    const safeHtml = useMemo(() => {
        if (!message || isUser) return '';
        const rawHtml = marked.parse(message, {
            gfm: true,
            breaks: true,
            async: false
        }) as string;
        return DOMPurify.sanitize(rawHtml);
    }, [message, isUser]);

    if (!message && !attachmentUrl && !pending) return null;

    if (!isUser) {
        return (
            <div className='chat-tutor'>
                <b>Tutor</b>
                {pending ? (
                    <p className='chat-thinking' role='status'>Thinking</p>
                ) : (
                    <div className='chat-markdown' dangerouslySetInnerHTML={{ __html: safeHtml }} />
                )}
            </div>
        );
    }

    return (
        <div className='chat-you'>
            {attachmentUrl && (
                isImage ? (
                    <a href={attachmentUrl} target='_blank' rel='noopener noreferrer' className='chat-attachment-image-link'>
                        <img src={attachmentUrl} alt={attachmentName || 'Attachment'} className='chat-attachment-image' />
                    </a>
                ) : (
                    <a href={attachmentUrl} target='_blank' rel='noopener noreferrer' className='chat-attachment-file'>
                        <span className='chat-attachment-type'>{fileType}</span>
                        <span className='chat-attachment-name'>{attachmentName || 'Attachment'}</span>
                    </a>
                )
            )}
            {message && <div className='chat-you-text'>{message}</div>}
        </div>
    );
}

export default ChatBubble;
