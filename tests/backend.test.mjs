import assert from 'node:assert/strict';
import { onRequest, extractContinuationPage } from '../functions/api/videos.js';
import { isMusicChannel, channelBlockReason, parseChannelList } from '../functions/api/resolve.js';

const data = {
  contents: {
    twoColumnBrowseResultsRenderer: {
      tabs: [{
        tabRenderer: {
          title: 'Video',
          content: {
            richGridRenderer: {
              contents: [{
                richItemRenderer: {
                  content: {
                    lockupViewModel: {
                      contentType: 'LOCKUP_CONTENT_TYPE_VIDEO',
                      contentId: 'abc123',
                      contentImage: {
                        thumbnailViewModel: {
                          image: { sources: [{ url: 'https://i.ytimg.com/vi/abc123/hqdefault.jpg' }] },
                          overlays: [{
                            thumbnailBottomOverlayViewModel: {
                              badges: [{ thumbnailBadgeViewModel: { text: '10:35' } }]
                            }
                          }]
                        }
                      },
                      metadata: {
                        lockupMetadataViewModel: {
                          title: { content: 'Video Uji' },
                          image: {
                            decoratedAvatarViewModel: {
                              avatar: { avatarViewModel: { image: { sources: [{ url: 'https://example.com/avatar.jpg' }] } } }
                            }
                          },
                          metadata: {
                            contentMetadataViewModel: {
                              metadataRows: [{
                                metadataParts: [
                                  { text: { content: '1,2 jt x ditonton' } },
                                  { text: { content: '2 hari yang lalu' } }
                                ]
                              }]
                            }
                          }
                        }
                      }
                    }
                  }
                }
              }]
            }
          }
        }
      }]
    }
  }
};
const html = `<script>var ytInitialData = ${JSON.stringify(data)};</script>`;
global.fetch = async url => {
  if (String(url).includes('/channel/UC_BAD/')) throw new Error('channel gagal');
  return { ok: true, text: async () => html };
};
const response = await onRequest({
  request: new Request('https://yt.budijoi.biz.id/api/videos?channelId=UC_OK&channelId=UC_BAD')
});
assert.equal(response.status, 200);
const payload = await response.json();
assert.equal(payload.videos.length, 1);
assert.equal(payload.errors.length, 1);
assert.equal(payload.videos[0].duration, '10:35');
assert.equal(payload.videos[0].views, '1,2 jt x ditonton');
assert.equal(payload.videos[0].publishedText, '2 hari yang lalu');
assert.ok(payload.videos[0].published);
assert.equal(payload.videos[0].channelAvatar, 'https://example.com/avatar.jpg');
console.log('Cloudflare backend tests passed');

assert.equal(isMusicChannel('Trending Musik Indonesia', '@trendingmusik', ''), true);
assert.equal(isMusicChannel('Dangdut Koplo Official', '@dangdutkoplo', ''), true);
assert.equal(isMusicChannel('Some Artist - Topic', '', ''), true);
assert.equal(isMusicChannel('CoComelon Bahasa Indonesia - Lagu Anak Anak', '@cocomelonindonesia', 'lagu anak'), false);
assert.equal(isMusicChannel('Riko The Series', '@rikotheseries', 'kartun anak'), false);
assert.equal(isMusicChannel('Gadgetin', '@gadgetin', 'review gadget'), false);
console.log('music channel rule tests passed');

const continuationPage = extractContinuationPage({
  onResponseReceivedActions: [{
    appendContinuationItemsAction: {
      continuationItems: [
        { richItemRenderer: { content: { lockupViewModel: {
          contentType: 'LOCKUP_CONTENT_TYPE_VIDEO', contentId: 'lama123',
          metadata: { lockupMetadataViewModel: { title: { content: 'Video Lama' } } }
        } } } },
        { continuationItemRenderer: { continuationEndpoint: { continuationCommand: { token: 'TOKEN_BERIKUTNYA' } } } }
      ]
    }
  }]
});
assert.equal(continuationPage.videos.length, 1);
assert.equal(continuationPage.videos[0].videoId, 'lama123');
assert.equal(continuationPage.continuation, 'TOKEN_BERIKUTNYA');
console.log('continuation tests passed');

assert.equal(channelBlockReason('Podcast Dewasa', '@podcastdewasa', 'obrolan orang dewasa'), 'adult');
assert.equal(channelBlockReason('Vlog Harian', '@vlogharian', 'vlog keluarga'), 'adult');
assert.equal(channelBlockReason('Gadgetin', '@gadgetin', 'review gadget'), 'adult');
assert.equal(channelBlockReason('Channel Random', '@random', 'video seru'), 'non-kids');
assert.equal(channelBlockReason('Riko The Series', '@rikotheseries', 'kartun anak'), '');
assert.deepEqual(parseChannelList('# komentar\n@a | A | UC1\n\n@b'), [['@a','A','UC1'],['@b']]);
console.log('kids only rule tests passed');
