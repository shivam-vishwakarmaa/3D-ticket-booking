import { useEffect, useMemo } from 'react';
import { DoubleSide } from 'three';
import type { Oval, StandConfig } from '../venue/types';
import { createStandGeometry } from './standGeometry';

interface StandProps {
  floor: Oval;
  stand: StandConfig;
}

export function Stand({ floor, stand }: StandProps) {
  const geometry = useMemo(() => createStandGeometry(floor, stand), [floor, stand]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <mesh geometry={geometry}>
      <meshStandardMaterial color="#3a4056" roughness={0.95} flatShading side={DoubleSide} />
    </mesh>
  );
}
