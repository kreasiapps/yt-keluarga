window.YT_DEFAULT_CHANNELS = [
  { channelId: 'UCHzkGRP2y-3QJQWzVkHNGgg', name: 'Riko The Series', handle: '@rikotheseries', enabled: true },
  { channelId: 'UCUaZwCnn6Z-16BmkKngSs0g', name: 'Tayo Bus Kecil', handle: '@tayobahasaindonesia', enabled: true },
  { channelId: 'UC5Tg_aUYKBtpnGipTVqDDuQ', name: 'BaLiTa', handle: '@babalilitata', enabled: true },
  { channelId: 'UC6aqjgudZf5zpVx9-58SvDg', name: 'Kepala Polisi Labrador', handle: '@sherifflabradorid', enabled: true },
  { channelId: 'UCm3hAp1m1xlAz0ve_EKAo4g', name: 'Talking Tom', handle: '@talkingtom', enabled: true },
  { channelId: 'UCJ9v-fDARn2Vyl1TX9PfVyA', name: 'Dunia Budi Roblox', handle: '@duniabudiroblox', enabled: true }
];

window.ensureDefaultChannels = function ensureDefaultChannels() {
  try {
    if (localStorage.getItem('yt_channels') === null) {
      localStorage.setItem('yt_channels', JSON.stringify(window.YT_DEFAULT_CHANNELS));
    }
  } catch (_) {
    // Browser may block localStorage; the app still renders its empty state.
  }
};
