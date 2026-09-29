import { useEffect, useRef, useState } from 'react';

/** Counts down from `seconds` while `active`, calling onExpire once at zero. */
export function useCountdown(seconds: number, active: boolean, onExpire: () => void) {
  const [left, setLeft] = useState(seconds);
  const expire = useRef(onExpire);
  expire.current = onExpire;

  useEffect(() => {
    if (!active) return;
    setLeft(seconds);
    const end = Date.now() + seconds * 1000;
    const id = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      setLeft(remaining);
      if (remaining === 0) {
        clearInterval(id);
        expire.current();
      }
    }, 250);
    return () => clearInterval(id);
  }, [seconds, active]);

  return left;
}
