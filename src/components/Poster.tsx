import { useEffect, useRef } from 'react';
import { drawPoster, type PosterDesign } from '../concerts/poster';

const WIDTH = 640;
const HEIGHT = 320;

/** Only decoration, as the text beside it says everything important. */
export function Poster({ design }: { design: PosterDesign }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (context) drawPoster(context, WIDTH, HEIGHT, design);
  }, [design]);

  return (
    <canvas ref={canvas} className="poster" width={WIDTH} height={HEIGHT} aria-hidden="true" />
  );
}
