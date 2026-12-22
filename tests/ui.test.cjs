const fs = require('fs');
const assert = require('assert');
const { JSDOM } = require('jsdom');

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

async function testIndex() {
  let html = fs.readFileSync(__dirname + '/../public/index.html', 'utf8');
  html = html.replace('<script src="/assets/default-channels.js"></script>', '<script>' + fs.readFileSync(__dirname + '/../public/assets/default-channels.js', 'utf8') + '</script>');
  html = html.replace('<script src="/assets/home.js"></script>', '<script>' + fs.readFileSync(__dirname + '/../public/assets/home.js', 'utf8') + '</script>');
  const channels = [
    { channelId: 'UC_RIKO', name: 'Riko The Series', handle: '@Riko', enabled: true },
    { channelId: 'UC_TAYO', name: 'Tayo Bus Kecil', handle: '@Tayo', enabled: true },
    { channelId: 'UC_OFF', name: 'Channel Mati', handle: '@Off', enabled: false }
  ];
  const now = Date.now();
  const videos = [
    { videoId: 'v1', title: 'Riko Belajar Roket', thumbnail: 'https://i.ytimg.com/vi/v1/hqdefault.jpg', channelId: 'UC_RIKO', published: new Date(now - 2 * 86400000).toISOString(), publishedText: '2 hari yang lalu', views: '1,2 jt x ditonton', duration: '10:35' },
    { videoId: 'v2', title: 'Tayo Pergi ke Taman', thumbnail: 'https://i.ytimg.com/vi/v2/hqdefault.jpg', channelId: 'UC_TAYO', published: new Date(now - 3600000).toISOString(), publishedText: '1 jam yang lalu', views: '20 rb x ditonton', duration: '08:12' },
    { videoId: 'v3', title: 'Riko dan Robot Kecil', thumbnail: 'https://i.ytimg.com/vi/v3/hqdefault.jpg', channelId: 'UC_RIKO', published: new Date(now - 5 * 86400000).toISOString(), publishedText: '5 hari yang lalu', views: '900 rb x ditonton', duration: '12:01' }
  ];
  const dom = new JSDOM(html, {
    url: 'https://yt.budijoi.biz.id/',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.localStorage.setItem('yt_channels', JSON.stringify(channels));
      window.localStorage.setItem('yt_defaults_version', '3');
      window.localStorage.setItem('yt_defaults_version', '3');
      window.localStorage.setItem('yt_history_keluarga', JSON.stringify([{ ...videos[0], channelName: 'Riko The Series', progressSeconds: 120, durationSeconds: 635, completed: false }]));
      window.fetch = async url => {
        assert.match(String(url), /channelId=UC_RIKO/);
        assert.match(String(url), /channelId=UC_TAYO/);
        assert.doesNotMatch(String(url), /UC_OFF/);
        return { ok: true, json: async () => ({ videos, errors: [] }) };
      };
      window.YT = {
        PlayerState: { ENDED: 0, PLAYING: 1, PAUSED: 2 },
        Player: class {
          constructor(iframe, options) { window.__ytEvents = options.events; }
          getCurrentTime() { return 635; }
          getDuration() { return 635; }
        }
      };
      window.HTMLElement.prototype.scrollIntoView = function () {};
      window.scrollTo = function () {};
    }
  });
  const { window } = dom;
  const { document } = window;
  await sleep(50);

  assert.equal(document.querySelectorAll('.hero-slide').length, 2);
  assert.match(document.querySelector('.hero-slide.active h1').textContent, /Tayo Pergi/);
  document.querySelector('[data-hero-next]').click();
  await sleep(20);
  assert.match(document.querySelector('.hero-slide.active h1').textContent, /Riko Belajar Roket/);
  assert.match(document.body.textContent, /Lanjut menonton/);
  assert.match(document.body.textContent, /Terbaru dari semua channel/);
  assert.match(document.body.textContent, /Riko The Series/);
  assert.match(document.body.textContent, /10:35/);
  assert.match(document.body.textContent, /2 hari yang lalu/);
  assert.ok(document.querySelector('.progress-fill'));
  assert.equal(document.querySelectorAll('.chip').length, 4);
  assert.equal(document.querySelector('[data-profile]'), null);
  assert.equal(document.querySelector('[data-favorite]'), null);
  assert.doesNotMatch(document.body.textContent, /Favorit/);

  const search = document.getElementById('searchInput');
  search.value = 'roket';
  search.dispatchEvent(new window.Event('input', { bubbles: true }));
  await sleep(220);
  assert.match(document.body.textContent, /1 hasil untuk “roket”/);
  assert.match(document.body.textContent, /Riko Belajar Roket/);
  assert.doesNotMatch(document.querySelector('#content').textContent, /Tayo Pergi/);

  document.getElementById('clearSearch').click();
  await sleep(20);
  document.querySelector('[data-filter="UC_TAYO"]').click();
  await sleep(20);
  assert.match(document.querySelector('#content').textContent, /Tayo Pergi ke Taman/);
  assert.doesNotMatch(document.querySelector('#content').textContent, /Riko Belajar Roket/);

  document.querySelector('[data-filter="all"]').click();
  await sleep(20);
  document.querySelector('[data-open-video="v1"]').click();
  await sleep(20);
  assert.equal(document.getElementById('modalOverlay').hidden, false);
  assert.equal(document.querySelector('.modal-header'), null);
  assert.match(document.getElementById('modalTitle').textContent, /Riko Belajar Roket/);
  assert.match(document.getElementById('modalPlayer').src, /youtube\.com\/embed\/v1/);
  assert.match(document.getElementById('modalPlayer').src, /start=120/);
  assert.match(document.getElementById('nextList').textContent, /Riko dan Robot Kecil/);
  assert.equal(document.getElementById('nextColumn').hidden, true);
  assert.equal(document.getElementById('modalLayout').classList.contains('player-only'), true);
  assert.equal(document.getElementById('autoplayToggle').checked, true);
  window.__ytEvents.onStateChange({ data: window.YT.PlayerState.ENDED });
  assert.equal(document.getElementById('nextColumn').hidden, false);
  assert.equal(document.getElementById('nextCountdown').hidden, false);
  assert.equal(document.getElementById('countdownSeconds').textContent, '5');
  document.getElementById('cancelNext').click();
  assert.equal(document.getElementById('nextCountdown').hidden, true);
  document.getElementById('autoplayToggle').click();
  assert.equal(window.localStorage.getItem('yt_autoplay_next'), '0');
  document.getElementById('nextBtn').click();
  await sleep(20);
  assert.match(document.getElementById('modalTitle').textContent, /Riko dan Robot Kecil/);
  document.getElementById('modalClose').click();
  await sleep(20);
  assert.equal(document.getElementById('modalOverlay').hidden, true);


  window.close();
  console.log('index UI tests passed');
}

async function testManage() {
  let html = fs.readFileSync(__dirname + '/../public/manage.html', 'utf8');
  html = html.replace('<script src="/assets/default-channels.js"></script>', '<script>' + fs.readFileSync(__dirname + '/../public/assets/default-channels.js', 'utf8') + '</script>');
  html = html.replace('<script src="/assets/manage.js"></script>', '<script>' + fs.readFileSync(__dirname + '/../public/assets/manage.js', 'utf8') + '</script>');
  const channels = [
    { channelId: 'UC_RIKO', name: 'Riko The Series', handle: '@Riko', enabled: true },
    { channelId: 'UC_TAYO', name: 'Tayo Bus Kecil', handle: '@Tayo', enabled: false }
  ];
  const dom = new JSDOM(html, {
    url: 'https://yt.budijoi.biz.id/manage',
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(window) {
      window.localStorage.setItem('yt_channels', JSON.stringify(channels));
      window.localStorage.setItem('yt_defaults_version', '3');
      window.confirm = () => true;
      window.fetch = async url => {
        if (String(url).includes('%40MusikHits')) {
          return { ok: true, json: async () => ({ channelId: 'UC_MUSIK', name: 'Musik Hits Indonesia' }) };
        }
        assert.match(String(url), /\/api\/resolve\?handle=%40Baru/);
        return { ok: true, json: async () => ({ channelId: 'UC_BARU', name: 'Channel Baru' }) };
      };
    }
  });
  const { window } = dom;
  const { document } = window;
  await sleep(30);
  assert.match(document.body.textContent, /2 terdaftar/);
  assert.match(document.body.textContent, /1 aktif/);
  assert.match(document.body.textContent, /Dimatikan sementara/);

  const toggle = document.querySelector('[data-toggle="1"]');
  toggle.checked = true;
  toggle.dispatchEvent(new window.Event('change', { bubbles: true }));
  await sleep(20);
  assert.equal(JSON.parse(window.localStorage.getItem('yt_channels'))[1].enabled, true);
  assert.match(document.body.textContent, /2 aktif/);

  const input = document.getElementById('channelInput');
  input.value = 'bukan format';
  document.getElementById('addBtn').click();
  await sleep(20);
  assert.match(document.getElementById('errorMsg').textContent, /Format tidak valid/);

  input.value = 'https://youtube.com/@Baru';
  document.getElementById('addBtn').click();
  await sleep(30);
  const saved = JSON.parse(window.localStorage.getItem('yt_channels'));
  assert.equal(saved.length, 3);
  assert.equal(saved[2].name, 'Channel Baru');
  assert.equal(saved[2].enabled, true);

  input.value = 'https://youtube.com/@MusikHits';
  document.getElementById('addBtn').click();
  await sleep(30);
  assert.match(document.getElementById('errorMsg').textContent, /Channel musik tidak bisa ditambahkan/);
  assert.equal(JSON.parse(window.localStorage.getItem('yt_channels')).length, 3);

  document.querySelector('[data-remove="2"]').click();
  await sleep(20);
  assert.equal(JSON.parse(window.localStorage.getItem('yt_channels')).length, 2);
  window.close();
  console.log('manage UI tests passed');
}

function testDefaultChannels() {
  const script = fs.readFileSync(__dirname + '/../public/assets/default-channels.js', 'utf8');
  const fresh = new JSDOM(`<!doctype html><script>${script}</script>`, { url: 'https://yt.budijoi.biz.id/', runScripts: 'dangerously' });
  fresh.window.ensureDefaultChannels();
  const seeded = JSON.parse(fresh.window.localStorage.getItem('yt_channels'));
  assert.equal(seeded.length, 22);
  assert.ok(seeded.some(c => c.name === 'Bing Bahasa Indonesia'));
  assert.ok(seeded.some(c => c.name === 'Blippi Bahasa Indonesia'));
  assert.equal(seeded[0].name, 'Riko The Series');
  fresh.window.localStorage.setItem('yt_channels', '[]');
  fresh.window.localStorage.removeItem('yt_defaults_version');
  fresh.window.ensureDefaultChannels();
  assert.equal(fresh.window.localStorage.getItem('yt_channels'), '[]');
  fresh.window.localStorage.setItem('yt_channels', JSON.stringify([{ channelId: 'UC_CUSTOM', name: 'Custom', enabled: true }]));
  fresh.window.localStorage.removeItem('yt_defaults_version');
  fresh.window.ensureDefaultChannels();
  const migrated = JSON.parse(fresh.window.localStorage.getItem('yt_channels'));
  assert.equal(migrated.length, 17);
  assert.equal(migrated[0].name, 'Custom');
  assert.ok(migrated.some(c => c.name === 'CoComelon Bahasa Indonesia'));
  assert.ok(migrated.some(c => c.name === 'PAW Patrol Bahasa Indonesia'));
  fresh.window.close();
  console.log('default channel tests passed');
}

(async () => {
  testDefaultChannels();
  await testIndex();
  await testManage();
})().catch(error => {
  console.error(error);
  process.exit(1);
});
