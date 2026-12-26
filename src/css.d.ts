import 'react';

// Allows CSS variables, such as --seat-color, in the style attribute.
declare module 'react' {
  interface CSSProperties {
    [variable: `--${string}`]: string | number | undefined;
  }
}
