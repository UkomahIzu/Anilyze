// Anilyze website scripts

const GITHUB_REPO = 'Animura7274/Anilyze_Animation-study-app';
const FALLBACK_VERSION = 'v1.0.1';
const FALLBACK_RELEASE_URL = `https://github.com/${GITHUB_REPO}/releases/latest`;

const DONATION_LINKS = {
  once: 'https://paystack.shop/pay/anilyze-onetime',
  supporter: 'https://paystack.shop/pay/anilyze-supporter-tier',
  bronze: 'https://paystack.shop/pay/anilyze-bronze-tier',
  silver: 'https://paystack.shop/pay/anilyze-silver-tier',
  gold: 'https://paystack.shop/pay/anilyze-gold-tier',
  platinum: 'https://paystack.shop/pay/anilyze-platinum-tier',
  titanium: 'https://paystack.shop/pay/anilyze-titanium-tier',
  diamond: 'https://paystack.shop/pay/anilyze-diamond-tier',
};

const SUGGESTIONS_ENDPOINT = 'https://formspree.io/f/xljnveao';

const TIER_LABELS = {
  once: 'One-Time Donation',
  supporter: 'Supporter ($5 / mo)',
  bronze: 'Bronze ($12 / mo)',
  silver: 'Silver ($24 / mo)',
  gold: 'Gold ($50 / mo)',
  platinum: 'Platinum ($100 / mo)',
  titanium: 'Titanium ($250 / mo)',
  diamond: 'Diamond ($500 / mo)',
};

const SHOWCASE_VIEWS = {
  tracker: {
    src: './assets/screenshots/motion-tracker.jpg',
    alt: 'Anilyze Study Mode showing the Joint and Motion Curve Tracker plotting a motion arc across an animated character',
    badge: 'Motion Curve Tracker',
    caption:
      'Click a joint, head, or hand frame by frame. Anilyze steps forward automatically and plots spacing dots and motion arcs right over your video.',
  },
  video: {
    type: 'video',
    embedUrl: 'https://www.youtube-nocookie.com/embed/fw-LnDhPkRo?rel=0',
    badge: 'Full Video Walkthrough',
    caption:
      'Watch Anilyze in action — infinite reference board, motion curve tracking, video onion-skinning, side-by-side compare, and portrait mode.',
  },
  board: {
    src: './assets/screenshots/board-view.jpg',
    alt: 'Anilyze Infinite Reference Board with color-coded Group Boxes, 34 video clips, and nested trimmed sub-videos in the Library Sidebar',
    badge: 'Infinite Reference Board',
    caption:
      'Organize dozens of reference clips inside color-coded Group Boxes, drop sticky notes, trim cuts into nested sub-videos, and draw directly on the canvas.',
  },
  compare: {
    src: './assets/screenshots/compare-landscape.jpg',
    alt: 'Anilyze Side-by-Side Compare mode syncing two animation clips frame-for-frame in Landscape Study Mode',
    badge: 'Side-by-Side Compare',
    caption:
      'Drag any clip from the Library or Windows Explorer into the Compare pane to scrub two shots frame-for-frame with ±1f timing offset.',
  },
  portrait: {
    src: './assets/screenshots/portrait-study.jpg',
    alt: 'Anilyze Portrait Study Mode showing a full-height vertical video with bottom playback controls and resizable right-hand timeline',
    badge: 'Portrait Study Mode',
    caption:
      'Auto-detects vertical videos and switches to a full-height Portrait workspace with Play & step buttons right underneath the video.',
  },
  settings: {
    src: './assets/screenshots/settings-themes.jpg',
    alt: 'Anilyze Settings modal showing Dark Studio, Obsidian, Cool Slate, and Midnight Ink themes and custom color pickers',
    badge: 'Themes & Customization',
    caption:
      'Personalize Anilyze with 4 studio themes, custom color pickers, rebindable hotkeys, overlay defaults, and one-click media cache cleanup.',
  },
};

// 1. Live GitHub Releases auto-wire for Download buttons & all version labels
async function hydrateLatestRelease() {
  const downloadButtons = document.querySelectorAll('[data-download-btn]');
  const downloadLabels = document.querySelectorAll('[data-download-label]');
  const releaseBadges = document.querySelectorAll('[data-release-badge]');
  const releaseMetas = document.querySelectorAll('[data-release-meta]');
  const footerVersions = document.querySelectorAll('[data-footer-version]');

  const applyRelease = ({ version, directUrl, sizeMb }) => {
    downloadButtons.forEach((el) => el.setAttribute('href', directUrl));
    downloadLabels.forEach((el) => {
      el.textContent = `Download for Windows (${version})`;
    });
    releaseBadges.forEach((el) => {
      el.textContent = `${version} · Windows Desktop`;
    });
    footerVersions.forEach((el) => {
      el.textContent = `Anilyze ${version}`;
    });
    if (sizeMb) {
      releaseMetas.forEach((el) => {
        el.textContent = `Free · Windows 10/11 (x64) · ${sizeMb} MB · 100% Offline`;
      });
    }
  };

  // Use short session cache so navigating between pages updates instantly
  const CACHE_KEY = 'anilyze_latest_release_v1';
  try {
    const cachedRaw = sessionStorage.getItem(CACHE_KEY);
    if (cachedRaw) {
      const cached = JSON.parse(cachedRaw);
      if (cached && Date.now() - cached.ts < 5 * 60 * 1000 && cached.data) {
        applyRelease(cached.data);
        return;
      }
    }
  } catch {}

  try {
    const res = await fetch(
      `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`,
      {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store',
      }
    );
    if (!res.ok) return;

    const release = await res.json();
    const version = release.tag_name || FALLBACK_VERSION;
    const assets = Array.isArray(release.assets) ? release.assets : [];
    const exeAsset = assets.find(
      (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.exe')
    );

    const candidateUrl = exeAsset?.browser_download_url || release.html_url || '';
    const directUrl = candidateUrl.startsWith(`https://github.com/${GITHUB_REPO}/`)
      ? candidateUrl
      : FALLBACK_RELEASE_URL;
    const sizeMb = exeAsset?.size
      ? (exeAsset.size / (1024 * 1024)).toFixed(0)
      : '';

    const data = { version, directUrl, sizeMb };
    applyRelease(data);

    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), data }));
    } catch {}
  } catch {
    // Keep clean static fallback URL when offline or rate-limited
  }
}

// 2. Hero Screenshot & Video Walkthrough Switcher
function initShowcaseTabs() {
  const tabs = document.querySelectorAll('[data-showcase-tab]');
  const img = document.querySelector('[data-showcase-img]');
  const badge = document.querySelector('[data-showcase-badge]');
  const caption = document.querySelector('[data-showcase-caption]');
  const trigger = img?.closest('[data-lightbox-trigger]');
  const videoStage = document.querySelector('[data-showcase-video-stage]');
  const videoIframe = document.querySelector('[data-showcase-iframe]');
  const zoomHint = document.querySelector('.showcase-zoom-hint');

  tabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const key = tab.getAttribute('data-showcase-tab');
      const view = key ? SHOWCASE_VIEWS[key] : null;
      if (!view) return;

      tabs.forEach((t) => {
        const active = t === tab;
        t.classList.toggle('is-active', active);
        t.setAttribute('aria-selected', String(active));
      });

      if (view.type === 'video' && videoStage && videoIframe) {
        if (trigger) trigger.hidden = true;
        if (zoomHint) zoomHint.hidden = true;
        videoStage.hidden = false;
        if (videoIframe.getAttribute('src') !== view.embedUrl) {
          videoIframe.setAttribute('src', view.embedUrl);
        }
      } else if (img) {
        if (videoStage) videoStage.hidden = true;
        if (videoIframe && videoIframe.hasAttribute('src')) {
          videoIframe.removeAttribute('src');
        }
        if (trigger) trigger.hidden = false;
        if (zoomHint) zoomHint.hidden = false;
        img.setAttribute('src', view.src);
        img.setAttribute('alt', view.alt);
        if (trigger) {
          trigger.setAttribute('data-lightbox-src', view.src);
          trigger.setAttribute(
            'data-lightbox-caption',
            `${view.badge}: ${view.caption}`
          );
        }
      }

      if (badge) badge.textContent = view.badge;
      if (caption) caption.textContent = view.caption;
    });
  });
}

// 3. Full-Resolution Screenshot Lightbox
function initLightbox() {
  const dialog = document.getElementById('lightbox-dialog');
  const lightboxImg = document.getElementById('lightbox-img');
  const lightboxCaption = document.getElementById('lightbox-caption');
  const closeBtn = document.querySelector('[data-close-lightbox]');

  if (!dialog || !lightboxImg) return;

  const close = () => {
    if (typeof dialog.close === 'function') dialog.close();
  };

  closeBtn?.addEventListener('click', close);
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });

  document.querySelectorAll('[data-lightbox-trigger]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const src = btn.getAttribute('data-lightbox-src');
      const cap = btn.getAttribute('data-lightbox-caption') || 'Anilyze Screenshot';
      if (!src) return;
      lightboxImg.setAttribute('src', src);
      lightboxImg.setAttribute('alt', cap);
      if (lightboxCaption) lightboxCaption.textContent = cap;
      if (typeof dialog.showModal === 'function') dialog.showModal();
    });
  });
}

// 4. Donation Tier Links + Native <dialog> fallback while URLs are placeholders
function initDonationButtons() {
  const dialog = document.getElementById('donate-dialog');
  const dialogTitle = document.getElementById('donate-dialog-title');
  const closeBtns = document.querySelectorAll('[data-close-dialog]');

  closeBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (dialog && typeof dialog.close === 'function') {
        dialog.close();
      }
    });
  });

  if (dialog) {
    dialog.addEventListener('click', (e) => {
      if (e.target === dialog) {
        dialog.close();
      }
    });
  }

  document.querySelectorAll('[data-donate-tier]').forEach((link) => {
    const tier = link.getAttribute('data-donate-tier') || 'once';
    const url = DONATION_LINKS[tier];

    if (url) {
      link.setAttribute('href', url);
      link.setAttribute('target', '_blank');
      link.setAttribute('rel', 'noopener noreferrer');
      return;
    }

    link.addEventListener('click', (e) => {
      e.preventDefault();
      if (dialog && typeof dialog.showModal === 'function') {
        if (dialogTitle) {
          dialogTitle.textContent = `Support Anilyze (${TIER_LABELS[tier] || 'Donate'})`;
        }
        dialog.showModal();
      }
    });
  });
}

// 5. Cursor Spotlight Glow on Bento Cards
function initCardSpotlight() {
  if (!window.matchMedia('(pointer: fine)').matches) return;
  document.querySelectorAll('.bento-card').forEach((card) => {
    card.addEventListener('pointermove', (e) => {
      const rect = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${e.clientX - rect.left}px`);
      card.style.setProperty('--my', `${e.clientY - rect.top}px`);
    });
  });
}

// 6. Fallback Scroll Reveals (only when native CSS animation-timeline: view() isn't supported)
function initScrollRevealFallback() {
  const prefersMotion = window.matchMedia(
    '(prefers-reduced-motion: no-preference)'
  ).matches;
  const supportsViewTimeline = CSS.supports(
    '(animation-timeline: view()) and (animation-range: entry)'
  );
  if (!prefersMotion || supportsViewTimeline) return;

  const targets = document.querySelectorAll(
    '.reveal-on-scroll, .reveal-card-up, .reveal-card-left, .reveal-card-right, .reveal-text'
  );
  if (targets.length === 0) return;

  targets.forEach((el) => {
    el.classList.add('js-reveal-pending');
    if (el.classList.contains('stagger-2')) el.style.transitionDelay = '80ms';
    else if (el.classList.contains('stagger-3')) el.style.transitionDelay = '160ms';
    else if (el.classList.contains('stagger-4')) el.style.transitionDelay = '240ms';
  });

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('js-reveal-visible');
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.12 }
  );

  targets.forEach((el) => observer.observe(el));
}

// 7. Letter-by-Letter Kinetic Text Animations (accessible + preserves word wrap & gradients)
function initLetterAnimations() {
  if (
    !window.matchMedia('(prefers-reduced-motion: no-preference)').matches
  ) {
    return;
  }

  const elements = document.querySelectorAll('[data-split-letters]');
  if (elements.length === 0) return;

  const scrollTargets = [];

  elements.forEach((el) => {
    const fullText = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (!fullText) return;
    el.setAttribute('aria-label', fullText);

    const isHero = el.getAttribute('data-split-letters') === 'hero';
    el.style.setProperty('--char-step', isHero ? '20ms' : '15ms');

    let charIndex = 0;

    const splitTextNode = (text) => {
      const frag = document.createDocumentFragment();
      const tokens = text.replace(/\s+/g, ' ').split(/(\s+)/);

      for (const token of tokens) {
        if (!token) continue;
        if (/^\s+$/.test(token)) {
          const sp = document.createElement('span');
          sp.className = 'split-space';
          sp.setAttribute('aria-hidden', 'true');
          sp.textContent = '\u00A0';
          frag.appendChild(sp);
        } else {
          const wordSpan = document.createElement('span');
          wordSpan.className = 'split-word';
          wordSpan.setAttribute('aria-hidden', 'true');
          for (const ch of Array.from(token)) {
            const charSpan = document.createElement('span');
            charSpan.className = 'split-char';
            charSpan.style.setProperty('--char-i', String(charIndex));
            charSpan.textContent = ch;
            wordSpan.appendChild(charSpan);
            charIndex += 1;
          }
          frag.appendChild(wordSpan);
        }
      }
      return frag;
    };

    const childNodes = Array.from(el.childNodes);
    el.textContent = '';

    for (const node of childNodes) {
      if (node.nodeType === Node.TEXT_NODE) {
        el.appendChild(splitTextNode(node.textContent || ''));
      } else if (node.nodeType === Node.ELEMENT_NODE) {
        const clone = node.cloneNode(false);
        clone.setAttribute('aria-hidden', 'true');
        clone.appendChild(splitTextNode(node.textContent || ''));
        el.appendChild(clone);
      }
    }

    if (isHero) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          el.classList.add('is-letters-in');
        });
      });
    } else {
      scrollTargets.push(el);
    }
  });

  if (scrollTargets.length === 0) return;

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-letters-in');
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.2 }
  );

  scrollTargets.forEach((el) => observer.observe(el));
}

// 8. Custom Studio Dropdown (accessible keyboard + mouse listbox)
function initStudioSelects() {
  document.querySelectorAll('[data-studio-select]').forEach((root) => {
    const trigger = root.querySelector('[data-select-trigger]');
    const menu = root.querySelector('[data-select-menu]');
    const label = root.querySelector('[data-select-label]');
    const dot = root.querySelector('[data-select-dot]');
    const hiddenInput = root.parentElement?.querySelector('input[type="hidden"]');
    const options = Array.from(root.querySelectorAll('.studio-select-option'));
    if (!trigger || !menu) return;

    const closeMenu = () => {
      menu.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
    };

    const openMenu = () => {
      menu.hidden = false;
      trigger.setAttribute('aria-expanded', 'true');
      const selected =
        options.find((o) => o.classList.contains('is-selected')) || options[0];
      selected?.focus();
    };

    const selectOption = (opt) => {
      const value = opt.getAttribute('data-value') || '';
      const tone = opt.getAttribute('data-tone') || 'amber';
      options.forEach((o) => {
        const isCurrent = o === opt;
        o.classList.toggle('is-selected', isCurrent);
        o.setAttribute('aria-selected', String(isCurrent));
      });
      if (label) label.textContent = value;
      if (dot) dot.className = `select-dot select-dot-${tone}`;
      if (hiddenInput) hiddenInput.value = value;
      closeMenu();
      trigger.focus();
    };

    trigger.addEventListener('click', () => {
      if (menu.hidden) openMenu();
      else closeMenu();
    });

    trigger.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openMenu();
      }
    });

    options.forEach((opt, idx) => {
      opt.addEventListener('click', () => selectOption(opt));
      opt.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          options[(idx + 1) % options.length]?.focus();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          options[(idx - 1 + options.length) % options.length]?.focus();
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectOption(opt);
        } else if (e.key === 'Escape') {
          e.preventDefault();
          closeMenu();
          trigger.focus();
        }
      });
    });

    document.addEventListener('pointerdown', (e) => {
      if (!menu.hidden && !root.contains(e.target)) {
        closeMenu();
      }
    });
  });
}

// 9. Feature Suggestions Form (Formspree / Web3Forms direct email OR pre-filled GitHub Issue fallback)
function initSuggestionForm() {
  const form = document.getElementById('suggestion-form');
  const titleInput = document.getElementById('suggestion-title');
  const titleError = document.getElementById('suggestion-title-error');
  const statusEl = document.getElementById('suggestion-status');
  const submitBtn = document.getElementById('suggestion-submit');
  if (!form) return;

  const clearTitleError = () => {
    titleInput?.classList.remove('is-invalid');
    titleInput?.removeAttribute('aria-invalid');
    if (titleError) titleError.hidden = true;
  };

  titleInput?.addEventListener('input', () => {
    if (titleInput.value.trim()) clearTitleError();
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const honeypot = String(data.get('_gotcha') || '').trim();
    if (honeypot) return;

    const title = String(data.get('title') || '').trim();
    const category = String(data.get('category') || 'Study Mode').trim();
    const details = String(data.get('details') || '').trim();
    const email = String(data.get('email') || '').trim();
    if (!title) {
      titleInput?.classList.add('is-invalid');
      titleInput?.setAttribute('aria-invalid', 'true');
      if (titleError) titleError.hidden = false;
      titleInput?.focus();
      return;
    }
    clearTitleError();

    // If Formspree / Web3Forms endpoint is configured, submit silently right from the page
    if (SUGGESTIONS_ENDPOINT) {
      if (submitBtn) submitBtn.disabled = true;
      if (statusEl) {
        statusEl.className = 'form-status mono-muted';
        statusEl.textContent = 'Sending suggestion...';
      }
      try {
        const res = await fetch(SUGGESTIONS_ENDPOINT, {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            subject: `[Anilyze Suggestion | ${category}] ${title}`,
            category,
            title,
            details,
            email: email || 'Not provided',
          }),
        });
        if (!res.ok) throw new Error('Request failed');
        form.reset();
        // Reset custom studio dropdown UI to default first option
        form.querySelectorAll('[data-studio-select]').forEach((root) => {
          const first = root.querySelector('.studio-select-option');
          if (!first) return;
          const val = first.getAttribute('data-value') || '';
          const tone = first.getAttribute('data-tone') || 'amber';
          root.querySelectorAll('.studio-select-option').forEach((o) => {
            const active = o === first;
            o.classList.toggle('is-selected', active);
            o.setAttribute('aria-selected', String(active));
          });
          const lbl = root.querySelector('[data-select-label]');
          const dot = root.querySelector('[data-select-dot]');
          const hidden = root.parentElement?.querySelector('input[type="hidden"]');
          if (lbl) lbl.textContent = val;
          if (dot) dot.className = `select-dot select-dot-${tone}`;
          if (hidden) hidden.value = val;
        });
        if (statusEl) {
          statusEl.className = 'form-status mono-muted is-success';
          statusEl.textContent = 'Thanks! Your suggestion has been sent.';
        }
      } catch {
        if (statusEl) {
          statusEl.className = 'form-status mono-muted is-error';
          statusEl.textContent =
            'Could not send right now. Please try again or use GitHub Issues.';
        }
      } finally {
        if (submitBtn) submitBtn.disabled = false;
      }
      return;
    }

    // Zero-setup fallback: open a cleanly pre-filled GitHub Issue on the Anilyze repo
    const issueTitle = encodeURIComponent(`[${category}] ${title}`);
    const issueBody = encodeURIComponent(
      `### Suggestion Category\n${category}\n\n### Details\n${
        details || '_No additional details provided._'
      }\n\n---\n_Submitted from the Anilyze landing page_`
    );
    window.open(
      `https://github.com/${GITHUB_REPO}/issues/new?title=${issueTitle}&body=${issueBody}`,
      '_blank',
      'noopener,noreferrer'
    );
    if (statusEl) {
      statusEl.className = 'form-status mono-muted is-success';
      statusEl.textContent = 'Opened pre-filled suggestion on GitHub Issues!';
    }
  });
}

// Theme Toggle (follows system preference by default, persists override in localStorage)
function initThemeToggle() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  const toggleBtn = document.querySelector('[data-theme-toggle]');
  if (!meta || !toggleBtn) return;

  const systemDark = window.matchMedia('(prefers-color-scheme: dark)');

  const getStored = () => {
    try {
      const val = localStorage.getItem('color-scheme');
      return val === 'light' || val === 'dark' ? val : null;
    } catch {
      return null;
    }
  };

  const applyMeta = (scheme) => {
    meta.setAttribute('content', scheme || 'light dark');
  };

  toggleBtn.addEventListener('click', () => {
    const stored = getStored();
    const systemScheme = systemDark.matches ? 'dark' : 'light';
    const currentRendered = stored || systemScheme;
    const target = currentRendered === 'dark' ? 'light' : 'dark';

    try {
      if (target === systemScheme) {
        localStorage.removeItem('color-scheme');
        applyMeta(null);
      } else {
        localStorage.setItem('color-scheme', target);
        applyMeta(target);
      }
    } catch {
      applyMeta(target);
    }
  });

  window.addEventListener('storage', (e) => {
    if (e.key === 'color-scheme') {
      applyMeta(
        e.newValue === 'light' || e.newValue === 'dark' ? e.newValue : null
      );
    }
  });
}

// Mobile Left Side-Menu Drawer
function initMobileDrawer() {
  const openBtn = document.querySelector('[data-mobile-menu-open]');
  const closeBtn = document.querySelector('[data-mobile-menu-close]');
  const drawer = document.getElementById('mobile-drawer');
  const backdrop = document.querySelector('[data-mobile-drawer-backdrop]');
  const navLinks = document.querySelectorAll('[data-mobile-nav-link]');
  if (!openBtn || !drawer || !backdrop) return;

  const open = () => {
    drawer.inert = false;
    backdrop.hidden = false;
    requestAnimationFrame(() => {
      backdrop.classList.add('is-open');
      drawer.classList.add('is-open');
    });
    openBtn.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
  };

  const close = (restoreFocus = false) => {
    if (restoreFocus || drawer.contains(document.activeElement)) {
      openBtn.focus();
    }
    backdrop.classList.remove('is-open');
    drawer.classList.remove('is-open');
    drawer.inert = true;
    openBtn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
    setTimeout(() => {
      if (!drawer.classList.contains('is-open')) {
        backdrop.hidden = true;
      }
    }, 240);
  };

  openBtn.addEventListener('click', open);
  closeBtn?.addEventListener('click', () => close(true));
  backdrop.addEventListener('click', () => close(false));
  navLinks.forEach((link) => link.addEventListener('click', () => close(false)));

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('is-open')) {
      close(true);
    }
  });
}

// Floating Jump-to-Bottom / Back-to-Top Toggle Button
function initScrollEdgeButton() {
  const btn = document.querySelector('[data-scroll-edge-btn]');
  if (!btn) return;

  const updateState = () => {
    const maxScroll = Math.max(
      0,
      document.documentElement.scrollHeight - window.innerHeight
    );
    const goTop = maxScroll > 0 && window.scrollY >= maxScroll / 2;
    btn.classList.toggle('is-at-bottom', goTop);
    const label = goTop ? 'Back to top' : 'Scroll to bottom';
    btn.setAttribute('aria-label', label);
    btn.setAttribute('title', label);
  };

  btn.addEventListener('click', () => {
    const prefersReduced = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;
    const behavior = prefersReduced ? 'auto' : 'smooth';
    const goTop = btn.classList.contains('is-at-bottom');
    window.scrollTo({
      top: goTop ? 0 : document.documentElement.scrollHeight,
      behavior,
    });
  });

  window.addEventListener('scroll', updateState, { passive: true });
  window.addEventListener('resize', updateState, { passive: true });
  updateState();
}

// Contact Modal Dialog (Copy Email + Open in Gmail — works even without a default desktop mail app)
function initContactDialog() {
  const dialog = document.getElementById('contact-dialog');
  const openBtns = document.querySelectorAll('[data-contact-open]');
  const closeBtn = document.querySelector('[data-close-contact]');
  const copyBtn = document.querySelector('[data-copy-contact]');
  if (!dialog || openBtns.length === 0) return;

  const close = () => {
    if (typeof dialog.close === 'function') dialog.close();
  };

  openBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (typeof dialog.showModal === 'function') dialog.showModal();
    });
  });

  closeBtn?.addEventListener('click', close);
  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) close();
  });

  copyBtn?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText('animura7274@gmail.com');
      copyBtn.textContent = 'Copied!';
      setTimeout(() => {
        copyBtn.textContent = 'Copy Email';
      }, 2000);
    } catch {
      copyBtn.textContent = 'animura7274@gmail.com';
    }
  });
}

hydrateLatestRelease();
initThemeToggle();
initMobileDrawer();
initScrollEdgeButton();
initContactDialog();
initShowcaseTabs();
initLightbox();
initDonationButtons();
initCardSpotlight();
initScrollRevealFallback();
initLetterAnimations();
initStudioSelects();
initSuggestionForm();
