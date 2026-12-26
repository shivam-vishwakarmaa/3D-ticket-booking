import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  ConeGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Quaternion,
  Vector3,
} from 'three';

type Point = readonly [x: number, y: number, z: number];

interface LightBeamProps {
  from: Point;
  to: Point;
  color: string;
  radius?: number;
}

const DOWN = new Vector3(0, -1, 0);

/** A visible shaft of light. It is only a glowing cone and does not light the scene. */
export function LightBeam({ from, to, color, radius = 3 }: LightBeamProps) {
  const [fromX, fromY, fromZ] = from;
  const [toX, toY, toZ] = to;

  const { length, rotation } = useMemo(() => {
    const direction = new Vector3(toX - fromX, toY - fromY, toZ - fromZ);
    const length = direction.length();
    return {
      length,
      rotation: new Quaternion().setFromUnitVectors(DOWN, direction.normalize()),
    };
  }, [fromX, fromY, fromZ, toX, toY, toZ]);

  const geometry = useMemo(() => createFadingCone(radius, length), [radius, length]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <group position={from} quaternion={rotation}>
      {/* Cones are centred on their middle, so shift down to put the tip at the lamp. */}
      {/* Clicks pass through, because a beam of light should not block a seat. */}
      <mesh geometry={geometry} position={[0, -length / 2, 0]} raycast={() => null}>
        <meshBasicMaterial
          color={color}
          vertexColors
          transparent
          opacity={0.22}
          blending={AdditiveBlending}
          side={DoubleSide}
          depthWrite={false}
          fog={false}
        />
      </mesh>
    </group>
  );
}

/**
 * An open cone that is white at the tip and black at the wide end.
 * Additive blending adds the colour to what is behind it, and adding black
 * changes nothing, so the beam fades out smoothly.
 */
function createFadingCone(radius: number, length: number): ConeGeometry {
  const geometry = new ConeGeometry(radius, length, 32, 1, true);
  const positions = geometry.getAttribute('position');
  const colors: number[] = [];

  for (let i = 0; i < positions.count; i++) {
    const brightness = positions.getY(i) > 0 ? 1 : 0;
    colors.push(brightness, brightness, brightness);
  }

  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3));
  return geometry;
}
