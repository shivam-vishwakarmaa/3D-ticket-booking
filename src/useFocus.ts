import { useCallback, useEffect, useRef } from 'react';
import type { View } from './view';

/** The panel of the current view. Every view has exactly one. */
export const VIEW_PANEL_ID = 'view-panel';

function focusViewPanel() {
  document.getElementById(VIEW_PANEL_ID)?.focus();
}

/**
 * Keeps keyboard and screen reader users from being sent back to the top of the
 * page. That happens whenever the focused element disappears, which it does all
 * the time here: panels swap, seats leave the list and messages get dismissed.
 *
 * Returns a function to call after something closes.
 */
export function useFocus(view: View): () => void {
  const lastFocused = useRef<Element | null>(null);
  const previousView = useRef(view);

  const rescueFocus = useCallback(() => {
    // The browser gives the focus to the body when its element is removed. An
    // element that was only hidden can keep it for a moment longer.
    const { activeElement, body } = document;
    const element = activeElement === body ? lastFocused.current : activeElement;
    if (element && !(element.isConnected && element.checkVisibility())) focusViewPanel();
  }, []);

  useEffect(() => {
    const remember = (event: FocusEvent) => {
      lastFocused.current = event.target as Element;
    };
    document.addEventListener('focusin', remember);
    return () => document.removeEventListener('focusin', remember);
  }, []);

  // A new view starts at its panel, so a screen reader says what it shows. The
  // first one does not, because a page should start at its top.
  useEffect(() => {
    if (previousView.current !== view) focusViewPanel();
    previousView.current = view;
  }, [view]);

  // After any change on the page, check that the focus survived it.
  useEffect(rescueFocus);

  return rescueFocus;
}
