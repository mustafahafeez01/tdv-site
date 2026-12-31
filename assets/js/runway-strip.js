(function () {
  'use strict';
  if (!window.IntersectionObserver || !Element.prototype.animate) return;

  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const viewport = window.tdvMotionViewport;
  const rows = [...document.querySelectorAll('#story .story-line-row[aria-hidden="true"]')];
  const titles = new Map(rows.map(row => [row, row.closest('.story-panel')?.querySelector('h3')]));
  const played = new Set();
  const english = document.documentElement.lang === 'en';
  let active;
  let painted = false;
  let generation = 0;

  function fold(element, delay) {
    const animation = element.animate([
      {transform: 'perspective(100px) rotateX(0deg)', easing: 'ease-in'},
      {transform: 'perspective(100px) rotateX(-77deg)', offset: 0.44, easing: 'ease-out'},
      {transform: 'perspective(100px) rotateX(32deg)', offset: 0.61, easing: 'ease-out'},
      {transform: 'perspective(100px) rotateX(0deg)'}
    ], {duration: english ? 665 : 825, delay});
    animation.id = english ? 'runway-strip-glyph' : 'runway-strip-field';
    return animation;
  }

  function glyphs(fields, box) {
    const range = document.createRange();
    const layer = document.createElement('div');
    layer.setAttribute('aria-hidden', 'true');
    layer.style.cssText = 'position:absolute;inset:0;pointer-events:none';
    for (const field of fields) {
      const text = field.firstChild;
      const style = getComputedStyle(field);
      const fieldBox = field.getBoundingClientRect();
      for (let index = 0; index < text.length; index++) {
        const letter = text.data[index];
        if (/\s/.test(letter)) continue;
        range.setStart(text, index);
        range.setEnd(text, index + 1);
        const bounds = range.getBoundingClientRect();
        const glyph = document.createElement('div');
        Object.assign(glyph.style, {
          position: 'absolute', left: bounds.left - box.left + 'px',
          top: fieldBox.top - box.top + 'px', lineHeight: style.lineHeight,
          fontFamily: style.fontFamily, fontSize: style.fontSize,
          fontWeight: style.fontWeight, color: style.color, whiteSpace: 'nowrap'
        });
        glyph.textContent = letter;
        layer.append(glyph);
      }
    }
    return layer;
  }

  function play(row) {
    const fields = [...row.children].filter(field => field.getClientRects().length);
    const layer = english ? glyphs(fields, row.getBoundingClientRect()) : null;
    // Preserve the existing grid's first and last child selectors.
    if (layer) {
      row.insertBefore(layer, row.lastElementChild);
      for (const field of fields) field.style.opacity = '0';
    }
    const targets = layer ? [...layer.children] : fields;
    const step = english ? Math.min(48, 535 / Math.max(1, targets.length - 1)) : 125;
    const animations = targets.map((target, index) => fold(target, index * step));
    const finish = () => {
      if (active !== finish) return;
      active = null;
      untrack();
      for (const animation of animations) animation.cancel();
      if (layer) {
        layer.remove();
        for (const field of fields) field.style.removeProperty('opacity');
      }
      viewport.queue();
    };
    active = finish;
    const untrack = viewport.track(row, finish);
    Promise.allSettled(animations.map(animation => animation.finished)).then(finish);
  }

  function takeNext() {
    if (!painted || active || !motion.matches || document.hidden) return;
    for (const row of rows) {
      if (played.has(row) || window.tdvRunwayHeading?.waitsFor(titles.get(row))) continue;
      if (!viewport.readyToStart(row)) continue;
      for (const pending of rows) viewport.resetStart(pending);
      played.add(row);
      play(row);
      break;
    }
  }

  viewport.watch(rows, takeNext);
  window.addEventListener('resize', () => active?.(), {passive: true});
  window.tdvOnMotionPageShow(() => {
    const current = ++generation;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (current !== generation) return;
      painted = true;
      viewport.queue();
    }));
  });
  window.addEventListener('pagehide', () => {
    generation++;
    painted = false;
    active?.();
  });
})();
