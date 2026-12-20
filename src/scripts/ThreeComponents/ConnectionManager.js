/**
 * ConnectionManager - Connection lines and traffic particles
 * Owns: line creation, particle spawning/clearing, particle animation
 * One link colour and one traffic colour, both from the --scene-* tokens.
 */

import * as THREE from '../three.js';
import { sceneColor } from './HardwareNodes.js';

const LINK_COLOR    = sceneColor('link', '#1f7a3a');
const TRAFFIC_COLOR = sceneColor('kubernetes', '#00ff41');

export class ConnectionManager {
    /**
     * @param {THREE.Group} group - The 'connections' scene group
     * @param {Object} [settings] - Optimizer settings (particleSpawnRate, particleSegments)
     */
    constructor(group, settings) {
        this._group = group;
        this._lines = [];
        this._particles = [];
        this._particleGeo = null;
        this._spawnRate = settings?.particleSpawnRate ?? 0.5;
        this._segments = settings?.particleSegments ?? 4;
    }

    /**
     * Build all connection lines between positioned node meshes.
     * @param {Array} connectionData - [{from, to, type}]
     * @param {THREE.Mesh[]} nodeMeshes
     * @param {boolean} spawnParticles - whether to create traffic particles
     */
    build(connectionData, nodeMeshes, spawnParticles = true) {
        const meshById = new Map(nodeMeshes.map(m => [m.userData.id, m]));

        connectionData.forEach(conn => {
            const fromMesh = meshById.get(conn.from);
            const toMesh   = meshById.get(conn.to);
            if (!fromMesh || !toMesh) return;

            const points = [fromMesh.position.clone(), toMesh.position.clone()];
            const lineGeo = new THREE.BufferGeometry().setFromPoints(points);
            const lineMat = new THREE.LineBasicMaterial({ color: LINK_COLOR, transparent: true, opacity: 0.55 });
            const line = new THREE.Line(lineGeo, lineMat);
            line.userData = { from: conn.from, to: conn.to, type: conn.type };
            this._group.add(line);
            this._lines.push(line);

            if (spawnParticles && Math.random() < this._spawnRate) {
                this._spawnParticle(fromMesh.position.clone(), toMesh.position.clone(), line);
            }
        });
    }

    _spawnParticle(from, to, line) {
        if (!this._particleGeo) {
            this._particleGeo = new THREE.SphereGeometry(0.1, this._segments, this._segments);
        }
        const mat = new THREE.MeshBasicMaterial({ color: TRAFFIC_COLOR, transparent: true, opacity: 0.8 });
        const particle = new THREE.Mesh(this._particleGeo, mat);
        particle.userData = { from, to, line, t: Math.random() };
        this._group.add(particle);
        this._particles.push(particle);
    }

    /**
     * Create traffic particles for all current connection lines.
     * Call after build() when toggling traffic back on.
     */
    createParticles(nodeMeshes) {
        const meshById = new Map(nodeMeshes.map(m => [m.userData.id, m]));
        this._lines.forEach(line => {
            if (Math.random() < this._spawnRate) {
                const fromMesh = meshById.get(line.userData.from);
                const toMesh   = meshById.get(line.userData.to);
                if (fromMesh && toMesh) {
                    this._spawnParticle(fromMesh.position.clone(), toMesh.position.clone(), line);
                }
            }
        });
    }

    /** Remove all traffic particles from the scene and dispose their materials. */
    clearParticles() {
        this._particles.forEach(p => {
            this._group.remove(p);
            p.material.dispose();
        });
        this._particles = [];
    }

    /**
     * Advance particle positions along their from→to path.
     * Call once per animation frame.
     */
    animateParticles() {
        this._particles.forEach(p => {
            p.visible = p.userData.line.visible;
            p.userData.t += 0.005;
            if (p.userData.t > 1) p.userData.t = 0;
            p.position.lerpVectors(p.userData.from, p.userData.to, p.userData.t);
        });
    }

    /**
     * Hide every line (and its particles) with an endpoint on a hidden layer.
     * @param {Function} isVisible - (nodeId) => boolean
     */
    setVisibility(isVisible) {
        this._lines.forEach(l => { l.visible = isVisible(l.userData.from) && isVisible(l.userData.to); });
    }

    get lines()     { return this._lines; }
    get particles() { return this._particles; }

    dispose() {
        this._lines.forEach(l => {
            l.geometry.dispose();
            l.material.dispose();
        });
        this._particles.forEach(p => p.material.dispose());
        if (this._particleGeo) this._particleGeo.dispose();
    }
}
