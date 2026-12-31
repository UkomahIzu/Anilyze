// Manage Anilyze Supporters & Subscribers here.
// Supported fields per entry:
// - Supporter / One-Time: "Name"
// - Bronze:               { name: "Name", role: "3D Animator" }
// - Silver / Gold / Plat: { name: "Name", role: "Lead Animator", url: "https://..." }
// - Titanium / Diamond:   { name: "Studio Name", role: "Studio Partner", url: "https://...", logo: "./assets/studios/studio.png" }
const ANILYZE_SUPPORTERS = {
  diamond: [],
  titanium: [],
  platinum: [],
  gold: [],
  silver: [],
  bronze: [],
  supporter: [],
  onetime: [],
};

function renderSupporterList(containerId, items, tierClass, supportsLogo = false) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!items || items.length === 0) {
    container.innerHTML =
      '<div class="supporter-empty">Founding spot open. <a href="./index.html#donate" class="supporter-empty-link">Become the first supporter in this tier</a>.</div>';
    return;
  }

  const frag = document.createDocumentFragment();
  for (const entry of items) {
    const data =
      typeof entry === 'string'
        ? { name: entry, url: '', role: '', logo: '' }
        : {
            name: entry.name || 'Supporter',
            url: entry.url || '',
            role: entry.role || '',
            logo: entry.logo || '',
          };

    const rawUrl = typeof data.url === 'string' ? data.url.trim() : '';
    const safeUrl = /^https?:\/\//i.test(rawUrl) ? rawUrl : '';
    const rawLogo = typeof data.logo === 'string' ? data.logo.trim() : '';
    const safeLogo =
      supportsLogo &&
      (/^(\.\/|\/|https?:\/\/|data:image\/)/i.test(rawLogo))
        ? rawLogo
        : '';

    const el = document.createElement(safeUrl ? 'a' : 'div');
    el.className = safeLogo
      ? `supporter-card-studio ${tierClass}${safeUrl ? ' supporter-pill-link' : ''}`
      : `supporter-pill ${tierClass}${safeUrl ? ' supporter-pill-link' : ''}`;

    if (safeUrl) {
      el.href = safeUrl;
      el.target = '_blank';
      el.rel = 'noopener noreferrer';
    }

    if (safeLogo) {
      const img = document.createElement('img');
      img.src = safeLogo;
      img.alt = `${data.name} logo`;
      img.className = 'supporter-studio-logo';
      img.loading = 'lazy';
      el.appendChild(img);

      const meta = document.createElement('div');
      meta.className = 'supporter-studio-meta';

      const nameSpan = document.createElement('span');
      nameSpan.className = 'supporter-name';
      nameSpan.textContent = data.name;
      meta.appendChild(nameSpan);

      if (data.role) {
        const roleSpan = document.createElement('span');
        roleSpan.className = 'supporter-role';
        roleSpan.textContent = data.role;
        meta.appendChild(roleSpan);
      }

      el.appendChild(meta);
    } else {
      const nameSpan = document.createElement('span');
      nameSpan.className = 'supporter-name';
      nameSpan.textContent = data.name;
      el.appendChild(nameSpan);

      if (data.role) {
        const roleSpan = document.createElement('span');
        roleSpan.className = 'supporter-role';
        roleSpan.textContent = data.role;
        el.appendChild(roleSpan);
      }
    }

    frag.appendChild(el);
  }

  container.textContent = '';
  container.appendChild(frag);
}

function initSupportersWall() {
  renderSupporterList('supporters-diamond', ANILYZE_SUPPORTERS.diamond, 'supporter-pill-diamond', true);
  renderSupporterList('supporters-titanium', ANILYZE_SUPPORTERS.titanium, 'supporter-pill-titanium', true);
  renderSupporterList('supporters-platinum', ANILYZE_SUPPORTERS.platinum, 'supporter-pill-platinum');
  renderSupporterList('supporters-gold', ANILYZE_SUPPORTERS.gold, 'supporter-pill-gold');
  renderSupporterList('supporters-silver', ANILYZE_SUPPORTERS.silver, 'supporter-pill-silver');
  renderSupporterList('supporters-bronze', ANILYZE_SUPPORTERS.bronze, 'supporter-pill-bronze');
  renderSupporterList('supporters-supporter', ANILYZE_SUPPORTERS.supporter, 'supporter-pill-base');
  renderSupporterList('supporters-onetime', ANILYZE_SUPPORTERS.onetime, 'supporter-pill-base');

  const totalCount =
    ANILYZE_SUPPORTERS.diamond.length +
    ANILYZE_SUPPORTERS.titanium.length +
    ANILYZE_SUPPORTERS.platinum.length +
    ANILYZE_SUPPORTERS.gold.length +
    ANILYZE_SUPPORTERS.silver.length +
    ANILYZE_SUPPORTERS.bronze.length +
    ANILYZE_SUPPORTERS.supporter.length +
    ANILYZE_SUPPORTERS.onetime.length;

  const badge = document.getElementById('supporters-count-badge');
  if (badge) {
    badge.textContent =
      totalCount > 0
        ? `${totalCount} ${totalCount === 1 ? 'Supporter' : 'Supporters'} · Community Funded`
        : 'Founding Supporters Wall · Community Funded';
  }
}

initSupportersWall();
