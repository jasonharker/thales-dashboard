/**
 * InteractionManager - Mouse/touch events, node selection, hover tooltips, search/filter
 * Owns: all user input handling, tooltip DOM element lifecycle, search highlight logic
 */

import * as THREE from '../three.js';

export class InteractionManager {
    /**
     * @param {HTMLCanvasElement} canvas - The Three.js renderer canvas
     * @param {THREE.Camera} camera
     * @param {THREE.Raycaster} raycaster
     * @param {THREE.Vector2} mouse
     */
    constructor(canvas, camera, raycaster, mouse) {
        this._canvas    = canvas;
        this._camera    = camera;
        this._raycaster = raycaster;
        this._mouse     = mouse;
        this._isMobile  = /mobile|android|iphone|ipad/i.test(navigator.userAgent);

        this._nodeMeshes  = [];
        this._onSelect    = null;
        this._onDeselect  = null;

        this.isDragging     = false;
        this.minDist        = 20;   // zoom clamps; HomelabTopology3D re-sets these on every fit
        this.maxDist        = 100;
        this.previousMouse  = { x: 0, y: 0 };

        this._tooltip     = this._isMobile ? null : this._createTooltip();
        this._hoveredMesh = null;
        this._searchQuery = '';
        this._spherical   = new THREE.Spherical();
        this._tempDir     = new THREE.Vector3();

        this._handlers = {};
    }

    /** Create and append the hover tooltip element. */
    _createTooltip() {
        const el = document.createElement('div');
        el.className = 'scene-tooltip';
        el.hidden = true;
        document.body.appendChild(el);
        return el;
    }

    /**
     * Bind all event listeners.
     * @param {THREE.Mesh[]} nodeMeshes - All scene node meshes (mutable reference ok)
     * @param {Function} onSelect   - Called with the selected mesh
     * @param {Function} onDeselect - Called with no arguments
     * @param {Object}   [opts]
     * @param {boolean}  [opts.explore=true] - false = hero: no wheel zoom, no touch drag, so the page keeps its scroll
     */
    setup(nodeMeshes, onSelect, onDeselect, { explore = true } = {}) {
        this._nodeMeshes = nodeMeshes;
        this._onSelect   = onSelect;
        this._onDeselect = onDeselect;

        const el = this._canvas;

        this._handlers.mousedown = (e) => {
            this.isDragging = false;
            this.previousMouse = { x: e.clientX, y: e.clientY };
        };

        this._handlers.mousemove = (e) => {
            const dx = e.clientX - this.previousMouse.x;
            const dy = e.clientY - this.previousMouse.y;

            if (e.buttons === 1) {
                this.isDragging = true;
                this._spherical.setFromVector3(this._camera.position);
                this._spherical.theta -= dx * 0.005;
                this._spherical.phi   -= dy * 0.005;
                this._spherical.phi = Math.max(0.1, Math.min(Math.PI - 0.1, this._spherical.phi));
                this._camera.position.setFromSpherical(this._spherical);
                this._camera.lookAt(0, 0, 0);
            }

            if (e.buttons === 2) {
                this._camera.position.x -= dx * 0.05;
                this._camera.position.y += dy * 0.05;
                this._camera.lookAt(0, 0, 0);
            }

            this.previousMouse = { x: e.clientX, y: e.clientY };

            const rect = el.getBoundingClientRect();
            this._mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            this._mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

            this._updateHover(e);
        };

        this._handlers.mouseup = () => {
            if (!this.isDragging) this._handleClick();
        };

        this._handlers.wheel = (e) => {
            e.preventDefault();
            this._tempDir.copy(this._camera.position).normalize();
            if (e.deltaY > 0) {
                this._camera.position.addScaledVector(this._tempDir, 2.5);
            } else {
                this._camera.position.addScaledVector(this._tempDir, -2.5);
            }
            const dist = this._camera.position.length();
            if (dist < this.minDist) this._camera.position.normalize().multiplyScalar(this.minDist);
            if (dist > this.maxDist) this._camera.position.normalize().multiplyScalar(this.maxDist);
            this._camera.lookAt(0, 0, 0);
        };

        this._handlers.contextmenu = (e) => e.preventDefault();

        this._handlers.mouseleave = () => this._hideTooltip();

        // Touch support
        let lastTouchDist = 0;
        let touchStart = null;
        this._handlers.touchstart = (e) => {
            this.isDragging = false;
            touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            if (e.touches.length === 1) {
                this.previousMouse = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            } else if (e.touches.length === 2) {
                lastTouchDist = Math.hypot(
                    e.touches[0].clientX - e.touches[1].clientX,
                    e.touches[0].clientY - e.touches[1].clientY
                );
            }
        };

        this._handlers.touchmove = (e) => {
            e.preventDefault();
            this.isDragging = true;
            if (e.touches.length === 1) {
                const dx = e.touches[0].clientX - this.previousMouse.x;
                const dy = e.touches[0].clientY - this.previousMouse.y;
                this._spherical.setFromVector3(this._camera.position);
                this._spherical.theta -= dx * 0.005;
                this._spherical.phi   -= dy * 0.005;
                this._spherical.phi = Math.max(0.1, Math.min(Math.PI - 0.1, this._spherical.phi));
                this._camera.position.setFromSpherical(this._spherical);
                this._camera.lookAt(0, 0, 0);
                this.previousMouse = { x: e.touches[0].clientX, y: e.touches[0].clientY };
            } else if (e.touches.length === 2) {
                const dist = Math.hypot(
                    e.touches[0].clientX - e.touches[1].clientX,
                    e.touches[0].clientY - e.touches[1].clientY
                );
                const delta = dist - lastTouchDist;
                this._tempDir.copy(this._camera.position).normalize();
                this._camera.position.addScaledVector(this._tempDir, -delta * 0.1);
                const d = this._camera.position.length();
                if (d < this.minDist) this._camera.position.normalize().multiplyScalar(this.minDist);
                if (d > this.maxDist) this._camera.position.normalize().multiplyScalar(this.maxDist);
                this._camera.lookAt(0, 0, 0);
                lastTouchDist = dist;
            }
        };

        el.addEventListener('mousedown',    this._handlers.mousedown);
        el.addEventListener('mousemove',    this._handlers.mousemove);
        el.addEventListener('mouseup',      this._handlers.mouseup);
        if (explore) el.addEventListener('wheel', this._handlers.wheel, { passive: false });
        el.addEventListener('contextmenu',  this._handlers.contextmenu);
        el.addEventListener('mouseleave',   this._handlers.mouseleave);
        // Tap-to-select on mobile (touchend without drag)
        this._handlers.touchend = (e) => {
            if (this.isDragging || e.changedTouches.length < 1) return;
            const touch = e.changedTouches[0];
            // A scroll that ends on the canvas is not a tap
            if (touchStart && Math.hypot(touch.clientX - touchStart.x, touch.clientY - touchStart.y) > 10) return;
            const rect = el.getBoundingClientRect();
            this._mouse.x = ((touch.clientX - rect.left) / rect.width) * 2 - 1;
            this._mouse.y = -((touch.clientY - rect.top) / rect.height) * 2 + 1;
            this._handleClick();
        };

        el.addEventListener('touchstart',   this._handlers.touchstart, { passive: true });
        if (explore) el.addEventListener('touchmove', this._handlers.touchmove, { passive: false });
        el.addEventListener('touchend',     this._handlers.touchend,   { passive: true });
    }

    /** Update hover state and tooltip position (no-op on mobile). */
    _updateHover(mouseEvent) {
        if (!this._tooltip) return;
        this._raycaster.setFromCamera(this._mouse, this._camera);
        const hits = this._raycaster.intersectObjects(this._nodeMeshes, true);

        if (hits.length > 0) {
            let target = hits[0].object;
            while (target && !target.userData.id) target = target.parent;

            if (target && target !== this._hoveredMesh) {
                this._hoveredMesh = target;
                this._showTooltip(target, mouseEvent);
                this._canvas.style.cursor = 'pointer';
            } else if (target === this._hoveredMesh) {
                this._positionTooltip(mouseEvent);
            }
        } else {
            this._hoveredMesh = null;
            this._hideTooltip();
            this._canvas.style.cursor = 'default';
        }
    }

    _showTooltip(mesh, e) {
        const d = mesh.userData.details ?? {};

        // Build tooltip content using DOM methods (no innerHTML / XSS risk)
        while (this._tooltip.firstChild) this._tooltip.removeChild(this._tooltip.firstChild);

        const addLine = (label, value) => {
            if (!value) return;
            const row = document.createElement('div');
            if (label) {
                const lSpan = document.createElement('span');
                lSpan.className = 'scene-tooltip-key';
                lSpan.textContent = label + ': ';
                row.appendChild(lSpan);
            }
            const vSpan = document.createElement('span');
            vSpan.textContent = value;
            row.appendChild(vSpan);
            this._tooltip.appendChild(row);
        };

        const nameEl = document.createElement('strong');
        nameEl.textContent = mesh.userData.name ?? mesh.userData.id;
        this._tooltip.appendChild(nameEl);

        addLine('Role',   d.role);
        addLine('IP',     d.ip ? d.ip.replace(/\.\d+$/, '.xxx') : undefined);
        addLine('Status', d.status);
        addLine('Host',   d.host);
        addLine('NS',     d.namespace);

        this._tooltip.hidden = false;
        // Defer first position call so browser has painted the element and
        // offsetWidth/offsetHeight return real values (not 0)
        requestAnimationFrame(() => this._positionTooltip(e));
    }

    _positionTooltip(e) {
        const offset = 14;
        let x = e.clientX + offset;
        let y = e.clientY + offset;
        const rect = this._tooltip.getBoundingClientRect();
        if (x + rect.width  > window.innerWidth)  x = e.clientX - rect.width  - offset;
        if (y + rect.height > window.innerHeight) y = e.clientY - rect.height - offset;
        this._tooltip.style.left = `${x}px`;
        this._tooltip.style.top  = `${y}px`;
    }

    _hideTooltip() {
        if (this._tooltip) this._tooltip.hidden = true;
    }

    _handleClick() {
        this._raycaster.setFromCamera(this._mouse, this._camera);
        const hits = this._raycaster.intersectObjects(this._nodeMeshes, true);

        if (hits.length > 0) {
            let target = hits[0].object;
            while (target && !target.userData.id) target = target.parent;
            if (target && this._onSelect) this._onSelect(target);
        } else {
            if (this._onDeselect) this._onDeselect();
        }
    }

    /**
     * Filter nodes by search query: matching nodes stay bright,
     * non-matching nodes dim. Empty query restores all.
     * @param {string}  query
     * @param {boolean} [exact] - match the node id exactly (deep links)
     * @returns {Set<string>} ids of the matching nodes
     */
    search(query, exact = false) {
        this._searchQuery = query.toLowerCase().trim();
        const matched = new Set();

        if (!this._searchQuery) {
            this.clearSearch();
            return matched;
        }

        this._nodeMeshes.forEach(mesh => {
            const name    = (mesh.userData.name ?? '').toLowerCase();
            const id      = (mesh.userData.id ?? '').toLowerCase();
            const role    = (mesh.userData.details?.role ?? '').toLowerCase();
            const matches = exact
                ? id === this._searchQuery
                : name.includes(this._searchQuery) ||
                  id.includes(this._searchQuery)   ||
                  role.includes(this._searchQuery);

            if (matches) {
                matched.add(mesh.userData.id);
                mesh.material.opacity = 1.0;
                if ('emissiveIntensity' in mesh.material) mesh.material.emissiveIntensity = 0.6;
            } else {
                mesh.material.opacity = 0.08;
                if ('emissiveIntensity' in mesh.material) mesh.material.emissiveIntensity = 0.02;
            }
        });
        return matched;
    }

    /** Restore all nodes to the base opacity/emissive stored at mesh creation. */
    clearSearch() {
        this._searchQuery = '';
        this._nodeMeshes.forEach(mesh => {
            mesh.material.opacity = mesh.userData.baseOpacity ?? 0.85;
            if ('emissiveIntensity' in mesh.material) {
                mesh.material.emissiveIntensity = mesh.userData.baseEmissive ?? 0.2;
            }
        });
    }

    /** Remove all event listeners and destroy the tooltip element. */
    destroy() {
        const el = this._canvas;
        Object.entries(this._handlers).forEach(([event, handler]) => {
            el.removeEventListener(event, handler);
        });
        if (this._tooltip && this._tooltip.parentNode) {
            this._tooltip.parentNode.removeChild(this._tooltip);
        }
    }
}
