const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36';

function parseRelativeTime(text) {
  if (!text) return '';
  const s = String(text).toLowerCase().replace(/yang lalu/g, '').replace(/ago/g, '').trim();
  const m = s.match(/([\d.,]+)\s*(detik|second|menit|minute|jam|hour|hari|day|minggu|week|bulan|month|tahun|year)/);
  if (!m) return '';
  const num = parseFloat(m[1].replace(',', '.'));
  const unit = m[2];
  let ms = 0;
  if (/detik|second/.test(unit)) ms = num * 1000;
  else if (/menit|minute/.test(unit)) ms = num * 60000;
  else if (/jam|hour/.test(unit)) ms = num * 3600000;
  else if (/hari|day/.test(unit)) ms = num * 86400000;
  else if (/minggu|week/.test(unit)) ms = num * 604800000;
  else if (/bulan|month/.test(unit)) ms = num * 2592000000;
  else if (/tahun|year/.test(unit)) ms = num * 31536000000;
  return new Date(Date.now() - ms).toISOString();
}

function textValue(value) {
  if (typeof value === 'string') return value;
  if (!value || typeof value !== 'object') return '';
  if (typeof value.content === 'string') return value.content;
  if (typeof value.simpleText === 'string') return value.simpleText;
  if (Array.isArray(value.runs)) return value.runs.map(run => run?.text || '').join('');
  return '';
}

function collectStrings(value, output = [], depth = 0) {
  if (!value || depth > 8 || output.length > 80) return output;
  if (typeof value === 'string') {
    if (value.trim()) output.push(value.trim());
    return output;
  }
  if (Array.isArray(value)) {
    value.forEach(item => collectStrings(item, output, depth + 1));
    return output;
  }
  if (typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      if (key === 'commandRuns' || key === 'styleRuns' || key === 'loggingDirectives') continue;
      if (key === 'content' || key === 'simpleText' || key === 'text') {
        const text = textValue(item) || (typeof item === 'string' ? item : '');
        if (text.trim()) output.push(text.trim());
      } else {
        collectStrings(item, output, depth + 1);
      }
    }
  }
  return output;
}

function metadataParts(lockup, meta) {
  const rows = meta?.metadata?.contentMetadataViewModel?.metadataRows || [];
  const parts = [];
  if (Array.isArray(rows)) {
    for (const row of rows) {
      for (const part of row?.metadataParts || []) {
        const text = textValue(part?.text) || textValue(part);
        if (text.trim()) parts.push(text.trim());
      }
    }
  }
  parts.push(...collectStrings(meta?.metadata || {}));
  return [...new Set(parts)];
}

function classifyMetadata(parts) {
  let views = '';
  let publishedText = '';
  const relativePattern = /([\d.,]+\s*(?:detik|second|menit|minute|jam|hour|hari|day|minggu|week|bulan|month|tahun|year)(?:\s*(?:yang\s+)?lalu|\s+ago)?)/i;
  const viewsPattern = /([\d.,]+\s*(?:rb|jt|ribu|juta|k|m|b)?\s*(?:x\s*)?(?:ditonton|views?|penonton))/i;

  for (const part of parts) {
    if (!views) {
      const match = part.match(viewsPattern);
      if (match) views = match[1].trim();
      else if (/(ditonton|views?|penonton)/i.test(part)) views = part;
    }
    if (!publishedText) {
      const match = part.match(relativePattern);
      if (match) publishedText = match[1].trim();
    }
  }
  return { views, publishedText };
}

function extractDuration(lockup) {
  const overlays = lockup?.contentImage?.thumbnailViewModel?.overlays || [];
  const candidates = collectStrings(overlays);
  return candidates.find(text => /^\d{1,2}:\d{2}(?::\d{2})?$/.test(text.trim()))?.trim() || '';
}

function extractThumbnail(lockup) {
  const thumbnailViewModel = lockup?.contentImage?.thumbnailViewModel || {};
  const sourceGroups = [
    thumbnailViewModel?.image?.sources,
    thumbnailViewModel?.sources,
    lockup?.contentImage?.image?.sources
  ];
  for (const sources of sourceGroups) {
    if (Array.isArray(sources) && sources.length) {
      const source = sources[sources.length - 1];
      if (source?.url) return source.url;
    }
  }
  return '';
}

function extractChannelAvatar(meta) {
  const sources = meta?.image?.decoratedAvatarViewModel?.avatar?.avatarViewModel?.image?.sources || [];
  return Array.isArray(sources) && sources.length ? sources[sources.length - 1]?.url || '' : '';
}

function videoFromLockup(lockup) {
  if (!lockup) return null;
  if (lockup.contentType && lockup.contentType !== 'LOCKUP_CONTENT_TYPE_VIDEO') return null;
  const vid = lockup.contentId || '';
  if (!vid) return null;
  const meta = lockup?.metadata?.lockupMetadataViewModel || {};
  const titleText = textValue(meta?.title);
  if (/#shorts/i.test(titleText)) return null;
  const { views, publishedText } = classifyMetadata(metadataParts(lockup, meta));
  return {
    title: titleText,
    link: `https://www.youtube.com/watch?v=${vid}`,
    published: parseRelativeTime(publishedText),
    publishedText,
    videoId: vid,
    thumbnail: extractThumbnail(lockup),
    duration: extractDuration(lockup),
    channelAvatar: extractChannelAvatar(meta),
    views,
  };
}

function extractFromContents(contents) {
  const videos = [];
  let continuation = '';
  for (const item of contents || []) {
    const lockup = item?.richItemRenderer?.content?.lockupViewModel;
    const video = videoFromLockup(lockup);
    if (video) videos.push(video);
    const token = item?.continuationItemRenderer?.continuationEndpoint
      ?.continuationCommand?.token;
    if (token) continuation = token;
  }
  return { videos, continuation };
}

export function extractVideos(html) {
  const m = html.match(/ytInitialData\s*=\s*({.*?});/s);
  if (!m) throw new Error('ytInitialData tidak ditemukan');
  const data = JSON.parse(m[1]);
  const tabs = data?.contents?.twoColumnBrowseResultsRenderer?.tabs || [];
  for (const tab of tabs) {
    const tr = tab?.tabRenderer;
    if (!tr || typeof tr.title !== 'string') continue;
    if (!/^(video|videos)$/i.test(tr.title)) continue;
    return extractFromContents(tr?.content?.richGridRenderer?.contents || []);
  }
  return { videos: [], continuation: '' };
}

export function extractContinuationPage(data) {
  const actions = data?.onResponseReceivedActions || [];
  for (const action of actions) {
    const items = action?.appendContinuationItemsAction?.continuationItems
      || action?.reloadContinuationItemsCommand?.continuationItems;
    if (Array.isArray(items)) return extractFromContents(items);
  }
  return { videos: [], continuation: '' };
}

async function fetchChannelPage(channelId) {
  const res = await fetch(`https://www.youtube.com/channel/${encodeURIComponent(channelId)}/videos`, {
    headers: { 'User-Agent': UA, 'Accept-Language': 'id-ID,id;q=0.9' },
  });
  if (!res.ok) throw new Error(`YouTube merespons ${res.status}`);
  return res.text();
}

async function fetchContinuation(channelId, continuation) {
  const html = await fetchChannelPage(channelId);
  const apiKey = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1];
  const contextMatch = html.match(/"INNERTUBE_CONTEXT":({.*?}),"INNERTUBE_CONTEXT_CLIENT_NAME"/s);
  if (!apiKey || !contextMatch) throw new Error('Kunci kelanjutan YouTube tidak ditemukan');
  const context = JSON.parse(contextMatch[1]);
  const res = await fetch(`https://www.youtube.com/youtubei/v1/browse?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      'Accept-Language': 'id-ID,id;q=0.9',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ context, continuation }),
  });
  if (!res.ok) throw new Error(`YouTube merespons ${res.status}`);
  const data = await res.json();
  const page = extractContinuationPage(data);
  return {
    videos: page.videos.map(video => ({ ...video, channelId })),
    continuation: page.continuation,
  };
}

async function fetchChannelVideos(channelId) {
  const html = await fetchChannelPage(channelId);
  const page = extractVideos(html);
  return {
    videos: page.videos.map(video => ({ ...video, channelId })),
    continuation: page.continuation,
  };
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const channelIds = url.searchParams.getAll('channelId').filter(Boolean);
  const continuation = url.searchParams.get('continuation')?.trim() || '';

  if (channelIds.length === 0) {
    return new Response(JSON.stringify({ error: 'channelId diperlukan', videos: [] }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
    });
  }

  const settled = continuation && channelIds.length === 1
    ? await Promise.allSettled([fetchContinuation(channelIds[0], continuation)])
    : await Promise.allSettled(channelIds.map(fetchChannelVideos));
  const allVideos = [];
  const errors = [];
  const continuations = {};
  let successfulChannels = 0;
  settled.forEach((result, index) => {
    if (result.status === 'fulfilled') {
      successfulChannels += 1;
      allVideos.push(...result.value.videos);
      if (result.value.continuation) {
        continuations[channelIds[index]] = result.value.continuation;
      }
    } else {
      errors.push({ channelId: channelIds[index], error: result.reason?.message || 'Gagal memuat channel' });
    }
  });

  if (channelIds.length > 1) {
    allVideos.sort((a, b) => {
      const aTime = Date.parse(a.published || '') || 0;
      const bTime = Date.parse(b.published || '') || 0;
      return bTime - aTime;
    });
  }

  const status = successfulChannels ? 200 : 502;
  return new Response(JSON.stringify({
    videos: allVideos,
    continuations,
    errors,
    ...(successfulChannels ? {} : { error: errors[0]?.error || 'Tidak ada video yang bisa dimuat' })
  }), {
    status,
    headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
  });
}
