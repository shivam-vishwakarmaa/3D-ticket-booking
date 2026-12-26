import { Component, type ReactNode } from 'react';

interface SceneBoundaryProps {
  children: ReactNode;
}

/**
 * Keeps the rest of the page working when the 3D scene cannot run, for example
 * on an old device or when its code fails to load. Seats can still be browsed,
 * found and booked without it. Only a class component can catch these errors.
 */
export class SceneBoundary extends Component<SceneBoundaryProps, { hasFailed: boolean }> {
  override state = { hasFailed: false };

  static getDerivedStateFromError() {
    return { hasFailed: true };
  }

  override render() {
    if (!this.state.hasFailed) return this.props.children;
    return (
      <div className="scene-failed" role="alert">
        <p>The 3D view cannot run on this device.</p>
        <p>You can still use “Find the best seats” and “Browse by section” to book.</p>
      </div>
    );
  }
}
