import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { PLYLoader } from 'three/addons/loaders/PLYLoader.js';
import { h, append, ext, clear } from './util.js';
import { icon } from './icons.js';

const MODES = [
  ['shaded', 'Shaded'],
  ['mesh', 'Mesh'],
  ['wire', 'Wireframe'],
  ['xray', 'X-ray'],
  ['height', 'Height map'],
];
const MAX_OVERLAY_TRIS = 400000;
const HEIGHT_RAMP = ['#2b3a8f', '#1e88d6', '#2fbf71', '#f2d03b', '#e8472f'].map((c) => new THREE.Color(c));
const AXES = { x: new THREE.Vector3(1, 0, 0), y: new THREE.Vector3(0, 1, 0), z: new THREE.Vector3(0, 0, 1) };

function fmt(n) {
  if (n >= 1e6) return `${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `${(n / 1e3).toFixed(1)}k`;
  return String(n);
}

function num(n) {
  const a = Math.abs(n);
  if (a >= 100) return n.toFixed(0);
  if (a >= 10) return n.toFixed(1);
  return n.toFixed(2);
}

function rampColor(t, target) {
  const s = Math.min(Math.max(t, 0), 1) * (HEIGHT_RAMP.length - 1);
  const i = Math.min(Math.floor(s), HEIGHT_RAMP.length - 2);
  return target.lerpColors(HEIGHT_RAMP[i], HEIGHT_RAMP[i + 1], s - i);
}

export class MeshViewer {
  constructor(models) {
    this.models = models;
    this.index = 0;
    this.mode = 'shaded';
    this.clip = { on: false, axis: 'y', flip: false, t: 1 };
    this.materials = new Set();
    this.visible = true;
    this.disposed = false;
    this.loadToken = 0;

    this.#buildDom();
    this.#buildScene();
    this.#observe();
    this.loadModel(0);
    this.#loop();
  }

  #buildDom() {
    this.titleEl = h('div', { class: 'viewer__title' });
    this.pickerEl = h('div', { class: 'seg', hidden: this.models.length < 2 });
    this.canvasHost = h('div', { class: 'viewer__canvas' });
    this.loadingEl = h('div', { class: 'viewer__loading' }, h('div', null, h('div', { class: 'spinner' }), 'Loading model...'));
    this.hintEl = h('div', { class: 'viewer__hint' }, 'Drag to rotate  /  scroll to zoom  /  right-drag to pan');
    this.infoEl = h('div', { class: 'viewer__info' });
    this.legendEl = h('div', { class: 'viewer__legend', hidden: true });

    this.modeEl = h('div', { class: 'seg viewer__toolbar' });
    for (const [key, label] of MODES) {
      const btn = h('button', { type: 'button', dataset: { mode: key }, onclick: () => this.setMode(key) }, label);
      this.modeEl.append(btn);
    }

    this.btnClip = this.#tool('scissors', 'Section view', () => this.toggleClip());
    this.btnGrid = this.#tool('grid', 'Toggle grid', () => this.toggleGrid());
    this.btnSpin = this.#tool('rotate', 'Auto-rotate', () => this.toggleSpin());
    this.btnReset = this.#tool('compass', 'Reset view', () => this.resetView());
    this.btnFull = this.#tool('expand', 'Fullscreen', () => this.toggleFullscreen());
    this.toolsEl = h('div', { class: 'viewer__tools' }, this.btnClip, this.btnGrid, this.btnSpin, this.btnReset, this.btnFull);
    this.btnGrid.classList.add('is-active');

    this.clipEl = h('div', { class: 'viewer__clip', hidden: true });
    this.axisSeg = h('div', { class: 'seg' });
    for (const a of ['x', 'y', 'z']) {
      this.axisSeg.append(h('button', { type: 'button', dataset: { axis: a }, onclick: () => this.setClipAxis(a) }, a.toUpperCase()));
    }
    this.clipSlider = h('input', { type: 'range', min: 0, max: 1000, value: 1000, 'aria-label': 'Section position', oninput: (e) => this.setClipT(+e.target.value / 1000) });
    this.clipFlip = h('button', { type: 'button', class: 'iconbtn iconbtn--sm', title: 'Flip side', onclick: () => this.flipClip() }, icon('flip'));
    this.clipEl.append(this.axisSeg, this.clipSlider, this.clipFlip);

    this.stage = h('div', { class: 'viewer__stage' }, this.canvasHost, this.modeEl, this.toolsEl, this.clipEl, this.infoEl, this.legendEl, this.hintEl, this.loadingEl);
    this.el = h('div', { class: 'viewer' }, h('div', { class: 'viewer__bar' }, this.titleEl, this.pickerEl), this.stage);

    this.models.forEach((m, i) => {
      this.pickerEl.append(h('button', { type: 'button', dataset: { i }, onclick: () => this.loadModel(i) }, m.title || `Model ${i + 1}`));
    });
    this.#syncUi();
  }

  #tool(name, title, onclick) {
    return h('button', { type: 'button', class: 'iconbtn', title, 'aria-label': title, onclick }, icon(name));
  }

  #buildScene() {
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.localClippingEnabled = true;
    this.canvasHost.append(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envTexture = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    this.scene.environment = this.envTexture;
    this.scene.environmentIntensity = 0.55;

    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(3, 5, 4);
    const fill = new THREE.DirectionalLight(0xffffff, 0.5);
    fill.position.set(-4, 2, -3);
    this.scene.add(key, fill);

    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 1000);
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.addEventListener('start', () => this.hintEl.classList.add('is-hidden'));

    this.grid = new THREE.GridHelper(10, 20, 0x9a9a95, 0xc4c4bf);
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.55;
    this.scene.add(this.grid);

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);

    this.clipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
    this.defaultMaterial = this.#track(new THREE.MeshStandardMaterial({ color: 0xa3a9b0, metalness: 0.3, roughness: 0.42, side: THREE.DoubleSide }));
  }

  #track(material) {
    this.materials.add(material);
    this.#applyClipTo(material);
    return material;
  }

  #observe() {
    const resize = () => {
      const { clientWidth: w, clientHeight: hh } = this.canvasHost;
      if (!w || !hh) return;
      this.renderer.setSize(w, hh, false);
      this.camera.aspect = w / hh;
      this.camera.updateProjectionMatrix();
    };
    this.resizeObserver = new ResizeObserver(resize);
    this.resizeObserver.observe(this.canvasHost);
    this.intersection = new IntersectionObserver(([entry]) => { this.visible = entry.isIntersecting; }, { threshold: 0.01 });
    this.intersection.observe(this.el);
    this.onFs = () => this.btnFull.classList.toggle('is-active', document.fullscreenElement === this.el);
    document.addEventListener('fullscreenchange', this.onFs);
    resize();
  }

  #loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.#loop);
    if (!this.visible || document.hidden) return;
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  };

  async #load(model) {
    const format = (model.format || ext(model.src)).toLowerCase();
    const url = model.src;
    const zUp = model.zUp ?? (format === 'stl' || format === 'ply');
    let root;

    if (format === 'stl') {
      const geometry = await new STLLoader().loadAsync(url);
      if (!geometry.attributes.normal) geometry.computeVertexNormals();
      root = new THREE.Mesh(geometry, this.defaultMaterial);
    } else if (format === 'ply') {
      const geometry = await new PLYLoader().loadAsync(url);
      if (!geometry.attributes.normal && geometry.index) geometry.computeVertexNormals();
      if (!geometry.index && !geometry.attributes.normal) {
        const pts = new THREE.PointsMaterial({ size: 0.01, vertexColors: !!geometry.attributes.color, color: 0x333333, sizeAttenuation: true });
        root = new THREE.Points(geometry, pts);
        root.userData.isCloud = true;
      } else {
        const mat = this.defaultMaterial.clone();
        mat.vertexColors = !!geometry.attributes.color;
        root = new THREE.Mesh(geometry, this.#track(mat));
      }
    } else if (format === 'obj') {
      root = await new OBJLoader().loadAsync(url);
      root.traverse((o) => { if (o.isMesh) { if (!o.geometry.attributes.normal) o.geometry.computeVertexNormals(); o.material = this.defaultMaterial; } });
    } else if (format === 'glb' || format === 'gltf') {
      const gltf = await new GLTFLoader().loadAsync(url);
      root = gltf.scene;
    } else {
      throw new Error(`Unsupported model format: .${format || '?'}`);
    }
    return { root, zUp, format };
  }

  async loadModel(i) {
    const model = this.models[i];
    if (!model) return;
    const token = ++this.loadToken;
    this.index = i;
    this.#syncUi();
    this.loadingEl.hidden = false;
    clear(this.loadingEl).append(h('div', null, h('div', { class: 'spinner' }), 'Loading model...'));

    try {
      const { root, zUp, format } = await this.#load(model);
      if (token !== this.loadToken || this.disposed) return disposeObject(root, this);
      this.#unloadCurrent();
      this.root = root;
      this.pivot.add(root);
      this.pivot.rotation.set(zUp ? -Math.PI / 2 : 0, 0, 0);
      this.pivot.position.set(0, 0, 0);
      this.pivot.updateMatrixWorld(true);

      let box = new THREE.Box3().setFromObject(this.pivot);
      const c = box.getCenter(new THREE.Vector3());
      this.pivot.position.set(-c.x, -box.min.y, -c.z);
      this.pivot.updateMatrixWorld(true);
      box = new THREE.Box3().setFromObject(this.pivot);
      this.box = box;

      this.#prepareMeshes();
      this.#frame();
      this.#stats(format);
      this.mode = 'shaded';
      this.setMode('shaded');
      this.#syncClipRange();
      this.loadingEl.hidden = true;
    } catch (err) {
      if (token !== this.loadToken) return;
      console.error(err);
      clear(this.loadingEl).append(h('div', null, 'Could not load this model.', h('br'), h('small', null, err.message || String(err))));
    }
  }

  #prepareMeshes() {
    this.tris = 0;
    this.verts = 0;
    this.meshes = [];
    this.root.traverse((o) => {
      if (!o.isMesh) return;
      const g = o.geometry;
      const count = g.index ? g.index.count / 3 : g.attributes.position.count / 3;
      this.tris += count;
      this.verts += g.attributes.position.count;
      const base = o.material;
      (Array.isArray(base) ? base : [base]).forEach((m) => { m.side = THREE.DoubleSide; this.#track(m); });
      o.userData.base = base;
      o.userData.cache = {};
      this.meshes.push(o);
    });
  }

  #frame() {
    const sphere = this.box.getBoundingSphere(new THREE.Sphere());
    const r = Math.max(sphere.radius, 1e-6);
    const dist = (r / Math.sin(THREE.MathUtils.degToRad(this.camera.fov / 2))) * 1.05;
    const dir = new THREE.Vector3(1, 0.75, 1).normalize();
    this.camera.near = r / 200;
    this.camera.far = r * 200;
    this.camera.updateProjectionMatrix();
    this.home = { target: sphere.center.clone(), pos: sphere.center.clone().addScaledVector(dir, dist) };
    this.controls.minDistance = r * 0.2;
    this.controls.maxDistance = r * 30;
    this.resetView();

    const size = this.box.getSize(new THREE.Vector3());
    const span = Math.max(size.x, size.z, r) * 2.6;
    this.scene.remove(this.grid);
    this.grid.geometry.dispose();
    this.grid = new THREE.GridHelper(span, 24, 0x9a9a95, 0xc4c4bf);
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.55;
    this.grid.position.y = -r * 0.002;
    this.grid.visible = this.btnGrid.classList.contains('is-active');
    this.scene.add(this.grid);
  }

  #stats(format) {
    const size = this.box.getSize(new THREE.Vector3());
    append(clear(this.infoEl), [
      h('span', { class: 'chip' }, format.toUpperCase()),
      this.meshes.length ? h('span', { class: 'chip' }, `${fmt(Math.round(this.tris))} triangles`) : null,
      this.meshes.length ? h('span', { class: 'chip' }, `${fmt(this.verts)} vertices`) : null,
      h('span', { class: 'chip' }, `${num(size.x)} x ${num(size.y)} x ${num(size.z)} units`),
    ]);
  }

  #unloadCurrent() {
    if (!this.root) return;
    this.pivot.remove(this.root);
    disposeObject(this.root, this);
    this.root = null;
    this.meshes = [];
  }

  #syncUi() {
    const m = this.models[this.index];
    clear(this.titleEl).append(icon('cube'), m?.title || 'Model', h('small', null, (m?.format || ext(m?.src || '')).toUpperCase()));
    this.pickerEl.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', +b.dataset.i === this.index));
    this.modeEl.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b.dataset.mode === this.mode));
    this.axisSeg.querySelectorAll('button').forEach((b) => b.classList.toggle('is-active', b.dataset.axis === this.clip.axis));
  }

  #matFor(mesh, kind) {
    const cache = mesh.userData.cache;
    if (cache[kind]) return cache[kind];
    const base = mesh.userData.base;
    const first = Array.isArray(base) ? base[0] : base;
    let m;
    if (kind === 'mesh') {
      m = Array.isArray(base) ? base : first.clone();
      (Array.isArray(m) ? m : [m]).forEach((x) => { x.polygonOffset = true; x.polygonOffsetFactor = 1; x.polygonOffsetUnits = 1; this.#track(x); });
    } else if (kind === 'wire') {
      m = new THREE.MeshBasicMaterial({ color: 0x2b2b29, wireframe: true });
    } else if (kind === 'xray') {
      m = new THREE.MeshStandardMaterial({ color: 0x8fa4b8, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide, roughness: 0.4 });
    } else if (kind === 'height') {
      m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.05, side: THREE.DoubleSide });
    }
    if (kind !== 'mesh') this.#track(m);
    cache[kind] = m;
    return m;
  }

  #overlay(mesh, kind) {
    const key = `${kind}Lines`;
    if (mesh.userData[key]) return mesh.userData[key];
    let geo;
    let mat;
    if (kind === 'mesh') {
      geo = new THREE.WireframeGeometry(mesh.geometry);
      mat = new THREE.LineBasicMaterial({ color: 0x1d1d1b, transparent: true, opacity: 0.38 });
    } else {
      geo = new THREE.EdgesGeometry(mesh.geometry, 28);
      mat = new THREE.LineBasicMaterial({ color: 0x35506b, transparent: true, opacity: 0.85 });
    }
    this.#track(mat);
    const lines = new THREE.LineSegments(geo, mat);
    lines.userData.overlay = true;
    mesh.add(lines);
    mesh.userData[key] = lines;
    return lines;
  }

  #applyHeightColors(mesh, on) {
    const g = mesh.geometry;
    if (on) {
      if (!g.userData.heightAttr) {
        const pos = g.attributes.position;
        const colors = new Float32Array(pos.count * 3);
        const v = new THREE.Vector3();
        const c = new THREE.Color();
        mesh.updateWorldMatrix(true, false);
        const { min, max } = this.box;
        const range = Math.max(max.y - min.y, 1e-9);
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
          rampColor((v.y - min.y) / range, c);
          colors[i * 3] = c.r; colors[i * 3 + 1] = c.g; colors[i * 3 + 2] = c.b;
        }
        g.userData.heightAttr = new THREE.BufferAttribute(colors, 3);
      }
      if (g.userData.heightActive !== true) {
        g.userData.origColor = g.getAttribute('color') || null;
        g.setAttribute('color', g.userData.heightAttr);
        g.userData.heightActive = true;
      }
    } else if (g.userData.heightActive) {
      if (g.userData.origColor) g.setAttribute('color', g.userData.origColor);
      else g.deleteAttribute('color');
      g.userData.heightActive = false;
    }
  }

  setMode(mode) {
    if (!this.meshes) return;
    const heavy = this.tris > MAX_OVERLAY_TRIS;
    const effective = mode === 'mesh' && heavy ? 'wire' : mode;
    this.mode = mode;
    for (const mesh of this.meshes) {
      this.#applyHeightColors(mesh, effective === 'height');
      if (mesh.userData.meshLines) mesh.userData.meshLines.visible = false;
      if (mesh.userData.xrayLines) mesh.userData.xrayLines.visible = false;
      if (effective === 'shaded') mesh.material = mesh.userData.base;
      else if (effective === 'mesh') {
        mesh.material = this.#matFor(mesh, 'mesh');
        this.#overlay(mesh, 'mesh').visible = true;
      } else if (effective === 'wire') mesh.material = this.#matFor(mesh, 'wire');
      else if (effective === 'xray') {
        mesh.material = this.#matFor(mesh, 'xray');
        this.#overlay(mesh, 'xray').visible = true;
      } else if (effective === 'height') mesh.material = this.#matFor(mesh, 'height');
    }
    this.#updateLegend();
    this.#syncUi();
    this.#reapplyClip();
  }

  #updateLegend() {
    if (this.mode !== 'height' || !this.box) { this.legendEl.hidden = true; return; }
    this.legendEl.hidden = false;
    clear(this.legendEl).append(
      h('div', null, 'Height (up axis)'),
      h('div', { class: 'ramp' }),
      h('div', { class: 'ends' }, h('span', null, num(0)), h('span', null, num(this.box.max.y - this.box.min.y))),
    );
  }

  resetView() {
    if (!this.home) return;
    this.camera.position.copy(this.home.pos);
    this.controls.target.copy(this.home.target);
    this.controls.update();
  }

  toggleGrid() {
    this.grid.visible = !this.grid.visible;
    this.btnGrid.classList.toggle('is-active', this.grid.visible);
  }

  toggleSpin() {
    this.controls.autoRotate = !this.controls.autoRotate;
    this.controls.autoRotateSpeed = 1.6;
    this.btnSpin.classList.toggle('is-active', this.controls.autoRotate);
  }

  toggleFullscreen() {
    if (document.fullscreenElement === this.el) document.exitFullscreen();
    else this.el.requestFullscreen?.();
  }

  toggleClip() {
    this.clip.on = !this.clip.on;
    this.clipEl.hidden = !this.clip.on;
    this.btnClip.classList.toggle('is-active', this.clip.on);
    this.#reapplyClip();
  }

  setClipAxis(axis) {
    this.clip.axis = axis;
    this.#syncUi();
    this.#syncClipRange();
  }

  setClipT(t) {
    this.clip.t = t;
    this.#updatePlane();
  }

  flipClip() {
    this.clip.flip = !this.clip.flip;
    this.#updatePlane();
  }

  #syncClipRange() {
    this.#updatePlane();
  }

  #updatePlane() {
    if (!this.box) return;
    const { axis, flip, t } = this.clip;
    const lo = this.box.min[axis];
    const hi = this.box.max[axis];
    const s = lo + (hi - lo) * t;
    const n = AXES[axis].clone().multiplyScalar(flip ? 1 : -1);
    this.clipPlane.set(n, flip ? -s : s);
  }

  #applyClipTo(material) {
    material.clippingPlanes = this.clip.on ? [this.clipPlane] : null;
    material.needsUpdate = true;
  }

  #reapplyClip() {
    this.#updatePlane();
    this.materials.forEach((m) => this.#applyClipTo(m));
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObserver.disconnect();
    this.intersection.disconnect();
    document.removeEventListener('fullscreenchange', this.onFs);
    if (document.fullscreenElement === this.el) document.exitFullscreen();
    this.#unloadCurrent();
    this.controls.dispose();
    this.materials.forEach((m) => m.dispose());
    this.defaultMaterial.dispose();
    this.grid.geometry.dispose();
    this.envTexture.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

function disposeObject(root, viewer) {
  root.traverse((o) => {
    o.geometry?.dispose?.();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    mats.forEach((m) => {
      if (m === viewer.defaultMaterial) return;
      Object.values(m).forEach((v) => v && v.isTexture && v.dispose());
      m.dispose();
      viewer.materials.delete(m);
    });
    Object.values(o.userData?.cache || {}).forEach((m) => {
      (Array.isArray(m) ? m : [m]).forEach((x) => { x.dispose(); viewer.materials.delete(x); });
    });
  });
}
