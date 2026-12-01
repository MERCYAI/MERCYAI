(() => {
  document.documentElement.classList.add('js');
  const avatar = document.querySelector('.profile-avatar img');
  const useAvatarFallback = () => {
    if (avatar.dataset.fallback) {
      const fallback = avatar.dataset.fallback;
      delete avatar.dataset.fallback;
      avatar.src = fallback;
    }
  };
  avatar.addEventListener('error', useAvatarFallback);
  if (avatar.complete && !avatar.naturalWidth) useAvatarFallback();
  const navigation = document.querySelector('.top-nav');
  const links = [...navigation.querySelectorAll('a')];
  const sections = links.map(link => document.querySelector(link.getAttribute('href')));
  const header = document.querySelector('.site-header');
  const menuToggle = document.querySelector('.menu-toggle');
  const progress = document.querySelector('.reading-progress');
  const backToTop = document.querySelector('.back-to-top');
  const mobile = window.matchMedia('(max-width: 760px)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let pending = false;
  const setMenuOpen = open => {
    navigation.classList.toggle('is-open', open);
    menuToggle.setAttribute('aria-expanded', String(open));
    menuToggle.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  };
  const update = () => {
    const scrollLength = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.transform = `scaleX(${scrollLength > 0 ? Math.max(0, Math.min(1, window.scrollY / scrollLength)) : 0})`;
    backToTop.hidden = window.scrollY < 350;
    const threshold = header.getBoundingClientRect().height + 40;
    let active = 0;
    sections.forEach((section, index) => { if (section.getBoundingClientRect().top <= threshold) active = index; });
    if (scrollLength > 0 && window.scrollY >= scrollLength - 2) active = sections.length - 1;
    links.forEach((link, index) => index === active ? link.setAttribute('aria-current', 'location') : link.removeAttribute('aria-current'));
    pending = false;
  };
  const requestUpdate = () => { if (!pending) { pending = true; requestAnimationFrame(update); } };
  menuToggle.addEventListener('click', () => setMenuOpen(menuToggle.getAttribute('aria-expanded') !== 'true'));
  links.forEach(link => link.addEventListener('click', () => { setMenuOpen(false); requestUpdate(); }));
  document.querySelector('.brand').addEventListener('click', () => setMenuOpen(false));
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && menuToggle.getAttribute('aria-expanded') === 'true') { setMenuOpen(false); menuToggle.focus(); } });
  document.addEventListener('click', event => { if (!header.contains(event.target)) setMenuOpen(false); });
  mobile.addEventListener('change', () => { setMenuOpen(false); requestUpdate(); });
  window.addEventListener('scroll', requestUpdate, { passive: true });
  window.addEventListener('resize', requestUpdate);
  window.addEventListener('load', requestUpdate);
  window.addEventListener('hashchange', requestUpdate);
  if (document.fonts) document.fonts.ready.then(requestUpdate);
  backToTop.addEventListener('click', () => { window.scrollTo({ top: 0, behavior: reducedMotion.matches ? 'auto' : 'smooth' }); document.querySelector('.brand').focus({ preventScroll: true }); requestUpdate(); });

  const metricCacheAge = 60 * 60 * 1000;
  const validMetricCount = value => typeof value === 'string' && /^\d+(?:\.\d+)?[kmb]?$/i.test(value);
  const refreshMetric = async (link, url, cacheKey, label, unit) => {
    const badge = link.querySelector('.publication-metric');
    const showCount = (count, updatedAt) => {
      badge.querySelector('.metric-count').textContent = count;
      badge.title = `${count} ${unit} (updated ${new Date(updatedAt).toISOString().slice(0, 10)})`;
      link.setAttribute('aria-label', `${label}, ${count} ${unit}`);
      requestUpdate();
    };
    // Keep the last known count when a visitor is offline or a provider is unavailable.
    try {
      const cached = JSON.parse(localStorage.getItem(cacheKey));
      const age = Date.now() - cached?.updatedAt;
      if (validMetricCount(cached?.count) && Number.isFinite(age) && age >= 0) {
        showCount(cached.count, cached.updatedAt);
        if (age < metricCacheAge) return;
      }
    } catch { /* Storage can be disabled in private browsing. */ }
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);
    try {
      const response = await fetch(url, { signal: controller.signal, credentials: 'omit' });
      if (!response.ok) return;
      const data = await response.json();
      if (!validMetricCount(data.message)) return;
      const updatedAt = Date.now();
      showCount(data.message, updatedAt);
      try { localStorage.setItem(cacheKey, JSON.stringify({ count: data.message, updatedAt })); } catch { /* Counts still work without storage. */ }
    } catch { /* The verified HTML fallback remains visible if loading fails. */ }
    finally { clearTimeout(timeout); }
  };
  document.querySelectorAll('.publication-links [data-paper-id]').forEach(link => {
    const paperId = link.dataset.paperId;
    // Shields provides browser-readable JSON; alphaXiv's API restricts cross-origin access.
    const params = new URLSearchParams({ url: `https://api.alphaxiv.org/papers/v3/legacy/${paperId}`, query: '$.paper.paper_group.metrics.public_total_votes', label: 'likes', cacheSeconds: '3600' });
    refreshMetric(link, `https://img.shields.io/badge/dynamic/json.json?${params}`, `mercyai:likes:${paperId}`, 'alphaXiv', 'alphaXiv likes');
  });
  document.querySelectorAll('.publication-links [data-github-repo]').forEach(link => {
    const repo = link.dataset.githubRepo;
    refreshMetric(link, `https://img.shields.io/github/stars/${repo}.json?cacheSeconds=3600`, `mercyai:stars:${repo}`, 'Code', 'GitHub stars');
  });
  update();
})();
