import { useEffect, useState } from 'react';

const URGENT_SECONDS = 30;

interface CountdownProps {
  expiresAt: number;
  onTimeUp: () => void;
}

/** Works out the time left from the clock, so a slow page never runs behind. */
export function Countdown({ expiresAt, onTimeUp }: CountdownProps) {
  const [now, setNow] = useState(Date.now);
  const remaining = Math.max(expiresAt - now, 0);
  const seconds = Math.ceil(remaining / 1000);
  const isUrgent = seconds <= URGENT_SECONDS;

  useEffect(() => {
    if (remaining === 0) {
      onTimeUp();
      return;
    }
    // Wake up exactly when the number on screen changes.
    const timer = setTimeout(() => setNow(Date.now()), remaining % 1000 || 1000);
    return () => clearTimeout(timer);
  }, [remaining, onTimeUp]);

  return (
    <>
      <span className={isUrgent ? 'countdown countdown-urgent' : 'countdown'} role="timer">
        {formatTime(seconds)} left
      </span>
      {/* Reading out every second would be unbearable, so announce it once. */}
      <span className="visually-hidden" aria-live="polite">
        {isUrgent && `${URGENT_SECONDS} seconds left before your seats are released`}
      </span>
    </>
  );
}

/** 95 becomes 1:35. */
function formatTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
