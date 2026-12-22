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

// Rule YT Keluarga: channel musik (dewasa) tidak bisa ditambahkan.
// Channel anak tetap boleh walau isinya lagu anak.
const KIDS_SIGNALS = /\b(anak|kids?|kartun|nursery|balita|baby|children|toddler|preschool|cerita anak|lagu anak|dongeng)\b/i;
const MUSIC_SIGNALS = /(\b(music|musik|records?|vevo|dangdut|koplo|karaoke|lyrics?|official audio|official music|label musik|music label|top hits|lagu hits|hits terbaru|playlist lagu|lirik lagu|dj remix|remix|cover lagu|akustik|acoustic cover)\b|-\s*topic\s*$)/i;

export function isMusicChannel(name = '', handle = '', description = '') {
  const text = `${name} ${handle} ${description}`;
  if (KIDS_SIGNALS.test(text)) return false;
  return MUSIC_SIGNALS.test(text);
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
    if (isMusicChannel(name, rawHandle, description)) {
      return jsonResponse({
        error: 'Channel musik tidak bisa ditambahkan ke YT Keluarga.',
        blocked: 'music',
        name
      }, 403);
    }
    return jsonResponse({ channelId, name });
  } catch (error) {
    return jsonResponse({ error: error.message || 'Gagal resolve channel' }, 502);
  }
}
