(() => {
  const FRAME_COUNT = 118;
  const START_FRAME = 24;
  const END_FRAME = 112;
  const FRAME_DIR = "frames";
  const LERP_FACTOR = 0.14;
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const canvas = document.getElementById("sequence-canvas");
  const ctx = canvas.getContext("2d");

  const frames = new Array(FRAME_COUNT);
  let targetFrame = START_FRAME;
  let currentFrame = START_FRAME;
  let lastDrawnIndex = -1;
  let lastCanvasWidth = 0;
  let lastCanvasHeight = 0;
  let rafId = null;

  function getFramePath(index) {
    const number = String(index + 1).padStart(4, "0");
    return `${FRAME_DIR}/frame_${number}.jpg`;
  }

  function resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = Math.max(window.innerHeight, canvas.clientHeight || 0);

    // Avoid reallocating canvas on minor Android browser URL-bar height shifts
    if (
      width === lastCanvasWidth &&
      lastCanvasHeight > 0 &&
      Math.abs(height - lastCanvasHeight) < 120
    ) {
      return;
    }

    lastCanvasWidth = width;
    lastCanvasHeight = height;

    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    lastDrawnIndex = -1;
    renderFrame(Math.round(currentFrame));
  }

  function findNearestLoadedFrame(index) {
    if (frames[index]?.complete && frames[index].naturalWidth > 0) {
      return frames[index];
    }

    for (let offset = 1; offset < FRAME_COUNT; offset++) {
      const prev = index - offset;
      if (prev >= 0 && frames[prev]?.complete && frames[prev].naturalWidth > 0) {
        return frames[prev];
      }
      const next = index + offset;
      if (next < FRAME_COUNT && frames[next]?.complete && frames[next].naturalWidth > 0) {
        return frames[next];
      }
    }

    return null;
  }

  function renderFrame(index) {
    const clampedIndex = Math.max(0, Math.min(FRAME_COUNT - 1, index));
    if (clampedIndex === lastDrawnIndex) return;

    const img = findNearestLoadedFrame(clampedIndex);
    if (!img) return;

    const viewWidth = lastCanvasWidth || window.innerWidth;
    const viewHeight = lastCanvasHeight || window.innerHeight;
    const imgRatio = img.naturalWidth / img.naturalHeight;
    const viewRatio = viewWidth / viewHeight;

    // Cover-fit so the animated backdrop fills any viewport cleanly
    let drawWidth;
    let drawHeight;
    let offsetX;
    let offsetY;

    if (viewRatio > imgRatio) {
      drawWidth = viewWidth;
      drawHeight = drawWidth / imgRatio;
      offsetX = 0;
      offsetY = (viewHeight - drawHeight) / 2;
    } else {
      drawHeight = viewHeight;
      drawWidth = drawHeight * imgRatio;
      // Keep the subject centered cleanly on narrow portrait Android screens
      const focalX = viewRatio < 1 ? 0.54 : 0.5;
      offsetX = (viewWidth - drawWidth) * focalX;
      offsetY = 0;
    }

    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, viewWidth, viewHeight);
    ctx.drawImage(img, offsetX, offsetY, drawWidth, drawHeight);

    if (frames[clampedIndex]?.complete && frames[clampedIndex].naturalWidth > 0) {
      lastDrawnIndex = clampedIndex;
    }
  }

  function updateTargetFromScroll() {
    const maxScroll = document.documentElement.scrollHeight - window.innerHeight;
    if (maxScroll <= 0) {
      targetFrame = START_FRAME;
      return;
    }

    const progress = Math.max(0, Math.min(1, window.scrollY / maxScroll));
    targetFrame = START_FRAME + progress * (END_FRAME - START_FRAME);
  }

  function tick() {
    const diff = targetFrame - currentFrame;
    if (prefersReducedMotion || Math.abs(diff) < 0.01) {
      currentFrame = targetFrame;
    } else {
      currentFrame += diff * LERP_FACTOR;
    }

    renderFrame(Math.round(currentFrame));

    if (!prefersReducedMotion && Math.abs(targetFrame - currentFrame) >= 0.01) {
      rafId = requestAnimationFrame(tick);
    } else {
      rafId = null;
    }
  }

  function startAnimationLoop() {
    if (prefersReducedMotion) {
      currentFrame = targetFrame;
      renderFrame(Math.round(currentFrame));
      return;
    }

    if (rafId === null) {
      rafId = requestAnimationFrame(tick);
    }
  }

  function loadSingleFrame(index) {
    if (frames[index]) return;
    const img = new Image();
    img.decoding = "async";
    img.src = getFramePath(index);

    img.addEventListener("load", () => {
      if (lastDrawnIndex === -1 || Math.round(currentFrame) === index) {
        renderFrame(Math.round(currentFrame));
      }
    });

    frames[index] = img;
  }

  function preloadFrames() {
    loadSingleFrame(START_FRAME);
    // Load keyframe stride within active range first so scrubbing stays instant
    for (let i = START_FRAME; i <= END_FRAME; i += 4) {
      loadSingleFrame(i);
    }
    for (let i = START_FRAME; i <= END_FRAME; i++) {
      loadSingleFrame(i);
    }
  }

  // Reveal sections smoothly on scroll
  function initScrollReveals() {
    const revealEls = document.querySelectorAll(".reveal");
    if (prefersReducedMotion || !("IntersectionObserver" in window)) {
      revealEls.forEach((el) => el.classList.add("is-visible"));
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.01, rootMargin: "0px 0px -30px 0px" }
    );

    revealEls.forEach((el) => observer.observe(el));
  }

  window.addEventListener(
    "scroll",
    () => {
      updateTargetFromScroll();
      startAnimationLoop();
    },
    { passive: true }
  );

  window.addEventListener("resize", () => {
    updateTargetFromScroll();
    resizeCanvas();
  });

  preloadFrames();
  updateTargetFromScroll();
  currentFrame = targetFrame;
  resizeCanvas();
  initScrollReveals();
})();
