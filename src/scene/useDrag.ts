import { useThree } from '@react-three/fiber';
import { useEffect, useRef } from 'react';

/** Reports how far the pointer moved, in pixels, while pressed on the scene. */
export function useDrag(onDrag: (dx: number, dy: number) => void) {
  const canvas = useThree((state) => state.gl.domElement);
  // Keeps the listeners in place while the function changes on each render.
  const latest = useRef(onDrag);
  useEffect(() => {
    latest.current = onDrag;
  });

  useEffect(() => {
    let last: { id: number; x: number; y: number } | null = null;

    const start = (event: PointerEvent) => {
      // Ignore a second finger, so two touches do not fight over the view.
      last ??= { id: event.pointerId, x: event.clientX, y: event.clientY };
    };
    const move = (event: PointerEvent) => {
      if (event.pointerId !== last?.id) return;
      latest.current(event.clientX - last.x, event.clientY - last.y);
      last = { id: event.pointerId, x: event.clientX, y: event.clientY };
    };
    const end = (event: PointerEvent) => {
      if (event.pointerId === last?.id) last = null;
    };

    canvas.addEventListener('pointerdown', start);
    // On the window, so a drag still ends if the pointer leaves the canvas.
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    return () => {
      canvas.removeEventListener('pointerdown', start);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
    };
  }, [canvas]);
}
