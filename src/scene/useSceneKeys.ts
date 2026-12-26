import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';

/** Which way to turn or zoom: each part is -1, 0 or 1. */
export interface SceneKey {
  right: number;
  up: number;
  closer: number;
}

const KEYS: Record<string, SceneKey> = {
  ArrowLeft: { right: -1, up: 0, closer: 0 },
  ArrowRight: { right: 1, up: 0, closer: 0 },
  ArrowUp: { right: 0, up: 1, closer: 0 },
  ArrowDown: { right: 0, up: -1, closer: 0 },
  '+': { right: 0, up: 0, closer: 1 },
  // The same key as + on many keyboards, without Shift.
  '=': { right: 0, up: 0, closer: 1 },
  '-': { right: 0, up: 0, closer: -1 },
};

/** Listens for turning and zooming keys while the 3D scene has the focus. */
export function useSceneKeys(onKey: (key: SceneKey) => void) {
  // The element around the canvas, which is the one that takes the focus.
  const element = useThree((state) => state.events.connected) as HTMLElement | undefined;
  const latest = useRef(onKey);
  useEffect(() => {
    latest.current = onKey;
  });

  useEffect(() => {
    if (!element) return;
    const handle = (event: KeyboardEvent) => {
      const key = KEYS[event.key];
      // Leave browser shortcuts alone, such as Ctrl and + to enlarge the page.
      if (!key || event.ctrlKey || event.metaKey || event.altKey) return;
      event.preventDefault();
      latest.current(key);
    };
    element.addEventListener('keydown', handle);
    return () => element.removeEventListener('keydown', handle);
  }, [element]);
}
