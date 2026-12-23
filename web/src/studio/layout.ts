import { useEffect, useState, type RefObject } from 'react';
import type { Layout } from '../types';

/**
 * Picks the layout from the size of the stage:
 * - studio: large windows show the whole wardrobe beside the model.
 * - portrait: narrower than 4:5. The dock spans the lower edge.
 * - landscape: the dock is centred on the lower edge.
 * - side: landscape but less than 560px tall. The dock becomes a column on the right, so the avatar keeps the height.
 */
export function useStageLayout(stageRef: RefObject<HTMLElement | null>): Layout {
  const [layout, setLayout] = useState<Layout>('landscape');
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const update = () => {
      const { clientWidth: width, clientHeight: height } = stage;
      if (!width || !height) return;
      setLayout(width >= 980 && height >= 610 ? 'studio'
        : width / height < 0.8 ? 'portrait' : height < 560 ? 'side' : 'landscape');
    };
    const observer = new ResizeObserver(update);
    observer.observe(stage);
    update();
    return () => observer.disconnect();
  }, [stageRef]);
  return layout;
}

/** Space in px that the dock covers on the mirror. The avatar is framed in what is left. */
export interface DockInset {
  bottom: number;
  right: number;
}

// Distance kept between the dock and the avatar's feet (or side).
const DOCK_MARGIN = 24;

/** Measures the dock, and measures again whenever it changes size. */
export function useDockInset(dockRef: RefObject<HTMLElement | null>, layout: Layout): DockInset {
  const [inset, setInset] = useState<DockInset>({ bottom: 196, right: 0 });
  useEffect(() => {
    const dock = dockRef.current;
    if (!dock) return;
    const measure = () => {
      // In the side layout the dock covers the right edge. Otherwise it covers the bottom edge.
      if (layout === 'studio') {
        setInset({ bottom: 76, right: dock.offsetWidth });
        return;
      }
      setInset(layout === 'side' ? { bottom: 20, right: dock.offsetWidth + DOCK_MARGIN } : { bottom: dock.offsetHeight + DOCK_MARGIN, right: 0 });
    };
    const observer = new ResizeObserver(measure);
    observer.observe(dock);
    measure();
    return () => observer.disconnect();
  }, [dockRef, layout]);
  return inset;
}
