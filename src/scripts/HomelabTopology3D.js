/**
 * HomelabTopology3D - Thin orchestrator for the THALES Infrastructure 3D Visualization
 * Coordinates ThreeComponents modules into a 5-layer interactive Three.js scene.
 *
 * Two modes, set by the canvas's data-mode attribute:
 *   explore (/topology) - full controls, node drawer, wheel/touch camera
 *   hero    (overview)     - rotate + hover only; a click deep-links to the explorer,
 *                            and the page keeps its scroll
 *
 * Deep links (explore): #node=<id> selects and frames a node, #layer=<name> isolates a layer.
 *
 * Modules:
 *   HardwareNodes     - Layer config + mesh/label factory (node data comes from #topology-data)
 *   ConnectionManager - Connection lines + traffic particles
 *   InteractionManager- Mouse/touch events, hover tooltip, search
 */

import * as THREE from './three.js';
import { LEGACY_OUTPUT, LIGHT_SCALE } from './three.js';
import { LAYER_CONFIG, sceneColor, createNodeMesh, createLabel } from './ThreeComponents/HardwareNodes.js';
import { ConnectionManager }    from './ThreeComponents/ConnectionManager.js';
import { InteractionManager }   from './ThreeComponents/InteractionManager.js';
import { getBrowserOptimizer }  from './BrowserOptimizer.js';

// Labels always shown (when Labels is on); every other node gets its label on select/search.
const HUB_LAYERS = new Set(['physical', 'external']);
const HUB_IDS    = new Set(['traefik', 'cloudflared']);

// Camera directions (normalised later); distance always comes from the fit.
const VIEWS = {
    overview: [35, 20, 35],
    side:     [1, 0.12, 0],
    top:      [0, 1, 0.01]
};

class HomelabTopology3D {
    constructor() {
        this.canvas = document.getElementById('homelabCanvas');
        if (!this.canvas) return;
        this.stage   = this.canvas.parentElement;
        this.explore = this.canvas.dataset.mode !== 'hero';

        // Three.js core
        this.scene    = null;
        this.camera   = null;
        this.renderer = null;
        this.groups   = {};

        // Scene objects
        this.nodeMeshes = [];
        this.labels     = [];

        // State
        // Reduced motion: start still; the Rotate/Traffic buttons still work on request
        this._reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.isRotating  = !this._reducedMotion;
        this.showLabels  = true;
        this.showTraffic = !this._reducedMotion;
        this.selectedNode = null;
        this._matched = new Set();
        this._fitDist = 40;
        this._freeHeightRatio = 1;

        this.layerVisibility = {
            physical: true, proxmox: true, kubernetes: true,
            services: true, external: true
        };

        // Caches (passed to HardwareNodes factory functions)
        this.geometryCache = new Map();
        this.materialCache = new Map();
        this._tempSpherical = new THREE.Spherical();

        // Managers
        this._connections = null;
        this._interaction = null;

        this._active = false;
        this._timerId = null;
        this._rafId = null;

        this._init();
        this._buildScene();
        this._setupInteraction();
        this._setupLayerControls();
        this._setupButtons();
        this._applyMobileLayers();
        this._setupVisibilityObserver();
        this._updateButtonStates();
        this._onResize();
        if (this.explore) {
            this._applyHash();
            window.addEventListener('hashchange', () => this._applyHash());
        }
        this.start();
    }

    // ─── Scene Initialization ────────────────────────────────────────────────

    _init() {
        this._optimizer = getBrowserOptimizer();
        const optimizer = this._optimizer;
        const bg = sceneColor('bg', '#000a05');

        this.scene = new THREE.Scene();
        const fogDensity = this._optimizer?.settings?.fogDensity ?? 0.006;
        this.scene.fog = new THREE.FogExp2(bg, fogDensity);

        const rect = this.stage.getBoundingClientRect();
        this.camera = new THREE.PerspectiveCamera(50, rect.width / rect.height, 0.1, 500);
        this.camera.position.set(...VIEWS.overview);
        this.camera.lookAt(0, 0, 0);

        const rendererConfig = optimizer.getRendererConfig();
        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvas,
            ...rendererConfig
        });
        this.renderer.setSize(rect.width, rect.height, false);
        this.renderer.setPixelRatio(optimizer.getPixelRatio());
        this.renderer.setClearColor(bg);
        this.renderer.outputColorSpace = LEGACY_OUTPUT;

        // Neutral light: node colour comes from the layer tokens, not from tinted lamps
        this.scene.add(new THREE.AmbientLight(0xffffff, 0.45 * LIGHT_SCALE));

        const directional = new THREE.DirectionalLight(0xffffff, 0.5 * LIGHT_SCALE);
        directional.position.set(20, 30, 20);
        this.scene.add(directional);

        // Layer groups
        for (const layer of Object.keys(LAYER_CONFIG)) {
            this.groups[layer] = new THREE.Group();
            this.scene.add(this.groups[layer]);
        }
        this.groups.connections = new THREE.Group();
        this.groups.labels      = new THREE.Group();
        this.scene.add(this.groups.connections);
        this.scene.add(this.groups.labels);

        // Grid
        const gridColor = sceneColor('grid', '#003300');
        const grid = new THREE.GridHelper(80, 40, gridColor, gridColor);
        grid.material.transparent = true;
        grid.material.opacity = 0.6;
        grid.position.y = -15;
        this.scene.add(grid);

        // The stage is sized by CSS (flex / svh), so watch it rather than the window
        if ('ResizeObserver' in window) {
            let t;
            new ResizeObserver(() => {
                clearTimeout(t);
                t = setTimeout(() => this._onResize(), 100);
            }).observe(this.stage);
        }
    }

    // ─── Scene Construction ──────────────────────────────────────────────────

    _buildScene() {
        // Rendered by TopologyData.astro from buildTopology() in src/data/infrastructure.ts
        const { nodes: allNodes, connections } = JSON.parse(document.getElementById('topology-data').textContent);

        // Build node meshes
        allNodes.forEach(node => {
            const mesh = createNodeMesh(node.meshType, node.layer, this.geometryCache, this.materialCache);
            mesh.position.set(node.x, LAYER_CONFIG[node.layer].y + node.dy, node.z);
            mesh.userData = {
                ...mesh.userData,
                id:       node.id,
                name:     node.name,
                layer:    node.layer,
                meshType: node.meshType,
                details:  node.details
            };

            this.groups[node.layer].add(mesh);
            this.nodeMeshes.push(mesh);

            const label = createLabel(node.name, mesh.position, LAYER_CONFIG[node.layer].color);
            label.userData = {
                ...label.userData,
                nodeId: node.id,
                layer:  node.layer,
                hub:    HUB_LAYERS.has(node.layer) || HUB_IDS.has(node.id)
            };
            this.groups.labels.add(label);
            this.labels.push(label);
        });

        // Connection lines + traffic particles
        this._connections = new ConnectionManager(this.groups.connections, this._optimizer?.settings);
        this._connections.build(connections, this.nodeMeshes, this.showTraffic);

        this._updateLabels();
        this._updateStats();
    }

    /** Hub labels (every label when one layer is isolated) follow the Labels toggle; the selected
        node and search hits always show theirs. */
    _updateLabels() {
        const selected = this.selectedNode?.userData.id;
        const isolated = Object.values(this.layerVisibility).filter(Boolean).length === 1;
        this.labels.forEach(label => {
            const { nodeId, layer, hub } = label.userData;
            label.visible = this.layerVisibility[layer] &&
                ((this.showLabels && (hub || isolated) && this._matched.size === 0) ||
                 nodeId === selected || this._matched.has(nodeId));
        });
    }

    /** Screen-constant label size: ~24 CSS px tall (text ~13px), 20 on phones. */
    _sizeLabels(heightPx) {
        const px = this._optimizer.browser.isMobile ? 20 : 24;
        const f  = 1 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
        const sy = (2 * px) / (f * heightPx);
        this.labels.forEach(l => l.scale.set(sy * l.userData.aspect, sy, 1));
    }

    // ─── Camera Fit ──────────────────────────────────────────────────────────

    /**
     * Distance at which every visible node stays inside the frame for a full auto-rotate
     * orbit at the elevation of `dir`. Exact per point: for a camera at d·dir looking at the
     * origin, a point p projects inside margin m when d ≥ p·dir + |lateral|·f / m.
     * ponytail: 12 orbit samples × ~49 nodes, recomputed on resize / layer / view change only.
     */
    _fitDistance(dir) {
        const f  = 1 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov) / 2);
        const mx = 0.9 * this.camera.aspect;
        const my = 0.9 * this._freeHeightRatio;
        const up = new THREE.Vector3(0, 1, 0);
        const d0 = new THREE.Vector3(), right = new THREE.Vector3(), camUp = new THREE.Vector3();
        const pts = this.nodeMeshes
            .filter(m => this.layerVisibility[m.userData.layer])
            .map(m => m.position);
        if (!pts.length) return this._fitDist;

        let dist = 0;
        for (let s = 0; s < 12; s++) {
            d0.copy(dir).applyAxisAngle(up, (s / 12) * Math.PI * 2);
            right.crossVectors(up, d0).normalize();      // camera right (forward = -d0)
            camUp.crossVectors(d0, right);
            for (const p of pts) {
                const depth = p.dot(d0);
                dist = Math.max(dist,
                    depth + Math.abs(p.dot(right)) * f / mx + 1.5,
                    depth + Math.abs(p.dot(camUp)) * f / my + 1.5);
            }
        }
        return dist;
    }

    /** Re-frame the scene, keeping the current viewing direction unless one is given. */
    _fit(dir) {
        const d = (dir ? new THREE.Vector3(...dir) : this.camera.position.clone()).normalize();
        if (Math.abs(d.y) > 0.999) d.set(0, Math.sign(d.y), 0.01).normalize();
        this._fitDist = this._fitDistance(d);
        this.camera.position.copy(d.multiplyScalar(this._fitDist));
        this.camera.lookAt(0, 0, 0);
        this._interaction.minDist = this._fitDist * 0.35;
        this._interaction.maxDist = this._fitDist * 2.5;
    }

    /**
     * HUD strips marked data-reserve="top|bottom" cover the canvas edge; shift the projection so
     * the scene centres in the free band between them, and fit to that band's height.
     */
    _applyReserve(w, h) {
        let top = 0, bottom = 0;
        this.stage.closest('.scene').querySelectorAll('[data-reserve]').forEach(el => {
            if (getComputedStyle(el).position !== 'absolute') return;
            if (el.dataset.reserve === 'top') top = Math.max(top, el.offsetTop + el.offsetHeight);
            else bottom = Math.max(bottom, h - el.offsetTop);
        });
        this._freeHeightRatio = Math.max(0.4, (h - top - bottom) / h);
        const shift = (top - bottom) / 2;
        if (shift) this.camera.setViewOffset(w, h, 0, -shift, w, h);
        else this.camera.clearViewOffset();
    }

    // ─── Interaction Setup ───────────────────────────────────────────────────

    _setupInteraction() {
        const raycaster = new THREE.Raycaster();
        const mouse     = new THREE.Vector2();

        this._interaction = new InteractionManager(
            this.renderer.domElement, this.camera, raycaster, mouse
        );

        this._interaction.setup(
            this.nodeMeshes,
            (mesh) => this._selectNode(mesh),
            ()     => this._deselectNode(),
            { explore: this.explore }
        );

        // Wire search input if present
        const searchInput = document.getElementById('homelabSearch');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this._matched = this._interaction.search(e.target.value);
                this._updateLabels();
            });
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && this.selectedNode) this._deselectNode();
        });
    }

    // ─── Node Selection ──────────────────────────────────────────────────────

    _selectNode(mesh) {
        const data = mesh.userData;

        // Hero: the overview scene is a doorway into the explorer
        if (!this.explore) {
            location.href = '/topology#node=' + encodeURIComponent(data.id);
            return;
        }

        this.selectedNode = mesh;
        this._updateLabels();
        const panel  = document.getElementById('homelabNodeInfo');
        const title  = document.getElementById('homelabNodeTitle');
        const detail = document.getElementById('homelabNodeDetails');
        if (!panel || !title || !detail) return;

        title.textContent = data.name;

        while (detail.firstChild) detail.removeChild(detail.firstChild);

        const addRow = (key, val) => {
            const label = document.createElement('dt');
            label.className = 'detail-label';
            label.textContent = key;
            const value = document.createElement('dd');
            value.className = 'detail-value';
            value.textContent = val;
            detail.appendChild(label);
            detail.appendChild(value);
        };

        if (data.details) {
            for (const [k, v] of Object.entries(data.details)) {
                addRow(k, v);
            }
        }
        addRow('layer', data.layer);

        panel.hidden = false;
    }

    _deselectNode() {
        this.selectedNode = null;
        this._updateLabels();
        const panel = document.getElementById('homelabNodeInfo');
        if (panel) panel.hidden = true;
    }

    hideNodeInfo() {
        this._deselectNode();
    }

    // ─── Deep links ──────────────────────────────────────────────────────────

    _applyHash() {
        const params = new URLSearchParams(location.hash.slice(1));
        const layer  = params.get('layer');
        const nodeId = params.get('node');

        if (layer && layer in this.layerVisibility) {
            for (const l of Object.keys(this.layerVisibility)) this._setLayer(l, l === layer);
            this._fit();
        }

        const mesh = nodeId && this.nodeMeshes.find(m => m.userData.id === nodeId);
        if (!mesh) return;
        this._setLayer(mesh.userData.layer, true);
        this._matched = this._interaction.search(nodeId, true);
        this._selectNode(mesh);

        // Whole scene stays in frame, seen from the node's side so it sits in the foreground
        const p = mesh.position;
        const flat = Math.hypot(p.x, p.z) < 1 ? new THREE.Vector3(...VIEWS.overview).setY(0) : new THREE.Vector3(p.x, 0, p.z);
        const dir = flat.normalize().setY(0.55).normalize();
        this._fit(dir.toArray());
        this.isRotating = false;
        this._updateButtonStates();
    }

    // ─── Layer Controls ──────────────────────────────────────────────────────

    _setLayer(layer, visible) {
        this.layerVisibility[layer] = visible;
        if (this.groups[layer]) this.groups[layer].visible = visible;
        this._layerOf ??= new Map(this.nodeMeshes.map(m => [m.userData.id, m.userData.layer]));
        this._connections?.setVisibility(id => this.layerVisibility[this._layerOf.get(id)]);
        this._updateLabels();
        const cb = document.querySelector(`.layer-toggle input[data-layer="${layer}"]`);
        if (cb) cb.checked = visible;
    }

    _setupLayerControls() {
        document.querySelectorAll('.layer-toggle input[data-layer]').forEach(cb => {
            cb.addEventListener('change', () => {
                this._setLayer(cb.dataset.layer, cb.checked);
                this._fit();
            });
        });
    }

    /** On mobile: only show physical, proxmox, kubernetes layers by default, layer list folded. */
    _applyMobileLayers() {
        if (!this._optimizer.browser.isMobile) return;
        ['services', 'external'].forEach(layer => this._setLayer(layer, false));
        document.querySelector('.hud-layers')?.removeAttribute('open');
    }

    // ─── Animation Loop ──────────────────────────────────────────────────────

    _schedule() {
        const targetFPS = this._optimizer?.settings?.targetFPS ?? 30;
        this._timerId = setTimeout(() => {
            if (!this._active) return;
            this._rafId = requestAnimationFrame(() => {
                if (!this._active) return;
                if (!document.hidden) this._animate();
                this._schedule();
            });
        }, 1000 / targetFPS);
    }

    _animate() {
        const time = performance.now() * 0.001;

        // Auto-rotate
        if (this.isRotating && !this._interaction?.isDragging) {
            this._tempSpherical.setFromVector3(this.camera.position);
            this._tempSpherical.theta += 0.002;
            this.camera.position.setFromSpherical(this._tempSpherical);
            this.camera.lookAt(0, 0, 0);
        }

        // Node bob animation (skip nodes whose layer group is hidden)
        this.nodeMeshes.forEach((mesh, i) => {
            if (!this._reducedMotion && mesh.visible && mesh.parent?.visible !== false) {
                mesh.position.y += Math.sin(time * 0.5 + i * 0.3) * 0.002;
                if (mesh.userData.id === this.selectedNode?.userData?.id) {
                    mesh.rotation.y += 0.02;
                }
            }
        });

        // Traffic particles
        if (this._connections) this._connections.animateParticles();

        this.renderer.render(this.scene, this.camera);
    }

    start() {
        if (this._active) return;
        this._active = true;
        this._schedule();
    }

    pause() {
        this._active = false;
        clearTimeout(this._timerId);
        if (this._rafId) cancelAnimationFrame(this._rafId);
        this._timerId = null;
        this._rafId = null;
    }

    _setupVisibilityObserver() {
        if (!('IntersectionObserver' in window)) return;

        this._observer = new IntersectionObserver((entries) => {
            if (entries[0].isIntersecting) {
                this.start();
            } else {
                this.pause();
            }
        }, { threshold: 0 });

        this._observer.observe(this.canvas);

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) this.pause(); else this.start();
        });
    }

    // ─── Controls ────────────────────────────────────────────────────────────

    /** Explorer buttons (no inline handlers: the CSP is script-src 'self'). */
    _setupButtons() {
        document.querySelectorAll('[data-view]').forEach(btn =>
            btn.addEventListener('click', () => this.setView(btn.dataset.view)));
        const on = (sel, fn) => document.querySelector(sel)?.addEventListener('click', fn);
        on('#rotateBtn',  () => this.toggleRotation());
        on('#trafficBtn', () => this.toggleTraffic());
        on('#labelsBtn',  () => this.toggleLabels());
        on('.node-drawer-close', () => this.hideNodeInfo());
    }


    setView(view) {
        this._fit(VIEWS[view] ?? VIEWS.overview);
        document.querySelectorAll('[data-view]').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.view === view));
        });
    }

    toggleRotation() {
        this.isRotating = !this.isRotating;
        this._updateButtonStates();
    }

    toggleTraffic() {
        this.showTraffic = !this.showTraffic;
        this._updateButtonStates();
        if (this.showTraffic) {
            this._connections.createParticles(this.nodeMeshes);
        } else {
            this._connections.clearParticles();
        }
    }

    toggleLabels() {
        this.showLabels = !this.showLabels;
        this._updateLabels();
        this._updateButtonStates();
    }

    _updateButtonStates() {
        for (const [id, on] of [['rotateBtn', this.isRotating], ['trafficBtn', this.showTraffic], ['labelsBtn', this.showLabels]]) {
            document.getElementById(id)?.setAttribute('aria-pressed', String(on));
        }
    }

    // ─── Utilities ───────────────────────────────────────────────────────────

    _updateStats() {
        const nodeEl = document.getElementById('homelabNodeCount');
        const linkEl = document.getElementById('homelabLinkCount');
        if (nodeEl) nodeEl.textContent = this.nodeMeshes.length;
        if (linkEl) linkEl.textContent = this._connections?.lines.length ?? 0;
    }

    _onResize() {
        const rect = this.stage.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        this.camera.aspect = rect.width / rect.height;
        this._applyReserve(rect.width, rect.height);
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(rect.width, rect.height, false);
        this._sizeLabels(rect.height);
        if (!this.selectedNode) this._fit();
    }

    dispose() {
        this.pause();
        if (this._observer) this._observer.disconnect();
        this.geometryCache.forEach(g => g.dispose());
        this.materialCache.forEach(m => m.dispose());
        this._connections?.dispose();
        this._interaction?.destroy();
        this.renderer?.dispose();
    }
}

// Auto-initialize when DOM ready and canvas present. Labels are drawn to canvases in the
// page's mono face, so wait for fonts first.
async function initHomelab() {
    if (!document.getElementById('homelabCanvas')) return;
    await document.fonts?.ready;
    new HomelabTopology3D();
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initHomelab);
} else {
    initHomelab();
}

export { HomelabTopology3D };
