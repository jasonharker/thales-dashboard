// File: src/scripts/three.js
// The scene was tuned on three r128. Every 3D module imports THREE from here so these
// run before any Color is built: hex values stay as-is (r152 colour management off) and
// the renderer writes them straight out (see LEGACY_OUTPUT). Light intensities are
// multiplied by LIGHT_SCALE (π) to undo r155's physically-correct lighting units.
import * as THREE from 'three';

THREE.ColorManagement.enabled = false;

export const LEGACY_OUTPUT = THREE.LinearSRGBColorSpace;
export const LIGHT_SCALE = Math.PI;
export * from 'three';
