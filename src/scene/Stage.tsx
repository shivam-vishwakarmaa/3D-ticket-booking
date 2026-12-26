import { useEffect, useMemo } from 'react';
import { CanvasTexture, SRGBColorSpace } from 'three';
import { drawPoster, type PosterDesign } from '../concerts/poster';
import { STAGE } from './dimensions';
import { LightBeam } from './LightBeam';

const TOWER_X = STAGE.width / 2 - 0.5;
const TOWER_Z = STAGE.depth / 2 - 0.5;

const TOWERS = [
  [-TOWER_X, -TOWER_Z],
  [TOWER_X, -TOWER_Z],
  [-TOWER_X, TOWER_Z],
  [TOWER_X, TOWER_Z],
] as const;

const BEAMS = [
  { x: -14, aimX: -24, color: '#ffb347' },
  { x: -7, aimX: -9, color: '#ff6f91' },
  { x: 0, aimX: 0, color: '#fff1d0' },
  { x: 7, aimX: 9, color: '#ff6f91' },
  { x: 14, aimX: 24, color: '#ffb347' },
] as const;

/** Everything here is positioned relative to the centre of the stage. */
export function Stage({ z, poster }: { z: number; poster: PosterDesign }) {
  const artwork = useMemo(() => createArtwork(poster), [poster]);
  useEffect(() => () => artwork.dispose(), [artwork]);

  return (
    <group position={[0, 0, z]}>
      <mesh position={[0, STAGE.height / 2, 0]}>
        <boxGeometry args={[STAGE.width, STAGE.height, STAGE.depth]} />
        <meshStandardMaterial color="#4a5168" roughness={0.6} />
      </mesh>

      {TOWERS.map(([x, z]) => (
        <mesh key={`${x},${z}`} position={[x, STAGE.rigHeight / 2, z]}>
          <boxGeometry args={[0.8, STAGE.rigHeight, 0.8]} />
          <meshStandardMaterial color="#6b738c" metalness={0.4} roughness={0.5} />
        </mesh>
      ))}

      <mesh position={[0, STAGE.rigHeight, 0]}>
        <boxGeometry args={[STAGE.width + 2, 0.8, STAGE.depth + 2]} />
        <meshStandardMaterial color="#2b3144" roughness={0.8} />
      </mesh>

      <Screen artwork={artwork} width={22} height={11} position={[0, 8.6, -7.5]} />
      <Screen artwork={artwork} width={9} height={7} position={[-24, 9, 2]} turn={0.3} />
      <Screen artwork={artwork} width={9} height={7} position={[24, 9, 2]} turn={-0.3} />

      {BEAMS.map(({ x, aimX, color }) => (
        <LightBeam
          key={x}
          from={[x, STAGE.rigHeight - 0.6, TOWER_Z]}
          to={[aimX, 0, 34]}
          color={color}
        />
      ))}
    </group>
  );
}

interface ScreenProps {
  artwork: CanvasTexture;
  width: number;
  height: number;
  position: [x: number, y: number, z: number];
  turn?: number;
}

function Screen({ artwork, width, height, position, turn = 0 }: ScreenProps) {
  return (
    <group position={position} rotation={[0, turn, 0]}>
      <mesh>
        <boxGeometry args={[width + 0.6, height + 0.6, 0.4]} />
        <meshStandardMaterial color="#0b0d14" />
      </mesh>
      <mesh position={[0, 0, 0.25]}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial map={artwork} toneMapped={false} />
      </mesh>
    </group>
  );
}

/** The concert's poster, as a picture that can be put on the screens. */
function createArtwork(poster: PosterDesign): CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  if (context) drawPoster(context, canvas.width, canvas.height, poster);

  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
