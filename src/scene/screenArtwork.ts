import { CanvasTexture, SRGBColorSpace } from 'three';

/** Draws the picture shown on the stage screens, so no image files are needed. */
export function createScreenArtwork(): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;

  const context = canvas.getContext('2d');
  if (context) {
    const sky = context.createLinearGradient(0, 0, 0, canvas.height);
    sky.addColorStop(0, '#1b2a6b');
    sky.addColorStop(0.55, '#d6456b');
    sky.addColorStop(1, '#ffb347');
    context.fillStyle = sky;
    context.fillRect(0, 0, canvas.width, canvas.height);

    context.strokeStyle = 'rgba(255, 244, 220, 0.75)';
    context.lineWidth = 10;
    for (let radius = 60; radius <= 620; radius += 56) {
      context.beginPath();
      context.arc(canvas.width / 2, canvas.height, radius, Math.PI, 0);
      context.stroke();
    }
  }

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
