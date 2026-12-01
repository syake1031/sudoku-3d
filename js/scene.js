// 3D 表示 (three.js)

import * as THREE from '../vendor/three.module.min.js';
import { OrbitControls } from '../vendor/OrbitControls.js';

export const AXES = ['x', 'y', 'z'];

export const PALETTES = {
  dark: {
    axis: { x: '#f87171', y: '#4ade80', z: '#60a5fa' },
    sel: '#facc15', given: '#64748b', user: '#0c4a6e', bad: '#7f1d1d',
    empty: '#94a3b8', peer: '#cbd5e1', edge: '#64748b',
    text: { sel: '#111827', given: '#ffffff', user: '#7dd3fc', bad: '#f87171' },
    stroke: 'rgba(15,23,42,0.85)',
    opacity: { filled: 0.7, empty: 0.16, peer: 0.3 },
  },
  light: {
    axis: { x: '#dc2626', y: '#16a34a', z: '#2563eb' },
    sel: '#facc15', given: '#94a3b8', user: '#7dd3fc', bad: '#fca5a5',
    empty: '#94a3b8', peer: '#64748b', edge: '#94a3b8',
    text: { sel: '#111827', given: '#0f172a', user: '#0369a1', bad: '#dc2626' },
    stroke: 'rgba(255,255,255,0.95)',
    opacity: { filled: 0.55, empty: 0.12, peer: 0.22 },
  },
};

export class CubeView {
  constructor(canvas, { onPick, onRotate }) {
    this.canvas = canvas;
    this.onPick = onPick;
    this.onRotate = onRotate;
    this.palette = PALETTES.dark;
    this.gap = 0.35;
    this.world = null;
    this.needsRender = true;
    this.active = true;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.enablePan = false;
    this.controls.rotateSpeed = 0.9;
    // 指で回したときだけ onRotate を呼ぶ (タップでは呼ばない)
    let dragging = false;
    this.controls.addEventListener('start', () => { dragging = true; });
    this.controls.addEventListener('end', () => { dragging = false; });
    this.controls.addEventListener('change', () => { if (dragging) this.onRotate?.(); });

    this.scene.add(new THREE.AmbientLight(0xffffff, 1.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(3, 5, 4);
    this.scene.add(sun);

    this.boxGeo = new THREE.BoxGeometry(0.9, 0.9, 0.9);
    this.edgeGeo = new THREE.EdgesGeometry(this.boxGeo);
    this.textCache = new Map();
    this.raycaster = new THREE.Raycaster();

    this._setupPointer();
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement);
    const loop = () => {
      if (this.active) {
        if (this.controls.update()) this.needsRender = true;
        if (this.needsRender) {
          this.renderer.render(this.scene, this.camera);
          this.needsRender = false;
        }
      }
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  setActive(on) {
    this.active = on;
    if (on) { this.resize(); this.needsRender = true; }
  }

  setPalette(name) {
    this.palette = PALETTES[name] || PALETTES.dark;
    if (this.world) this._rebuildAxes();
  }

  textTexture(text, color) {
    const key = `${text}|${color}|${this.palette.stroke}`;
    if (!this.textCache.has(key)) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      g.font = 'bold 96px system-ui, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.lineWidth = 10;
      g.strokeStyle = this.palette.stroke;
      g.strokeText(text, 64, 70);
      g.fillStyle = color;
      g.fillText(text, 64, 70);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 4;
      this.textCache.set(key, t);
    }
    return this.textCache.get(key);
  }

  _dispose() {
    if (!this.world) return;
    this.scene.remove(this.world.root);
    this.world.root.traverse((o) => {
      if (o.material) o.material.dispose();
      if (o.geometry && o.geometry !== this.boxGeo && o.geometry !== this.edgeGeo) o.geometry.dispose();
    });
    this.world = null;
  }

  build(rules) {
    this._dispose();
    this.rules = rules;
    const root = new THREE.Group();
    const cells = [];
    for (let i = 0; i < rules.cellCount; i++) {
      const mesh = new THREE.Mesh(this.boxGeo, new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false }));
      mesh.userData.cell = i;
      const edges = new THREE.LineSegments(this.edgeGeo, new THREE.LineBasicMaterial({ transparent: true }));
      const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false }));
      sprite.scale.setScalar(0.62);
      sprite.renderOrder = 2;
      const g = new THREE.Group();
      g.add(mesh, edges, sprite);
      root.add(g);
      cells.push({ group: g, mesh, edges, sprite });
    }

    const sliceFill = new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.07, depthWrite: false }),
    );
    const sliceEdge = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)),
      new THREE.LineBasicMaterial({ transparent: true, opacity: 0.9 }),
    );
    const slice = new THREE.Group();
    slice.add(sliceFill, sliceEdge);
    root.add(slice);

    const axes = new THREE.Group();
    root.add(axes);

    this.scene.add(root);
    this.world = { root, cells, slice, sliceFill, sliceEdge, axes };
    this._rebuildAxes();
    this.layout();
  }

  _rebuildAxes() {
    const { axes } = this.world;
    axes.children.slice().forEach((o) => {
      axes.remove(o);
      o.traverse((x) => { x.material?.dispose(); });
    });
    for (const a of AXES) {
      const dir = new THREE.Vector3(a === 'x' ? 1 : 0, a === 'y' ? 1 : 0, a === 'z' ? 1 : 0);
      const color = this.palette.axis[a];
      const arrow = new THREE.ArrowHelper(dir, new THREE.Vector3(), 1, color, 0.25, 0.15);
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.textTexture(a.toUpperCase(), color), depthWrite: false }));
      label.scale.setScalar(0.45);
      label.position.copy(dir).multiplyScalar(1.3);
      axes.add(arrow, label);
    }
    this.needsRender = true;
  }

  spacing() {
    return 1 + this.gap * 1.2;
  }

  setGap(g) {
    this.gap = g;
    this.layout();
  }

  layout() {
    if (!this.world) return;
    const { n, coord } = this.rules;
    const s = this.spacing();
    const off = (n - 1) / 2;
    this.world.cells.forEach((c, i) => {
      const [x, y, z] = coord(i);
      c.group.position.set((x - off) * s, (y - off) * s, (z - off) * s);
    });
    const half = ((n - 1) * s + 0.9) / 2;
    this.world.axes.position.set(-half - 0.35, -half - 0.35, -half - 0.35);
    if (this.view) this._updateSliceFrame(this.view);
    this.needsRender = true;
  }

  _updateSliceFrame({ axis, layer }) {
    const { n } = this.rules;
    const s = this.spacing();
    const off = (n - 1) / 2;
    const span = (n - 1) * s + 1.05;
    const a = AXES.indexOf(axis);
    const size = [span, span, span];
    size[a] = 1.05;
    const pos = [0, 0, 0];
    pos[a] = (layer - off) * s;
    this.world.slice.scale.set(...size);
    this.world.slice.position.set(...pos);
    this.world.sliceFill.material.color.set(this.palette.axis[axis]);
    this.world.sliceEdge.material.color.set(this.palette.axis[axis]);
  }

  fitDistance() {
    const span = (this.rules.n - 1) * this.spacing() + 1;
    const fov = THREE.MathUtils.degToRad(this.camera.fov);
    const fitH = span * 1.6 / (2 * Math.tan(fov / 2));
    const fitW = fitH / Math.min(1, this.camera.aspect);
    return Math.max(fitH, fitW);
  }

  // 向きはそのままで、立方体全体が収まる距離に合わせる
  fit() {
    const d = this.fitDistance();
    this.camera.position.setLength(d);
    this.controls.minDistance = d * 0.4;
    this.controls.maxDistance = d * 2.5;
    this.needsRender = true;
  }

  resetView() {
    const d = this.fitDistance();
    this.camera.position.set(0.75, 0.6, 1.25).normalize().multiplyScalar(d);
    this.controls.target.set(0, 0, 0);
    this.controls.minDistance = d * 0.4;
    this.controls.maxDistance = d * 2.5;
    this.controls.update();
    this.needsRender = true;
  }

  // view: { grid, puzzle, selected, axis, layer, focus, conflicts, peers }
  update(view) {
    if (!this.world) return;
    this.view = view;
    const P = this.palette;
    const a = AXES.indexOf(view.axis);
    const { coord } = this.rules;
    this.world.cells.forEach((c, i) => {
      const v = view.grid[i];
      const given = !!view.puzzle[i];
      const sel = i === view.selected;
      const bad = view.conflicts.has(i);
      const peer = view.peers.has(i);
      const inSlice = coord(i)[a] === view.layer;
      const dim = inSlice ? 1 : view.focus ? 0.06 : 0.45;

      let color, opacity;
      if (sel) { color = P.sel; opacity = 0.95; }
      else if (given) { color = P.given; opacity = P.opacity.filled; }
      else if (v) { color = bad ? P.bad : P.user; opacity = P.opacity.filled; }
      else { color = peer ? P.peer : P.empty; opacity = peer ? P.opacity.peer : P.opacity.empty; }
      opacity *= dim;
      c.mesh.material.color.set(color);
      c.mesh.material.opacity = opacity;
      c.mesh.visible = opacity > 0.02;

      c.edges.material.color.set(sel ? P.sel : inSlice ? P.axis[view.axis] : P.edge);
      c.edges.material.opacity = inSlice ? 0.9 : view.focus ? 0.08 : 0.35;

      const showText = v && (inSlice || !view.focus);
      c.sprite.visible = !!showText;
      if (showText) {
        const tc = sel ? P.text.sel : bad ? P.text.bad : given ? P.text.given : P.text.user;
        c.sprite.material.map = this.textTexture(String(v), tc);
        c.sprite.material.opacity = inSlice ? 1 : 0.6;
        c.sprite.material.needsUpdate = true;
      }
    });
    this._updateSliceFrame(view);
    this.needsRender = true;
  }

  _setupPointer() {
    const pointers = new Set();
    let tap = null;
    this.canvas.addEventListener('pointerdown', (e) => {
      pointers.add(e.pointerId);
      tap = pointers.size === 1 ? { x: e.clientX, y: e.clientY, t: performance.now() } : null;
    });
    const end = (e) => {
      pointers.delete(e.pointerId);
      if (!tap || e.type !== 'pointerup') { tap = null; return; }
      const moved = Math.hypot(e.clientX - tap.x, e.clientY - tap.y);
      const quick = performance.now() - tap.t < 500;
      tap = null;
      if (moved < 8 && quick) this._pick(e.clientX, e.clientY);
    };
    this.canvas.addEventListener('pointerup', end);
    this.canvas.addEventListener('pointercancel', end);
  }

  _pick(cx, cy) {
    if (!this.world || !this.view) return;
    const r = this.canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    const a = AXES.indexOf(this.view.axis);
    const targets = this.world.cells
      .filter((c) => c.mesh.visible && (!this.view.focus || this.rules.coord(c.mesh.userData.cell)[a] === this.view.layer))
      .map((c) => c.mesh);
    const hit = this.raycaster.intersectObjects(targets, false)[0];
    if (hit) this.onPick(hit.object.userData.cell);
  }

  resize() {
    const r = this.canvas.parentElement.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.renderer.setSize(r.width, r.height, false);
    this.camera.aspect = r.width / r.height;
    this.camera.updateProjectionMatrix();
    this.needsRender = true;
  }
}
