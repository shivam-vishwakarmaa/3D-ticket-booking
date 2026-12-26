import { FLOOR } from './dimensions';

const FLAT = [-Math.PI / 2, 0, 0] as const;

export function Ground() {
  return (
    <group>
      <mesh rotation={FLAT} position={[0, -0.05, 0]}>
        <circleGeometry args={[220, 64]} />
        <meshStandardMaterial color="#141824" roughness={1} />
      </mesh>

      {/* A unit circle scaled into the oval arena floor. */}
      <mesh rotation={FLAT} scale={[FLOOR.radiusX, FLOOR.radiusZ, 1]}>
        <circleGeometry args={[1, 96]} />
        <meshStandardMaterial color="#343b4f" roughness={0.9} />
      </mesh>
    </group>
  );
}
