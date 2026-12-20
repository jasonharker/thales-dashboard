// Browser compatibility and performance detection utility
// Version: 1.0.0
export class BrowserOptimizer {
    constructor() {
        this.browser = this.detectBrowser();
        this.features = this.detectFeatures();
        this.applyOptimalSettings();
    }

    detectBrowser() {
        const ua = navigator.userAgent;
        const browser = {
            isSafari: /^((?!chrome|android).)*safari/i.test(ua),
            isFirefox: /firefox|zen\//i.test(ua),
            isChrome: /chrome/i.test(ua) && !/edge/i.test(ua),
            isEdge: /edg/i.test(ua),
            isMobile: /mobile|android|iphone|ipad/i.test(ua),
            isIOS: /iphone|ipad|ipod/i.test(ua)
        };
        return browser;
    }

    detectFeatures() {
        return {
            hasPassiveEvents: this.testPassiveEvents(),
            hasWebGL2: this.testWebGL2(),
            hasRAF: typeof requestAnimationFrame !== 'undefined',
            hasPerformanceAPI: typeof performance !== 'undefined',
            maxTextureSize: this.getMaxTextureSize(),
            devicePixelRatio: window.devicePixelRatio || 1
        };
    }

    testPassiveEvents() {
        let supportsPassive = false;
        try {
            const opts = Object.defineProperty({}, 'passive', {
                get: () => { supportsPassive = true; }
            });
            window.addEventListener('test', null, opts);
            window.removeEventListener('test', null, opts);
        } catch (e) {}
        return supportsPassive;
    }

    testWebGL2() {
        try {
            const canvas = document.createElement('canvas');
            return !!canvas.getContext('webgl2');
        } catch (e) {
            return false;
        }
    }

    getMaxTextureSize() {
        try {
            const canvas = document.createElement('canvas');
            const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
            return gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 2048;
        } catch (e) {
            return 2048; // Safe fallback
        }
    }

    applyOptimalSettings() {
        this.settings = {
            // Pixel ratio: Safari/iOS needs more aggressive capping
            maxPixelRatio: this.browser.isSafari || this.browser.isIOS ? 1.5 : 2,

            // Canvas texture limits
            maxCanvasSize: this.browser.isSafari ?
                Math.min(this.features.maxTextureSize, 4096) :
                this.features.maxTextureSize,

            // Animation frame rates
            targetFPS: this.browser.isMobile ? 30 : 60,
            effectsFPS: this.browser.isMobile ? 10 : 15,

            // Memory management
            aggressiveCleanup: this.browser.isSafari || this.browser.isMobile,

            // WebGL settings
            useWebGL2: this.features.hasWebGL2 && !this.browser.isSafari,
            antialias: !this.browser.isMobile,
            powerPreference: this.browser.isMobile ? 'default' : 'high-performance',

            // Event listener options
            passiveEvents: this.features.hasPassiveEvents,

            // Digital rain optimization
            digitalRainColumns: this.browser.isMobile ? 30 : 60,
            digitalRainFPS: this.browser.isMobile ? 24 : 30,

            // 3D scene mobile optimizations
            particleSpawnRate: this.browser.isMobile ? 0.2 : 0.5,
            particleSegments: this.browser.isMobile ? 3 : 4,
            fogDensity: this.browser.isMobile ? 0.01 : 0.006,
            labelCanvasSize: this.browser.isMobile ? [192, 48] : [256, 64]
        };

        console.log('Browser Optimizer Settings:', {
            browser: Object.entries(this.browser)
                .filter(([_, v]) => v)
                .map(([k]) => k)
                .join(', '),
            ...this.settings
        });
    }

    getRendererConfig() {
        return {
            antialias: this.settings.antialias,
            alpha: false,
            powerPreference: this.settings.powerPreference,
            precision: this.browser.isMobile ? 'lowp' : 'mediump',
            stencil: false, // Disable if not needed
            depth: true,
            premultipliedAlpha: false,
            preserveDrawingBuffer: false,
            failIfMajorPerformanceCaveat: false
        };
    }

    getPixelRatio() {
        return Math.min(
            window.devicePixelRatio || 1,
            this.settings.maxPixelRatio
        );
    }

    getRAFThrottle() {
        // Returns milliseconds between updates for throttled animations
        return 1000 / this.settings.effectsFPS;
    }

    shouldUsePassive() {
        return this.settings.passiveEvents;
    }

    // Memory cleanup scheduler
    scheduleCleanup(callback) {
        if (this.settings.aggressiveCleanup) {
            // More frequent cleanup on Safari/mobile
            return setInterval(callback, 30000); // Every 30 seconds
        } else {
            return setInterval(callback, 60000); // Every minute
        }
    }
}

// Singleton instance
let optimizerInstance = null;
export function getBrowserOptimizer() {
    if (!optimizerInstance) {
        optimizerInstance = new BrowserOptimizer();
    }
    return optimizerInstance;
}
