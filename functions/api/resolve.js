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

function extractName(html) {
  return html.match(/<meta property="og:title" content="([^"]+)"/)?.[1] || null;
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const rawHandle = url.searchParams.get('handle')?.trim() || '';
  const handle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle.replace(/^@+/, '')}`;

  if (!/^@[\w.-]+$/.test(handle)) {
    return jsonResponse({ error: 'handle tidak valid' }, 400);
  }

  try {
    const res = await fetch(`https://www.youtube.com/${encodeURIComponent(handle)}`, {
      headers: {
        'User-Agent': UA,
        'Accept-Language': 'id-ID,id;q=0.9'
      }
    });
    if (!res.ok) throw new Error(`YouTube merespons ${res.status}`);
    const html = await res.text();
    const channelId = extractChannelId(html);
    if (!channelId) {
      return jsonResponse({ error: `Gagal resolve ${handle}` }, 404);
    }
    return jsonResponse({
      channelId,
      name: extractName(html) || handle.replace('@', '')
    });
  } catch (error) {
    return jsonResponse({ error: error.message || 'Gagal resolve channel' }, 502);
  }
}
