const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';

function jsonResponse(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': status === 200 ? 'public, max-age=86400' : 'no-store'
    }
  });
}

function extractChannelId(html) {
  return html.match(/"externalId":"(UC[\w-]+)"/)?.[1]
    || html.match(/\/channel\/(UC[\w-]+)/)?.[1]
    || html.match(/"channelId":"(UC[\w-]+)"/)?.[1]
    || null;
}

function extractMeta(html, property) {
  return html.match(new RegExp(`<meta property="${property}" content="([^"]*)"`))?.[1]
    || html.match(new RegExp(`<meta name="${property}" content="([^"]*)"`))?.[1]
    || '';
}

// Rule YTSafe: hanya channel anak yang boleh ditambahkan.
// Musik dewasa, podcast, vlog, konten dewasa, dan channel tanpa
// unsur anak-anak ditolak. Channel anak tetap boleh walau lagu anak.
const KIDS_SIGNALS = /(anak|kids?|kartun|cartoon|nursery|balita|baby|children|toddler|preschool|dongeng|animasi|animation|mainan|toys?|cerita anak|belajar anak|edukasi anak)/i;
const MUSIC_SIGNALS = /(\b(music|musik|records?|vevo|dangdut|koplo|karaoke|lyrics?|official audio|official music|label musik|music label|top hits|lagu hits|hits terbaru|playlist lagu|lirik lagu|dj remix|remix|cover lagu|akustik|acoustic cover)\b|-\s*topic\s*$)/i;
const ADULT_SIGNALS = /(podcast|vlog|dewasa|adult|18\+|horor|horror|prank|berita|news|politik|finance|keuangan|investasi|kripto|crypto|otomotif|gadget|review hp|unboxing|asmr|mukbang|stand.?up|komedi dewasa|gaming|gameplay|live streaming|talkshow|talk show)/i;

export function isMusicChannel(name = '', handle = '', description = '') {
  const text = `${name} ${handle} ${description}`;
  if (KIDS_SIGNALS.test(text)) return false;
  return MUSIC_SIGNALS.test(text);
}

export function channelBlockReason(name = '', handle = '', description = '') {
  const text = `${name} ${handle} ${description}`;
  const kids = KIDS_SIGNALS.test(text);
  if (!kids && MUSIC_SIGNALS.test(text)) return 'music';
  if (!kids && ADULT_SIGNALS.test(text)) return 'adult';
  if (!kids) return 'non-kids';
  return '';
}

export function parseChannelList(text) {
  return String(text || '').split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#'))
    .map(line => line.split('|').map(part => part.trim()));
}

async function fetchList(origin, path) {
  try {
    const res = await fetch(new URL(path, origin));
    if (!res.ok) return [];
    return parseChannelList(await res.text());
  } catch {
    return [];
  }
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const rawChannelId = url.searchParams.get('channelId')?.trim() || '';
  const rawHandle = url.searchParams.get('handle')?.trim() || '';
  const handle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle.replace(/^@+/, '')}`;

  let pageUrl;
  if (rawChannelId) {
    if (!/^UC[\w-]{22,}$/.test(rawChannelId)) {
      return jsonResponse({ error: 'channelId tidak valid' }, 400);
    }
    pageUrl = `https://www.youtube.com/channel/${encodeURIComponent(rawChannelId)}`;
  } else if (/^@[\w.-]+$/.test(handle)) {
    pageUrl = `https://www.youtube.com/${encodeURIComponent(handle)}`;
  } else {
    return jsonResponse({ error: 'handle tidak valid' }, 400);
  }

  try {
    const res = await fetch(pageUrl, {
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'id-ID,id;q=0.9'
      }
    });
    if (!res.ok) throw new Error(`YouTube merespons ${res.status}`);
    const html = await res.text();
    const channelId = extractChannelId(html) || rawChannelId || null;
    if (!channelId) {
      return jsonResponse({ error: `Gagal resolve ${handle}` }, 404);
    }
    const name = extractMeta(html, 'og:title') || handle.replace('@', '');
    const description = `${extractMeta(html, 'og:description')} ${extractMeta(html, 'keywords')}`;
    const origin = new URL(context.request.url).origin;
    const [defaults, blocklist] = await Promise.all([
      fetchList(origin, '/default-channels.txt'),
      fetchList(origin, '/blocklist-channels.txt')
    ]);
    const handleLower = (rawHandle || '').toLowerCase();
    const isDefault = defaults.some(parts =>
      parts[2] === channelId || (parts[0] || '').toLowerCase() === handleLower);
    const isBlocklisted = blocklist.some(parts => {
      const entry = (parts[0] || '').toLowerCase();
      return entry === handleLower || parts[0] === channelId
        || (entry && name.toLowerCase().includes(entry.replace(/^@/, '')));
    });
    if (isBlocklisted) {
      return jsonResponse({
        error: 'Channel ini ada di blocklist YTSafe dan tidak bisa ditambahkan.',
        blocked: 'blocklist',
        name
      }, 403);
    }
    const reason = isDefault ? '' : channelBlockReason(name, rawHandle, description);
    if (reason) {
      const messages = {
        music: 'Channel musik tidak bisa ditambahkan ke YTSafe.',
        adult: 'Channel podcast, vlog, atau konten dewasa tidak bisa ditambahkan ke YTSafe.',
        'non-kids': 'Channel ini tidak terdeteksi mengandung unsur anak-anak, jadi tidak bisa ditambahkan ke YTSafe.'
      };
      return jsonResponse({ error: messages[reason], blocked: reason, name }, 403);
    }
    return jsonResponse({ channelId, name });
  } catch (error) {
    return jsonResponse({ error: error.message || 'Gagal resolve channel' }, 502);
  }
}
