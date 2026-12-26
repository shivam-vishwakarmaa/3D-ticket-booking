import { OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import { Vector3 } from 'three';
import { STAGE } from './dimensions';
import { Ground } from './Ground';
import { Stage } from './Stage';

const LOOK_AT = new Vector3(0, 4, -14);
const CAMERA_START = new Vector3(46, 38, 62);
/** Tall, narrow screens see less from side to side, so start further back. */
const PORTRAIT_PULL_BACK = 1.55;

export default function VenueScene() {
  return (
    <Canvas
      // Draw a frame only when something changes, so an idle page costs no battery.
      frameloop="demand"
      // Very dense phone screens would otherwise draw up to nine times the pixels.
      dpr={[1, 2]}
      camera={{ position: CAMERA_START, fov: 45, near: 0.1, far: 600 }}
      onCreated={({ camera, size }) => {
        if (size.width < size.height) {
          camera.position.sub(LOOK_AT).multiplyScalar(PORTRAIT_PULL_BACK).add(LOOK_AT);
        }
      }}
      role="img"
      aria-label="3D view of the arena, with the stage at the far end of an oval floor"
    >
      <color attach="background" args={['#10131c']} />
      <fog attach="fog" args={['#10131c', 150, 320]} />

      <hemisphereLight args={['#aebcff', '#2a2433', 1.6]} />
      <directionalLight position={[40, 70, 50]} intensity={1.2} />
      <pointLight
        position={[0, STAGE.rigHeight - 3, STAGE.z + 4]}
        color="#ffcf8a"
        intensity={1400}
        distance={90}
      />

      <Ground />
      <Stage />

      <OrbitControls
        target={LOOK_AT}
        enablePan={false}
        minDistance={25}
        maxDistance={160}
        // Stop just above the horizon so the camera never goes underground.
        maxPolarAngle={Math.PI / 2 - 0.05}
      />
    </Canvas>
  );
}
