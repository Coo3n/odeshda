import { useEffect, useReducer, useState } from 'react';
import { DEMO_OUTFIT } from '../data/demoWardrobe';
import type { Outfit } from '../types';
import { editLooks } from './outfitHistory';
import { usePoseReplay } from '../pose/usePoseReplay';

type Comparison = 'auto' | 'previous' | 'current' | null;

// The active look is never overwritten by playback. In live mode the two outfits
// change at the loop boundary, so each follows exactly the same motion.
export function useLooks() {
  const [looks, dispatch] = useReducer(editLooks, { current: DEMO_OUTFIT, previous: null });
  const [comparison, compare] = useState<Comparison>(null);
  const [cycle, setCycle] = useState(0);
  const tracking = usePoseReplay();
  const { canReplay, replayCycle, replaying, toggleReplay } = tracking;
  const auto = comparison === 'auto';
  const showingPrevious = comparison === 'previous' || (auto && (replaying ? replayCycle : cycle) % 2 === 0);
  const outfit = showingPrevious && looks.previous || looks.current;

  useEffect(() => {
    if (!auto || replaying) return;
    const timer = window.setInterval(() => setCycle(n => n + 1), 3000);
    return () => clearInterval(timer);
  }, [auto, replaying]);

  const finish = () => {
    compare(null);
    // A standalone replay can continue while the user changes clothes.
    if (comparison && replaying) toggleReplay();
  };

  function show(mode: Comparison) {
    if (!mode) return finish();
    if (!looks.previous) return;
    if (mode === 'auto') {
      setCycle(0);
      if (canReplay && !replaying) toggleReplay();
    }
    compare(mode);
  }

  return {
    ...tracking, outfit, canUndo: !!looks.previous, comparison, show, showingPrevious,
    change(changes: Partial<Outfit>) {
      dispatch({ type: 'wear', changes, fromPrevious: showingPrevious });
      finish();
    },
    undo() {
      dispatch({ type: 'undo' });
      finish();
    },
    forget(id: string) {
      dispatch({ type: 'forget', id });
      finish();
    },
  };
}
