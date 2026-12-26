export type Pattern = 'arcs' | 'rays' | 'waves' | 'moons' | 'stripes' | 'rain';

export interface PosterDesign {
  pattern: Pattern;
  /** Top, middle and bottom of the background. */
  background: readonly [string, string, string];
  ink: string;
}

/**
 * Draws a concert's artwork. The same picture is used on its card and on the
 * stage screens in 3D, and no image files are needed for either.
 */
export function drawPoster(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  { pattern, background, ink }: PosterDesign,
) {
  const sky = context.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, background[0]);
  sky.addColorStop(0.55, background[1]);
  sky.addColorStop(1, background[2]);
  context.fillStyle = sky;
  context.fillRect(0, 0, width, height);

  context.strokeStyle = ink;
  context.fillStyle = ink;
  context.lineWidth = height * 0.02;
  PATTERNS[pattern](context, width, height);
}

type Draw = (context: CanvasRenderingContext2D, width: number, height: number) => void;

const PATTERNS: Record<Pattern, Draw> = {
  arcs(context, width, height) {
    for (let radius = height * 0.12; radius < height * 1.25; radius += height * 0.11) {
      context.beginPath();
      context.arc(width / 2, height, radius, Math.PI, 0);
      context.stroke();
    }
  },

  rays(context, width, height) {
    const count = 14;
    for (let i = 0; i < count; i++) {
      const angle = Math.PI + (Math.PI * i) / count;
      const end = angle + (Math.PI / count) * 0.45;
      context.beginPath();
      context.moveTo(width / 2, height);
      context.lineTo(width / 2 + Math.cos(angle) * width, height + Math.sin(angle) * width);
      context.lineTo(width / 2 + Math.cos(end) * width, height + Math.sin(end) * width);
      context.fill();
    }
  },

  waves(context, width, height) {
    for (let y = height * 0.15; y < height; y += height * 0.12) {
      context.beginPath();
      for (let x = 0; x <= width; x += 4) {
        const swing = Math.sin((x / width) * Math.PI * 4 + y * 0.05) * height * 0.05;
        if (x === 0) context.moveTo(x, y + swing);
        else context.lineTo(x, y + swing);
      }
      context.stroke();
    }
  },

  moons(context, width, height) {
    const count = 5;
    for (let i = 0; i < count; i++) {
      const x = (width * (i + 0.5)) / count;
      const radius = height * 0.15;
      // From a thin moon to a full one.
      const shadow = radius * (1 - (2 * (i + 1)) / count);
      context.beginPath();
      context.arc(x, height / 2, radius, -Math.PI / 2, Math.PI / 2);
      context.ellipse(
        x,
        height / 2,
        Math.abs(shadow),
        radius,
        0,
        Math.PI / 2,
        -Math.PI / 2,
        shadow > 0,
      );
      context.fill();
    }
  },

  stripes(context, width, height) {
    for (let i = 0; i < 9; i++) {
      const tall = height * (0.25 + 0.6 * Math.abs(Math.sin(i * 1.3 + 0.6)));
      context.fillRect(width * (0.1 + i * 0.09), (height - tall) / 2, width * 0.04, tall);
    }
  },

  rain(context, width, height) {
    for (let row = 0; row < 7; row++) {
      for (let column = 0; column < 16; column++) {
        const x = (width * (column + (row % 2) / 2)) / 15;
        const y = (height * row) / 6;
        context.beginPath();
        context.moveTo(x, y);
        context.lineTo(x - height * 0.03, y + height * 0.09);
        context.stroke();
      }
    }
  },
};
