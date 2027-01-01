import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DoubleSide,
  AdditiveBlending,
  Euler,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  LatheGeometry,
  Material,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  Quaternion,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
  Vector3,
} from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { BOARD_COLOR, STRUCTURE_COLOR, TERRAIN_COLOR } from "@/design/board-palette";
import type { Hex } from "@/game/types";
import { HEX_RADIUS, TERRAIN_HEIGHT, layoutHexes } from "./layout";

export interface BoardState {
  cubes: Record<number, string>;
  discs: Record<number, string[]>;
  playerColor: Record<string, string>;
  shade: Set<number> | null;
  highlight: Set<number> | null;
  selected: number | null;
  habitatId: number | null;
}

type Placement = { hex: number; color: string; matrix: Matrix4 };

const DROP_MS = 450;
const DROP_HEIGHT = 2.4;

/** The same hex always gets the same trees and rocks. */
function noise(hexId: number, salt: number): number {
  const n = Math.sin(hexId * 127.1 + salt * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function place(x: number, y: number, z: number, scale: number | [number, number, number] = 1, turn = 0): Matrix4 {
  const size = typeof scale === "number" ? new Vector3(scale, scale, scale) : new Vector3(...scale);
  return new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(new Euler(0, turn, 0)), size);
}

function hexSolid(profile: [number, number][]): BufferGeometry {
  const lathe = new LatheGeometry(
    profile.map(([r, y]) => new Vector2(r, y)),
    6,
  );
  const flat = lathe.toNonIndexed();
  flat.computeVertexNormals();
  lathe.dispose();
  return flat;
}

function hexTile(radius: number): BufferGeometry {
  return hexSolid([
    [0, 0],
    [radius, 0],
    [radius, 0.93],
    [radius - 0.05, 1],
    [0, 1],
  ]);
}

function hexRing(inner: number, outer: number, height: number): BufferGeometry {
  return hexSolid([
    [inner, 0],
    [outer, 0],
    [outer, height],
    [inner, height],
    [inner, 0],
  ]);
}

/** Bear territory: three dashes along each side. */
function hexDashes(radius: number): BufferGeometry {
  const apothem = (radius * Math.sqrt(3)) / 2;
  const parts: BufferGeometry[] = [];
  for (let side = 0; side < 6; side++) {
    for (const along of [-1, 0, 1]) {
      const dash = new BoxGeometry(radius * 0.2, 0.05, 0.07);
      dash.translate((along * radius) / 3, 0.025, apothem);
      dash.rotateY((Math.PI / 3) * side + Math.PI / 6);
      parts.push(dash);
    }
  }
  return merge(parts);
}

function merge(parts: BufferGeometry[]): BufferGeometry {
  const plain = parts.map((part) => (part.index ? part.toNonIndexed() : part));
  const merged = mergeGeometries(plain);
  if (!merged) throw new Error("Board shapes could not be merged");
  for (const part of [...parts, ...plain]) part.dispose();
  return merged;
}

/** A two-storey shophouse. The roof carries the building color, since that is what shows from above. */
function shophouseShape(): { roof: BufferGeometry; walls: BufferGeometry; arcade: BufferGeometry } {
  const walls = new BoxGeometry(0.5, 0.42, 0.38);
  walls.translate(0, 0.21, 0);
  const outline = new Shape();
  outline.moveTo(-0.32, 0);
  outline.lineTo(0.32, 0);
  outline.lineTo(0, 0.22);
  outline.closePath();
  const roof = new ExtrudeGeometry(outline, { depth: 0.44, bevelEnabled: false });
  roof.translate(0, 0.42, -0.22);
  const arcade = new BoxGeometry(0.52, 0.16, 0.08);
  arcade.translate(0, 0.08, 0.2);
  for (const part of [walls, roof, arcade]) part.rotateY(0.35);
  return { roof, walls, arcade };
}

/** A tall HDB slab. The whole block carries the building color. */
function hdbShape(): { body: BufferGeometry; roof: BufferGeometry; bands: BufferGeometry } {
  const body = new BoxGeometry(0.4, 0.92, 0.28);
  body.translate(0, 0.46, 0);
  const roof = new BoxGeometry(0.46, 0.07, 0.34);
  roof.translate(0, 0.955, 0);
  const bands = merge(
    [0.22, 0.4, 0.58, 0.76].map((y) => {
      const band = new BoxGeometry(0.42, 0.028, 0.3);
      band.translate(0, y, 0);
      return band;
    }),
  );
  for (const part of [body, roof, bands]) part.rotateY(0.28);
  return { body, roof, bands };
}

function rainTreeShape(): { trunk: BufferGeometry; crown: BufferGeometry } {
  const trunk = new CylinderGeometry(0.03, 0.045, 0.18, 5);
  trunk.translate(0, 0.09, 0);
  const crown = new SphereGeometry(0.2, 8, 6);
  crown.scale(1.25, 0.42, 1.25);
  crown.translate(0, 0.26, 0);
  return { trunk, crown };
}

function mangroveShape(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  const roots: [number, number, number][] = [
    [-0.06, 0.16, 0.03],
    [0.05, 0.18, -0.02],
    [0.01, 0.14, 0.06],
    [-0.02, 0.15, -0.05],
  ];
  for (const [x, height, z] of roots) {
    const root = new CylinderGeometry(0.012, 0.02, height, 4);
    root.translate(x, height / 2, z);
    parts.push(root);
  }
  const canopy = new SphereGeometry(0.11, 6, 5);
  canopy.scale(1.2, 0.55, 1.2);
  canopy.translate(0, 0.22, 0);
  parts.push(canopy);
  return merge(parts);
}

/** Spots at the sides and back of a hex, leaving the middle and front free for pieces. */
const SIDE_SPOTS: [number, number][] = [
  [-0.55, 0.02],
  [0.55, 0.02],
  [-0.46, -0.4],
  [0.46, -0.4],
];
const BACK_SPOT: [number, number] = [0, -0.6];

/** Up to three discs in a front row, the rest behind them. */
function discSpot(index: number, count: number): [number, number] {
  const front = Math.min(count, 3);
  if (index < front) return [(index - (front - 1) / 2) * 0.46, 0.42];
  return [(index - front - (count - front - 1) / 2) * 0.46, -0.02];
}

/** Everything standing on the table. It knows nothing about cameras or input. */
export class BoardModel {
  readonly group = new Group();
  readonly spots: { x: number; z: number }[];
  /** Raycast against this one. Its instance ids are positions in `hexes`. */
  readonly tiles: InstancedMesh;

  private readonly tinted: { mesh: InstancedMesh; hexIds: number[]; colors: Color[] }[] = [];
  private readonly pieces = new Map<string, Object3D>();
  private readonly drops = new Map<Object3D, { from: number; land: number }>();
  private readonly owned: (BufferGeometry | Material)[] = [];
  private readonly solid: MeshStandardMaterial;
  private readonly glow: InstancedMesh;
  private readonly glowMaterial: MeshBasicMaterial;
  private readonly selectedRing: Mesh;
  private readonly hoverRing: Mesh;
  private readonly beacon: Group;
  private readonly pieceShapes: { cube: BufferGeometry; cubeRim: BufferGeometry; disc: BufferGeometry; discRim: BufferGeometry };
  private readonly pieceMaterials = new Map<string, MeshStandardMaterial>();
  private readonly indexOf = new Map<number, number>();
  private ready = false;

  constructor(private readonly hexes: Hex[]) {
    this.spots = layoutHexes(hexes);
    hexes.forEach((hex, index) => this.indexOf.set(hex.id, index));
    this.solid = this.own(new MeshStandardMaterial({ roughness: 0.82, flatShading: true }));

    this.addSea();
    this.tiles = this.addGround();
    this.addScenery();
    this.addTerritories();
    this.addStructures();

    this.glowMaterial = this.own(new MeshBasicMaterial({ color: BOARD_COLOR.glow, transparent: true }));
    this.glow = new InstancedMesh(this.own(hexRing(0.86, 0.975, 0.07)), this.glowMaterial, hexes.length);
    this.glow.count = 0;
    this.glow.frustumCulled = false;
    this.selectedRing = this.ring(BOARD_COLOR.selected, 1);
    this.hoverRing = this.ring(BOARD_COLOR.selected, 0.55);
    this.beacon = this.makeBeacon();
    this.group.add(this.glow, this.selectedRing, this.hoverRing, this.beacon);

    const discRim = new CylinderGeometry(0.24, 0.24, 0.05, 24);
    discRim.translate(0, 0.025, 0);
    const disc = new CylinderGeometry(0.195, 0.195, 0.15, 24);
    disc.translate(0, 0.075, 0);
    const cubeRim = new BoxGeometry(0.62, 0.05, 0.62);
    cubeRim.translate(0, 0.025, 0);
    const cube = new RoundedBoxGeometry(0.52, 0.52, 0.52, 2, 0.06);
    cube.translate(0, 0.28, 0);
    this.pieceShapes = { cube, cubeRim, disc, discRim };
    this.owned.push(cube, cubeRim, disc, discRim);
  }

  topOf(hexId: number): number {
    return TERRAIN_HEIGHT[this.hexes[this.indexOf.get(hexId)!].terrain];
  }

  hexIdAt(instance: number): number {
    return this.hexes[instance].id;
  }

  setHover(hexId: number | null) {
    this.moveRing(this.hoverRing, hexId);
  }

  update(state: BoardState, now: number, animate: boolean) {
    const dark = new Color(BOARD_COLOR.ruledOut);
    const color = new Color();
    for (const { mesh, hexIds, colors } of this.tinted) {
      hexIds.forEach((hexId, i) => {
        color.copy(colors[i]);
        if (state.shade?.has(hexId)) color.lerp(dark, 0.64);
        mesh.setColorAt(i, color);
      });
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    let lit = 0;
    for (const hexId of state.highlight ?? []) {
      const spot = this.spots[this.indexOf.get(hexId)!];
      this.glow.setMatrixAt(lit++, place(spot.x, this.topOf(hexId), spot.z));
    }
    this.glow.count = lit;
    this.glow.instanceMatrix.needsUpdate = true;

    this.moveRing(this.selectedRing, state.selected);
    this.beacon.visible = state.habitatId !== null;
    if (state.habitatId !== null) {
      const spot = this.spots[this.indexOf.get(state.habitatId)!];
      this.beacon.position.set(spot.x, this.topOf(state.habitatId), spot.z);
    }

    this.updatePieces(state, now, animate && this.ready);
    this.ready = true;
  }

  /** Moves falling pieces and the glow. Returns whether another frame is needed. */
  tick(now: number, pulse: boolean): { moving: boolean; pulsing: boolean } {
    for (const [piece, drop] of this.drops) {
      const t = Math.min(1, (now - drop.from) / DROP_MS);
      const fall = t < 0.7 ? 1 - (t / 0.7) ** 2 : 0.09 * Math.sin(((t - 0.7) / 0.3) * Math.PI);
      piece.position.y = drop.land + DROP_HEIGHT * fall;
      if (t === 1) {
        piece.position.y = drop.land;
        this.drops.delete(piece);
      }
    }
    const pulsing = pulse && this.glow.count > 0;
    this.glowMaterial.opacity = pulsing ? 0.72 + 0.28 * Math.sin(now / 320) : 1;
    return { moving: this.drops.size > 0, pulsing };
  }

  dispose() {
    this.group.traverse((item) => {
      if (item instanceof InstancedMesh) item.dispose();
    });
    for (const item of this.owned) item.dispose();
    for (const material of this.pieceMaterials.values()) material.dispose();
  }

  private own<T extends BufferGeometry | Material>(item: T): T {
    this.owned.push(item);
    return item;
  }

  private addInstances(shape: BufferGeometry, material: Material, items: Placement[], dims = true): InstancedMesh {
    this.own(shape);
    const mesh = new InstancedMesh(shape, material, items.length);
    items.forEach((item, i) => mesh.setMatrixAt(i, item.matrix));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    const colors = items.map((item) => new Color(item.color));
    colors.forEach((color, i) => mesh.setColorAt(i, color));
    if (dims) this.tinted.push({ mesh, hexIds: items.map((item) => item.hex), colors });
    this.group.add(mesh);
    return mesh;
  }

  private addSea() {
    const sea = new Mesh(
      this.own(new CylinderGeometry(16, 16, 0.1, 48)),
      this.own(new MeshStandardMaterial({ color: BOARD_COLOR.sea, roughness: 0.32 })),
    );
    sea.position.y = -0.32;
    sea.receiveShadow = true;
    this.group.add(sea);
  }

  private addGround(): InstancedMesh {
    const tray = new InstancedMesh(
      this.own(hexTile(1.1)),
      this.own(new MeshStandardMaterial({ color: BOARD_COLOR.tray, roughness: 0.7 })),
      this.hexes.length,
    );
    this.spots.forEach((spot, i) => tray.setMatrixAt(i, place(spot.x, -0.2, spot.z, [1, 0.26, 1])));
    tray.castShadow = true;
    tray.receiveShadow = true;
    tray.frustumCulled = false;
    this.group.add(tray);

    return this.addInstances(
      hexTile(HEX_RADIUS * 0.975),
      this.own(new MeshStandardMaterial({ roughness: 0.78 })),
      this.hexes.map((hex, i) => ({
        hex: hex.id,
        color: TERRAIN_COLOR[hex.terrain],
        matrix: place(this.spots[i].x, 0, this.spots[i].z, [1, TERRAIN_HEIGHT[hex.terrain], 1]),
      })),
    );
  }

  private addScenery() {
    const trunks: Placement[] = [];
    const crowns: Placement[] = [];
    const hills: Placement[] = [];
    const sand: Placement[] = [];
    const ripples: Placement[] = [];
    const mangroves: Placement[] = [];
    const pools: Placement[] = [];

    this.hexes.forEach((hex, i) => {
      const { x, z } = this.spots[i];
      const y = TERRAIN_HEIGHT[hex.terrain];
      const spots = hex.structure ? SIDE_SPOTS.slice(0, 2) : [...SIDE_SPOTS, BACK_SPOT];
      spots.forEach(([dx, dz], n) => {
        const jitterX = x + dx + (noise(hex.id, n) - 0.5) * 0.12;
        const jitterZ = z + dz + (noise(hex.id, n + 10) - 0.5) * 0.12;
        const size = 0.85 + noise(hex.id, n + 20) * 0.4;
        const turn = noise(hex.id, n + 30) * Math.PI * 2;
        const add = (list: Placement[], color: string, matrix: Matrix4) => list.push({ hex: hex.id, color, matrix });

        if (hex.terrain === "rainforest") {
          add(trunks, "#5b4230", place(jitterX, y, jitterZ, size, turn));
          add(crowns, n % 2 ? "#245c38" : "#2f7346", place(jitterX, y, jitterZ, size, turn));
        } else if (hex.terrain === "hill" && n !== 1) {
          const height = size * (n === 0 ? 0.62 : 1);
          add(hills, n % 2 ? "#5f7a42" : "#7a9456", place(jitterX, y, jitterZ, height, turn));
        } else if (hex.terrain === "coast" && n > 1) {
          add(sand, "#edd7a4", place(jitterX, y, jitterZ, [0.3 * size, 0.08 * size, 0.18], (turn - Math.PI) * 0.12));
        } else if (hex.terrain === "reservoir" && n !== 0) {
          add(ripples, "#8fc0dc", place(jitterX, y, jitterZ, size, (turn - Math.PI) * 0.08));
        } else if (hex.terrain === "mangrove") {
          if (n < 2) add(pools, "#3d5644", place(jitterX, y, jitterZ, [0.24 * size, 1, 0.16 * size], turn));
          else add(mangroves, "#3f6a45", place(jitterX, y, jitterZ, size, turn));
        }
      });
    });

    const tree = rainTreeShape();
    const peak = new ConeGeometry(0.28, 0.42, 6);
    peak.translate(0, 0.21, 0);
    const ripple = new TorusGeometry(0.15, 0.016, 4, 10, Math.PI);
    ripple.rotateX(-Math.PI / 2);
    ripple.scale(1, 1, 0.5);
    const pool = new CylinderGeometry(1, 1, 0.016, 14);
    const shapes: [BufferGeometry, Placement[]][] = [
      [tree.trunk, trunks],
      [tree.crown, crowns],
      [peak, hills],
      [new SphereGeometry(1, 14, 8), sand],
      [ripple, ripples],
      [mangroveShape(), mangroves],
      [pool, pools],
    ];
    for (const [shape, items] of shapes) {
      if (items.length) this.addInstances(shape, this.solid, items);
      else shape.dispose();
    }
  }

  private addTerritories() {
    const outline = (kind: "otter" | "macaque"): Placement[] =>
      this.hexes.flatMap((hex, i) =>
        hex.territory === kind
          ? [
              {
                hex: hex.id,
                color: BOARD_COLOR[kind],
                matrix: place(this.spots[i].x, TERRAIN_HEIGHT[hex.terrain], this.spots[i].z),
              },
            ]
          : [],
      );
    const otters = outline("otter");
    const macaques = outline("macaque");
    if (otters.length) this.addInstances(hexDashes(0.82), this.solid, otters);
    if (macaques.length) this.addInstances(hexRing(0.76, 0.84, 0.05), this.solid, macaques);
  }

  private addStructures() {
    const standing = (kind: "hdb" | "shophouse", color?: string): Placement[] =>
      this.hexes.flatMap((hex, i) =>
        hex.structure?.kind === kind
          ? [
              {
                hex: hex.id,
                color: color ?? STRUCTURE_COLOR[hex.structure.color],
                matrix: place(this.spots[i].x, TERRAIN_HEIGHT[hex.terrain], this.spots[i].z - 0.3, 1.3),
              },
            ]
          : [],
      );
    const hdbs = standing("hdb");
    const shophouses = standing("shophouse");
    // Clues name building colors, so those stay true even on shaded spaces.
    if (hdbs.length) {
      const { body, roof, bands } = hdbShape();
      this.addInstances(body, this.solid, hdbs, false);
      this.addInstances(roof, this.solid, hdbs, false);
      this.addInstances(bands, this.solid, standing("hdb", "#1c2822"), false);
    }
    if (shophouses.length) {
      const { roof, walls, arcade } = shophouseShape();
      this.addInstances(roof, this.solid, shophouses, false);
      this.addInstances(walls, this.solid, standing("shophouse", "#e6d3b0"), false);
      this.addInstances(arcade, this.solid, standing("shophouse", "#c4b08a"), false);
    }
  }

  private ring(color: string, opacity: number): Mesh {
    const ring = new Mesh(
      this.own(hexRing(0.88, 1, 0.1)),
      this.own(new MeshBasicMaterial({ color, transparent: opacity < 1, opacity })),
    );
    ring.visible = false;
    return ring;
  }

  private moveRing(ring: Mesh, hexId: number | null) {
    const index = hexId === null ? undefined : this.indexOf.get(hexId);
    ring.visible = index !== undefined;
    if (index === undefined || hexId === null) return;
    ring.position.set(this.spots[index].x, this.topOf(hexId), this.spots[index].z);
  }

  private makeBeacon(): Group {
    const beacon = new Group();
    const beam = new CylinderGeometry(0.8, 0.8, 3.2, 6, 1, true);
    beam.translate(0, 1.6, 0);
    beacon.add(
      new Mesh(
        this.own(beam),
        this.own(
          new MeshBasicMaterial({
            color: BOARD_COLOR.glow,
            transparent: true,
            opacity: 0.14,
            blending: AdditiveBlending,
            depthWrite: false,
            side: DoubleSide,
          }),
        ),
      ),
      new Mesh(this.own(hexRing(0.8, 1, 0.14)), this.own(new MeshBasicMaterial({ color: BOARD_COLOR.glow }))),
    );
    beacon.visible = false;
    return beacon;
  }

  private pieceMaterial(color: string): MeshStandardMaterial {
    let material = this.pieceMaterials.get(color);
    if (!material) {
      material = new MeshStandardMaterial({ color, roughness: 0.42 });
      this.pieceMaterials.set(color, material);
    }
    return material;
  }

  private makePiece(kind: "cube" | "disc", color: string): Object3D {
    const piece = new Group();
    const body = new Mesh(this.pieceShapes[kind], this.pieceMaterial(color));
    const rim = new Mesh(
      kind === "cube" ? this.pieceShapes.cubeRim : this.pieceShapes.discRim,
      this.pieceMaterial(BOARD_COLOR.pieceRim),
    );
    for (const part of [body, rim]) {
      part.castShadow = true;
      part.receiveShadow = true;
      piece.add(part);
    }
    return piece;
  }

  private updatePieces(state: BoardState, now: number, animate: boolean) {
    const wanted = new Map<string, { kind: "cube" | "disc"; color: string; x: number; y: number; z: number }>();
    const want = (key: string, kind: "cube" | "disc", hexId: number, playerId: string, dx: number, dz: number) => {
      const spot = this.spots[this.indexOf.get(hexId)!];
      const color = state.playerColor[playerId] ?? "#222222";
      wanted.set(`${key}:${color}`, { kind, color, x: spot.x + dx, y: this.topOf(hexId), z: spot.z + dz });
    };
    for (const [id, playerId] of Object.entries(state.cubes)) {
      want(`cube:${id}`, "cube", Number(id), playerId, 0, 0.3);
    }
    for (const [id, playerIds] of Object.entries(state.discs)) {
      playerIds.forEach((playerId, i) => {
        const [dx, dz] = discSpot(i, playerIds.length);
        want(`disc:${id}:${playerId}`, "disc", Number(id), playerId, dx, dz);
      });
    }

    for (const [key, piece] of this.pieces) {
      if (wanted.has(key)) continue;
      this.group.remove(piece);
      this.drops.delete(piece);
      this.pieces.delete(key);
    }
    for (const [key, item] of wanted) {
      let piece = this.pieces.get(key);
      if (!piece) {
        piece = this.makePiece(item.kind, item.color);
        this.pieces.set(key, piece);
        this.group.add(piece);
        if (animate) this.drops.set(piece, { from: now, land: item.y });
      }
      piece.position.set(item.x, this.drops.has(piece) ? piece.position.y || item.y + DROP_HEIGHT : item.y, item.z);
    }
  }
}
