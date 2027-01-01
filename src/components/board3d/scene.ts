import {
  DirectionalLight,
  HemisphereLight,
  Mesh,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  Raycaster,
  Scene,
  ShadowMaterial,
  Vector2,
  Vector3,
  WebGLRenderer,
} from "three";
import { MapControls } from "three/examples/jsm/controls/MapControls.js";
import type { BoardMap } from "@/game/types";
import { FIELD_OF_VIEW, TOP_TILT, defaultTilt, frameBoard } from "./layout";
import { BoardModel, type BoardState } from "./model";

const TAP_SLOP = 8;
const CAMERA_MS = 450;

export function addLights(scene: Scene, reach: number) {
  scene.add(new HemisphereLight("#f4f1e4", "#4a5148", 1.9));
  const sun = new DirectionalLight("#fff1d6", 2.4);
  sun.position.set(-0.55 * reach, 1.1 * reach, 0.35 * reach);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = sun.shadow.camera.bottom = -reach;
  sun.shadow.camera.right = sun.shadow.camera.top = reach;
  sun.shadow.camera.near = 0.1;
  sun.shadow.camera.far = reach * 3;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
}

/** Draws only when something changed, so an idle board costs no battery. */
export class BoardScene {
  private readonly renderer: WebGLRenderer;
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(FIELD_OF_VIEW, 1, 0.1, 300);
  private readonly controls: MapControls;
  private readonly model: BoardModel;
  private readonly table: Mesh<PlaneGeometry, ShadowMaterial>;
  private readonly raycaster = new Raycaster();
  private readonly observer: ResizeObserver;
  private readonly listeners = new AbortController();
  private readonly calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  private readonly reach: { x: number; z: number };

  private frame = 0;
  private stateKey = "";
  private topDown = false;
  private moved = false;
  private press: { x: number; y: number; dragged: boolean } | null = null;
  private readonly fingers = new Set<number>();
  private flight: { from: number; startAt: Vector3; startTarget: Vector3; endAt: Vector3; endTarget: Vector3 } | null = null;

  constructor(
    private readonly host: HTMLElement,
    map: BoardMap,
    private readonly onSelect: (hexId: number) => void,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    const canvas = this.renderer.domElement;
    canvas.className = "board";
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Hex map of Singapore island");
    host.prepend(canvas);

    this.model = new BoardModel(map.hexes);
    this.scene.add(this.model.group);
    this.reach = {
      x: Math.max(...this.model.spots.map((spot) => Math.abs(spot.x))),
      z: Math.max(...this.model.spots.map((spot) => Math.abs(spot.z))),
    };
    addLights(this.scene, Math.hypot(this.reach.x, this.reach.z) + 2);
    this.table = new Mesh(new PlaneGeometry(80, 80), new ShadowMaterial({ opacity: 0.4 }));
    this.table.rotation.x = -Math.PI / 2;
    this.table.position.y = -0.21;
    this.table.receiveShadow = true;
    this.scene.add(this.table);

    this.controls = new MapControls(this.camera, canvas);
    this.controls.enableDamping = !this.calm.matches;
    this.controls.dampingFactor = 0.12;
    this.controls.maxPolarAngle = 1.15;
    this.controls.addEventListener("change", () => {
      if (this.press?.dragged) this.takeOver();
      this.keepOnBoard();
      this.draw();
    });

    this.listen(canvas);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
  }

  setState(state: BoardState) {
    const key = JSON.stringify([
      state.cubes,
      state.discs,
      state.playerColor,
      state.shade && [...state.shade],
      state.highlight && [...state.highlight],
      state.selected,
      state.habitatId,
    ]);
    if (key === this.stateKey) return;
    this.stateKey = key;
    this.model.update(state, performance.now(), !this.calm.matches);
    this.renderer.shadowMap.needsUpdate = true;
    this.draw();
  }

  setTopDown(topDown: boolean) {
    this.topDown = topDown;
    this.fit();
  }

  fit(animate = true) {
    const aspect = this.camera.aspect;
    const view = frameBoard(this.model.spots, aspect, this.topDown ? TOP_TILT : defaultTilt(aspect));
    this.controls.minDistance = view.distance * 0.2;
    this.controls.maxDistance = view.distance * 1.25;
    this.moved = false;
    if (animate && !this.calm.matches) {
      this.flight = {
        from: performance.now(),
        startAt: this.camera.position.clone(),
        startTarget: this.controls.target.clone(),
        endAt: view.position,
        endTarget: view.target,
      };
    } else {
      this.flight = null;
      this.camera.position.copy(view.position);
      this.controls.target.copy(view.target);
      this.controls.update();
    }
    this.draw();
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.listeners.abort();
    this.observer.disconnect();
    this.controls.dispose();
    this.model.dispose();
    this.table.geometry.dispose();
    this.table.material.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }

  private resize() {
    const { clientWidth: width, clientHeight: height } = this.host;
    if (!width || !height) return;
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    if (this.moved) this.draw();
    else this.fit(false);
  }

  private draw() {
    if (!this.frame) this.frame = requestAnimationFrame((now) => this.render(now));
  }

  private render(now: number) {
    this.frame = 0;
    if (this.flight) {
      const t = Math.min(1, Math.max(0, (now - this.flight.from) / CAMERA_MS));
      const eased = 1 - (1 - t) ** 3;
      this.camera.position.lerpVectors(this.flight.startAt, this.flight.endAt, eased);
      this.controls.target.lerpVectors(this.flight.startTarget, this.flight.endTarget, eased);
      if (t === 1) this.flight = null;
      this.draw();
    }
    this.controls.update();
    const { moving, pulsing } = this.model.tick(now, !this.calm.matches);
    if (moving) this.renderer.shadowMap.needsUpdate = true;
    this.renderer.render(this.scene, this.camera);
    if (moving || pulsing) this.draw();
  }

  /** The player moved the camera, so stop re-fitting it for them. */
  private takeOver() {
    this.flight = null;
    this.moved = true;
  }

  private keepOnBoard() {
    const { target } = this.controls;
    const x = Math.min(this.reach.x, Math.max(-this.reach.x, target.x));
    const z = Math.min(this.reach.z, Math.max(-this.reach.z, target.z));
    this.camera.position.x += x - target.x;
    this.camera.position.z += z - target.z;
    target.set(x, 0, z);
  }

  private hexAt(event: PointerEvent): number | null {
    const box = this.renderer.domElement.getBoundingClientRect();
    const point = new Vector2(
      ((event.clientX - box.left) / box.width) * 2 - 1,
      -((event.clientY - box.top) / box.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(point, this.camera);
    const [hit] = this.raycaster.intersectObject(this.model.tiles);
    return hit?.instanceId === undefined ? null : this.model.hexIdAt(hit.instanceId);
  }

  private listen(canvas: HTMLCanvasElement) {
    const { signal } = this.listeners;
    canvas.addEventListener(
      "pointerdown",
      (event) => {
        this.fingers.add(event.pointerId);
        this.press = { x: event.clientX, y: event.clientY, dragged: this.fingers.size > 1 || event.button !== 0 };
      },
      { signal },
    );
    canvas.addEventListener(
      "pointermove",
      (event) => {
        if (this.press && Math.hypot(event.clientX - this.press.x, event.clientY - this.press.y) > TAP_SLOP) {
          this.press.dragged = true;
        }
        if (event.pointerType !== "mouse" || this.press) return;
        const hexId = this.hexAt(event);
        canvas.style.cursor = hexId === null ? "grab" : "pointer";
        this.model.setHover(hexId);
        this.draw();
      },
      { signal },
    );
    canvas.addEventListener(
      "pointerup",
      (event) => {
        this.fingers.delete(event.pointerId);
        const tapped = this.press && !this.press.dragged;
        if (this.fingers.size === 0) this.press = null;
        if (!tapped) return;
        const hexId = this.hexAt(event);
        if (hexId !== null) this.onSelect(hexId);
      },
      { signal },
    );
    canvas.addEventListener(
      "pointercancel",
      (event) => {
        this.fingers.delete(event.pointerId);
        if (this.fingers.size === 0) this.press = null;
      },
      { signal },
    );
    canvas.addEventListener(
      "pointerleave",
      () => {
        this.model.setHover(null);
        this.draw();
      },
      { signal },
    );
    canvas.addEventListener("wheel", () => this.takeOver(), { signal, passive: true });
    canvas.addEventListener("webglcontextrestored", () => this.draw(), { signal });
  }
}
