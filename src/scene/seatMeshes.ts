import {
  BoxGeometry,
  type BufferGeometry,
  type Color,
  DoubleSide,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  LOD,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SeatLayout } from '../venue/types';

/** Beyond this, in metres, a chair is only a few pixels wide. */
const SIMPLE_CHAIR_DISTANCE = 45;

export interface SeatMeshes {
  group: Group;
  /** Colours every seat, and sends only the sections that changed. */
  paint: (colorOf: (seat: number) => Color) => void;
  dispose: () => void;
}

/** Finds the seat that was clicked, or null if it was something else. */
export function clickedSeat(object: Object3D, instanceId: number | undefined): number | null {
  const { firstSeat } = object.userData as { firstSeat?: number };
  return firstSeat === undefined || instanceId === undefined ? null : firstSeat + instanceId;
}

/**
 * Draws each section with a single call. Splitting the seats by section lets
 * the graphics card skip the sections that are out of view, and draw simpler
 * chairs in the ones that are far away.
 */
export function createSeatMeshes(layout: SeatLayout): SeatMeshes {
  const chair = createChair();
  const simpleChair = createSimpleChair();
  const material = new MeshStandardMaterial({ roughness: 0.7 });
  // Flat shapes are seen from behind too.
  const simpleMaterial = new MeshStandardMaterial({ roughness: 0.7, side: DoubleSide });

  const group = new Group();
  const sections = findSections(layout).map(({ firstSeat, count }) => {
    const centre = findCentre(layout, firstSeat, count);
    const near = new InstancedMesh(chair, material, count);
    placeSeats(near, layout, firstSeat, centre);
    near.instanceColor = new InstancedBufferAttribute(new Float32Array(count * 3), 3);
    near.userData.firstSeat = firstSeat;

    // Both share the same positions and colours, so nothing is stored twice.
    const far = new InstancedMesh(simpleChair, simpleMaterial, 0);
    far.count = count;
    far.instanceMatrix = near.instanceMatrix;
    far.instanceColor = near.instanceColor;
    near.computeBoundingSphere();
    far.boundingSphere = near.boundingSphere;

    // The renderer picks a level for each camera, so split views work as well.
    const levels = new LOD();
    levels.addLevel(near, 0);
    levels.addLevel(far, SIMPLE_CHAIR_DISTANCE);
    levels.position.copy(centre);
    // Clicks always use the detailed chairs. Otherwise each would count twice.
    levels.raycast = () => {};
    far.raycast = () => {};
    group.add(levels);

    return { firstSeat, count, colors: near.instanceColor };
  });

  return {
    group,

    paint(colorOf) {
      for (const { firstSeat, count, colors } of sections) {
        let hasChanged = false;
        for (let i = 0; i < count; i++) {
          const { r, g, b } = colorOf(firstSeat + i);
          // The array rounds its values, so compare with rounded ones.
          if (
            colors.array[i * 3] === Math.fround(r) &&
            colors.array[i * 3 + 1] === Math.fround(g) &&
            colors.array[i * 3 + 2] === Math.fround(b)
          ) {
            continue;
          }
          colors.setXYZ(i, r, g, b);
          hasChanged = true;
        }
        if (hasChanged) colors.needsUpdate = true;
      }
    },

    dispose() {
      group.traverse((object) => {
        if (object instanceof InstancedMesh) object.dispose();
      });
      for (const resource of [chair, simpleChair, material, simpleMaterial]) resource.dispose();
    },
  };
}

/** The seats of a section are next to each other in the layout. */
function findSections({ rows }: SeatLayout) {
  const sections: { name: string; firstSeat: number; count: number }[] = [];
  for (const { section: name, firstSeat, seatCount } of rows) {
    const last = sections.at(-1);
    if (last?.name === name) last.count += seatCount;
    else sections.push({ name, firstSeat, count: seatCount });
  }
  return sections;
}

function findCentre({ positions }: SeatLayout, firstSeat: number, count: number): Vector3 {
  const centre = new Vector3();
  const seat = new Vector3();
  for (let i = firstSeat; i < firstSeat + count; i++) {
    centre.add(seat.fromArray(positions, i * 3));
  }
  return centre.divideScalar(count);
}

function placeSeats(
  mesh: InstancedMesh,
  { positions, yaws }: SeatLayout,
  firstSeat: number,
  centre: Vector3,
) {
  const placement = new Object3D();
  for (let i = 0; i < mesh.count; i++) {
    placement.position.fromArray(positions, (firstSeat + i) * 3).sub(centre);
    placement.rotation.y = yaws[firstSeat + i]!;
    placement.updateMatrix();
    mesh.setMatrixAt(i, placement.matrix);
  }
}

/** The order in which BoxGeometry lists its faces. */
const FACES = ['right', 'left', 'top', 'bottom', 'back', 'front'] as const;
const INDICES_PER_FACE = 6;

/**
 * A chair that stands on y = 0 and faces -z. The faces that nobody can see are
 * left out, which saves a quarter of the work for every seat.
 */
function createChair(): BufferGeometry {
  const base = withoutFaces(new BoxGeometry(0.46, 0.08, 0.42), 'bottom', 'back');
  const back = withoutFaces(new BoxGeometry(0.46, 0.5, 0.07), 'bottom');
  return merge(base.translate(0, 0.42, 0), back.translate(0, 0.67, 0.2));
}

/** The same chair as two flat shapes: 4 triangles instead of 18. */
function createSimpleChair(): BufferGeometry {
  const base = new PlaneGeometry(0.46, 0.42).rotateX(-Math.PI / 2);
  // Turned to face the front, like the front of the detailed chair's back.
  const back = new PlaneGeometry(0.46, 0.5).rotateY(Math.PI);
  return merge(base.translate(0, 0.46, 0), back.translate(0, 0.67, 0.17));
}

function withoutFaces(box: BoxGeometry, ...hidden: (typeof FACES)[number][]): BoxGeometry {
  const indices = [...box.getIndex()!.array];
  box.setIndex(
    indices.filter((_, i) => !hidden.includes(FACES[Math.floor(i / INDICES_PER_FACE)]!)),
  );
  box.clearGroups();
  return box;
}

function merge(...parts: BufferGeometry[]): BufferGeometry {
  const merged = mergeGeometries(parts);
  for (const part of parts) part.dispose();
  return merged;
}
