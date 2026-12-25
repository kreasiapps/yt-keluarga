const PALETTE = ['#ff6b5e', '#ffc94d', '#43d9a3', '#55b7ff', '#9b7bff', '#ff7ab6', '#7ee081', '#ffb35c'];
const heroEl = document.getElementById('hero');
const contentEl = document.getElementById('content');
const chipsEl = document.getElementById('chips');
const searchInput = document.getElementById('searchInput');
const searchWrap = document.getElementById('searchWrap');
const refreshBtn = document.getElementById('refreshBtn');
const statusBanner = document.getElementById('statusBanner');
const statusText = document.getElementById('statusText');
const catalogSummary = document.getElementById('catalogSummary');
const modalOverlay = document.getElementById('modalOverlay');
const modalTitle = document.getElementById('modalTitle');
const modalClose = document.getElementById('modalClose');
const playerFrame = document.getElementById('playerFrame');
const playerMount = document.getElementById('playerMount');
const stageTap = document.getElementById('stageTap');
const stageIcon = document.getElementById('stageIcon');
const stageBar = document.getElementById('stageBar');
const sbPlay = document.getElementById('sbPlay');
const sbNext = document.getElementById('sbNext');
const sbSeek = document.getElementById('sbSeek');
const sbTime = document.getElementById('sbTime');
const sbVol = document.getElementById('sbVol');
const sbAd = document.getElementById('sbAd');
const sbFull = document.getElementById('sbFull');
const adHint = document.getElementById('adHint');
const nextListEl = document.getElementById('nextList');
const nextBtn = document.getElementById('nextBtn');
const autoplayToggle = document.getElementById('autoplayToggle');
const modalLayout = document.getElementById('modalLayout');
const nextColumn = document.getElementById('nextColumn');
const nextCountdown = document.getElementById('nextCountdown');
const countdownSeconds = document.getElementById('countdownSeconds');
const playNextNowBtn = document.getElementById('playNextNow');
const cancelNextBtn = document.getElementById('cancelNext');

let channels = [];
let allChannels = [];
let videos = [];
let activeFilter = 'all';
let query = '';
let visibleAll = 24;
let channelPage = null; // { channelId, videos, shown, continuation, loading, error }
let isLoading = false;
let refreshTimer = null;
let pendingRefresh = false;
let currentVideo = null;
let nextQueue = [];
let ytPlayer = null;
let progressTimer = null;
let nextCountdownTimer = null;
let heroIndex = 0;
let heroTimer = null;
let heroPaused = false;
let lastFocusedElement = null;
let loadSequence = 0;
let historyCache = [];
let isPlaying = false;
let stageBarTimer = null;
let stageClickTimer = null;
let sbScrubbing = false;
let adMode = false;
let adManual = false;
let adStreak = 0;
let observedDur = 0;
let lastVideoT = 0;
let lastSeekAt = 0;
let prevVideoId = '';
let playerVolume = Math.min(100, Math.max(0, Number(localStorage.getItem('yt_volume') ?? 90) || 90));
function loadJSON(key, fallback) {
  try {
    const value = JSON.parse(localStorage.getItem(key) || 'null');
    return value ?? fallback;
  } catch { return fallback; }
}
function saveJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
}
function getHistory() {
  let value = loadJSON('yt_history', null);
  if (!Array.isArray(value)) {
    const oldProfile = localStorage.getItem('yt_profile') || 'keluarga';
    value = loadJSON(`yt_history_${oldProfile}`, []);
    if (Array.isArray(value) && value.length) saveJSON('yt_history', value);
  }
  return Array.isArray(value) ? value.filter(v => v && v.videoId) : [];
}
function refreshLocalCaches() {
  historyCache = getHistory();
}
function historyEntry(videoId) { return historyCache.find(v => v.videoId === videoId); }
function activeChannelIds() { return new Set(channels.map(c => c.channelId)); }

function escapeHtml(text) {
  const d = document.createElement('div');
  d.textContent = text ?? '';
  return d.innerHTML;
}
function escapeAttr(text) { return escapeHtml(text).replace(/"/g, '&quot;'); }
function initials(name) {
  return String(name || '?').trim().split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase() || '?';
}
function channelColor(channelId) {
  const index = allChannels.findIndex(c => c.channelId === channelId);
  if (index >= 0) return PALETTE[index % PALETTE.length];
  let hash = 0;
  for (const ch of String(channelId || '')) hash = ((hash << 5) - hash + ch.charCodeAt(0)) | 0;
  return PALETTE[Math.abs(hash) % PALETTE.length];
}
function publishedTime(video) {
  const time = Date.parse(video?.published || '');
  return Number.isFinite(time) ? time : 0;
}
function fmtDate(video) {
  if (video?.publishedText) return video.publishedText;
  const time = publishedTime(video);
  if (!time) return '';
  const diff = (Date.now() - time) / 1000;
  if (diff < -60) return '';
  if (diff < 60) return 'baru saja';
  if (diff < 3600) return `${Math.floor(diff / 60)} menit lalu`;
  if (diff < 86400) return `${Math.floor(diff / 3600)} jam lalu`;
  if (diff < 172800) return 'kemarin';
  if (diff < 2592000) return `${Math.floor(diff / 86400)} hari lalu`;
  return new Date(time).toLocaleDateString('id-ID', { year: 'numeric', month: 'short', day: 'numeric' });
}
function metaLine(video) {
  return [video.views, fmtDate(video)].filter(Boolean).join(' • ');
}
function sortedVideos(list = videos) {
  return [...list].sort((a, b) => publishedTime(b) - publishedTime(a));
}
function videoSnapshot(video) {
  return {
    videoId: video.videoId,
    title: video.title,
    thumbnail: video.thumbnail,
    channelId: video.channelId,
    channelName: video.channelName,
    channelAvatar: video.channelAvatar || '',
    duration: video.duration || '',
    views: video.views || '',
    published: video.published || '',
    publishedText: video.publishedText || '',
    link: video.link || `https://www.youtube.com/watch?v=${video.videoId}`
  };
}
function findVideo(videoId) {
  return videos.find(v => v.videoId === videoId)
    || channelPage?.videos.find(v => v.videoId === videoId)
    || historyCache.find(v => v.videoId === videoId)
    || null;
}
function showStatus(message) {
  statusText.textContent = message;
  statusBanner.classList.add('show');
}
function hideStatus() { statusBanner.classList.remove('show'); }
document.getElementById('statusDismiss').addEventListener('click', hideStatus);

function channelAvatarHtml(video) {
  const color = channelColor(video.channelId);
  if (video.channelAvatar) {
    return `<span class="channel-avatar" style="--channel-color:${color}"><img src="${escapeAttr(video.channelAvatar)}" alt="" loading="lazy"></span>`;
  }
  return `<span class="channel-avatar" style="--channel-color:${color}" aria-hidden="true">${escapeHtml(initials(video.channelName))}</span>`;
}
function cardHtml(video) {
  const color = channelColor(video.channelId);
  const history = historyEntry(video.videoId);
  const progress = history?.durationSeconds > 0
    ? Math.min(100, Math.max(0, (history.progressSeconds || 0) / history.durationSeconds * 100))
    : 0;
  const meta = metaLine(video);
  return `
    <article class="video-card" style="--channel-color:${color}">
      <button class="card-main" type="button" data-open-video="${escapeAttr(video.videoId)}" aria-label="Putar ${escapeAttr(video.title)}">
        <span class="thumbnail">
          ${video.thumbnail
            ? `<img class="card-img" src="${escapeAttr(video.thumbnail)}" alt="" loading="lazy">`
            : '<span class="placeholder-img" aria-hidden="true">▶</span>'}
          <span class="play-overlay" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"></path></svg>
          </span>
          ${video.duration ? `<span class="duration-badge">${escapeHtml(video.duration)}</span>` : ''}
          ${progress > 0 && progress < 98 ? `<span class="progress-track"><span class="progress-fill" style="width:${progress}%"></span></span>` : ''}
        </span>
        <span class="card-info">
          <span class="channel-row">${channelAvatarHtml(video)}<span class="channel-name">${escapeHtml(video.channelName || 'Channel')}</span></span>
          <span class="card-title">${escapeHtml(video.title)}</span>
          ${meta ? `<span class="card-meta">${escapeHtml(meta)}</span>` : ''}
        </span>
      </button>
    </article>`;
}
function sectionHtml({ kicker, title, description = '', body, seeAll = '' }) {
  return `
    <section class="section">
      <div class="section-head">
        <div>
          ${kicker ? `<div class="section-kicker">${escapeHtml(kicker)}</div>` : ''}
          <h2>${escapeHtml(title)}</h2>
          ${description ? `<p class="section-desc">${escapeHtml(description)}</p>` : ''}
        </div>
        ${seeAll ? `<button class="see-all" type="button" data-see-all="${escapeAttr(seeAll)}">Lihat semua →</button>` : ''}
      </div>
      ${body}
    </section>`;
}
function renderChips() {
  const chips = [
    { id: 'all', label: 'Semua' },
    { id: 'latest', label: 'Terbaru' },
    ...channels.map(c => ({ id: c.channelId, label: c.name || c.channelId, color: channelColor(c.channelId) }))
  ];
  chipsEl.innerHTML = chips.map(chip => `
    <button class="chip ${activeFilter === chip.id ? 'active' : ''}" type="button" data-filter="${escapeAttr(chip.id)}" aria-pressed="${activeFilter === chip.id}">
      ${chip.color ? `<span class="chip-dot" style="--chip-color:${chip.color}"></span>` : ''}
      ${escapeHtml(chip.label)}
    </button>`).join('');
}
function latestPerChannel() {
  const sorted = sortedVideos();
  return channels
    .map(channel => sorted.find(video => video.channelId === channel.channelId))
    .filter(Boolean)
    .sort((a, b) => publishedTime(b) - publishedTime(a));
}
function stopHeroSlider() {
  if (heroTimer) clearInterval(heroTimer);
  heroTimer = null;
}
function startHeroSlider(count) {
  stopHeroSlider();
  if (count < 2 || heroPaused || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  heroTimer = setInterval(() => {
    heroIndex = (heroIndex + 1) % count;
    renderHero();
  }, 6000);
}
function renderHero() {
  if (!videos.length || query || activeFilter !== 'all') {
    stopHeroSlider();
    heroEl.innerHTML = '';
    return;
  }
  const slides = latestPerChannel();
  if (!slides.length) {
    stopHeroSlider();
    heroEl.innerHTML = '';
    return;
  }
  heroIndex = ((heroIndex % slides.length) + slides.length) % slides.length;
  heroEl.innerHTML = `
    <div class="hero" id="heroSlider">
      ${slides.map((video, index) => {
        const meta = [video.channelName, metaLine(video), video.duration].filter(Boolean).join(' • ');
        return `
        <article class="hero-slide ${index === heroIndex ? 'active' : ''}" aria-hidden="${index !== heroIndex}">
          ${video.thumbnail ? `<img class="hero-bg" src="${escapeAttr(video.thumbnail)}" alt="">` : ''}
          <div class="hero-content">
            <span class="eyebrow">★ Terbaru dari ${escapeHtml(video.channelName || 'channel pilihan')}</span>
            <div class="hero-video">
              <h1>${escapeHtml(video.title)}</h1>
              <div class="hero-meta">${escapeHtml(meta)}</div>
              <div class="hero-actions">
                <button class="btn btn-primary play-btn" type="button" data-open-video="${escapeAttr(video.videoId)}" ${index !== heroIndex ? 'tabindex="-1"' : ''}>▶ Putar sekarang</button>
              </div>
            </div>
          </div>
        </article>`;
      }).join('')}
      ${slides.length > 1 ? `
      <div class="hero-controls" aria-label="Navigasi slide video terbaru">
        <button class="hero-arrow" type="button" data-hero-prev aria-label="Slide sebelumnya">‹</button>
        <div class="hero-dots">
          ${slides.map((video, index) => `<button class="hero-dot ${index === heroIndex ? 'active' : ''}" type="button" data-hero-slide="${index}" aria-label="Slide ${index + 1}: ${escapeAttr(video.channelName || video.title)}" aria-current="${index === heroIndex}"></button>`).join('')}
        </div>
        <button class="hero-arrow" type="button" data-hero-next aria-label="Slide berikutnya">›</button>
      </div>` : ''}
    </div>`;
  const slider = document.getElementById('heroSlider');
  slider?.addEventListener('mouseenter', () => { heroPaused = true; stopHeroSlider(); });
  slider?.addEventListener('mouseleave', () => { heroPaused = false; startHeroSlider(slides.length); });
  slider?.addEventListener('focusin', () => { heroPaused = true; stopHeroSlider(); });
  slider?.addEventListener('focusout', () => { heroPaused = false; startHeroSlider(slides.length); });
  startHeroSlider(slides.length);
}
function filteredVideos() {
  let list = videos;
  if (activeFilter === 'latest') {
    list = sortedVideos();
  } else if (activeFilter !== 'all') {
    list = videos.filter(v => v.channelId === activeFilter);
  }
  if (query) {
    const q = query.toLocaleLowerCase('id-ID');
    const source = activeFilter === 'all' ? videos : list;
    list = source.filter(v => `${v.title} ${v.channelName}`.toLocaleLowerCase('id-ID').includes(q));
  }
  return list;
}
function emptyHtml(title, description, action = '') {
  return `<div class="empty"><div class="empty-icon" aria-hidden="true">▶</div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(description)}</p>${action}</div>`;
}
function renderChannelPage() {
  const channel = channels.find(c => c.channelId === activeFilter);
  const title = channel?.name || 'Video channel';
  if (!channelPage || channelPage.channelId !== activeFilter) {
    channelPage = {
      channelId: activeFilter,
      videos: videos.filter(v => v.channelId === activeFilter),
      shown: 20,
      continuation: '',
      loading: false,
      error: '',
      started: false
    };
  }
  if (!channelPage.started) {
    channelPage.started = true;
    loadChannelPage(false);
  }
  const list = channelPage.videos.slice(0, channelPage.shown);
  const hasMore = channelPage.shown < channelPage.videos.length || channelPage.continuation;
  contentEl.innerHTML = sectionHtml({
    kicker: 'Channel pilihan',
    title,
    description: `Menampilkan ${list.length} video terbaru dari channel ini.`,
    body: `<div class="video-grid">${list.map(cardHtml).join('')}</div>
      ${channelPage.error ? `<p class="channel-page-error">${escapeHtml(channelPage.error)}</p>` : ''}
      ${hasMore || channelPage.loading ? `<div class="load-more-wrap"><button class="btn btn-primary" type="button" data-channel-more ${channelPage.loading ? 'disabled' : ''}>${channelPage.loading ? 'Memuat…' : 'Tampilkan Video Lainnya'}</button></div>` : ''}`
  });
}
async function loadChannelPage(append) {
  if (!channelPage || channelPage.loading) return;
  const page = channelPage;
  page.loading = true;
  page.error = '';
  if (append) render();
  try {
    const params = new URLSearchParams({ channelId: page.channelId });
    if (append && page.continuation) params.set('continuation', page.continuation);
    const res = await fetch(`/api/videos?${params.toString()}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    if (channelPage !== page) return;
    const fetched = normalizeVideos(data.videos || []);
    const known = new Set(page.videos.map(v => v.videoId));
    if (append) {
      page.videos = [...page.videos, ...fetched.filter(v => !known.has(v.videoId))];
      page.shown = Math.min(page.shown + 20, page.videos.length);
    } else if (fetched.length) {
      page.videos = fetched;
      page.shown = Math.min(20, fetched.length);
    }
    page.continuation = data.continuations?.[page.channelId] || '';
  } catch (_) {
    if (channelPage === page) {
      page.error = 'Video lain gagal dimuat. Tekan Tampilkan Video Lainnya untuk coba lagi.';
      if (!append) page.continuation = page.continuation || 'retry';
    }
  } finally {
    if (channelPage === page) {
      page.loading = false;
      render();
    }
  }
}
function renderResults() {
  if (!query && activeFilter !== 'all' && activeFilter !== 'latest') {
    renderChannelPage();
    return;
  }
  const list = filteredVideos();
  let title = 'Hasil pencarian';
  let description = `${list.length} video ditemukan.`;
  if (!query && activeFilter === 'latest') {
    title = 'Terbaru dari semua channel';
    description = 'Diurutkan dari unggahan paling baru yang berhasil dibaca.';
  } else if (!query && activeFilter !== 'all') {
    const channel = channels.find(c => c.channelId === activeFilter);
    title = channel?.name || 'Video channel';
    description = `${list.length} video dari channel ini.`;
  } else if (query) {
    description = `${list.length} hasil untuk “${query}”.`;
  }
  if (!list.length) {
    contentEl.innerHTML = emptyHtml(
      'Tidak ada video yang cocok',
      'Coba kata kunci lain atau bersihkan filter yang aktif.',
      '<button class="btn btn-primary" type="button" data-clear-filters>Bersihkan filter</button>'
    );
    return;
  }
  contentEl.innerHTML = sectionHtml({
    kicker: query ? 'Pencarian' : 'Katalog',
    title,
    description,
    body: `<div class="video-grid">${list.map(cardHtml).join('')}</div>`
  });
}
function renderHome() {
  const latest = sortedVideos().slice(0, 12);
  const activeIds = activeChannelIds();
  const history = historyCache
    .filter(v => activeIds.has(v.channelId) && !v.completed && (v.progressSeconds || 0) > 5)
    .slice(0, 10);
  let html = '';

  if (history.length) {
    html += sectionHtml({
      kicker: 'Riwayat',
      title: 'Lanjut menonton',
      description: 'Posisi terakhir tersimpan di browser ini.',
      body: `<div class="rail">${history.map(cardHtml).join('')}</div>`
    });
  }

  html += sectionHtml({
    kicker: 'Baru masuk',
    title: 'Terbaru dari semua channel',
    description: 'Campuran unggahan terbaru, bukan blok panjang per channel.',
    seeAll: 'latest',
    body: `<div class="video-grid">${latest.map(cardHtml).join('')}</div>`
  });

  for (const channel of channels) {
    const channelVideos = videos.filter(v => v.channelId === channel.channelId).slice(0, 10);
    if (!channelVideos.length) continue;
    html += sectionHtml({
      kicker: 'Channel pilihan',
      title: channel.name || channel.channelId,
      description: `${videos.filter(v => v.channelId === channel.channelId).length} video tersedia.`,
      seeAll: channel.channelId,
      body: `<div class="rail">${channelVideos.map(cardHtml).join('')}</div>`
    });
  }

  const all = sortedVideos();
  html += sectionHtml({
    kicker: 'Jelajahi',
    title: 'Semua video',
    description: `Menampilkan ${Math.min(visibleAll, all.length)} dari ${all.length} video.`,
    body: `<div class="video-grid">${all.slice(0, visibleAll).map(cardHtml).join('')}</div>
      ${visibleAll < all.length ? '<div class="load-more-wrap"><button class="btn" type="button" data-load-more>Tampilkan lebih banyak</button></div>' : ''}`
  });

  contentEl.innerHTML = html;
}
function render() {
  refreshLocalCaches();
  const active = document.activeElement;
  const focusSelector = active?.dataset?.filter
    ? `[data-filter="${CSS.escape(active.dataset.filter)}"]`
    : active?.dataset?.openVideo
        ? `[data-open-video="${CSS.escape(active.dataset.openVideo)}"]`
        : active?.hasAttribute?.('data-load-more')
          ? '[data-load-more]'
          : '';
  renderChips();
  renderHero();
  catalogSummary.textContent = videos.length ? `${videos.length} video dari ${channels.length} channel aktif` : '';
  document.querySelectorAll('[data-nav]').forEach(btn => {
    btn.classList.toggle('active',
      (btn.dataset.nav === 'home' && activeFilter === 'all' && !query));
  });
  if (!channels.length) {
    contentEl.innerHTML = emptyHtml(
      'Belum ada channel aktif',
      'Tambahkan channel di menu Atur Channel untuk mulai menonton.',
      '<a href="/manage" class="btn btn-primary">Atur Channel</a>'
    );
    return;
  }
  if (!videos.length && !isLoading) {
    contentEl.innerHTML = emptyHtml(
      'Tidak ada video',
      'Channel-channel yang terdaftar belum memiliki video yang bisa ditampilkan.',
      '<button class="btn btn-primary" type="button" data-retry>Coba muat lagi</button>'
    );
    return;
  }
  if (query || activeFilter !== 'all') renderResults();
  else renderHome();
  if (focusSelector && !modalOverlay.classList.contains('open')) {
    document.querySelector(focusSelector)?.focus({ preventScroll: true });
  }
}
function renderSkeleton() {
  heroEl.innerHTML = '';
  contentEl.innerHTML = `
    <div class="loading-box">
      <h2>Memuat video…</h2>
      <p>Mengambil unggahan terbaru dari channel pilihanmu.</p>
    </div>
    <div class="skeleton-grid" aria-hidden="true">
      ${Array.from({ length: 8 }, () => '<div class="skeleton"><div class="skeleton-thumb shimmer"></div><div class="skeleton-lines"><div class="skeleton-line shimmer"></div><div class="skeleton-line short shimmer"></div></div></div>').join('')}
    </div>`;
}
function normalizeVideos(rawVideos) {
  const channelMap = new Map(channels.map(c => [c.channelId, c]));
  const seen = new Set();
  return (rawVideos || [])
    .filter(v => v && v.videoId && !seen.has(v.videoId) && seen.add(v.videoId))
    .map(v => ({
      ...v,
      title: v.title || 'Video tanpa judul',
      thumbnail: v.thumbnail || `https://i.ytimg.com/vi/${encodeURIComponent(v.videoId)}/hqdefault.jpg`,
      channelName: channelMap.get(v.channelId)?.name || v.channelName || v.channelId || 'Channel'
    }));
}
function channelsSignature() {
  return channels.map(c => c.channelId).join('|');
}
function readCatalogCache() {
  const cache = loadJSON('yt_catalog_cache', null);
  if (!cache || cache.signature !== channelsSignature() || !Array.isArray(cache.videos)) return null;
  return cache;
}
async function loadAllVideos({ keepVisible = false } = {}) {
  window.ensureDefaultChannels?.();
  const storedChannels = loadJSON('yt_channels', []);
  allChannels = Array.isArray(storedChannels) ? storedChannels.filter(c => c && c.channelId) : [];
  channels = allChannels.filter(c => c.enabled !== false);
  renderChips();

  if (!channels.length) {
    videos = [];
    isLoading = false;
    render();
    return;
  }

  const cache = readCatalogCache();
  if (cache && !videos.length) {
    videos = normalizeVideos(cache.videos);
    render();
    showStatus('Menampilkan katalog tersimpan sambil memperbarui video terbaru…');
  } else if (!keepVisible && !videos.length) {
    renderSkeleton();
  }

  const sequence = ++loadSequence;
  isLoading = true;
  refreshBtn.classList.add('loading');
  refreshBtn.disabled = true;
  try {
    const params = channels.map(c => 'channelId=' + encodeURIComponent(c.channelId)).join('&');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 25000);
    let res;
    try {
      res = await fetch('/api/videos?' + params, {
        headers: { 'Accept': 'application/json' },
        signal: controller.signal
      });
    } finally {
      clearTimeout(timeout);
    }
    if (sequence !== loadSequence) return;
    const data = await res.json().catch(() => ({}));
    if (!res.ok && !(data.videos || []).length) {
      throw new Error(data.error || 'Gagal memuat katalog video.');
    }
    videos = normalizeVideos(data.videos || []);
    saveJSON('yt_catalog_cache', {
      signature: channelsSignature(),
      savedAt: new Date().toISOString(),
      videos: videos.map(videoSnapshot)
    });
    if (Array.isArray(data.errors) && data.errors.length) {
      showStatus(`Sebagian channel belum bisa dimuat (${data.errors.length} dari ${channels.length}). Video dari channel lain tetap ditampilkan.`);
    } else {
      hideStatus();
    }
  } catch (err) {
    if (sequence !== loadSequence) return;
    if (err.name === 'AbortError') err = new Error('Server terlalu lama merespons.');
    if (videos.length) {
      showStatus(`Pembaruan gagal: ${err.message}. Katalog terakhir yang berhasil dimuat tetap ditampilkan.`);
    } else {
      heroEl.innerHTML = '';
      contentEl.innerHTML = emptyHtml(
        'Katalog belum bisa dimuat',
        err.message || 'Terjadi kesalahan saat mengambil video.',
        '<button class="btn btn-primary" type="button" data-retry>Coba lagi</button>'
      );
      return;
    }
  } finally {
    if (sequence === loadSequence) {
      isLoading = false;
      refreshBtn.classList.remove('loading');
      refreshBtn.disabled = false;
    }
  }
  if (sequence !== loadSequence) return;
  render();
}
function startRefresh() {
  if (refreshTimer) clearInterval(refreshTimer);
  refreshTimer = setInterval(() => {
    if (modalOverlay.classList.contains('open')) {
      pendingRefresh = true;
      return;
    }
    loadAllVideos({ keepVisible: true });
  }, 30 * 60 * 1000);
}

function saveHistory(video, progressSeconds = null, durationSeconds = null, completed = false) {
  const history = getHistory();
  const previous = history.find(v => v.videoId === video.videoId) || {};
  const entry = {
    ...videoSnapshot(video),
    progressSeconds: progressSeconds ?? previous.progressSeconds ?? 0,
    durationSeconds: durationSeconds ?? previous.durationSeconds ?? 0,
    completed: Boolean(completed),
    lastWatched: new Date().toISOString()
  };
  saveJSON('yt_history', [entry, ...history.filter(v => v.videoId !== video.videoId)].slice(0, 40));
  refreshLocalCaches();
}
function buildNextQueue(video) {
  const sameChannel = sortedVideos(videos.filter(v => v.channelId === video.channelId && v.videoId !== video.videoId));
  const others = sortedVideos(videos.filter(v => v.channelId !== video.channelId && v.videoId !== video.videoId));
  const seen = new Set();
  return [...sameChannel, ...others].filter(v => !seen.has(v.videoId) && seen.add(v.videoId)).slice(0, 12);
}
function cancelNextCountdown() {
  if (nextCountdownTimer) clearInterval(nextCountdownTimer);
  nextCountdownTimer = null;
  nextCountdown.hidden = true;
}
function hideNextColumn() {
  cancelNextCountdown();
  nextColumn.hidden = true;
  modalLayout.classList.add('player-only');
}
function showNextAfterEnded() {
  renderNextList();
  nextColumn.hidden = false;
  modalLayout.classList.remove('player-only');
  cancelNextCountdown();
  if (!autoplayToggle.checked || !nextQueue.length) return;
  let seconds = 5;
  countdownSeconds.textContent = String(seconds);
  nextCountdown.hidden = false;
  nextCountdownTimer = setInterval(() => {
    seconds -= 1;
    if (seconds <= 0) {
      const next = nextQueue[0];
      cancelNextCountdown();
      if (next) openPlayer(next, { fromAutoplay: true });
      return;
    }
    countdownSeconds.textContent = String(seconds);
  }, 1000);
}
function renderNextList() {
  nextListEl.innerHTML = nextQueue.length ? nextQueue.map(video => `
    <button class="next-item" type="button" data-next-video="${escapeAttr(video.videoId)}">
      <span class="next-thumb">
        ${video.thumbnail ? `<img class="card-img" src="${escapeAttr(video.thumbnail)}" alt="" loading="lazy">` : ''}
        ${video.duration ? `<span class="duration-badge">${escapeHtml(video.duration)}</span>` : ''}
      </span>
      <span>
        <span class="next-title">${escapeHtml(video.title)}</span>
        <span class="next-meta">${escapeHtml([video.channelName, metaLine(video)].filter(Boolean).join(' • '))}</span>
      </span>
    </button>`).join('')
    : '<p>Tidak ada video berikutnya.</p>';
  nextBtn.disabled = !nextQueue.length;
}
function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (window.__ytApiPromise) return window.__ytApiPromise;
  window.__ytApiPromise = new Promise(resolve => {
    const previous = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof previous === 'function') previous();
      resolve(window.YT);
    };
    const script = document.createElement('script');
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = () => { delete window.__ytApiPromise; resolve(null); };
    document.head.appendChild(script);
    setTimeout(() => {
      if (!window.YT) delete window.__ytApiPromise;
      resolve(window.YT || null);
    }, 3500);
  });
  return window.__ytApiPromise;
}
function stopProgressTracking() {
  if (progressTimer) clearInterval(progressTimer);
  progressTimer = null;
}
function captureProgress(completed = false) {
  if (!currentVideo || !ytPlayer?.getCurrentTime) return;
  try {
    const current = Number(ytPlayer.getCurrentTime()) || 0;
    const duration = Number(ytPlayer.getDuration?.()) || historyEntry(currentVideo.videoId)?.durationSeconds || 0;
    const isCompleted = completed || (duration > 0 && current >= duration - 2);
    saveHistory(currentVideo, isCompleted ? duration : current, duration, isCompleted);
  } catch {}
}
function startProgressTracking() {
  stopProgressTracking();
  progressTimer = setInterval(playerTick, 500);
}
async function attachYouTubePlayer(videoId) {
  const YT = await loadYouTubeApi();
  if (!YT?.Player || currentVideo?.videoId !== videoId) return;
  const iframe = document.getElementById('modalPlayer');
  if (!iframe) return;
  try {
    ytPlayer = new YT.Player(iframe, {
      events: {
        onReady: () => {
          try { ytPlayer.setVolume(playerVolume); ytPlayer.setPlaybackQuality?.('medium'); } catch {}
          startProgressTracking();
          syncStagePlayer();
        },
        onStateChange: event => {
          if (event.data === YT.PlayerState.ENDED) {
            isPlaying = false;
            exitAdMode();
            captureProgress(true);
            render();
            showNextAfterEnded();
          } else if (event.data === YT.PlayerState.PLAYING) {
            isPlaying = true;
            try { ytPlayer.setPlaybackQuality?.('medium'); } catch {}
            startProgressTracking();
            syncStagePlayer();
          } else if (event.data === YT.PlayerState.PAUSED) {
            isPlaying = false;
            captureProgress(false);
            syncStagePlayer();
          } else if (event.data === YT.PlayerState.BUFFERING) {
            showStageBar();
          }
        }
      }
    });
  } catch {
    ytPlayer = null;
  }
}

function fmtTime(seconds) {
  seconds = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}
function parseDurationText(text) {
  const parts = String(text || '').split(':').map(Number);
  if (!parts.length || parts.some(Number.isNaN)) return 0;
  return parts.reduce((total, part) => total * 60 + part, 0);
}
function syncStagePlayer() {
  if (!currentVideo) { stageIcon.classList.remove('show', 'flash'); stageBar.classList.remove('show'); return; }
  sbPlay.textContent = isPlaying ? '❚❚' : '▶';
  if (isPlaying) { stageIcon.classList.remove('show'); showStageBar(); }
  else {
    stageIcon.textContent = '▶';
    stageIcon.classList.remove('flash');
    stageIcon.classList.add('show');
    showStageBar(true);
  }
}
function flashStageIcon(symbol) {
  stageIcon.textContent = symbol;
  stageIcon.classList.remove('show', 'flash');
  void stageIcon.offsetWidth;
  stageIcon.classList.add('flash');
}
function showStageBar(sticky = false) {
  if (!currentVideo) return;
  stageBar.classList.add('show');
  clearTimeout(stageBarTimer);
  if (!sticky && isPlaying) stageBarTimer = setTimeout(() => stageBar.classList.remove('show'), 2600);
}
function togglePlay() {
  if (!ytPlayer) return;
  try {
    if (isPlaying) ytPlayer.pauseVideo();
    else { flashStageIcon('▶'); ytPlayer.playVideo(); }
  } catch {}
  showStageBar();
}
function enterAdMode(manual = false) {
  if (adMode && !manual) return;
  adMode = true;
  adManual = Boolean(manual);
  playerFrame.classList.add('admode');
  try { ytPlayer?.mute(); ytPlayer?.setVolume(0); } catch {}
}
function exitAdMode() {
  if (!adMode) return;
  adMode = false;
  adManual = false;
  adStreak = 0;
  playerFrame.classList.remove('admode');
  try { ytPlayer?.unMute(); ytPlayer?.setVolume(playerVolume); } catch {}
  syncStagePlayer();
  showStageBar();
}
function playerTick() {
  if (!currentVideo || !ytPlayer?.getCurrentTime) return;
  captureProgress(false);
  try {
    const vdata = ytPlayer.getVideoData?.() || {};
    const vid = vdata.video_id;
    const d0 = Number(ytPlayer.getDuration?.()) || 0;
    const t0 = Number(ytPlayer.getCurrentTime()) || 0;
    const expected = parseDurationText(currentVideo.duration)
      || historyEntry(currentVideo.videoId)?.durationSeconds || 0;
    const durKnown = observedDur || expected;
    let adSignal = false;
    if (vid && vid !== currentVideo.videoId && vid !== prevVideoId) adSignal = true;
    else if (d0 > 0 && durKnown > 60 && Math.abs(d0 - durKnown) > 20
      && Math.abs(d0 - durKnown) / durKnown > 0.18) adSignal = true;
    else if (lastVideoT > 40 && t0 < lastVideoT - 25 && Date.now() - lastSeekAt > 4000
      && d0 > 0 && durKnown > 60 && Math.abs(d0 - durKnown) > 10) adSignal = true;
    else if (vdata.title && currentVideo.title) {
      const tok = x => new Set(String(x).toLowerCase().replace(/[^a-z0-9 ]/g, ' ')
        .split(/\s+/).filter(w => w.length >= 3));
      const a = tok(vdata.title);
      const b = tok(currentVideo.title);
      if (a.size >= 2 && b.size >= 2) {
        let hit = 0;
        a.forEach(w => { if (b.has(w)) hit += 1; });
        if (hit / Math.min(a.size, b.size) < 0.3) adSignal = true;
      }
    }
    if (adSignal) {
      adStreak += 1;
      if (adStreak >= 2 && !adMode) enterAdMode(false);
    } else {
      adStreak = 0;
      if (adMode && !adManual) {
        const back = (!durKnown || Math.abs(d0 - durKnown) <= 20)
          && (!vid || vid === currentVideo.videoId);
        if (back) exitAdMode();
      }
      if (!adMode && d0 > 0) {
        if (!expected || Math.abs(d0 - expected) <= 20) observedDur = d0;
        lastVideoT = t0;
      }
    }
    if (adMode) {
      const left = d0 - t0;
      adHint.innerHTML = '🔇 Iklan dibisukan'
        + (left > 0 && durKnown && d0 < durKnown ? ` · sisa ±${Math.ceil(left)} dtk` : '')
        + ' — klik <b>Lewati Iklan</b> di kanan bawah video · klik pill ini sesudah iklan selesai';
    }
    if (!sbScrubbing && d0 > 0) sbSeek.value = String(Math.round(t0 / d0 * 1000));
    if (!sbScrubbing) sbTime.textContent = `${fmtTime(t0)} / ${fmtTime(d0)}`;
    if (document.activeElement !== sbVol) sbVol.value = String(playerVolume);
  } catch {}
}
stageTap.addEventListener('click', () => {
  if (!currentVideo || adMode) return;
  clearTimeout(stageClickTimer);
  stageClickTimer = setTimeout(() => { togglePlay(); showStageBar(); }, 210);
});
stageTap.addEventListener('dblclick', () => {
  clearTimeout(stageClickTimer);
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else playerFrame.requestFullscreen?.().catch(() => {});
});
playerFrame.addEventListener('mousemove', () => showStageBar());
playerFrame.addEventListener('touchstart', () => showStageBar(), { passive: true });
sbPlay.addEventListener('click', togglePlay);
sbNext.addEventListener('click', () => { if (nextQueue.length) openPlayer(nextQueue[0]); });
sbAd.addEventListener('click', () => enterAdMode(true));
adHint.addEventListener('click', exitAdMode);
sbFull.addEventListener('click', () => {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else playerFrame.requestFullscreen?.().catch(() => {});
});
sbSeek.addEventListener('pointerdown', () => { sbScrubbing = true; showStageBar(true); });
sbSeek.addEventListener('input', () => {
  const d = Number(ytPlayer?.getDuration?.()) || 0;
  if (d) sbTime.textContent = `${fmtTime(d * sbSeek.value / 1000)} / ${fmtTime(d)}`;
});
sbSeek.addEventListener('change', () => {
  sbScrubbing = false;
  lastSeekAt = Date.now();
  const d = Number(ytPlayer?.getDuration?.()) || 0;
  if (d) try { ytPlayer.seekTo(d * sbSeek.value / 1000, true); } catch {}
  showStageBar();
});
sbVol.value = String(playerVolume);
sbVol.addEventListener('input', () => {
  playerVolume = Number(sbVol.value) || 0;
  localStorage.setItem('yt_volume', String(playerVolume));
  if (!adMode) try { ytPlayer?.setVolume(playerVolume); } catch {}
  showStageBar();
});
function openPlayer(video, options = {}) {
  if (!video) return;
  if (!modalOverlay.classList.contains('open')) lastFocusedElement = document.activeElement;
  captureProgress(false);
  stopProgressTracking();
  prevVideoId = currentVideo?.videoId || '';
  currentVideo = video;
  isPlaying = true;
  adMode = false;
  adManual = false;
  adStreak = 0;
  observedDur = 0;
  lastVideoT = 0;
  playerFrame.classList.remove('admode');
  sbSeek.value = '0';
  sbTime.textContent = '0:00 / 0:00';
  nextQueue = buildNextQueue(video);
  modalTitle.textContent = video.title;
  hideNextColumn();
  renderNextList();

  const history = historyEntry(video.videoId);
  const resume = history && !history.completed && history.progressSeconds > 10
    && (!history.durationSeconds || history.progressSeconds < history.durationSeconds - 10)
    ? Math.floor(history.progressSeconds)
    : 0;
  saveHistory(video, resume || history?.progressSeconds || 0, history?.durationSeconds || 0, false);

  const params = new URLSearchParams({
    autoplay: '1',
    controls: '0',
    disablekb: '1',
    fs: '0',
    iv_load_policy: '3',
    vq: 'medium',
    enablejsapi: '1',
    rel: '0',
    modestbranding: '1',
    playsinline: '1',
    origin: location.origin
  });
  if (resume) params.set('start', String(resume));
  playerMount.innerHTML = `<iframe id="modalPlayer" title="${escapeAttr(video.title)}" src="https://www.youtube.com/embed/${encodeURIComponent(video.videoId)}?${params}" allow="autoplay; encrypted-media; fullscreen; picture-in-picture" allowfullscreen></iframe>`;
  ytPlayer = null;
  modalOverlay.hidden = false;
  modalOverlay.classList.add('open');
  document.body.style.overflow = 'hidden';
  modalOverlay.scrollTop = 0;
  syncStagePlayer();
  showStageBar();
  attachYouTubePlayer(video.videoId);
  if (!options.fromAutoplay) modalClose.focus({ preventScroll: true });
}
function closePlayer() {
  cancelNextCountdown();
  captureProgress(false);
  stopProgressTracking();
  modalOverlay.classList.remove('open');
  modalOverlay.hidden = true;
  playerMount.innerHTML = '';
  playerFrame.classList.remove('admode');
  stageBar.classList.remove('show');
  stageIcon.classList.remove('show', 'flash');
  ytPlayer = null;
  currentVideo = null;
  isPlaying = false;
  adMode = false;
  document.body.style.overflow = '';
  render();
  if (pendingRefresh) {
    pendingRefresh = false;
    loadAllVideos({ keepVisible: true });
  }
  if (lastFocusedElement?.focus) lastFocusedElement.focus({ preventScroll: true });
}

function setFilter(filter) {
  if (filter !== activeFilter) channelPage = null;
  activeFilter = filter;
  visibleAll = 24;
  render();
  document.querySelector('.filter-bar')?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
}
function clearFilters() {
  query = '';
  searchInput.value = '';
  searchWrap.classList.remove('has-query');
  activeFilter = 'all';
  channelPage = null;
  visibleAll = 24;
  render();
  window.scrollTo({ top: 0, behavior: scrollBehavior() });
}
function scrollBehavior() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
}
chipsEl.addEventListener('click', event => {
  const chip = event.target.closest('[data-filter]');
  if (chip) setFilter(chip.dataset.filter);
});
let searchTimer = null;
searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    query = searchInput.value.trim();
    searchWrap.classList.toggle('has-query', Boolean(query));
    render();
  }, 160);
});
document.getElementById('clearSearch').addEventListener('click', () => {
  query = '';
  searchInput.value = '';
  searchWrap.classList.remove('has-query');
  render();
  searchInput.focus();
});
refreshBtn.addEventListener('click', () => loadAllVideos({ keepVisible: true }));
document.addEventListener('click', event => {
  const heroPrev = event.target.closest('[data-hero-prev]');
  const heroNext = event.target.closest('[data-hero-next]');
  const heroDot = event.target.closest('[data-hero-slide]');
  if (heroPrev || heroNext || heroDot) {
    const count = latestPerChannel().length || 1;
    heroIndex = heroDot ? Number(heroDot.dataset.heroSlide) : (heroIndex + (heroNext ? 1 : -1) + count) % count;
    renderHero();
    return;
  }
  const openBtn = event.target.closest('[data-open-video]');
  if (openBtn) {
    openPlayer(findVideo(openBtn.dataset.openVideo));
    return;
  }
  const seeAllBtn = event.target.closest('[data-see-all]');
  if (seeAllBtn) {
    setFilter(seeAllBtn.dataset.seeAll);
    return;
  }
  if (event.target.closest('[data-channel-more]')) {
    if (channelPage && !channelPage.loading) {
      if (channelPage.shown < channelPage.videos.length) {
        channelPage.shown = Math.min(channelPage.shown + 20, channelPage.videos.length);
        render();
      } else {
        loadChannelPage(true);
      }
    }
    return;
  }
  if (event.target.closest('[data-load-more]')) {
    visibleAll += 24;
    render();
    return;
  }
  if (event.target.closest('[data-clear-filters]')) {
    clearFilters();
    return;
  }
  if (event.target.closest('[data-retry]')) {
    loadAllVideos();
  }
});
document.addEventListener('error', event => {
  const img = event.target;
  if (img instanceof HTMLImageElement && img.classList.contains('card-img')) {
    img.outerHTML = '<span class="placeholder-img" aria-hidden="true">▶</span>';
  }
}, true);
document.querySelectorAll('[data-nav]').forEach(btn => {
  btn.addEventListener('click', () => {
    if (btn.dataset.nav === 'home') clearFilters();
    if (btn.dataset.nav === 'search') {
      window.scrollTo({ top: 0, behavior: scrollBehavior() });
      setTimeout(() => searchInput.focus(), 250);
    }
  });
});
modalClose.addEventListener('click', closePlayer);
modalOverlay.addEventListener('click', event => {
  if (event.target === modalOverlay) closePlayer();
});
document.addEventListener('keydown', event => {
  if (!modalOverlay.classList.contains('open')) return;
  if (event.key === 'Escape') {
    closePlayer();
    return;
  }
  if (event.key !== 'Tab') return;
  const focusable = [...modalOverlay.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), iframe')]
    .filter(el => el.offsetParent !== null || el === document.activeElement);
  if (!focusable.length) return;
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
});
nextBtn.addEventListener('click', () => {
  if (nextQueue.length) openPlayer(nextQueue[0]);
});
playNextNowBtn.addEventListener('click', () => {
  if (nextQueue.length) openPlayer(nextQueue[0], { fromAutoplay: true });
});
cancelNextBtn.addEventListener('click', cancelNextCountdown);
nextListEl.addEventListener('click', event => {
  const item = event.target.closest('[data-next-video]');
  if (item) openPlayer(findVideo(item.dataset.nextVideo));
});
autoplayToggle.checked = localStorage.getItem('yt_autoplay_next') !== '0';
autoplayToggle.addEventListener('change', () => {
  localStorage.setItem('yt_autoplay_next', autoplayToggle.checked ? '1' : '0');
  if (!autoplayToggle.checked) cancelNextCountdown();
});
window.addEventListener('beforeunload', () => captureProgress(false));

loadAllVideos();
startRefresh();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js').catch(() => {});
  });
}
