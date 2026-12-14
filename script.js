'use strict';

/* The galleries are their own pages (portraits/, engagements/, ...), written
   by tools/build.py from tools/galleries.json. Photo tiles on any page
   open in the viewer below. */

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

/* Hero carousel: rotates through the key photos. It starts paused for
   people who prefer reduced motion; the dots and swipes still work.
   Only the homepage has one. */
const hero = document.querySelector('.hero');
if (hero) {
  const SLIDE_MS = 6500;
  const slidesBox = hero.querySelector('.slides');
  const slides = [...hero.querySelectorAll('.slide')];
  const dots = [...hero.querySelectorAll('.dot')];
  const playToggle = hero.querySelector('.carousel-toggle');
  let currentSlide = 0;
  let playing = !reduceMotion.matches;
  let slideTimer;

  hero.style.setProperty('--slide-ms', `${SLIDE_MS}ms`);

  function showSlide(index) {
    currentSlide = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => {
      slide.classList.toggle('is-active', i === currentSlide);
      slide.inert = i !== currentSlide;
    });
    dots.forEach((dot, i) => {
      dot.classList.toggle('is-active', i === currentSlide);
      if (i === currentSlide) dot.setAttribute('aria-current', 'true');
      else dot.removeAttribute('aria-current');
    });
    scheduleNextSlide();
  }

  function scheduleNextSlide() {
    clearTimeout(slideTimer);
    hero.classList.remove('is-playing');
    if (!playing || document.hidden) return;
    void hero.offsetWidth; // restarts the progress bar on the active dot
    hero.classList.add('is-playing');
    slideTimer = setTimeout(() => showSlide(currentSlide + 1), SLIDE_MS);
  }

  function setPlaying(on) {
    playing = on;
    playToggle.classList.toggle('is-paused', !on);
    playToggle.setAttribute('aria-label', on ? 'Pause slideshow' : 'Play slideshow');
    // Screen readers announce slide changes only while it's paused
    slidesBox.setAttribute('aria-live', on ? 'off' : 'polite');
    scheduleNextSlide();
  }

  dots.forEach((dot, i) => dot.addEventListener('click', () => {
    if (i !== currentSlide) showSlide(i);
  }));
  playToggle.addEventListener('click', () => setPlaying(!playing));
  document.addEventListener('visibilitychange', scheduleNextSlide);

  // Keyboard focus in the carousel stops it, so nothing moves while someone uses it
  hero.addEventListener('focusin', (event) => {
    if (playing && event.target.matches(':focus-visible')) setPlaying(false);
  });

  // Swipe left or right on touch screens
  let heroSwipe = null;
  hero.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'mouse') heroSwipe = { x: event.clientX, y: event.clientY };
  });
  hero.addEventListener('pointerup', (event) => {
    if (!heroSwipe) return;
    const dx = event.clientX - heroSwipe.x;
    const dy = event.clientY - heroSwipe.y;
    heroSwipe = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) showSlide(currentSlide + (dx < 0 ? 1 : -1));
  });
  hero.addEventListener('pointercancel', () => { heroSwipe = null; });

  setPlaying(playing);
}

/* Lightbox (homepage) */
const lightbox = document.querySelector('.lightbox');
if (lightbox) {
  const lightboxImg = lightbox.querySelector('.lightbox__img');
  const lightboxCount = lightbox.querySelector('.lightbox__count');
  const viewer = { photos: [], position: 0, label: '' };

  const pad = (n) => String(n).padStart(2, '0');

  const peekPrev = lightbox.querySelector('.lightbox__peek--prev');
  const peekNext = lightbox.querySelector('.lightbox__peek--next');
  const progress = lightbox.querySelector('.lightbox__progress span');

  function renderLightbox() {
    const { photos, position, label } = viewer;
    const total = photos.length;
    lightboxImg.classList.remove('is-loaded');
    lightboxImg.onload = () => lightboxImg.classList.add('is-loaded');
    lightboxImg.src = photos[position];
    lightboxImg.alt = `${label} photo ${position + 1} of ${total}`.trim();
    lightboxCount.textContent = `${label} ${pad(position + 1)} / ${pad(total)}`.trim();
    lightbox.classList.toggle('is-single', total < 2);
    progress.style.transform = `scaleX(${(position + 1) / total})`;
    // The neighbours peek in from the sides (and are loaded, so stepping feels instant)
    if (total > 1) {
      peekPrev.src = photos[(position - 1 + total) % total];
      peekNext.src = photos[(position + 1) % total];
    } else {
      peekPrev.removeAttribute('src');
      peekNext.removeAttribute('src');
    }
  }

  function openLightbox(photos, position = 0, label = '') {
    Object.assign(viewer, { photos, position, label });
    renderLightbox();
    if (!lightbox.open) lightbox.showModal();
  }

  function step(delta) {
    const total = viewer.photos.length;
    if (total < 2) return;
    viewer.position = (viewer.position + delta + total) % total;
    renderLightbox();
  }

  lightbox.querySelector('.lightbox__close').addEventListener('click', () => lightbox.close());
  lightbox.querySelector('.lightbox__prev').addEventListener('click', () => step(-1));
  lightbox.querySelector('.lightbox__next').addEventListener('click', () => step(1));
  peekPrev.addEventListener('click', () => step(-1));
  peekNext.addEventListener('click', () => step(1));

  lightbox.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft') step(-1);
    if (event.key === 'ArrowRight') step(1);
  });

  // Swipe (or drag) left/right to change photos
  let swipeStart = null;
  let justSwiped = false;
  lightbox.addEventListener('pointerdown', (event) => {
    swipeStart = event.clientX;
    justSwiped = false;
  });
  lightbox.addEventListener('pointerup', (event) => {
    if (swipeStart === null) return;
    const distance = event.clientX - swipeStart;
    swipeStart = null;
    if (Math.abs(distance) > 50) {
      justSwiped = true;
      step(distance < 0 ? 1 : -1);
    }
  });

  // A click on the empty area around the photo closes the viewer
  lightbox.addEventListener('click', (event) => {
    if (justSwiped) { justSwiped = false; return; }
    if (event.target === lightbox || event.target.classList.contains('lightbox__stage')) lightbox.close();
  });

  lightbox.addEventListener('close', () => {
    lightboxImg.removeAttribute('src');
    peekPrev.removeAttribute('src');
    peekNext.removeAttribute('src');
  });

  // Photo tiles (the homepage mosaic, or a gallery page) open in the viewer.
  // A gallery page names itself with data-gallery-label on the list.
  const tiles = [...document.querySelectorAll('.tile')];
  const tilePhotos = tiles.map((tile) => tile.href);
  const label = document.querySelector('[data-gallery-label]')?.dataset.galleryLabel ?? '_SELECTED';
  tiles.forEach((tile, position) => {
    tile.addEventListener('click', (event) => {
      event.preventDefault();
      openLightbox(tilePhotos, position, label);
    });
  });
}

/* When the site is shown inside another page (the design preview embeds
   it in a tall frame), a new page keeps the outer page's scroll position,
   so a link clicked at the bottom lands at the bottom. Ask to start at
   the top. A normal visit already starts there, so nothing happens. */
if (window.self !== window.top) {
  const toTop = () => document.documentElement.scrollIntoView({ block: 'start' });
  toTop();
  window.addEventListener('pageshow', toTop);
}

/* Phone menu */
const menu = document.querySelector('.menu');
const menuToggle = document.querySelector('.menu-toggle');
const headerSocials = document.querySelector('.site-header .socials');

if (headerSocials) menu.querySelector('.menu__bottom').append(headerSocials.cloneNode(true));

menuToggle.addEventListener('click', () => {
  menu.showModal();
  menuToggle.setAttribute('aria-expanded', 'true');
});
menu.addEventListener('close', () => menuToggle.setAttribute('aria-expanded', 'false'));
menu.querySelector('.menu__close').addEventListener('click', () => menu.close());
for (const link of menu.querySelectorAll('a')) link.addEventListener('click', () => menu.close());

matchMedia('(min-width: 768px)').addEventListener('change', (event) => {
  if (event.matches && menu.open) menu.close();
});

/* Hero photos scroll a little slower than the page (parallax). Only while
   the hero is on screen, and not for people who prefer reduced motion. */
if (hero && !reduceMotion.matches) {
  const slidesBox = hero.querySelector('.slides');
  let ticking = false;
  const update = () => {
    ticking = false;
    const y = window.scrollY;
    if (y < hero.offsetHeight) slidesBox.style.setProperty('--parallax', `${Math.round(y * 0.3)}px`);
  };
  addEventListener('scroll', () => {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  update();
}

/* Sticky glass nav: once the header scrolls off the top, it comes back as a
   slim frosted bar. On inner pages the header is in the page flow, so the
   content keeps its place while the header is lifted out. */
const header = document.querySelector('.site-header');
if (header) {
  let stuck = false;
  let navTicking = false;
  const threshold = () => header.offsetTop + header.offsetHeight;
  let stickAt = threshold();
  const updateNav = () => {
    navTicking = false;
    const shouldStick = window.scrollY > stickAt;
    if (shouldStick === stuck) return;
    stuck = shouldStick;
    if (stuck) document.documentElement.style.setProperty('--header-h', `${header.offsetHeight}px`);
    header.classList.toggle('is-stuck', stuck);
    document.documentElement.classList.toggle('has-stuck', stuck);
  };
  addEventListener('scroll', () => {
    if (!navTicking) { navTicking = true; requestAnimationFrame(updateNav); }
  }, { passive: true });
  addEventListener('resize', () => { if (!stuck) stickAt = threshold(); });
  updateNav();
}

/* Spotlight: the light on a photo tile follows the pointer */
if (matchMedia('(hover: hover)').matches) {
  for (const box of document.querySelectorAll('.mosaic, .categories')) {
    box.addEventListener('pointermove', (event) => {
      const tile = event.target.closest('.tile, .category');
      if (!tile) return;
      const rect = tile.getBoundingClientRect();
      tile.style.setProperty('--mx', `${event.clientX - rect.left}px`);
      tile.style.setProperty('--my', `${event.clientY - rect.top}px`);
    });
  }
}

/* Fade images in as they load, and reveal sections on scroll */
for (const img of document.querySelectorAll('.tile img, .category img, img.about__portrait')) {
  if (img.complete) continue;
  img.classList.add('fade');
  img.addEventListener('load', () => img.classList.add('is-loaded'), { once: true });
  img.addEventListener('error', () => img.classList.add('is-loaded'), { once: true });
}

if (!reduceMotion.matches && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add('is-in');
      observer.unobserve(entry.target);
    }
  }, { rootMargin: '0px 0px -8% 0px' });

  for (const el of document.querySelectorAll('[data-reveal]')) {
    el.style.setProperty('--i', el.dataset.reveal);
    el.classList.add('reveal');
    observer.observe(el);
  }
}

for (const el of document.querySelectorAll('[data-year]')) {
  el.textContent = new Date().getFullYear();
}
