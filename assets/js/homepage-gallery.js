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
  const frame = gallery.querySelector('.homepage-phone');
  const views = [...gallery.querySelectorAll('[data-view]')];
  const captions = [...gallery.querySelectorAll('[data-caption]')];
  const controls = gallery.querySelector('[data-controls]');
  const next = gallery.querySelector('[data-next]');
  const play = gallery.querySelector('[data-play]');
  const status = gallery.querySelector('[role=status]');
  const labels = [...play.querySelectorAll('span')];
  const dwell = views.map(view => ({family: 3000, 'trip-check': 2500, documents: 2000})[view.dataset.view]);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let index = 0;
  let remainder = dwell[0];
  let entered = 0;
  let timer;
  let fade;
  let ready = false;
  let failed = false;
  let visible = false;
  let hovered = false;
  let paused = false;
  let ended = reduced.matches;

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

  function select(target, automatic = false, animate = true) {
    fade?.cancel();
    fade = undefined;
    const old = index;
    index = target;
    views.forEach((view, position) => {
      const selected = position === index;
      view.classList.toggle('is-current', selected);
      view.style.zIndex = selected ? '1' : '';
      view.setAttribute('aria-hidden', String(!selected));
      captions[position].classList.toggle('is-current', selected);
      captions[position].setAttribute('aria-hidden', String(!selected));
    });
    if (!animate || reduced.matches || old === target || !frame.animate) {
      if (automatic && index === 0) stop();
      return;
    }
    const outgoing = old !== 0;
    const layer = views[outgoing ? old : index];
    if (outgoing) layer.style.zIndex = '2';
    const transition = layer.animate(outgoing ? [{opacity: 1}, {opacity: 0}] : [{opacity: 0}, {opacity: 1}],
      {duration: 300, easing: 'ease-in-out'});
    fade = transition;
    transition.onfinish = () => {
      if (fade !== transition) return;
      layer.style.zIndex = outgoing ? '' : '1';
      fade = undefined;
      if (automatic && index === 0) stop();
      else if (automatic) sync();
    };
  }

  function sync() {
    if (!ready || ended) return;
    if (!visible || document.hidden || hovered || paused) {
      clearDwell();
      if (fade?.playState === 'running') fade.pause();
      return;
    }
    if (fade) {
      if (fade.playState === 'paused') fade.play();
      return;
    }
    if (timer === undefined) {
      entered = performance.now();
      timer = setTimeout(() => {
        timer = undefined;
        const target = (index + 1) % views.length;
        remainder = dwell[target];
        select(target, true);
        sync();
      }, remainder);
    }
  }

  const observer = new IntersectionObserver(entries => {
    visible = entries.at(-1).intersectionRatio >= 0.5;
    sync();
  }, {threshold: 0.5});
  observer.observe(frame);
  for (const event of ['pointerenter', 'pointerleave']) {
    frame.addEventListener(event, pointer => {
      if (pointer.pointerType !== 'mouse') return;
      hovered = event === 'pointerenter';
      sync();
    });
  }
  document.addEventListener('visibilitychange', sync);
  reduced.addEventListener('change', () => {
    if (!reduced.matches) return;
    stop();
    fade?.finish();
  });
  play.addEventListener('click', () => {
    if (ended) {
      select(0, false, false);
      status.textContent = captions[0].textContent;
      if (reduced.matches || failed) return;
      ended = false;
      remainder = dwell[0];
    } else {
      paused = !paused;
    }
    showButton();
    sync();
  });
  next.addEventListener('click', () => {
    stop();
    select((index + 1) % views.length);
    status.textContent = captions[index].textContent;
  });
  controls.hidden = false;
  showButton();

  async function load() {
    await views[0].querySelector('img').decode();
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await Promise.all(views.slice(1).map(view => {
      const image = view.querySelector('img');
      image.src = image.dataset.src;
      return image.decode();
    }));
    ready = true;
    next.disabled = false;
    sync();
  }
  load().catch(() => { failed = true; stop(); });
})();
