window.YT_DEFAULT_CHANNELS = [
  { channelId: 'UCHzkGRP2y-3QJQWzVkHNGgg', name: 'Riko The Series', handle: '@rikotheseries', enabled: true },
  { channelId: 'UCUaZwCnn6Z-16BmkKngSs0g', name: 'Tayo Bus Kecil', handle: '@tayobahasaindonesia', enabled: true },
  { channelId: 'UC5Tg_aUYKBtpnGipTVqDDuQ', name: 'BaLiTa', handle: '@babalilitata', enabled: true },
  { channelId: 'UC6aqjgudZf5zpVx9-58SvDg', name: 'Kepala Polisi Labrador', handle: '@sherifflabradorid', enabled: true },
  { channelId: 'UCm3hAp1m1xlAz0ve_EKAo4g', name: 'Talking Tom', handle: '@talkingtom', enabled: true },
  { channelId: 'UCJ9v-fDARn2Vyl1TX9PfVyA', name: 'Dunia Budi Roblox', handle: '@duniabudiroblox', enabled: true },
  { channelId: 'UCqjySA1xjDeJXXFrFgOiihQ', name: 'Bing Bahasa Indonesia', handle: '@bingindonesia', enabled: true },
  { channelId: 'UCIOO268dRFA8Gae-ksXrpvw', name: 'Blippi Bahasa Indonesia', handle: '@blippiindonesia', enabled: true },
  { channelId: 'UCmvt6nTpB0nOEtfZY1Jgp2g', name: 'CoComelon Bahasa Indonesia', handle: '@cocomelonindonesia', enabled: true },
  { channelId: 'UC5v3gjCQLFeg8eBXO7ShdpQ', name: 'BabyBus Bahasa Indonesia', handle: '@babybusid', enabled: true },
  { channelId: 'UCquOMvfK0_hglTuZPQE41Wg', name: 'Bebefinn Bahasa Indonesia', handle: '@bebefinn_indonesian', enabled: true }
];

window.ensureDefaultChannels = function ensureDefaultChannels() {
  try {
    const raw = localStorage.getItem('yt_channels');
    if (raw === null) {
      localStorage.setItem('yt_channels', JSON.stringify(window.YT_DEFAULT_CHANNELS));
      localStorage.setItem('yt_defaults_version', '2');
      return;
    }
    if (localStorage.getItem('yt_defaults_version') === '2') return;
    let existing = [];
    try { existing = JSON.parse(raw); } catch (_) { existing = []; }
    if (Array.isArray(existing) && existing.length) {
      const known = new Set(existing.map(channel => channel && channel.channelId).filter(Boolean));
      const additions = window.YT_DEFAULT_CHANNELS.slice(6).filter(channel => !known.has(channel.channelId));
      if (additions.length) {
        localStorage.setItem('yt_channels', JSON.stringify([...existing, ...additions]));
      }
    }
    localStorage.setItem('yt_defaults_version', '2');
  } catch (_) {
    // Browser may block localStorage; the app still renders its empty state.
  }
};
