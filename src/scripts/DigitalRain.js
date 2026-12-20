// File: src/scripts/DigitalRain.js
// Canvas-based Matrix rain — row-stepping columns, glow effect
import { getBrowserOptimizer } from './BrowserOptimizer.js';

export class DigitalRain {
    constructor(containerId) {
        const container = document.getElementById(containerId);
        if (!container) return;

        // Detect Gecko directly from UA — don't rely solely on optimizer chain
        const ua = navigator.userAgent;
        this._isGecko  = /firefox|zen\//i.test(ua);
        this._isMobile = /mobile|android|iphone|ipad/i.test(ua);
        try {
            const opt = getBrowserOptimizer();
            this._fps = opt.settings.digitalRainFPS ?? 30;
        } catch (_) {
            this._fps = 30;
        }

        this._canvas = document.createElement('canvas');
        this._canvas.style.cssText = 'width:100%;height:100%;display:block;';
        this._ctx    = this._canvas.getContext('2d', { alpha: true });
        container.appendChild(this._canvas);

        // Offscreen canvas at 1/4 res for cross-browser glow (skip on mobile + Gecko)
        this._glowScale = (this._isMobile || this._isGecko) ? 0 : 0.25;
        this._glowCanvas = document.createElement('canvas');
        this._glowCtx = this._glowCanvas.getContext('2d', { alpha: true });

        this.chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789' +
                     'アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン';
        this._fontSize    = 14;
        this._rowHeight   = 28;
        this._columnWidth = 16;
        this._columns     = [];
        this._glowFrame   = 0;
        this._active      = false;
        this._timerId     = null;
        this._rafId       = null;
        this._resizeTimer = null;

        this._resize();
        this.start();

        document.addEventListener('visibilitychange', () => {
            if (document.hidden) this.pause(); else this.resume();
        });
        window.addEventListener('resize', () => {
            clearTimeout(this._resizeTimer);
            this._resizeTimer = setTimeout(() => this._resize(), 200);
        });
    }

    _resize() {
        const w = window.innerWidth;
        const h = window.innerHeight;
        this._canvas.width  = w;
        this._canvas.height = h;
        if (this._glowScale > 0) {
            this._glowCanvas.width  = Math.ceil(w * this._glowScale);
            this._glowCanvas.height = Math.ceil(h * this._glowScale);
        }

        this._ctx.font         = `${this._fontSize}px "JetBrains Mono", monospace`;
        this._ctx.textBaseline = 'top';
        this._ctx.clearRect(0, 0, w, h);

        const cw = this._columnWidth;
        let maxCols = Math.floor(w / cw);

        // Cap column count on mobile to reduce fill-rate
        if (this._isMobile) {
            try {
                const opt = getBrowserOptimizer();
                maxCols = Math.min(maxCols, opt.settings.digitalRainColumns ?? 30);
            } catch (_) {
                maxCols = Math.min(maxCols, 30);
            }
        }

        this._columns = [];
        for (let i = 0; i < maxCols; i++) {
            this._columns.push(this._makeColumn(i, h, true));
        }
    }

    _makeColumn(index, screenH, stagger) {
        const trailLength = 8 + Math.floor(Math.random() * 25);
        // speed: pixels per frame (smooth sub-row movement)
        const speed = 6 + Math.random() * 14;
        // Pre-fill characters so the strip falls as a complete unit
        const chars = [];
        for (let c = 0; c < trailLength; c++) {
            chars.push(this.chars[Math.floor(Math.random() * this.chars.length)]);
        }
        return {
            x:        index * this._columnWidth + Math.floor(Math.random() * 6 - 3),
            headY:    stagger ? -Math.floor(Math.random() * screenH * 2) : -(trailLength * this._rowHeight),
            chars,
            trailLength,
            speed
        };
    }

    _randomChar() {
        return this.chars[Math.floor(Math.random() * this.chars.length)];
    }

    _update() {
        const ctx = this._ctx;
        const w   = this._canvas.width;
        const h   = this._canvas.height;
        const rh  = this._rowHeight;

        ctx.clearRect(0, 0, w, h);

        ctx.font = `${this._fontSize}px "JetBrains Mono", monospace`;
        ctx.textBaseline = 'top';
        ctx.shadowBlur = 0;

        // Pass 1: draw all characters with NO shadowBlur (fast)
        for (let i = 0; i < this._columns.length; i++) {
            const col = this._columns[i];

            col.headY += col.speed;

            if (col.chars.length > 2) {
                const ri = Math.floor(Math.random() * (col.chars.length - 1));
                if (Math.random() < 0.08) col.chars[ri] = this._randomChar();
            }

            const len = col.chars.length;
            for (let j = 0; j < len; j++) {
                const drawY = col.headY - (len - 1 - j) * rh;
                if (drawY < -this._fontSize || drawY > h) continue;

                const brightness = len > 1 ? j / (len - 1) : 1;

                if (j === len - 1) {
                    // Lead char: bright green base + white overlay = stands out
                    ctx.fillStyle = '#00ff41';
                    ctx.fillText(col.chars[j], col.x, drawY);
                    ctx.fillStyle = '#ffffff';
                    ctx.fillText(col.chars[j], col.x, drawY);
                    continue;
                } else if (j >= len - 4 && len > 4) {
                    ctx.fillStyle = '#b0ffb0';
                } else {
                    const g = Math.floor(60 + 195 * brightness);
                    const a = 0.12 + 0.88 * brightness;
                    ctx.fillStyle = `rgba(0, ${g}, 20, ${a})`;
                }

                ctx.fillText(col.chars[j], col.x, drawY);
            }

            if (col.headY > h + col.trailLength * rh) {
                const newCol = this._makeColumn(i, h, false);
                newCol.x = col.x;
                this._columns[i] = newCol;
            }
        }

        // Pass 2: glow via downscale→upscale (skipped on mobile)
        if (this._glowScale > 0) {
            const gw = this._glowCanvas.width;
            const gh = this._glowCanvas.height;
            const gc = this._glowCtx;
            gc.clearRect(0, 0, gw, gh);
            gc.drawImage(this._canvas, 0, 0, gw, gh);
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.5;
            ctx.imageSmoothingEnabled = true;
            ctx.drawImage(this._glowCanvas, 0, 0, w, h);
            ctx.restore();
        }

        // Grid drawn AFTER glow so it isn't amplified by the lighter composite
        ctx.strokeStyle = this._isGecko ? 'rgba(0, 255, 65, 0.06)' : 'rgba(0, 255, 65, 0.15)';
        ctx.lineWidth = this._isGecko ? 0.5 : 1;
        ctx.beginPath();
        for (let x = 0; x < w; x += 30) {
            ctx.moveTo(x + 0.5, 0);
            ctx.lineTo(x + 0.5, h);
        }
        for (let y = 0; y < h; y += 30) {
            ctx.moveTo(0, y + 0.5);
            ctx.lineTo(w, y + 0.5);
        }
        ctx.stroke();
    }

    _schedule() {
        this._rafId = requestAnimationFrame((ts) => {
            if (!this._active) return;
            if (!this._lastFrame) this._lastFrame = ts;
            const elapsed = ts - this._lastFrame;
            if (elapsed >= 1000 / this._fps) {
                this._lastFrame = ts - (elapsed % (1000 / this._fps));
                if (!document.hidden) this._update();
            }
            this._schedule();
        });
    }

    start() {
        if (this._active) return;
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
            // ponytail: one static frame, not redrawn on resize — the rain stays, the motion doesn't
            for (let i = 0; i < 80; i++) this._update();
            return;
        }
        this._active = true;
        this._lastFrame = 0;
        this._schedule();
    }

    pause() {
        this._active = false;
        if (this._rafId) cancelAnimationFrame(this._rafId);
        this._rafId = null;
        this._lastFrame = 0;
    }

    resume() {
        if (!this._active) this.start();
    }

    destroy() {
        this.pause();
        clearTimeout(this._resizeTimer);
        if (this._canvas?.parentNode) this._canvas.parentNode.removeChild(this._canvas);
    }
}
