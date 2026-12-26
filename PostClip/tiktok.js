// Executed on demand in Chrome's isolated world. Return one draft, never page HTML.
(() => {
'use strict';
// Keep post IDs as strings: TikTok's decimal IDs exceed JS integer precision.
function tikTokTools() {
  const base = 'https://www.tiktok.com';
  const clean = v => typeof v === 'string' ? v.replace(/\s+/g,' ').trim() : '';
  const handle = v => typeof v==='string' && /^[\w.]{1,40}$/.test(v) && !v.endsWith('.') ? v : '';
  function parse(value) {
    if (typeof value!=='string' || value.length>12000) return null;
    const match=/^https?:\/\/((?:(?:www|m|vt|vm)\.)?tiktok\.com)(\/[^?#\s\\]*)?(?:\?([^#]*))?(?:#.*)?$/i.exec(value.trim());
    if (!match) return null;
    const host=match[1].toLowerCase(), path=match[2] || '/';
    const tiny=/^(vm|vt)\./.test(host);
    const short=(tiny ? /^\/([\w-]{4,80})\/?$/ : /^\/t\/([\w-]{4,80})\/?$/i).exec(path);
    if (short) return {tt:true,share:true,code:short[1],url:'https://'+host+(tiny?'/':'/t/')+short[1]+'/'};
    if (tiny) return null;
    const direct=/^\/(?:@|%40)([\w.]{1,40})\/(video|photo)\/(\d{8,24})\/?$/i.exec(path);
    if (direct && handle(direct[1])) {
      const [,user,type,code]=direct, kind=type.toLowerCase();
      return {tt:true,share:false,user,kind,code,url:base+'/@'+user+'/'+kind+'/'+code};
    }
    const alt=/^\/(?:share\/)?(video|photo|v)\/(\d{8,24})(?:\.html)?\/?$/i.exec(path);
    if (alt) return {tt:true,share:false,kind:alt[1]==='photo'?'photo':'video',code:alt[2],url:'https://'+host+path};
    const modal=/(?:^|&)modal_id=(\d{8,24})(?:&|$)/.exec(match[3] || '');
    if (modal && /^\/(?:@[\w.]{1,40}|foryou|explore|following|search)?\/?$/.test(path))
      return {tt:true,share:false,modal:true,code:modal[1],url:base+path+'?modal_id='+modal[1]};
    return null;
  }
  function cover(url) {
    if (typeof url!=='string' || url.length>8192 || /[\s\\\x00-\x1f]/.test(url)) return '';
    if (!/^https:\/\/(?:[a-z0-9-]+\.)*(?:tiktokcdn(?:-us|-eu|-in)?\.com|tiktokv\.com|tiktok\.com)\/[^#]+$/i.test(url)) return '';
    return /(?:avt-|avatar|default[-_]logo|favicon|\.mp4(?:\?|$))/i.test(url) ? '' : url;
  }
  function structured(raw,id) {
    if (!id || !raw || raw.length>3500000) return {};
    try {
      const data=JSON.parse(raw);
      const details=data?.__DEFAULT_SCOPE__?.['webapp.video-detail']?.itemInfo?.itemStruct;
      const item=[details,data?.ItemModule?.[id]].find(x=>x && x.id===id);
      if (!item) return {};
      const author=item.author;
      const user=handle(author?.uniqueId) || handle(typeof author==='string' ? author : '');
      const first=item.imagePost?.images?.[0];
      const image=[item.video?.cover,item.video?.originCover,first?.imageURL?.urlList?.[0],
        item.imagePost?.cover?.imageURL?.urlList?.[0]].map(cover).find(Boolean);
      return {user,caption:clean(item.desc) || clean(item.imagePost?.title),image};
    } catch (_) { return {}; }
  }
  function caption(text) {
    let s=clean(text).replace(/\s*\|\s*TikTok\s*$/i,'').trim();
    if (!s || /^(?:TikTok(?:\s*[-–—]\s*Make Your Day)?|Watch TikTok|Log in|Access Denied|Verify to continue|Security Check)$/i.test(s)
      || /^(?:TikTok (?:video|post) from|.*?\son TikTok$|Watch, follow, and discover|TikTok is the destination)/i.test(s) && !s.includes(':')) return '';
    const line=s.match(/(?:TikTok (?:video|post) from|视频来自|发布的 TikTok 视频)[\s\S]{0,180}?[：:]\s*["“「](.*)["”」]/i);
    if (line) return line[1].trim();
    s=s.replace(/^(?:Watch (?:this |more )?(?:video|videos) (?:on|in) TikTok|Check out .{1,100} on TikTok)[.! ]*$/i,'');
    return s;
  }
  function metadata(post,m,states) {
    const ids=[m['og:url'],m.canonical].map(parse).filter(p=>p&&!p.share);
    if (post.share) {
      if (!ids.length || ids.some(p=>p.code!==ids[0].code)) return {};
      post=ids[0];
    }
    const same=ids.every(p=>p.code===post.code);
    const exact=ids.find(p=>p.code===post.code && p.user);
    const state=states.map(raw=>structured(raw,post.code)).find(v=>v.caption||v.user||v.image) || {};
    const user=post.user || state.user || exact?.user;
    const item=exact && (!post.user || post.modal) ? exact : post;
    const trusted=same && ids.length>0;
    const image=state.image || (trusted && [m['og:image:secure_url'],m['og:image'],m['og:image:url'],m['twitter:image']].map(cover).find(Boolean)) || '';
    const text=trusted ? [m['og:description'],m['twitter:description'],m['og:title'],m['twitter:title']].map(caption).find(Boolean) : '';
    return {user,item,image,caption:state.caption || text || ''};
  }
  function title(item,info) {
    const user=info.user || item.user;
    let text=caption(info.caption) || caption(item.shared);
    if (user) {
      const escaped=user.replace(/\./g,'\\.');
      text=text.replace(new RegExp('^@?'+escaped+'\\s*[:：]\\s*','i'),'');
    }
    const fallback='TikTok '+(item.kind==='photo'?'图文':'视频')+' · '+item.code;
    return ([user,text].filter(Boolean).join(': ') || fallback).slice(0,1800).replace(/[\uD800-\uDBFF]$/,'');
  }
  return {parse,cover,caption,metadata,title};
}

const TT=tikTokTools();
const direct=TT.parse(location.href);
const fail={error:'请先打开单条 TikTok 视频或图文帖，再点 PostClip。'};
if (!/^(?:www\.|m\.)?tiktok\.com$/i.test(location.hostname)) return fail;
const area = node => {
  const r=node.getBoundingClientRect();
  if (r.width<150 || r.height<120) return 0;
  return Math.max(0,Math.min(innerWidth,r.right)-Math.max(0,r.left)) *
    Math.max(0,Math.min(innerHeight,r.bottom)-Math.max(0,r.top));
};
const media=[...document.querySelectorAll('video,[data-e2e="photo-mode"] img,[data-e2e="photo-slide"] img,[role="dialog"] img,article img')]
  .map(node=>({node,size:area(node)})).filter(e=>e.size>0).sort((a,b)=>b.size-a.size);
const focused=media[0] && (!media[1] || media[0].size>media[1].size*1.15) ? media[0].node : null;
const group=focused?.closest('article,[data-e2e="recommend-list-item-container"],[role="dialog"]');
function linksIn(container) {
  const links=container ? Array.from(container.querySelectorAll('a[href]'),a=>TT.parse(a.href)) : [];
  return links.filter(p=>p && !p.share && !p.modal);
}
const links=linksIn(group);
const unambiguous=links.length && links.every(p=>p.code===links[0].code) ? links[0] : null;
let post=direct || unambiguous;
if (!post) return fail;
if (post.modal && unambiguous?.code===post.code) post=unambiguous;
const metadata=Object.create(null);
for (const el of document.head.querySelectorAll('meta[content]')) {
  const key=(el.getAttribute('property')||el.getAttribute('name')||'').toLowerCase();
  if (key && !metadata[key]) metadata[key]=el.content;
}
metadata.canonical=document.querySelector('link[rel~="canonical"]')?.href;
const states=['__UNIVERSAL_DATA_FOR_REHYDRATION__','SIGI_STATE']
  .map(id=>document.getElementById(id)?.textContent).filter(Boolean);
const data=TT.metadata(post,metadata,states);
post=data.item || post;
if (post.share) return fail;
const same=links.some(p=>p.code===post.code);
const stale=[metadata['og:url'],metadata.canonical].map(TT.parse).some(p=>p && !p.share && p.code!==post.code);
const match=!!focused && (same || (!links.length && !!direct && !stale && !post.modal &&
   ((post.kind==='photo' && focused.tagName==='IMG') || (post.kind==='video' && focused.tagName==='VIDEO'))));
const scope=match && group ? group : direct && !stale && !post.modal && !links.length ? document : null;
if (scope && !data.caption) {
  const descriptions=scope.querySelectorAll('[data-e2e="browse-video-desc"],[data-e2e="video-desc"],[data-e2e="video-description"]');
  if (descriptions.length===1) data.caption=descriptions[0].innerText;
}
const inline=match && (focused.tagName==='VIDEO' ? focused.poster : focused.currentSrc || focused.src);
const urls=[...new Set([data.image,TT.cover(inline)].filter(Boolean))];
let crop;
if (match) {
  const r=focused.getBoundingClientRect();
  const left=Math.max(0,r.left),top=Math.max(0,r.top);
  const right=Math.min(innerWidth,r.right),bottom=Math.min(innerHeight,r.bottom);
  if (right-left>=150 && bottom-top>=120) crop={left:left/innerWidth,top:top/innerHeight,right:right/innerWidth,bottom:bottom/innerHeight};
}
return {tiktok:true,url:post.url,title:TT.title(post,data),urls,crop};
})();

