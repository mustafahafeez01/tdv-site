(() => {
  const deferredRunway = document.querySelector('[data-runway-source]');
  if (deferredRunway) {
    const observer = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      deferredRunway.src = deferredRunway.dataset.runwaySource;
      observer.disconnect();
    });
    observer.observe(deferredRunway);
  }

  const gallery = document.querySelector('[data-homepage-gallery]');
  if (!gallery) return;
  const viewport = window.tdvMotionViewport;
  const frame = gallery.querySelector('.homepage-phone');
  const views = [...gallery.querySelectorAll('[data-view]')];
  const images = views.map(view => view.querySelector('img'));
  const captions = [...gallery.querySelectorAll('[data-caption]')];
  const controls = gallery.querySelector('[data-controls]');
  const next = gallery.querySelector('[data-next]');
  const play = gallery.querySelector('[data-play]');
  const status = gallery.querySelector('[role=status]');
  const labels = [...play.querySelectorAll('span')];
  const dwell = {family: 3800, 'trip-check': 3500, documents: 3300};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const decoded = new Map();
  const postPaint = images[0].getAttribute('elementtiming') === 'homepage-family';
  let index = 0;
  let remainder = dwell[views[0].dataset.view];
  let entered = 0;
  let timer;
  let turn;
  let untrack;
  let request = 0;
  let waiting = false;
  let ready = false;
  let hovered = false;
  let paused = false;
  let ended = reduced.matches;
  let pageActive = true;

  // The live DOM image remains underneath the turn. The two textures share
  // output-pixel coordinates so adjoining squares sample the same image.
  function pictureTurn(from, to, complete) {
    const bounds = frame.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 3);
    const columns = 3;
    const width = Math.round(bounds.width * scale);
    const height = Math.round(bounds.height * scale);
    if (!width || !height || !images[from].naturalWidth || !images[to].naturalWidth) return null;

    // Keep the illustrated bezel on the underlying image where present.
    const clip = getComputedStyle(views[1]).clipPath;
    const polygon = clip.startsWith('polygon(');
    const coordinates = polygon ? clip.match(/-?[\d.]+% -?[\d.]+%/g) : null;
    const points = coordinates?.map(point => {
      const [x, y] = point.split(' ').map(parseFloat);
      return [x * width / 100, y * height / 100];
    }) ?? [[0, 0], [width, 0], [width, height], [0, height]];
    const outline = new Path2D();
    points.forEach(([x, y], i) => i === 0 ? outline.moveTo(x, y) : outline.lineTo(x, y));
    outline.closePath();
    const left = Math.min(...points.map(([x]) => x));
    const right = Math.max(...points.map(([x]) => x));
    const topEdge = Math.min(...points.map(([, y]) => y));
    const bottomEdge = Math.max(...points.map(([, y]) => y));
    const edge = (right - left) / columns;
    // Independent raster scales give equal horizontal and vertical CSS lengths.
    const edgeY = edge * bounds.width / width * height / bounds.height;
    const rows = Math.ceil((bottomEdge - topEdge) / edgeY);
    const duration = 1000;
    const turnTime = 240;
    const navy = '#09244b'; // The English hero gradient's 75% stop.
    const focalLength = edgeY * 5;
    const cells = [];
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++) {
        cells.push({
          column,
          x: left + column * edge,
          y: topEdge + row * edgeY,
          delay: (row + column * 0.72) / (rows - 1 + (columns - 1) * 0.72) * (duration - turnTime)
        });
      }
    }

    const canvas = document.createElement('canvas');
    canvas.className = 'homepage-picture-turn';
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:3';
    if (polygon) canvas.style.clipPath = clip;
    canvas.width = width;
    canvas.height = height;
    const paint = canvas.getContext('2d');
    if (!paint) return null;

    function texture(image) {
      const surface = document.createElement('canvas');
      surface.width = width;
      surface.height = height;
      const context = surface.getContext('2d');
      context.clip(outline);
      context.drawImage(image, 0, 0, width, image.naturalHeight * width / image.naturalWidth);
      return surface;
    }

    const front = texture(images[from]);
    const destination = images[to];
    const back = texture(destination);

    // Reveal settled cells directly on the eventual resting image. One
    // staircase outline avoids per-tile seams and a canvas-to-DOM resample.
    const settledBottoms = Array(columns).fill(topEdge);
    let visiblePath;
    function revealSettledCells() {
      const cssX = x => (x * bounds.width / width).toFixed(4);
      const cssY = y => (y * bounds.height / height).toFixed(4);
      let path = 'M ' + cssX(left) + ' ' + cssY(topEdge);
      settledBottoms.forEach((bottom, column) => {
        path += ' V ' + cssY(bottom) + ' H ' + cssX(left + (column + 1) * edge);
      });
      path += ' V ' + cssY(topEdge) + ' Z';
      if (path === visiblePath) return;
      visiblePath = path;
      destination.style.clipPath = 'path("' + path + '")';
      views[to].style.opacity = '1';
      views[to].style.zIndex = '2';
    }

    function paintCard(x, y, progress) {
      // The gap is opaque. Only the texture for this side of 90 degrees is sampled.
      paint.fillStyle = navy;
      // Adjacent backings share integer raster boundaries to avoid pale hairlines.
      const leftPixel = Math.round(x);
      const topPixel = Math.round(y);
      paint.fillRect(leftPixel, topPixel,
        Math.round(x + edge) - leftPixel, Math.round(y + edgeY) - topPixel);
      const eased = progress * progress * (3 - 2 * progress);
      const angle = Math.PI * eased;
      const frontFacing = progress < 0.5;
      const face = frontFacing ? front : back;
      const cosine = Math.abs(Math.cos(angle));
      if (cosine < 0.001) return;
      const depth = Math.sin(angle) * (frontFacing ? 1 : -1) / focalLength;
      const half = edgeY / 2;
      const centre = y + half;
      const top = -half * cosine / (1 + half * depth);
      const bottom = half * cosine / (1 - half * depth);

      paint.save();
      paint.beginPath();
      paint.rect(x, y, edge, edgeY);
      paint.clip();
      // Inverse perspective maps one destination scanline to its source band.
      for (let scan = Math.max(0, Math.floor(centre + top));
        scan < Math.min(height, Math.ceil(centre + bottom)); scan++) {
        const start = Math.max(top, scan - centre);
        const finish = Math.min(bottom, scan + 1 - centre);
        if (finish <= start) continue;
        const sourceStart = start / (cosine + start * depth);
        const sourceEnd = finish / (cosine + finish * depth);
        const sourceY = y + Math.max(0, half + sourceStart);
        const sourceHeight = Math.min(height, y + edgeY, y + half + sourceEnd) - sourceY;
        if (sourceHeight <= 0) continue;
        const projectedWidth = edge / (1 - (sourceY - centre + sourceHeight / 2) * depth);
        paint.drawImage(face, x, sourceY, edge, sourceHeight,
          x + (edge - projectedWidth) / 2, scan, projectedWidth, 1);
      }
      paint.restore();
    }

    let elapsed = 0;
    let started;
    let animation;
    let finished = false;
    function draw(now) {
      if (started === undefined) started = now;
      const time = elapsed + now - started;
      if (time >= duration) {
        finish();
        return;
      }

      paint.clearRect(0, 0, width, height);
      for (const {column, x, y, delay} of cells) {
        if (time <= delay) continue;
        const progress = (time - delay) / turnTime;
        if (progress >= 1) {
          settledBottoms[column] = Math.max(settledBottoms[column], Math.min(bottomEdge, y + edgeY));
        } else {
          paintCard(x, y, progress);
        }
      }
      revealSettledCells();
      animation = requestAnimationFrame(draw);
    }

    function pause() {
      cancelAnimationFrame(animation);
      animation = undefined;
      if (started !== undefined) elapsed += performance.now() - started;
      started = undefined;
    }

    function resume() {
      if (animation === undefined) animation = requestAnimationFrame(draw);
    }

    function finish() {
      if (finished) return;
      finished = true;
      pause();
      destination.style.clipPath = '';
      views[to].style.opacity = '';
      views[to].style.zIndex = '';
      complete();
      canvas.remove();
    }

    frame.appendChild(canvas);
    return {pause, resume, finish, width: bounds.width, height: bounds.height};
  }

  function showButton() {
    labels.forEach((label, position) => { label.hidden = position !== (ended ? 2 : paused ? 1 : 0); });
  }

  function clearDwell() {
    if (timer === undefined) return;
    clearTimeout(timer);
    timer = undefined;
    remainder = Math.max(0, remainder - (performance.now() - entered));
  }

  function stop() {
    clearDwell();
    ended = true;
    paused = false;
    showButton();
  }

  function show(target, announce = false) {
    index = target;
    views.forEach((view, position) => {
      const selected = position === index;
      view.classList.toggle('is-current', selected);
      view.style.zIndex = selected ? '1' : '';
      view.setAttribute('aria-hidden', String(!selected));
      captions[position].classList.toggle('is-current', selected);
      captions[position].setAttribute('aria-hidden', String(!selected));
    });
    if (announce) status.textContent = captions[target].textContent;
  }

  function select(target, automatic) {
    function finish() {
      untrack?.();
      untrack = undefined;
      turn = undefined;
      show(target, !automatic);
      if (automatic && target === 0) stop();
      else sync();
    }

    if (!reduced.matches && viewport.visible(frame) && index !== target) {
      turn = pictureTurn(index, target, finish);
      if (turn) {
        turn.automatic = automatic;
        untrack = viewport.track(frame, turn.finish);
        sync();
        return;
      }
    }
    finish();
  }

  function sync() {
    if (!pageActive || !viewport.visible(frame)) {
      clearDwell();
      turn?.finish();
      return;
    }
    if (turn) {
      if (turn.automatic && (hovered || paused)) turn.pause();
      else turn.resume();
      return;
    }
    if (!ready || ended || hovered || paused || waiting) {
      clearDwell();
      return;
    }
    if (timer === undefined) {
      entered = performance.now();
      timer = setTimeout(() => {
        timer = undefined;
        remainder = 0;
        if (viewport.visible(frame)) advance(true);
      }, remainder);
    }
  }

  viewport.watch([frame], sync);
  for (const event of ['pointerenter', 'pointerleave']) {
    frame.addEventListener(event, pointer => {
      if (pointer.pointerType !== 'mouse') return;
      hovered = event === 'pointerenter';
      sync();
    });
  }
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => {
    pageActive = false;
    request++;
    waiting = false;
    sync();
  });
  window.tdvOnMotionPageShow(() => {
    pageActive = true;
    sync();
  });
  new ResizeObserver(() => {
    if (!turn) return;
    const {width, height} = frame.getBoundingClientRect();
    if (width !== turn.width || height !== turn.height) turn.finish();
  }).observe(frame);

  reduced.addEventListener('change', () => {
    if (!reduced.matches) return;
    stop();
    turn?.finish();
  });
  play.addEventListener('click', () => {
    if (ended) {
      request++;
      waiting = false;
      turn?.finish();
      if (!images[0].complete || !images[0].naturalWidth) return;
      show(0, true);
      if (reduced.matches) return;
      ended = false;
      remainder = dwell[views[0].dataset.view];
    } else {
      paused = !paused;
    }
    showButton();
    sync();
  });

  function prepare(target, demand = false) {
    const image = images[target];
    if (demand && target) image.fetchPriority = 'high';
    if (!decoded.has(target)) {
      if (target) image.src = image.dataset.src;
      decoded.set(target, image.decode().then(() => true, () => {
        if (target) image.removeAttribute('src');
        decoded.delete(target);
        return false;
      }));
    }
    return decoded.get(target);
  }

  async function advance(automatic) {
    const target = (index + 1) % views.length;
    const ticket = ++request;
    waiting = true;
    const available = await prepare(target, !automatic);
    if (ticket !== request) return;
    waiting = false;
    if (!available) {
      stop();
      return;
    }
    if (automatic && (ended || paused || !viewport.visible(frame) || hovered || !pageActive)) return;
    remainder = dwell[views[target].dataset.view];
    select(target, automatic);
  }

  next.addEventListener('click', () => {
    stop();
    if (waiting) return;
    turn?.finish();
    advance(false);
  });
  controls.hidden = false;
  next.disabled = !postPaint;
  showButton();

  function afterFamilyPresentation() {
    return new Promise(resolve => {
      let observer;
      const finish = () => {
        observer?.disconnect();
        clearTimeout(limit);
        resolve();
      };
      const limit = setTimeout(finish, 500);
      if (postPaint && window.PerformanceObserver?.supportedEntryTypes?.includes('element')) {
        observer = new PerformanceObserver(list => {
          if (list.getEntries().some(entry => entry.identifier === 'homepage-family' && entry.renderTime > 0)) finish();
        });
        observer.observe({type: 'element', buffered: true});
      } else {
        requestAnimationFrame(() => requestAnimationFrame(finish));
      }
    });
  }

  async function load() {
    if (!await prepare(0)) {
      stop();
      return;
    }
    await afterFamilyPresentation();
    ready = true;
    next.disabled = false;
    sync();
    images.slice(1).forEach((_, offset) => prepare(offset + 1));
  }
  load();
})();
