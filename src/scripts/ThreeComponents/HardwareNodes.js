/**
 * HardwareNodes - Layer config + Three.js mesh/label factory
 * Colours come from the --scene-* tokens in dashboard.css :root.
 */

import * as THREE from '../three.js';

const css = getComputedStyle(document.documentElement);
/** Hex number for a --scene-* token (fallback if the stylesheet hasn't applied). */
export const sceneColor = (name, fallback) =>
    new THREE.Color(css.getPropertyValue(`--scene-${name}`).trim() || fallback).getHex();

export const LAYER_CONFIG = {
    physical:   { y: -12, color: sceneColor('physical',   '#ffb000'), label: 'Physical Hardware' },
    proxmox:    { y:  -6, color: sceneColor('proxmox',    '#ff7a00'), label: 'Proxmox Cluster' },
    kubernetes: { y:   1, color: sceneColor('kubernetes', '#00ff41'), label: 'Kubernetes' },
    services:   { y:   5, color: sceneColor('services',   '#00ffff'), label: 'Services' },
    external:   { y:  11, color: sceneColor('external',   '#c8fff0'), label: 'External' }
};
const OFFLINE = sceneColor('offline', '#444444');

/**
 * Get or create a cached geometry.
 * @param {Map} cache - Shared geometry cache from HomelabTopology3D
 * @param {string} key
 * @param {Function} factory
 */
export function getGeometry(cache, key, factory) {
    if (!cache.has(key)) cache.set(key, factory());
    return cache.get(key);
}

/**
 * Get or create a cached material.
 * @param {Map} cache - Shared material cache from HomelabTopology3D
 * @param {string} key
 * @param {Function} factory
 */
export function getMaterial(cache, key, factory) {
    if (!cache.has(key)) cache.set(key, factory());
    return cache.get(key);
}

/**
 * Create a Three.js mesh for a given node type.
 * @param {string} type - Node type: server, switch, vm, container, k8s-control, k8s-worker, pod, service, cloud, dns
 * @param {string} layerKey - Key into LAYER_CONFIG for color
 * @param {Map} geoCache - Shared geometry cache
 * @param {Map} matCache - Shared material cache
 * @returns {THREE.Mesh}
 */
export function createNodeMesh(type, layerKey, geoCache, matCache) {
    const color = LAYER_CONFIG[layerKey]?.color ?? 0x00ff41;
    let geo, mat;

    switch (type) {
        case 'server':
            geo = getGeometry(geoCache, 'server', () => new THREE.BoxGeometry(2.5, 0.6, 1.5));
            mat = getMaterial(matCache, `server_${color}`, () => new THREE.MeshPhongMaterial({
                color, emissive: color, emissiveIntensity: 0.15, transparent: true, opacity: 0.9
            }));
            break;
        case 'switch':
            geo = getGeometry(geoCache, 'switch', () => new THREE.BoxGeometry(3, 0.4, 1.8));
            mat = getMaterial(matCache, `switch_${color}`, () => new THREE.MeshPhongMaterial({
                color, emissive: color, emissiveIntensity: 0.2, transparent: true, opacity: 0.9
            }));
            break;
        case 'vm':
            geo = getGeometry(geoCache, 'vm', () => new THREE.SphereGeometry(0.8, 12, 12));
            mat = getMaterial(matCache, `vm_${color}`, () => new THREE.MeshPhongMaterial({
                color, emissive: color, emissiveIntensity: 0.2, transparent: true, opacity: 0.85
            }));
            break;
        case 'container':
            geo = getGeometry(geoCache, 'container', () => new THREE.CylinderGeometry(0.6, 0.6, 1.2, 8));
            mat = getMaterial(matCache, `container_${color}`, () => new THREE.MeshPhongMaterial({
                color, emissive: color, emissiveIntensity: 0.2, transparent: true, opacity: 0.85
            }));
            break;
        case 'k8s-control':
            geo = getGeometry(geoCache, 'k8s-cp', () => new THREE.OctahedronGeometry(1.2));
            mat = getMaterial(matCache, `k8s-cp_${color}`, () => new THREE.MeshPhongMaterial({
                color, emissive: color, emissiveIntensity: 0.3, transparent: true, opacity: 0.9
            }));
            break;
        case 'k8s-worker':
            geo = getGeometry(geoCache, 'k8s-worker', () => new THREE.OctahedronGeometry(0.9));
            mat = getMaterial(matCache, `k8s-w_${color}`, () => new THREE.MeshPhongMaterial({
                color, emissive: color, emissiveIntensity: 0.2, transparent: true, opacity: 0.85
            }));
            break;
        case 'pod':
            geo = getGeometry(geoCache, 'pod', () => new THREE.DodecahedronGeometry(0.5));
            mat = getMaterial(matCache, `pod_${color}`, () => new THREE.MeshPhongMaterial({
                color, emissive: color, emissiveIntensity: 0.25, transparent: true, opacity: 0.8
            }));
            break;
        case 'pod-offline':
            geo = getGeometry(geoCache, 'pod', () => new THREE.DodecahedronGeometry(0.5));
            mat = getMaterial(matCache, 'pod-offline', () => new THREE.MeshPhongMaterial({
                color: OFFLINE, emissive: OFFLINE, emissiveIntensity: 0.1, transparent: true, opacity: 0.5
            }));
            break;
        case 'service':
            geo = getGeometry(geoCache, 'service', () => new THREE.TorusGeometry(0.5, 0.2, 8, 16));
            mat = getMaterial(matCache, `service_${color}`, () => new THREE.MeshPhongMaterial({
                color, emissive: color, emissiveIntensity: 0.2, transparent: true, opacity: 0.85
            }));
            break;
        case 'service-offline':
            geo = getGeometry(geoCache, 'service', () => new THREE.TorusGeometry(0.5, 0.2, 8, 16));
            mat = getMaterial(matCache, 'service-offline', () => new THREE.MeshPhongMaterial({
                color: OFFLINE, emissive: OFFLINE, emissiveIntensity: 0.05, transparent: true, opacity: 0.45
            }));
            break;
        case 'cloud':
            geo = getGeometry(geoCache, 'cloud', () => new THREE.IcosahedronGeometry(1.0));
            mat = getMaterial(matCache, `cloud_${color}`, () => new THREE.MeshPhongMaterial({
                color, emissive: color, emissiveIntensity: 0.3, transparent: true, opacity: 0.7, wireframe: true
            }));
            break;
        case 'dns':
            geo = getGeometry(geoCache, 'dns', () => new THREE.TetrahedronGeometry(0.6));
            mat = getMaterial(matCache, `dns_${color}`, () => new THREE.MeshPhongMaterial({
                color, emissive: color, emissiveIntensity: 0.2, transparent: true, opacity: 0.85
            }));
            break;
        default:
            geo = getGeometry(geoCache, 'default', () => new THREE.SphereGeometry(0.6, 10, 10));
            mat = getMaterial(matCache, `default_${color}`, () => new THREE.MeshPhongMaterial({
                color, emissive: color, emissiveIntensity: 0.15, transparent: true, opacity: 0.8
            }));
    }

    // Clone so each mesh owns its own material — required for per-node search dimming
    const meshMat = mat.clone();
    const mesh = new THREE.Mesh(geo, meshMat);

    // Store base values for InteractionManager.clearSearch() to restore
    mesh.userData.baseOpacity = meshMat.opacity;
    mesh.userData.baseEmissive = meshMat.emissiveIntensity ?? 0;

    // Glow ring — cached by color to avoid per-node material leaks
    const glowGeo = getGeometry(geoCache, 'glow_ring', () => new THREE.RingGeometry(0.8, 1.1, 16));
    const glowMat = getMaterial(matCache, `glow_${color}`, () =>
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.15, side: THREE.DoubleSide })
    );
    const glow = new THREE.Mesh(glowGeo, glowMat);
    glow.rotation.x = -Math.PI / 2;
    glow.position.y = -0.3;
    mesh.add(glow);

    return mesh;
}

/**
 * Create a screen-constant text label sprite: a mono name on a dark plate, in the layer colour.
 * The sprite is sized in screen space by HomelabTopology3D._sizeLabels(); userData.aspect is
 * the canvas width/height it needs for that.
 * @param {string} text
 * @param {THREE.Vector3} position
 * @param {number} color - Layer colour (hex number)
 * @returns {THREE.Sprite}
 */
export function createLabel(text, position, color) {
    const h = 64, pad = 14;
    const font = `600 34px ${css.getPropertyValue('--font-mono').trim() || 'monospace'}`;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    ctx.font = font;
    canvas.width = Math.ceil(ctx.measureText(text).width) + pad * 2;
    canvas.height = h;
    ctx.fillStyle = 'rgba(0, 10, 5, 0.8)';
    ctx.fillRect(0, 0, canvas.width, h);
    ctx.font = font;  // resizing the canvas resets context state
    ctx.fillStyle = `#${new THREE.Color(color).getHexString()}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, pad, h / 2 + 2);

    const texture = new THREE.CanvasTexture(canvas);
    texture.minFilter = THREE.LinearFilter;
    const mat = new THREE.SpriteMaterial({
        map: texture, transparent: true, sizeAttenuation: false, depthTest: false
    });
    const sprite = new THREE.Sprite(mat);
    sprite.renderOrder = 10;
    sprite.center.set(0.5, 0);           // anchor at bottom-centre, sits above the node
    sprite.position.copy(position);
    sprite.position.y += 1.2;
    sprite.userData.aspect = canvas.width / h;
    return sprite;
}
