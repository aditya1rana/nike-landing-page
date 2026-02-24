/**
 * ══════════════════════════════════════════════════════
 *  NIKE AIR MAX PULSE — TIGER EXPERIENCE
 *  Dual-Canvas Scrollytelling Engine
 *  v2.0 — ES6+ Class-Based Architecture
 * ══════════════════════════════════════════════════════
 */

'use strict';

/* ── Utility: Debounce ─────────────────────────────── */
function debounce(fn, wait = 150) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn.apply(this, args), wait);
  };
}

/* ── Utility: clamp ────────────────────────────────── */
function clamp(val, min, max) {
  return Math.min(Math.max(val, min), max);
}

/* ════════════════════════════════════════════════════
   CLASS: TigerExperience
   Manages all dual-canvas logic, frame preloading,
   GSAP ScrollTrigger scrubbing, and Lenis integration.
   ════════════════════════════════════════════════════ */
class TigerExperience {
  constructor(options = {}) {
    this.config = {
      totalFrames: 242,
      frameBasePath: options.frameBasePath || './frames/',
      framePrefix:   options.framePrefix   || 'ezgif-frame-',
      frameExt:      options.frameExt      || '.jpg',
      frameDigits:   options.frameDigits   || 3,
      blurAmount:    options.blurAmount    || 40,
      saturation:    options.saturation    || 1.2,
      minPreloaded:  options.minPreloaded  || 20, // frames needed before unlock
      useFallback:   options.useFallback   !== false, // default true
    };

    // Canvas references
    this.canvasFg      = document.getElementById('tiger-canvas');
    this.canvasBg      = document.getElementById('ambient-canvas');
    this.ctxFg         = this.canvasFg  ? this.canvasFg.getContext('2d')  : null;
    this.ctxBg         = this.canvasBg  ? this.canvasBg.getContext('2d')  : null;

    // State
    this.frames         = [];
    this.currentFrame   = 0;
    this.targetFrame    = 0;
    this.rafId          = null;
    this.isLoaded       = false;
    this.loadedCount    = 0;
    this.progressBar    = document.getElementById('tiger-progress-bar');
    this.stickyEl       = document.querySelector('.tiger-sticky');

    // Fallback state
    this.fallbackActive = false;
    this.fallbackT      = 0;
    this.fallbackInc    = 0.008;

    // Bind handlers
    this._onResize = debounce(this._handleResize.bind(this), 200);
  }

  /* ──────── Initialise ──────────────────────────── */
  async init() {
    if (!this.canvasFg || !this.canvasBg) {
      console.warn('[TigerExperience] Canvas elements not found');
      return;
    }

    this._setSizes();
    window.addEventListener('resize', this._onResize);

    // Attempt to preload frames
    const framesExist = await this._pingFirstFrame();

    if (framesExist) {
      this._preloadFrames();
    } else if (this.config.useFallback) {
      console.info('[TigerExperience] Frames not found — activating procedural fallback');
      this._startFallback();
    }

    this._startRenderLoop();
  }

  /* ──────── Frame filename builder ─────────────── */
  _frameName(index) {
    const n = String(index).padStart(this.config.frameDigits, '0');
    return `${this.config.frameBasePath}${this.config.framePrefix}${n}${this.config.frameExt}`;
  }

  /* ──────── Ping test: does frame 1 exist? ──────── */
  async _pingFirstFrame() {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload  = () => resolve(true);
      img.onerror = () => resolve(false);
      img.src = this._frameName(1);
    });
  }

  /* ──────── Preload all frames ───────────────────── */
  _preloadFrames() {
    const total = this.config.totalFrames;
    this.frames = new Array(total + 1).fill(null);

    for (let i = 1; i <= total; i++) {
      const img = new Image();
      img.src = this._frameName(i);

      img.onload = () => {
        this.frames[i] = img;
        this.loadedCount++;

        // First batch ready: unlock animation
        if (!this.isLoaded && this.loadedCount >= this.config.minPreloaded) {
          this.isLoaded = true;
          this.stickyEl?.classList.add('loaded');
          this._setupScrollTrigger();
        }

        // All loaded
        if (this.loadedCount === total) {
          console.info('[TigerExperience] All frames loaded');
        }
      };

      img.onerror = () => {
        this.loadedCount++;
        // Fill with null — will skip rendering that frame
      };
    }
  }

  /* ──────── Canvas size sync ─────────────────────── */
  _setSizes() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W   = window.innerWidth;
    const H   = window.innerHeight;

    [this.canvasFg, this.canvasBg].forEach(c => {
      c.width  = W * dpr;
      c.height = H * dpr;
      c.style.width  = W + 'px';
      c.style.height = H + 'px';
      const ctx = c.getContext('2d');
      ctx.scale(dpr, dpr);
    });

    this.W   = W;
    this.H   = H;
    this.dpr = dpr;
  }

  /* ──────── Resize handler ───────────────────────── */
  _handleResize() {
    this._setSizes();
    this._drawFrame(this.currentFrame);
  }

  /* ──────── GSAP ScrollTrigger setup ─────────────── */
  _setupScrollTrigger() {
    if (typeof gsap === 'undefined' || typeof ScrollTrigger === 'undefined') {
      console.warn('[TigerExperience] GSAP / ScrollTrigger not available');
      return;
    }

    gsap.registerPlugin(ScrollTrigger);

    const self = this;
    const total = this.config.totalFrames;
    const proxy = { frame: 0 };

    gsap.to(proxy, {
      frame: total - 1,
      snap: 'frame',
      ease: 'none',
      scrollTrigger: {
        trigger:  '#tiger-section',
        start:    'top top',
        end:      'bottom bottom',
        scrub:    1.5,
        onUpdate: (st) => {
          self.targetFrame = Math.round(clamp(proxy.frame, 0, total - 1));
          if (self.progressBar) {
            self.progressBar.style.width = (st.progress * 100) + '%';
          }
        },
      },
    });
  }

  /* ──────── Render loop ──────────────────────────── */
  _startRenderLoop() {
    const loop = () => {
      this.rafId = requestAnimationFrame(loop);

      if (this.fallbackActive) {
        this._renderFallback();
        return;
      }

      // Lerp toward target frame for buttery interpolation
      const delta = this.targetFrame - this.currentFrame;
      if (Math.abs(delta) > 0.5) {
        this.currentFrame += delta * 0.12;
        this._drawFrame(Math.round(this.currentFrame));
      }
    };
    loop();
  }

  /* ──────── Draw a specific frame ────────────────── */
  _drawFrame(idx) {
    const img = this.frames[idx];
    if (!img) return;

    const W = this.W, H = this.H;

    // ── Foreground (contain) ──
    this._drawContain(this.ctxFg, img, W, H);

    // ── Ambient BG (cover, oversized for edge bleed) ──
    this._drawCover(this.ctxBg, img, W * 1.1, H * 1.1, -W * 0.05, -H * 0.05);
  }

  /* ──────── object-fit: contain drawing ─────────── */
  _drawContain(ctx, img, cW, cH) {
    ctx.clearRect(0, 0, cW, cH);

    const imgAR  = img.naturalWidth / img.naturalHeight;
    const cAR    = cW / cH;
    let dw, dh, dx, dy;

    if (imgAR > cAR) {
      dw = cW;
      dh = cW / imgAR;
    } else {
      dh = cH;
      dw = cH * imgAR;
    }

    dx = (cW - dw) / 2;
    dy = (cH - dh) / 2;

    ctx.drawImage(img, dx, dy, dw, dh);
  }

  /* ──────── object-fit: cover drawing ───────────── */
  _drawCover(ctx, img, cW, cH, offsetX = 0, offsetY = 0) {
    ctx.clearRect(0, 0, cW + Math.abs(offsetX) * 2, cH + Math.abs(offsetY) * 2);

    const imgAR = img.naturalWidth / img.naturalHeight;
    const cAR   = cW / cH;
    let dw, dh, dx, dy;

    if (imgAR > cAR) {
      dh = cH;
      dw = cH * imgAR;
    } else {
      dw = cW;
      dh = cW / imgAR;
    }

    dx = offsetX + (cW - dw) / 2;
    dy = offsetY + (cH - dh) / 2;

    ctx.drawImage(img, dx, dy, dw, dh);
  }

  /* ──────── Procedural Fallback ──────────────────── */
  _startFallback() {
    this.fallbackActive = true;
    this.stickyEl?.classList.add('loaded');
    this._setupScrollTriggerFallback();
  }

  _setupScrollTriggerFallback() {
    if (typeof gsap === 'undefined') return;
    gsap.registerPlugin(ScrollTrigger);

    ScrollTrigger.create({
      trigger:  '#tiger-section',
      start:    'top top',
      end:      'bottom bottom',
      scrub:    1,
      onUpdate: (st) => {
        this.fallbackT = st.progress;
        if (this.progressBar) {
          this.progressBar.style.width = (st.progress * 100) + '%';
        }
      },
    });
  }

  _renderFallback() {
    const W = this.W, H = this.H;
    const t = this.fallbackT;

    // ── Dynamic cheetah-inspired gradient background ──
    const hue1  = 25 + t * 40;         // orange to warm gold
    const hue2  = 15 + t * 20;         // deep amber
    const light = 8 + t * 12;

    // BG canvas (ambient)
    const bgCtx = this.ctxBg;
    bgCtx.clearRect(-W * 0.1, -H * 0.1, W * 1.2, H * 1.2);

    const grad = bgCtx.createRadialGradient(
      W * (0.4 + t * 0.2), H * 0.5, 0,
      W * 0.5, H * 0.5, W * 0.8
    );
    grad.addColorStop(0, `hsl(${hue1}, 70%, ${light + 10}%)`);
    grad.addColorStop(0.5, `hsl(${hue2}, 60%, ${light}%)`);
    grad.addColorStop(1, `hsl(${hue2 - 10}, 40%, 4%)`);

    bgCtx.fillStyle = grad;
    bgCtx.fillRect(-W * 0.1, -H * 0.1, W * 1.2, H * 1.2);

    // FG canvas (silhouette cheetah animation)
    const ctx = this.ctxFg;
    ctx.clearRect(0, 0, W, H);

    // === Draw cheetah silhouette ===
    this._drawCheetahSilhouette(ctx, W, H, t);
  }

  _drawCheetahSilhouette(ctx, W, H, t) {
    ctx.save();

    // Ground / speed lines
    const y0 = H * 0.68;
    ctx.strokeStyle = `rgba(255,180,60,${0.08 + Math.sin(t * Math.PI * 6) * 0.04})`;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 12; i++) {
      const lx = ((t * 4 - i * 0.09) % 1) * W * 1.3 - W * 0.15;
      const len = 60 + i * 15;
      ctx.beginPath();
      ctx.moveTo(lx, y0 + i * 3);
      ctx.lineTo(lx - len, y0 + i * 3);
      ctx.stroke();
    }

    // Cheetah body position: runs across screen
    const bodyX = W * 0.15 + t * W * 0.7;
    const bodyY = H * 0.50;

    // Motion bounce
    const bounce = Math.abs(Math.sin(t * Math.PI * 16)) * H * 0.025;
    const BY = bodyY - bounce;

    // Scale relative to canvas
    const scale = Math.min(W, H) * 0.0025;

    ctx.translate(bodyX, BY);
    ctx.scale(scale, scale);

    // Shadow under body
    ctx.fillStyle = `rgba(0,0,0,0.25)`;
    ctx.beginPath();
    ctx.ellipse(0, 90 + (bounce / scale), 70, 12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body
    ctx.fillStyle = `hsl(38, 85%, 58%)`;
    ctx.beginPath();
    ctx.ellipse(0, 0, 80, 40, Math.PI * 0.05, 0, Math.PI * 2);
    ctx.fill();

    // Spots
    ctx.fillStyle = `rgba(0,0,0,0.45)`;
    const spots = [
      [-30, -10, 8, 6], [-10, -18, 6, 5], [15, -12, 7, 5],
      [-40,  5, 6, 5],  [5,   8, 8, 6],  [30,  2, 6, 5],
    ];
    spots.forEach(([sx, sy, rx, ry]) => {
      ctx.beginPath();
      ctx.ellipse(sx, sy, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    });

    // Head
    ctx.fillStyle = `hsl(38, 85%, 56%)`;
    ctx.beginPath();
    ctx.ellipse(85, -22, 28, 22, Math.PI * 0.15, 0, Math.PI * 2);
    ctx.fill();

    // Ear (animated twitch)
    const earT = Math.sin(t * Math.PI * 9) * 5;
    ctx.fillStyle = `hsl(38, 80%, 52%)`;
    ctx.beginPath();
    ctx.moveTo(90, -40);
    ctx.lineTo(100 + earT, -62 - earT);
    ctx.lineTo(108, -42);
    ctx.closePath();
    ctx.fill();

    // Eye
    ctx.fillStyle = '#222';
    ctx.beginPath();
    ctx.ellipse(100, -25, 5, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tear mark (cheetah characteristic)
    ctx.strokeStyle = `rgba(0,0,0,0.5)`;
    ctx.lineWidth = 1.5 / scale;
    ctx.beginPath();
    ctx.moveTo(98, -22);
    ctx.quadraticCurveTo(95, -10, 93, -5);
    ctx.stroke();

    // Legs (running cycle)
    const cycle = t * Math.PI * 32;
    const legs = [
      { x: -50, phase: 0 },
      { x: -20, phase: Math.PI * 0.5 },
      { x:  20, phase: Math.PI },
      { x:  50, phase: Math.PI * 1.5 },
    ];

    ctx.strokeStyle = `hsl(38, 80%, 48%)`;
    ctx.lineWidth = 10 / scale;
    ctx.lineCap = 'round';

    legs.forEach(({ x, phase }) => {
      const swing = Math.sin(cycle + phase) * 35;
      ctx.beginPath();
      ctx.moveTo(x, 30);
      ctx.quadraticCurveTo(x + swing * 0.3, 60, x + swing, 90);
      ctx.stroke();

      // Paw
      ctx.fillStyle = `hsl(35, 70%, 42%)`;
      ctx.beginPath();
      ctx.ellipse(x + swing, 90, 8, 5, Math.atan2(30, swing - x) * 0.3, 0, Math.PI * 2);
      ctx.fill();
    });

    // Tail
    const tailSwing = Math.sin(cycle * 0.7) * 25;
    ctx.strokeStyle = `hsl(38, 75%, 55%)`;
    ctx.lineWidth = 8 / scale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-80, -5);
    ctx.bezierCurveTo(-110, -30 + tailSwing, -130, -20 + tailSwing * 1.3, -120, 10 + tailSwing * 0.5);
    ctx.stroke();

    ctx.restore();

    // Nike swoosh watermark
    ctx.save();
    ctx.globalAlpha = 0.06 + Math.sin(t * Math.PI) * 0.02;
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${W * 0.12}px Antonio, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('JUST DO IT', W / 2, H * 0.88);
    ctx.restore();
  }

  /* ──────── Destroy ──────────────────────────────── */
  destroy() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this._onResize);
  }
}

/* ════════════════════════════════════════════════════
   CLASS: SmoothScroll (Lenis wrapper)
   ════════════════════════════════════════════════════ */
class SmoothScroll {
  constructor() {
    this.lenis  = null;
    this.rafId  = null;
  }

  init() {
    if (typeof Lenis === 'undefined') {
      console.warn('[SmoothScroll] Lenis not available');
      return;
    }

    this.lenis = new Lenis({
      duration:    1.25,
      easing:      (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      direction:   'vertical',
      smooth:      true,
      touchMultiplier: 2,
    });

    // Sync with GSAP ticker if available
    if (typeof gsap !== 'undefined') {
      gsap.ticker.add((time) => {
        this.lenis.raf(time * 1000);
      });
      gsap.ticker.lagSmoothing(0);
    } else {
      this._loop();
    }

    // Sync with ScrollTrigger
    if (typeof ScrollTrigger !== 'undefined') {
      this.lenis.on('scroll', ScrollTrigger.update);
    }
  }

  _loop(time) {
    this.lenis.raf(time);
    this.rafId = requestAnimationFrame(this._loop.bind(this));
  }

  scrollTo(target, options = {}) {
    this.lenis?.scrollTo(target, options);
  }

  destroy() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.lenis?.destroy();
  }
}

/* ════════════════════════════════════════════════════
   CLASS: Carousel
   Horizontal scroll with snap and nav buttons
   ════════════════════════════════════════════════════ */
class Carousel {
  constructor(trackId, prevId, nextId) {
    this.track    = document.getElementById(trackId);
    this.prevBtn  = document.getElementById(prevId);
    this.nextBtn  = document.getElementById(nextId);
    this.cardW    = 0;
    this._init();
  }

  _init() {
    if (!this.track) return;

    this.prevBtn?.addEventListener('click', () => this._scroll(-1));
    this.nextBtn?.addEventListener('click', () => this._scroll(1));

    this.track.addEventListener('scroll', debounce(() => this._updateButtons(), 80));
    window.addEventListener('resize', debounce(() => this._calcCard(), 150));

    this._calcCard();
    this._updateButtons();
  }

  _calcCard() {
    const first = this.track.querySelector('.product-card');
    if (first) {
      this.cardW = first.offsetWidth + parseInt(
        getComputedStyle(this.track).gap || 0
      );
    }
  }

  _scroll(dir) {
    this.track.scrollBy({ left: this.cardW * dir, behavior: 'smooth' });
  }

  _updateButtons() {
    if (!this.track) return;
    const { scrollLeft, scrollWidth, clientWidth } = this.track;
    if (this.prevBtn) this.prevBtn.disabled = scrollLeft <= 4;
    if (this.nextBtn) this.nextBtn.disabled = scrollLeft + clientWidth >= scrollWidth - 4;
  }
}

/* ════════════════════════════════════════════════════
   CLASS: RevealObserver
   IntersectionObserver-based scroll reveal
   ════════════════════════════════════════════════════ */
class RevealObserver {
  constructor() {
    this.items = document.querySelectorAll('[data-reveal]');
    this._init();
  }

  _init() {
    if (!('IntersectionObserver' in window)) {
      // Fallback: show all
      this.items.forEach(el => el.classList.add('visible'));
      return;
    }

    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('visible');
          io.unobserve(entry.target);
        }
      });
    }, {
      threshold: 0.12,
      rootMargin: '0px 0px -40px 0px',
    });

    this.items.forEach(el => io.observe(el));
  }
}

/* ════════════════════════════════════════════════════
   CLASS: NavController
   Handles nav scroll effect, hamburger, mobile menu
   ════════════════════════════════════════════════════ */
class NavController {
  constructor() {
    this.nav        = document.getElementById('nav');
    this.toggle     = document.getElementById('menu-toggle');
    this.menu       = document.getElementById('mobile-menu');
    this.isOpen     = false;
    this._init();
  }

  _init() {
    // Scroll-based nav style
    window.addEventListener('scroll', () => {
      if (window.scrollY > 60) {
        this.nav?.classList.add('scrolled');
      } else {
        this.nav?.classList.remove('scrolled');
      }
    }, { passive: true });

    // Hamburger toggle
    this.toggle?.addEventListener('click', () => this._toggleMenu());

    // Close on outside click
    document.addEventListener('click', (e) => {
      if (this.isOpen && !this.nav?.contains(e.target)) {
        this._closeMenu();
      }
    });

    // Close on link click
    this.menu?.querySelectorAll('a').forEach(a => {
      a.addEventListener('click', () => this._closeMenu());
    });
  }

  _toggleMenu() {
    this.isOpen ? this._closeMenu() : this._openMenu();
  }

  _openMenu() {
    this.isOpen = true;
    this.menu?.classList.add('open');
    this.menu?.setAttribute('aria-hidden', 'false');
    this.toggle?.classList.add('open');
    this.toggle?.setAttribute('aria-expanded', 'true');
  }

  _closeMenu() {
    this.isOpen = false;
    this.menu?.classList.remove('open');
    this.menu?.setAttribute('aria-hidden', 'true');
    this.toggle?.classList.remove('open');
    this.toggle?.setAttribute('aria-expanded', 'false');
  }
}

/* ════════════════════════════════════════════════════
   CLASS: WishlistController
   Toggles heart icons on product cards
   ════════════════════════════════════════════════════ */
class WishlistController {
  constructor() {
    document.querySelectorAll('.product-card__wishlist').forEach(btn => {
      btn.addEventListener('click', () => {
        btn.classList.toggle('active');
        const isActive = btn.classList.contains('active');
        btn.setAttribute('aria-label', isActive ? 'Remove from wishlist' : 'Add to wishlist');
        this._pulse(btn);
      });
    });
  }

  _pulse(el) {
    el.style.transform = 'scale(1.35)';
    setTimeout(() => { el.style.transform = ''; }, 220);
  }
}

/* ════════════════════════════════════════════════════
   MAIN BOOTSTRAP
   ════════════════════════════════════════════════════ */
function bootstrap() {
  // 0. Smooth scroll (init FIRST so Lenis raf is set up)
  const smoothScroll = new SmoothScroll();
  smoothScroll.init();

  // 1. Tiger experience
  const tiger = new TigerExperience({
    frameBasePath: './frames/',
    framePrefix:   'ezgif-frame-',
    frameExt:      '.jpg',
    frameDigits:   3,
    useFallback:   true,
  });
  tiger.init();

  // 2. Nav
  const nav = new NavController();

  // 3. Carousel
  const carousel = new Carousel('carousel-track', 'prev-btn', 'next-btn');

  // 4. Scroll reveal
  const reveal = new RevealObserver();

  // 5. Wishlist
  const wishlist = new WishlistController();

  // 6. Smooth anchor scrolling for hero CTA
  document.querySelectorAll('.tiger-cta, .nav__link, .mobile-menu a').forEach(a => {
    const href = a.getAttribute('href');
    if (href && href.startsWith('#') && href.length > 1) {
      a.addEventListener('click', (e) => {
        const target = document.querySelector(href);
        if (target) {
          e.preventDefault();
          smoothScroll.scrollTo(target, { duration: 1.4, easing: (t) => 1 - Math.pow(1 - t, 3) });
        }
      });
    }
  });

  // 7. GSAP reveal animations for section headings
  if (typeof gsap !== 'undefined' && typeof ScrollTrigger !== 'undefined') {
    gsap.registerPlugin(ScrollTrigger);

    // Stagger child animations for essentials grid
    gsap.utils.toArray('.essential-card').forEach((card, i) => {
      gsap.fromTo(card, {
        opacity: 0,
        y: 48,
      }, {
        opacity: 1,
        y: 0,
        duration: 0.85,
        ease: 'power3.out',
        delay: i * 0.12,
        scrollTrigger: {
          trigger: card,
          start: 'top 88%',
          once: true,
        },
      });
    });

    // Featured banner parallax
    const featImg = document.querySelector('.featured-banner__img');
    if (featImg) {
      gsap.to(featImg, {
        yPercent: -10,
        ease: 'none',
        scrollTrigger: {
          trigger: '.featured-banner',
          start:  'top bottom',
          end:    'bottom top',
          scrub:  1,
        },
      });
    }

    // Product cards stagger on enter
    gsap.utils.toArray('.product-card').forEach((card, i) => {
      gsap.fromTo(card, {
        opacity:    0,
        y:          36,
        scale:      0.96,
      }, {
        opacity:    1,
        y:          0,
        scale:      1,
        duration:   0.7,
        ease:       'power3.out',
        delay:      i * 0.08,
        scrollTrigger: {
          trigger: '.carousel-section',
          start:   'top 80%',
          once:    true,
        },
      });
    });
  }

  // Expose for debugging
  window.__nike = { tiger, smoothScroll, carousel, reveal };
}

/* ── Wait for GSAP & Lenis to load ─────────────────── */
function waitForLibs(libs, cb, timeout = 5000) {
  const start = Date.now();
  const check = () => {
    const ready = libs.every(lib => typeof window[lib] !== 'undefined');
    if (ready) {
      cb();
    } else if (Date.now() - start < timeout) {
      setTimeout(check, 50);
    } else {
      console.warn('[Nike] Libs timeout — bootstrapping anyway');
      cb();
    }
  };
  check();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    waitForLibs(['gsap', 'ScrollTrigger', 'Lenis'], bootstrap);
  });
} else {
  waitForLibs(['gsap', 'ScrollTrigger', 'Lenis'], bootstrap);
}
