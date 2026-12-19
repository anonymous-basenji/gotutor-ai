import { useEffect, useRef } from 'react';
import './InactivityModal.css';

interface InactivityModalProps {
  isOpen: boolean;
  secondsRemaining: number;
  onStaySignedIn: () => void;
  onSignOut: () => void;
}

export function InactivityModal({
  isOpen,
  secondsRemaining,
  onStaySignedIn,
  onSignOut,
}: InactivityModalProps) {
  const ref = useRef<HTMLDialogElement>(null);

  // showModal() traps focus and puts the page behind a backdrop.
  useEffect(() => {
    const dialog = ref.current;
    if (isOpen && !dialog?.open) dialog?.showModal();
    if (!isOpen && dialog?.open) dialog.close();
  }, [isOpen]);

  const minutes = Math.floor(secondsRemaining / 60);
  const seconds = secondsRemaining % 60;
  const formattedTime = `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;

  return (
    <dialog
      ref={ref}
      className="inactivity-modal"
      aria-labelledby="inactivity-title"
      aria-describedby="inactivity-text"
      // Escape counts as staying signed in, so the dialog never closes with the timer still running.
      onCancel={(e) => {
        e.preventDefault();
        onStaySignedIn();
      }}
    >
      <h2 id="inactivity-title">Are you still there?</h2>
      <p id="inactivity-text">
        You've been inactive for a while. For your security, you'll be signed out in{' '}
        <b className="inactivity-time">{formattedTime}</b>.
      </p>
      <div className="inactivity-actions">
        <button type="button" onClick={onSignOut}>Sign out now</button>
        <button type="button" className="inactivity-stay" onClick={onStaySignedIn} autoFocus>
          Stay signed in
        </button>
      </div>
    </dialog>
  );
}

export default InactivityModal;
