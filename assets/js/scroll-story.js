/**
 * Homepage scroll story.
 *
 * The plane's travel is handled entirely by `position: sticky` in CSS, so this
 * file sets the rail's progress as a unitless 0-1 custom property and toggles
 * state classes as the plane passes each stop. The hero and first stop can
 * each play one decorative heading animation per navigation activation.
 *
 * Under prefers-reduced-motion it applies the resolved end state and returns
 * before any listener is attached, so there is no scroll work at all.
 */
(function () {
  function measureLetters(text, bounds) {
    var range = document.createRange();
    var color = getComputedStyle(text.parentElement).color;
    return Array.from(text.data, function (character, index) {
      if (/\s/.test(character)) return null;
      range.setStart(text, index);
      range.setEnd(text, index + 1);
      var box = range.getBoundingClientRect();
      return {
        character: character,
        color: color,
        left: box.left - bounds.left,
        top: box.top - bounds.top,
        width: box.width,
        height: box.height
      };
    }).filter(Boolean);
  }

  function buildLetterReels(surface, letters, ink, bleed) {
    var tiles = document.createDocumentFragment();
    var lastReel = null;
    var order = 0;

    letters.forEach(function (letter) {
      var cell = document.createElement('span');
      cell.className = 'story-flap-cell';
      cell.style.left = letter.left + 'px';
      cell.style.top = letter.top - bleed + 'px';
      cell.style.width = letter.width + 'px';
      cell.style.height = letter.height + 2 * bleed + 'px';
      cell.style.color = letter.color;
      if (bleed) cell.style.setProperty('--story-flap-ink', letter.color);

      var character = letter.character;
      if (/[A-Za-z]/.test(character)) {
        var reel = document.createElement('span');
        reel.className = 'story-flap-reel';
        reel.style.setProperty('--flap-order', order++);
        var lower = character.toLowerCase();
        var bank = /[fijlrst]/.test(lower) ? 'fijlrst' : 'acenosuvz';
        bank = bank.replace(lower, '');
        var offset = character.charCodeAt(0) % bank.length;
        var alternates = [0, 1, 2].map(function (step) {
          var alternate = bank[(offset + step) % bank.length];
          return character === lower ? alternate : alternate.toUpperCase();
        });
        [character].concat(alternates, character).forEach(function (glyph, index) {
          var face = document.createElement('span');
          face.textContent = glyph;
          if (ink && index > 0 && index < 4) {
            var metrics = ink.measureText(glyph);
            var width = Math.max(metrics.width, metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight);
            if (width > letter.width) face.style.transform = 'scaleX(' + letter.width / width + ')';
          }
          reel.appendChild(face);
        });
        cell.appendChild(reel);
        lastReel = reel;
      } else {
        cell.classList.add('is-flap-punctuation');
        cell.textContent = character;
      }
      tiles.appendChild(cell);
    });

    surface.appendChild(tiles);
    return {last: lastReel, order: order - 1};
  }

  function headingFlap(heading, letterMode, hero) {
    if (!heading) return null;
    var surface = hero ? document.createElement('span') : heading.lastElementChild;
    if (!surface) return null;
    if (hero) {
      surface.className = letterMode ? 'story-flap-letters' : 'story-flap-leaves';
      surface.setAttribute('aria-hidden', 'true');
    }
    var motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
    if (!motion.addEventListener || !window.CSS ||
      !CSS.supports('transform', 'perspective(12rem) rotateX(30deg)') ||
      !CSS.supports('contain', 'paint')) return null;

    var width;
    var observer;
    var lastReel;

    function settle() {
      if (!observer) return;
      observer.disconnect();
      observer = null;
      heading.classList.remove('is-story-flapping');
      heading.removeEventListener('animationend', finish);
      motion.removeEventListener('change', settle);
      window.removeEventListener('resize', resize);
      surface.replaceChildren();
      if (hero) surface.remove();
    }

    function resize() {
      if (width !== window.innerWidth) settle();
    }

    function finish(event) {
      if (event.target === lastReel ||
        (event.target.parentNode === surface && event.animationName === (hero ? 'story-hero-fold' : 'story-flap'))) settle();
    }

    function prepare() {
      if (!motion.matches || document.hidden) return null;
      var content = Array.from(heading.childNodes).filter(function (node) {
        return node !== surface;
      });
      // Browser translation may replace the original text run or styled span.
      if (!hero && (content.length !== 1 || content[0].nodeType !== Node.TEXT_NODE ||
        surface.parentNode !== heading)) return null;
      if (hero && !content.every(function (node) {
        return node.nodeType === Node.TEXT_NODE || node.nodeName === 'BR' ||
          (node.nodeName === 'SPAN' && node.classList.contains('text-brand-gold') &&
            node.childNodes.length === 1 && node.firstChild.nodeType === Node.TEXT_NODE);
      })) return null;

      var text = content.map(function (node) { return node.textContent; }).join('').trim();
      if (letterMode && (!/^[A-Za-z ,\s]{1,100}$/.test(text) ||
        !/[A-Za-z]/.test(text) || text.replace(/[^A-Za-z]/g, '').length > 60)) return null;

      var color = getComputedStyle(heading).color;
      var tiles = document.createDocumentFragment();
      var reels;
      if (letterMode) {
        var bounds = heading.getBoundingClientRect();
        var letters = content.flatMap(function (node) {
          if (node.nodeName === 'BR') return [];
          return measureLetters(node.nodeType === Node.TEXT_NODE ? node : node.firstChild, bounds);
        });
        var font = getComputedStyle(heading);
        var ink = document.createElement('canvas').getContext('2d');
        if (ink) ink.font = font.fontWeight + ' ' + font.fontSize + ' ' + font.fontFamily;
        reels = buildLetterReels(tiles, letters, ink, hero ? parseFloat(font.fontSize) * .24 : 0);
        if (!reels.last) return null;
      } else {
        ['story-flap-leaf--top', 'story-flap-leaf--bottom'].forEach(function (sideClass) {
          var leaf = document.createElement('span');
          leaf.className = 'story-flap-leaf ' + sideClass;
          content.forEach(function (node) {
            var clone = node.cloneNode(true);
            if (hero && node.nodeName === 'SPAN') {
              clone.style.setProperty('--story-flap-ink', getComputedStyle(node).color);
            }
            leaf.appendChild(clone);
          });
          tiles.appendChild(leaf);
        });
      }
      return function play() {
        surface.style.color = color;
        if (hero) surface.style.setProperty('--story-flap-ink', color);
        lastReel = reels && reels.last;
        if (reels) surface.style.setProperty('--flap-last-order', reels.order);
        surface.appendChild(tiles);
        if (hero) heading.appendChild(surface);
        width = window.innerWidth;
        observer = new MutationObserver(settle);
        observer.observe(heading, {childList: true, characterData: true, subtree: true});
        heading.addEventListener('animationend', finish);
        motion.addEventListener('change', settle);
        window.addEventListener('resize', resize);
        heading.classList.add('is-story-flapping');
      };
    }

    return {heading: heading, prepare: prepare, settle: settle, motion: motion};
  }

  function init() {
    var track = document.querySelector('.story-track');
    if (!track) return;

    var plane = track.querySelector('.story-plane');
    var lane = track.querySelector('.story-plane-lane');
    var cleared = track.parentNode.querySelector('.story-cleared');
    var stops = Array.prototype.slice.call(track.querySelectorAll('.story-stop'));
    if (!stops.length) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      track.classList.add('is-underway', 'is-landed');
      track.style.setProperty('--story-fill', '1');
      track.style.setProperty('--story-progress', '1');
      stops.forEach(function (s) { s.classList.add('is-passed'); });
      if (plane) plane.classList.add('is-landed');
      var t = document.querySelector('.story-timer');
      if (t) {
        t.classList.add('is-on');
        var v = t.querySelector('.story-timer-value');
        if (v) v.textContent = '10:00';
      }
      return;
    }

    var heading = stops[0].querySelector('[data-story-flap]');
    var journey = headingFlap(heading, heading && heading.dataset.storyFlap === 'letters', false);
    var hero = headingFlap(document.querySelector('main#main > header.homepage-hero h1'),
      document.documentElement.lang === 'en', true);
    var activationFrame = 0;
    var restorationTimer = 0;
    var lastRestorationScroll = 0;
    var restoring = false;
    var transitionFinished;
    var activation = 0;
    var heroPending = false;
    var journeyPending = false;
    var awaitingIntent = false;
    var touchY = 0;

    function allowAnchoredMotion() {
      if (!awaitingIntent) return;
      awaitingIntent = false;
      stopWatchingIntent();
    }

    function wheelIntent(event) {
      if (event.isTrusted && event.deltaY !== 0 && !event.ctrlKey) allowAnchoredMotion();
    }

    function touchStart(event) {
      if (event.isTrusted && event.touches.length === 1) touchY = event.touches[0].clientY;
    }

    function touchMove(event) {
      if (event.isTrusted && event.touches.length === 1 && event.touches[0].clientY !== touchY) allowAnchoredMotion();
    }

    function keyIntent(event) {
      if (event.isTrusted && !event.defaultPrevented &&
        !event.target.closest('input, textarea, select, button, [contenteditable]') &&
        ['ArrowDown', 'ArrowUp', 'PageDown', 'PageUp', 'Home', 'End', ' '].includes(event.key)) allowAnchoredMotion();
    }

    function watchIntent() {
      window.addEventListener('wheel', wheelIntent, {passive: true});
      window.addEventListener('touchstart', touchStart, {passive: true});
      window.addEventListener('touchmove', touchMove, {passive: true});
      window.addEventListener('keydown', keyIntent);
    }

    function stopWatchingIntent() {
      window.removeEventListener('wheel', wheelIntent);
      window.removeEventListener('touchstart', touchStart);
      window.removeEventListener('touchmove', touchMove);
      window.removeEventListener('keydown', keyIntent);
    }

    function withinViewport(bounds) {
      return bounds.top >= 0 && bounds.bottom <= window.innerHeight &&
        bounds.left >= 0 && bounds.right <= window.innerWidth;
    }

    function takeHero() {
      if (!heroPending || awaitingIntent ||
        !withinViewport(hero.heading.getBoundingClientRect())) return null;
      heroPending = false;
      return hero.prepare();
    }

    function takeJourney() {
      if (!journeyPending || awaitingIntent) return null;
      var bounds = heading.getBoundingClientRect();
      if (!withinViewport(bounds) || !heading.contains(document.elementFromPoint(
        bounds.left + bounds.width / 2, bounds.top + bounds.height / 2))) return null;
      journeyPending = false;
      return journey.prepare();
    }

    function activate(event) {
      var current = ++activation;
      var navigation = window.performance && performance.getEntriesByType &&
        performance.getEntriesByType('navigation')[0];
      var restored = event.persisted || navigation &&
        (navigation.type === 'reload' || navigation.type === 'back_forward');
      function afterPaint() {
        if (current !== activation) return;
        activationFrame = requestAnimationFrame(rearm);
      }
      function rearm() {
        if (current !== activation) return;
        if (restoring) {
          var quiet = performance.now() - lastRestorationScroll;
          if (quiet < 120) {
            restorationTimer = setTimeout(afterPaint, 120 - quiet);
            return;
          }
          restoring = false;
        }
        heroPending = !!hero && hero.motion.matches;
        journeyPending = !!journey && journey.motion.matches;
        awaitingIntent = !!window.location.hash;
        if (awaitingIntent && (heroPending || journeyPending)) watchIntent();
        var playHero = takeHero();
        var playJourney = takeJourney();
        if (playHero) playHero();
        if (playJourney) playJourney();
      }
      function whenRevealed() {
        if (current !== activation) return;
        // The existing page transition can intercept hit tests while showing
        // its snapshot, including after a BFCache activation.
        if (transitionFinished) transitionFinished.then(afterPaint);
        else afterPaint();
      }
      // Restored scroll and sticky layout can arrive after pageshow. Keep the
      // scroll trigger disarmed while the browser is placing the viewport.
      if (restored) {
        restoring = true;
        lastRestorationScroll = performance.now();
        restorationTimer = setTimeout(whenRevealed, 120);
      } else {
        activationFrame = requestAnimationFrame(whenRevealed);
      }
    }

    window.addEventListener('pagereveal', function (event) {
      if (!event.viewTransition) return;
      // A new navigation can supersede this transition before it is ready.
      event.viewTransition.ready.catch(function () {});
      transitionFinished = event.viewTransition.finished.catch(function () {});
    });
    window.addEventListener('pageshow', activate);
    window.addEventListener('pagehide', function () {
      activation++;
      transitionFinished = null;
      cancelAnimationFrame(activationFrame);
      clearTimeout(restorationTimer);
      restoring = false;
      stopWatchingIntent();
      heroPending = journeyPending = false;
      if (hero) hero.settle();
      if (journey) journey.settle();
    });

    // Resolved once. These elements never change, and querying them from the
    // frame handler cost a tree walk per stop on every frame.
    var dots = stops.map(function (stop) {
      return stop.querySelector('.story-dot') || stop;
    });
    var signs = stops.map(function (stop) {
      return stop.querySelector('.story-sign');
    });

    var timer = document.querySelector('.story-timer');
    var timerValue = timer && timer.querySelector('.story-timer-value');
    var shownSeconds = -1;
    var holdingFinish = false;
    var retireTimer = null;
    var ticking = false;
    var lastY = null;
    var goingBack = false;
    var turnRun = 0;

    function update() {
      ticking = false;

      // Read everything first, then write everything. Interleaving the two -
      // toggling a class, then measuring the next rect - forces a synchronous
      // layout per element, which is what makes a scroll handler feel heavy
      // even when the frame budget looks fine.
      var rect = track.getBoundingClientRect();
      var laneRect = lane ? lane.getBoundingClientRect() : rect;

      // The lit tarmac ends level with the wing, on the same side of it either
      // way. The glyph's wings span 0.333 to 0.625 of its box, so 0.62 puts the
      // edge tangent to the wing: the aircraft always sits on lit tarmac with
      // the dark starting at its leading edge, and the edge never cuts across
      // the span.
      var wingEdge = 0.62;
      var marker = window.innerHeight / 2;
      var planeH = 0;
      var planeRect = null;
      if (plane) {
        planeRect = plane.getBoundingClientRect();
        if (planeRect.height) {
          planeH = planeRect.height;
          marker = planeRect.top + planeH * wingEdge;
        }
      }

      var tops = dots.map(function (dot) {
        return dot.getBoundingClientRect().top;
      });
      var signRects = signs.map(function (sign) {
        return sign ? sign.getBoundingClientRect() : null;
      });

      // Two different quantities, and conflating them is what put the clock at
      // 9:55 and dragged the lit edge off the wing.
      //
      // fill: where the lit tarmac ends, as a fraction of the runway. Follows
      // the wing exactly, because that is the whole point of it.
      var fill = Math.max(0, Math.min(1, (marker - rect.top) / rect.height));
      //
      // progress: how far through the story the reader is, 0 to 1. The marker
      // rides a sticky element inside a lane that stops short of the far
      // threshold, so its travel is the lane's height less the aircraft's.
      var travel = laneRect.height - planeH;
      var progress = travel > 0
        ? (marker - (laneRect.top + planeH * wingEdge)) / travel
        : fill;
      progress = Math.max(0, Math.min(1, progress));

      // Direction of travel, with hysteresis. The aircraft turns to face the
      // way the reader is going, so a bare sign flip on every frame turned
      // trackpad noise into a spinning glyph: 2px is the noise floor, and the
      // heading only commits once 32px have accumulated against it.
      //
      // The lit tarmac reverses with the aircraft: it marks what has already
      // been covered, so on the way back up it belongs on the other side of
      // the wing. This pairing was removed once for restaging the runway
      // during a short re-read - the hysteresis above is what makes it
      // tolerable, since nothing under 32px of sustained travel moves it.
      var y = window.scrollY;
      var delta = lastY === null ? 0 : y - lastY;
      var playHero = takeHero();
      var playJourney = rect.top < window.innerHeight ? takeJourney() : null;
      if (lastY === null) lastY = y;
      if (Math.abs(delta) > 2) {
        var wantBack = delta < 0;
        if (wantBack !== goingBack) {
          turnRun += Math.abs(delta);
          if (turnRun > 32) {
            goingBack = wantBack;
            turnRun = 0;
          }
        } else {
          turnRun = 0;
        }
        lastY = y;
      }

      // Now write.
      track.style.setProperty('--story-fill', fill.toFixed(4));
      track.style.setProperty('--story-progress', progress.toFixed(4));
      track.classList.toggle('is-underway', fill > 0);
      if (plane) plane.classList.toggle('is-reverse', goingBack);
      track.classList.toggle('is-reverse', goingBack);

      // Ten minutes, counted off across the length of the runway. Written only
      // when the displayed value actually changes, not on every frame.
      // Read the clock against the stops, not against raw scroll distance.
      // Mapped to the lane, the approach and the run-out ate into the ten
      // minutes - the last stop reached 8:37 - and the error differed per
      // breakpoint because the spacing does. Stops are two minutes apart.
      if (timerValue) {
        var step = 600 / (stops.length - 1);
        var seconds;
        if (marker <= tops[0]) {
          seconds = 0;
        } else if (marker >= tops[tops.length - 1]) {
          seconds = 600;
        } else {
          seconds = 600;
          for (var k = 1; k < tops.length; k++) {
            if (marker < tops[k]) {
              var span = tops[k] - tops[k - 1];
              seconds = (k - 1) * step + (span > 0 ? (marker - tops[k - 1]) / span : 0) * step;
              break;
            }
          }
        }
        var total = Math.round(seconds);
        if (total !== shownSeconds) {
          shownSeconds = total;
          var mins = Math.floor(total / 60);
          var secs = total % 60;
          timerValue.textContent = mins + ':' + (secs < 10 ? '0' : '') + secs;
        }
        // The clock is sticky to the section, so without an upper bound it
        // settles over the closing line once the runway has ended. It retires
        // when the runway leaves the reading line - the sign-off takes over.
        // The clock has to be seen to finish. It counts while the aircraft
        // rolls, snaps to the full ten minutes on arrival, holds there long
        // enough to read, then winds down. Scrolling back up restarts it.
        var onScreen = rect.top < window.innerHeight && progress > 0;
        var arrived = progress >= 0.999;

        if (arrived) {
          if (timerValue) timerValue.textContent = '10:00';
          if (!holdingFinish) {
            holdingFinish = true;
            timer.classList.add('is-on');
            clearTimeout(retireTimer);
            retireTimer = setTimeout(function () {
              timer.classList.remove('is-on');
            }, 1100);
          }
        } else {
          if (holdingFinish) {
            holdingFinish = false;
            clearTimeout(retireTimer);
          }
          timer.classList.toggle('is-on', onScreen);
        }
      }

      stops.forEach(function (stop, i) {
        var passed = tops[i] <= marker;
        stop.classList.toggle('is-passed', passed);
        var sr = signRects[i];
        if (!planeRect || !sr) return;
        stop.classList.toggle('is-under-plane',
          sr.bottom > planeRect.top && sr.top < planeRect.bottom);
      });

      if (playHero) playHero();
      if (playJourney) playJourney();

      var landed = progress >= 0.999;
      if (plane) plane.classList.toggle('is-landed', landed);
      track.classList.toggle('is-landed', landed);
    }

    function onScroll() {
      if (restoring) lastRestorationScroll = performance.now();
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(update);
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });

    if (window.location.hash || !('IntersectionObserver' in window)) {
      update();
    } else {
      // The track starts idle at the top of the page. Let its visible layout,
      // or an earlier scroll event, schedule the first position measurement.
      var viewport = new IntersectionObserver(function (entries) {
        if (!entries.some(function (entry) {
          // A restored position can be below the entire track. Use the
          // observer's geometry rather than forcing layout at initialization.
          return entry.isIntersecting || (entry.rootBounds &&
            entry.boundingClientRect.bottom <= entry.rootBounds.top);
        })) return;
        viewport.disconnect();
        onScroll();
      });
      viewport.observe(track);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
