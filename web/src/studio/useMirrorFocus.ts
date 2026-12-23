import { useCallback, useEffect, useRef, useState } from 'react';

/** Give movement the full mirror while the controls are idle. Explicit focus stays on until dismissed. */
export function useMirrorFocus(automatic: boolean) {
  const [manual, setManual] = useState(false);
  const [idle, setIdle] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const wake = useCallback(() => {
    window.clearTimeout(timer.current);
    setIdle(false);
    if (automatic && !manual) timer.current = window.setTimeout(() => setIdle(true), 6000);
  }, [automatic, manual]);

  useEffect(() => {
    wake();
    if (!automatic || manual) return;
    const events = ['pointermove', 'wheel', 'keydown', 'focusin'] as const;
    for (const event of events) window.addEventListener(event, wake, { passive: true });
    return () => {
      for (const event of events) window.removeEventListener(event, wake);
      window.clearTimeout(timer.current);
    };
  }, [automatic, manual, wake]);

  const setFocus = useCallback((on: boolean) => {
    setManual(on);
    if (!on) wake();
  }, [wake]);
  return { focus: manual || (automatic && idle), setFocus };
}
