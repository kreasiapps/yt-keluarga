const PALETTE = ['#ff6b5e', '#ffc94d', '#43d9a3', '#55b7ff', '#9b7bff', '#ff7ab6', '#7ee081', '#ffb35c'];
const channelInput = document.getElementById('channelInput');
const addBtn = document.getElementById('addBtn');
const channelList = document.getElementById('channelList');
const errorMsg = document.getElementById('errorMsg');
const successMsg = document.getElementById('successMsg');
const statsEl = document.getElementById('stats');

function getChannels() {
  try {
    window.ensureDefaultChannels?.();
    const channels = JSON.parse(localStorage.getItem('yt_channels') || '[]');
    return Array.isArray(channels) ? channels.filter(c => c && c.channelId) : [];
  } catch { return []; }
}
function saveChannels(channels) {
  localStorage.setItem('yt_channels', JSON.stringify(channels));
  localStorage.removeItem('yt_catalog_cache');
  renderChannels();
}
function showError(message) {
  errorMsg.textContent = message;
  errorMsg.classList.add('show');
  successMsg.classList.remove('show');
}
function showSuccess(message) {
  successMsg.textContent = message;
  successMsg.classList.add('show');
  errorMsg.classList.remove('show');
}
function clearMessages() {
  errorMsg.classList.remove('show');
  successMsg.classList.remove('show');
}
function escapeHtml(text) {
  const d = document.createElement('div');
  d.textContent = text ?? '';
  return d.innerHTML;
}
function escapeAttr(text) { return escapeHtml(text).replace(/"/g, '&quot;'); }
function initials(name) {
  return String(name || '?').trim().split(/\s+/).slice(0, 2).map(s => s[0]).join('').toUpperCase() || '?';
}
const KIDS_SIGNALS = /\b(anak|kids?|kartun|nursery|balita|baby|children|toddler|preschool|cerita anak|lagu anak|dongeng)\b/i;
const MUSIC_SIGNALS = /(\b(music|musik|records?|vevo|dangdut|koplo|karaoke|lyrics?|official audio|official music|label musik|music label|top hits|lagu hits|hits terbaru|playlist lagu|lirik lagu|dj remix|remix|cover lagu|akustik|acoustic cover)\b|-\s*topic\s*$)/i;
function isMusicChannel(name = '', handle = '') {
  const text = `${name} ${handle}`;
  if (KIDS_SIGNALS.test(text)) return false;
  return MUSIC_SIGNALS.test(text);
}
function parseInput(input) {
  input = input.trim();
  const channelMatch = input.match(/(?:https?:\/\/)?(?:www\.)?youtube\.com\/channel\/(UC[\w-]+)/i);
  if (channelMatch) return { type: 'channelId', value: channelMatch[1] };
  const handleUrlMatch = input.match(/(?:https?:\/\/)?(?:www\.)?youtube\.com\/(@[\w.-]+)/i);
  if (handleUrlMatch) return { type: 'handle', value: handleUrlMatch[1] };
  if (/^UC[\w-]{22,}$/.test(input)) return { type: 'channelId', value: input };
  if (/^@[\w.-]+$/.test(input)) return { type: 'handle', value: input };
  return null;
}
function renderStats(channels) {
  const active = channels.filter(c => c.enabled !== false).length;
  const inactive = channels.length - active;
  statsEl.innerHTML = `
    <span class="stat"><strong>${channels.length}</strong> terdaftar</span>
    <span class="stat"><strong>${active}</strong> aktif</span>
    <span class="stat"><strong>${inactive}</strong> dimatikan</span>`;
}
function renderChannels() {
  const channels = getChannels();
  renderStats(channels);
  if (!channels.length) {
    channelList.innerHTML = `
      <div class="empty-state">
        <h3>Belum ada channel</h3>
        <p>Tambahkan channel YouTube di atas untuk mulai membangun beranda keluarga.</p>
      </div>`;
    return;
  }
  channelList.innerHTML = `<ul class="channel-list">${channels.map((channel, index) => {
    const active = channel.enabled !== false;
    const color = PALETTE[index % PALETTE.length];
    const name = channel.name || channel.channelId;
    return `
      <li class="channel-item ${active ? '' : 'inactive'}" style="--channel-color:${color}">
        <span class="channel-avatar" aria-hidden="true">${escapeHtml(initials(name))}</span>
        <span class="channel-info">
          <span class="channel-name">${escapeHtml(name)}</span>
          <span class="channel-handle">${escapeHtml(channel.handle || channel.channelId)}</span>
          <span class="channel-state ${active ? 'active' : 'inactive'}">${active ? 'Aktif di beranda' : 'Dimatikan sementara'}</span>
        </span>
        <span class="channel-actions">
          <label class="toggle-control">
            <span class="toggle-label">${active ? 'Aktif' : 'Mati'}</span>
            <span class="switch">
              <input type="checkbox" data-toggle="${index}" ${active ? 'checked' : ''} aria-label="${active ? 'Matikan' : 'Aktifkan'} channel ${escapeAttr(name)}">
              <span class="switch-track" aria-hidden="true"></span>
            </span>
          </label>
          <button class="remove-btn" type="button" data-remove="${index}" aria-label="Hapus channel ${escapeAttr(name)}" title="Hapus channel">×</button>
        </span>
      </li>`;
  }).join('')}</ul>`;
}
async function addChannel() {
  const input = channelInput.value.trim();
  clearMessages();
  if (!input) {
    showError('Isi @handle atau tautan channel terlebih dahulu.');
    channelInput.focus();
    return;
  }
  const parsed = parseInput(input);
  if (!parsed) {
    showError('Format tidak valid. Gunakan @namaChannel, tautan channel, atau channel ID.');
    return;
  }

  addBtn.disabled = true;
  addBtn.textContent = 'Menambahkan…';
  try {
    let channelId;
    let name;
    let handle;
    if (parsed.type === 'handle') {
      handle = parsed.value;
      const res = await fetch('/api/resolve?handle=' + encodeURIComponent(handle), {
        headers: { 'Accept': 'application/json' }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error || !data.channelId) throw new Error(data.error || 'Channel tidak ditemukan.');
      channelId = data.channelId;
      name = data.name || handle.replace('@', '');
    } else {
      channelId = parsed.value;
      handle = channelId;
      const res = await fetch('/api/resolve?channelId=' + encodeURIComponent(channelId), {
        headers: { 'Accept': 'application/json' }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.error) throw new Error(data.error || 'Channel tidak ditemukan.');
      name = data.name || channelId;
    }
    if (isMusicChannel(name, handle)) {
      showError('Channel ini tidak bisa ditambahkan ke YTSafe. Hanya channel anak yang boleh.');
      return;
    }

    const channels = getChannels();
    if (channels.some(c => c.channelId === channelId)) {
      showError('Channel sudah terdaftar.');
      return;
    }
    channels.push({ channelId, name, handle, enabled: true });
    saveChannels(channels);
    channelInput.value = '';
    showSuccess(`Channel ${name} berhasil ditambahkan dan langsung aktif di beranda.`);
  } catch (err) {
    showError(err.message || 'Gagal menambahkan channel.');
  } finally {
    addBtn.disabled = false;
    addBtn.textContent = 'Tambah Channel';
  }
}

channelList.addEventListener('change', event => {
  const toggle = event.target.closest('[data-toggle]');
  if (!toggle) return;
  const channels = getChannels();
  const index = Number(toggle.dataset.toggle);
  if (!channels[index]) return;
  channels[index].enabled = toggle.checked;
  saveChannels(channels);
  showSuccess(toggle.checked
    ? `Channel ${channels[index].name || channels[index].channelId} diaktifkan kembali.`
    : `Channel ${channels[index].name || channels[index].channelId} dimatikan sementara.`);
});
channelList.addEventListener('click', event => {
  const removeBtn = event.target.closest('[data-remove]');
  if (!removeBtn) return;
  const channels = getChannels();
  const index = Number(removeBtn.dataset.remove);
  const channel = channels[index];
  if (!channel) return;
  const name = channel.name || channel.channelId;
  if (!confirm(`Hapus channel ${name} dari daftar?`)) return;
  channels.splice(index, 1);
  saveChannels(channels);
  showSuccess(`Channel ${name} dihapus.`);
});
addBtn.addEventListener('click', addChannel);
channelInput.addEventListener('keydown', event => {
  if (event.key === 'Enter') addChannel();
});
renderChannels();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js').catch(() => {});
  });
}


// PIN Atur Channel: default 123456, tersimpan sebagai hash SHA-256.
async function pinHash(pin) {
  const data = new TextEncoder().encode(`ytsafe:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}
async function storedPinHash() {
  return localStorage.getItem('yt_manage_pin_hash') || pinHash('123456');
}
async function initPinGate() {
  const overlay = document.getElementById('pinOverlay');
  const form = document.getElementById('pinForm');
  const input = document.getElementById('pinInput');
  const error = document.getElementById('pinError');
  if (!overlay || !form) return;
  if (sessionStorage.getItem('yt_manage_unlocked') === '1') {
    overlay.remove();
    return;
  }
  input.focus();
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (await pinHash(input.value.trim()) === await storedPinHash()) {
      sessionStorage.setItem('yt_manage_unlocked', '1');
      overlay.remove();
      channelInput.focus();
    } else {
      error.textContent = 'PIN salah.';
      error.classList.add('show');
      input.select();
    }
  });
}
document.getElementById('changePinBtn')?.addEventListener('click', async () => {
  const input = document.getElementById('newPinInput');
  const pin = input.value.trim();
  if (!/^\d{6,}$/.test(pin)) {
    showError('PIN baru minimal 6 angka.');
    return;
  }
  localStorage.setItem('yt_manage_pin_hash', await pinHash(pin));
  input.value = '';
  document.getElementById('pinHint').textContent = 'PIN sudah diganti dari bawaan.';
  showSuccess('PIN Atur Channel berhasil diganti.');
});
if (localStorage.getItem('yt_manage_pin_hash')) {
  document.getElementById('pinHint').textContent = 'PIN sudah diganti dari bawaan.';
}
initPinGate();

// Perbaharui dari default-channels.txt + blocklist-channels.txt
function parseChannelList(text) {
  return String(text || '').split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
    .map(line => line.split('|').map(part => part.trim()));
}
const listsStatusEl = document.getElementById('listsStatus');
const refreshListsBtn = document.getElementById('refreshListsBtn');
let pendingLists = null;
function listKey(parts) { return (parts[2] || parts[0] || '').toLowerCase(); }
function diffLists(oldLists, newLists) {
  const result = { added: 0, removed: 0 };
  for (const key of ['defaults', 'blocklist']) {
    const oldKeys = new Set((oldLists?.[key] || []).map(listKey));
    const newKeys = new Set((newLists?.[key] || []).map(listKey));
    result.added += [...newKeys].filter(k => k && !oldKeys.has(k)).length;
    result.removed += [...oldKeys].filter(k => k && !newKeys.has(k)).length;
  }
  return result;
}
async function checkListUpdates() {
  if (!refreshListsBtn) return;
  try {
    const [defaultsText, blocklistText] = await Promise.all([
      fetch('/default-channels.txt', { cache: 'no-store' }).then(r => r.text()),
      fetch('/blocklist-channels.txt', { cache: 'no-store' }).then(r => r.text())
    ]);
    pendingLists = {
      defaults: parseChannelList(defaultsText),
      blocklist: parseChannelList(blocklistText)
    };
    const snapshotRaw = localStorage.getItem('yt_lists_snapshot');
    if (!snapshotRaw) {
      localStorage.setItem('yt_lists_snapshot', JSON.stringify(pendingLists));
      refreshListsBtn.disabled = true;
      if (listsStatusEl) listsStatusEl.textContent = 'Belum ada update pada list.';
      return;
    }
    const diff = diffLists(JSON.parse(snapshotRaw), pendingLists);
    if (!diff.added && !diff.removed) {
      refreshListsBtn.disabled = true;
      if (listsStatusEl) listsStatusEl.textContent = 'Belum ada update pada list.';
    } else {
      refreshListsBtn.disabled = false;
      if (listsStatusEl) {
        listsStatusEl.textContent = `Update list diperbaharui, klik tombol. ${diff.added} list ditambahkan, ${diff.removed} list dikurangi.`;
      }
    }
  } catch (_) {
    refreshListsBtn.disabled = true;
    if (listsStatusEl) listsStatusEl.textContent = 'Belum ada update pada list.';
  }
}
refreshListsBtn?.addEventListener('click', async () => {
  const btn = refreshListsBtn;
  btn.disabled = true;
  btn.textContent = 'Memperbarui…';
  clearMessages();
  try {
    if (!pendingLists) await checkListUpdates();
    const defaults = pendingLists?.defaults || [];
    const blocklist = (pendingLists?.blocklist || []).map(parts => (parts[0] || '').toLowerCase());
    let channels = getChannels();
    const before = channels.length;
    channels = channels.filter(c =>
      !blocklist.includes((c.handle || '').toLowerCase())
      && !blocklist.includes((c.channelId || '').toLowerCase()));
    const removed = before - channels.length;
    let added = 0;
    for (const [handle, name, channelId] of defaults) {
      let id = channelId;
      let displayName = name;
      if (!id && handle) {
        const res = await fetch('/api/resolve?handle=' + encodeURIComponent(handle));
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.channelId) continue;
        id = data.channelId;
        displayName = displayName || data.name;
      }
      if (!id || channels.some(c => c.channelId === id)) continue;
      if (blocklist.includes((handle || '').toLowerCase()) || blocklist.includes(id.toLowerCase())) continue;
      channels.push({ channelId: id, name: displayName || handle, handle, enabled: true });
      added += 1;
    }
    saveChannels(channels);
    localStorage.setItem('yt_lists_snapshot', JSON.stringify(pendingLists));
    if (listsStatusEl) listsStatusEl.textContent = 'Belum ada update pada list.';
    showSuccess(`Perbaharui selesai: ${added} channel bawaan ditambahkan, ${removed} channel blocklist dihapus. Total ${channels.length} channel.`);
  } catch (_) {
    showError('Gagal membaca file daftar channel. Coba lagi.');
    btn.disabled = false;
  } finally {
    btn.textContent = 'Perbaharui';
  }
});
checkListUpdates();


document.querySelectorAll('[data-copy-donation]').forEach(btn => {
  btn.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(btn.dataset.copyDonation);
      showSuccess('Nomor donasi tersalin.');
    } catch (_) {
      showError('Gagal menyalin nomor. Salin manual ya.');
    }
  });
});
