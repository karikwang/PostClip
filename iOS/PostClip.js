// PostClip 0.4 · iPhone
// 从 Instagram 或 TikTok 的系统分享菜单运行。也可以把快捷指令输入传给 Scriptable。
// 只读取你分享的公开帖子和对应的封面。无需在脚本内登录平台，不接入第三方解析服务。
// 只在绑定和保存时访问 Notion，绑定信息保存在 Scriptable 钥匙串里。
const KEY = 'PostClip.iOS.binding.v1';
let configData = null;
const validID = value => typeof value==='string' && /^(?:[\da-f]{32}|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12})$/i.test(value);
const VERSION = '2026-03-11';
const APP = 'PostClip 0.4';
const FILE = 'cover.jpg';
const IG = 'https://www.instagram.com';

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

function tikTokHTML(html,post) {
  const stop=html.search(/<\/head\s*>/i);
  const head=html.slice(0,stop<0 ? 700000 : Math.min(1300000,stop))
    .replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  const m=Object.create(null);
  for (const tag of head.match(/<(?:meta|link)\s+(?:"[^"]*"|'[^']*'|[^'">])*>/ig) || []) {
    const a=attrs(tag);
    const key=(a.property || a.name || '').toLowerCase();
    if (key && a.content && !m[key]) m[key]=a.content;
    if (/(?:^|\s)canonical(?:\s|$)/i.test(a.rel || '') && a.href) m.canonical=a.href;
  }
  for (const k of ['canonical','og:url']) {
    if (m[k] && /^\/(?!\/)/.test(m[k])) m[k]='https://www.tiktok.com'+m[k];
  }
  // A direct public response may omit the canonical tag, unlike a live feed.
  if (!post.share && !m.canonical && !m['og:url'] && /^video\b/i.test(m['og:type'] || '')) m.canonical=post.url;
  const states=[];
  const re=/<script\b[^>]*\bid=["'](?:__UNIVERSAL_DATA_FOR_REHYDRATION__|SIGI_STATE)["'][^>]*>([\s\S]*?)<\/script\s*>/ig;
  let hit;
  while (states.length<2 && (hit=re.exec(html))) states.push(hit[1]);
  return TT.metadata(post,m,states);
}

async function readTikTok(item) {
  let target=item;
  const seen=new Set(),until=Date.now()+8500;
  const fallback=()=>({item:target,user:target.user});
  for (let hop=0;hop<3 && Date.now()<until;hop++) {
    if (seen.has(target.url)) break;
    seen.add(target.url);
    const req=new Request(target.url);
    req.timeoutInterval=Math.max(1,Math.min(5,(until-Date.now())/1000));
    req.headers={Accept:'text/html'};
    let next;
    req.onRedirect=request=>{ next=request.url;return null; };
    let page='';
    try { page=await req.loadString(); } catch (_) { if (!next) break; }
    const r=req.response || {};
    const redirect=next || (r.statusCode>=300 && r.statusCode<400);
    const dest=redirect ? next || r.headers?.Location || r.headers?.location : r.url || target.url;
    const link=TT.parse(/^\/(?!\/)/.test(dest || '') ? 'https://www.tiktok.com'+dest : dest);
    if (!link || (!target.share && (link.share || link.code!==target.code))) break;
    if (redirect) {
      if (seen.has(link.url)) break;
      target=link;
      continue;
    }
    if (r.statusCode!==200) break;
    target=link;
    try {
      const card=tikTokHTML(page,link);
      return card.item ? card : fallback();
    } catch (_) { break; }
  }
  return fallback();
}



function postLink(value) {
  if (typeof value !== 'string') return null;
  const match = /^https?:\/\/(?:(?:www|m)\.)?(?:instagram\.com|instagr\.am)(\/[^?#]*)(?:\?([^#]*))?(?:#.*)?$/i.exec(value.trim());
  if (!match) return null;
  const share = /^\/share\/(?:(p|reels?|tv)\/)?([\w-]+)\/?$/i.exec(match[1]);
  if (share) return {url:IG+match[1].replace(/\/?$/,'/'),share:true,code:share[2],kind:share[1] || ''};
  const p = /^\/(?:([a-z0-9_.]{1,30})\/)?(p|reels?|tv)\/([\w-]+)\/?$/i.exec(match[1]);
  if (!p || p[1] === '..' || p[1] === '.') return null;
  const idx = (match[2] || '').match(/(?:^|&)img_index=([1-9]\d?)(?:&|$)/);
  const kind = p[2].toLowerCase().replace(/^reels$/,'reel');
  const path = '/' + (p[1] ? p[1]+'/' : '') + kind + '/' + p[3] + '/';
  return {url:IG+path+(idx?'?img_index='+idx[1]:''),kind,code:p[3],user:p[1] || '',share:false};
}

function parseShare(items) {
  const texts = [...new Set(items.filter(x=>typeof x==='string').map(x=>x.trim()).filter(Boolean))];
  const raw = texts.join('\n');
  const links = raw.match(/https?:\/\/[^\s<>"'「」【】。，！、？]+/ig) || [];
  let selected;
  for (let link of links) {
    const rawLink = link.replace(/[).,;!\]}）】]+$/, '');
    const p = postLink(rawLink) || TT.parse(rawLink);
    if (!p) continue;
    if (selected && (!!p.tt !== !!selected.tt || p.code !== selected.code || p.share !== selected.share))
      throw Error('一次请只分享一条帖子。');
    if (!selected || p.url.includes('img_index=')) {
      p.user = p.user || (selected && selected.user) || '';
      selected = p;
    } else if (!selected.user) selected.user = p.user;
  }
  if (!selected) return null;
  selected.shared = raw.replace(/https?:\/\/\S+/gi,'').trim();
  return selected;
}

function decode(s) {
  const names = {amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' ',laquo:'«',raquo:'»',
    ndash:'–',mdash:'—',hellip:'…',ldquo:'“',rdquo:'”',lsquo:'‘',rsquo:'’',bull:'•'};
  return String(s || '').replace(/&(#x[a-f\d]+|#\d+|[a-z]+);/gi,(whole,key)=>{
    if (key[0]!=='#') return names[key.toLowerCase()] || whole;
    const n = key[1].toLowerCase()==='x' ? parseInt(key.slice(2),16) : +key.slice(1);
    return n>0 && n<=0x10ffff && !(n>=0xd800 && n<=0xdfff) ? String.fromCodePoint(n) : whole;
  });
}
function attrs(tag) {
  const out=Object.create(null);
  const re=/([:\w.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+))/g;
  let m;
  while ((m=re.exec(tag))) out[m[1].toLowerCase()]=decode(m[2] || m[3] || m[4] || '');
  return out;
}
function clean(s) {
  return (typeof s==='string' ? s : '').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,'').replace(/\s+/g,' ').trim();
}
function unquote(text) {
  const s=clean(text).replace(/(["”」』»])\.$/,'$1');
  const quotes={'"':'"', '“':'”', '„':'“”', '”':'”', '«':'»', '‹':'›', '‘':'’', '「':'」', '『':'』'};
  if (s.length>1 && quotes[s[0]] && quotes[s[0]].includes(s.slice(-1))) return s.slice(1,-1).trim();
  return s;
}
function userFrom(s) {
  const m = clean(s).match(/^(?:https:\/\/(?:(?:www|m)\.)?instagram\.com\/|@)([\w.]{1,30})\/?$/i);
  return m ? m[1] : '';
}
function byline(text) {
  const s=clean(text);
  const m=s.match(/^(?:.*?[-–—]\s+)?@?([\w.]{1,30})\s+on\s+(?:[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{4})\s*[:：]\s*(.*)$/i);
  if (m) return {user:m[1],caption:unquote(m[2])};
  const cn=s.match(/(?:^|[-–—]\s*)@?([\w.]{1,30})\s*(?:于|在)\s*\d{4}年\d{1,2}月\d{1,2}日[^：:]*[：:]\s*(.*)$/);
  return cn ? {user:cn[1],caption:unquote(cn[2])} : {};
}
function captionOf(text) {
  const s=clean(text);
  if (!s || /^(?:Instagram(?: Reels?)?|Log in(?: • Instagram)?|登录(?: • Instagram)?|Page Not Found(?: • Instagram)?)$/i.test(s)) return '';
  const wrapped=s.match(/^(.{1,300}?)\s*[:：]\s*(.*)$/);
  if (wrapped && /instagram/i.test(wrapped[1])) return unquote(wrapped[2]);
  if (/ on Instagram\b|^Instagram 用户|^Instagram 上的/i.test(s)) return '';
  return byline(s).caption || s;
}
function shareInfo(s) {
  const t=clean(s);
  const at=t.match(/^(?:[^:：]{0,120}\()?@([\w.]{1,30})(?:\)|(?=\s|[:：]|$))/);
  const full=t.match(/^@([\w.]{1,30})\s*[:：]\s*(.+)$/);
  const handle=byline(t).user || (at && at[1]) || (full && full[1]) || '';
  return {user:handle,caption:full ? unquote(full[2]) : captionOf(t)};
}
function makeTitle(item,meta) {
  const share=shareInfo(item.shared);
  const user=meta.user || item.user || share.user;
  let title=clean(meta.caption || share.caption);
  if (user && title.toLowerCase().startsWith('@'+user.toLowerCase()+':')) title=title.slice(user.length+2).trim();
  if (user && title.toLowerCase().startsWith(user.toLowerCase()+':')) title=title.slice(user.length+1).trim();
  const result=[user,title].filter(Boolean).join(': ') || (/^reel/i.test(item.kind)?'Instagram Reel':'Instagram 帖子')+' · '+item.code;
  return result.slice(0,1800).replace(/[\uD800-\uDBFF]$/,'');
}

function coverURL(value) {
  if (typeof value!=='string' || value.length>8192 || /[\s\\\u0000-\u001f]/.test(value)) return '';
  const m=value.match(/^https:\/\/((?:[a-z0-9-]+\.)*(?:cdninstagram\.com|fbcdn\.net|instagram\.com))(\/[^#]*)$/i);
  if (!m || /^static\./i.test(m[1]) || /\/(?:rsrc\.php|static\/|t\d+\.\d+-19[\/_])|profile_pic|default_avatar/i.test(m[2])) return '';
  return value;
}

// Only use public structured data tied to this exact post, not recommendations.
function structuredCard(html,code) {
  const scripts=html.match(/<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>[\s\S]*?<\/script\s*>/ig) || [];
  for (const tag of scripts.slice(0,6)) {
    if (tag.length>300000) continue;
    try {
      const x=JSON.parse(tag.slice(tag.indexOf('>')+1,tag.lastIndexOf('<')));
      for (const entry of [].concat(x && x['@graph'] || x).slice(0,16)) {
        if (!entry || !/^(SocialMediaPosting|VideoObject|ImageObject|Article|BlogPosting)$/i.test(entry['@type'])) continue;
        const page=entry.mainEntityOfPage || {};
        const post=[entry.url,entry['@id'],page,page['@id'],page.url].map(postLink).find(p=>p && !p.share && p.code===code);
        if (!post) continue;
        const person=[].concat(entry.author || entry.creator || [])[0] || {};
        const media=[].concat(entry.thumbnailUrl || [],entry.image || [],entry.video && entry.video.thumbnailUrl || []);
        const image=media.map(v=>coverURL(v && (v.url || v.contentUrl || v))).find(Boolean);
        const user=post.user || userFrom(person.url) || userFrom(person.alternateName) || userFrom(person);
        return {user,caption:clean(entry.caption) || clean(entry.articleBody) || clean(entry.headline),image};
      }
    } catch (_) { /* Ignore malformed structured data. */ }
  }
  return {};
}

// Read only the metadata. Never execute the page or reuse a Notion request.
function cardFromHTML(html,post,finalPost) {
  if (!html || !post) return {};
  const stop=html.search(/<\/head\s*>/i);
  const head=html.slice(0,stop<0 ? 900000 : Math.min(stop,1600000))
    .replace(/<!--[\s\S]*?-->/g,'').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi,'');
  const m=Object.create(null);
  for (const tag of head.match(/<(?:meta|link)\s+(?:"[^"]*"|'[^']*'|[^'">])*>/ig) || []) {
    const a=attrs(tag);
    const key=(a.property || a.name || '').toLowerCase();
    if (key && a.content && !m[key]) m[key]=a.content;
    if (/(?:^|\s)canonical(?:\s|$)/i.test(a.rel || '') && a.href) m.canonical=a.href;
  }
  const ids=[];
  for (const ref of [m['og:url'],m.canonical].filter(Boolean)) {
    const identity=postLink(/^\/(?!\/)/.test(ref)?IG+ref:ref);
    if (!identity || identity.share || (!post.share && identity.code!==post.code) || (ids.length && ids[0].code!==identity.code)) return {};
    ids.push(identity);
  }
  const desc=clean(m['og:description'] || m.description || m['twitter:description']);
  const by=byline(desc);
  if (post.share && ids.length<2) return {};
  const ld=structuredCard(html.slice(0,1600000),post.share ? ids[0].code : post.code);
  if (!ids.length && !ld.user && !ld.caption && !ld.image && !(finalPost && finalPost.code===post.code && by.user)) return {};
  const rawTitle=clean(m['og:title'] || m['twitter:title']);
  const author=clean(m['twitter:title']).match(/\(@([\w.]{1,30})\)\s*(?:[•·|].*)?$/);
  const explicit=rawTitle.match(/^(?:.*?\()?@([\w.]{1,30})\)?\s+(?:on Instagram|• Instagram)/i);
  const username=ids.map(p=>p.user).find(Boolean) || ld.user || by.user ||
    userFrom(m['twitter:creator']) || userFrom(m['article:author']) || userFrom(m.author) || (author && author[1]) ||
    (explicit && explicit[1]) || post.user;
  let caption=author && !m['og:title'] ? '' : captionOf(rawTitle);
  if (!caption || caption===rawTitle && by.caption) caption=by.caption || '';
  if (!caption && /instagram/i.test(desc) && /[:：]\s*["“「]/.test(desc)) caption=captionOf(desc);
  if (ld.caption && (!caption || (/…$|\.\.\.$/.test(caption) && ld.caption.startsWith(caption.slice(0,-3))))) caption=ld.caption;
  const image=[m['og:image:secure_url'],m['og:image'],m['og:image:url'],m['twitter:image'],m['twitter:image:src'],ld.image].map(coverURL).find(Boolean);
  return {user:username,caption,image};
}

async function readPublic(item) {
  let target=item;
  try {
    for (let hop=0;hop<2;hop++) {
      const url=target.share || hop ? target.url : IG+'/'+target.kind+'/'+target.code+'/';
      const req=new Request(url);
      req.timeoutInterval=5;
      req.headers={'Accept':'text/html','Accept-Language':'en-US,en;q=0.8'};
      let next=null;
      req.onRedirect=redirect=>{next=redirect.url;return null;};
      let text='';
      try { text=await req.loadString(); } catch (_) { if (!next) return {}; }
      const r=req.response || {};
      if (next || (r.statusCode>=300 && r.statusCode<400)) {
        const loc=next || (r.headers && (r.headers.Location || r.headers.location)) || '';
        const resolved=postLink(/^\/(?!\/)/.test(loc)?IG+loc:loc);
        if (!resolved || resolved.share || (!target.share && target.code!==resolved.code) || resolved.url===url) return {};
        target=resolved;
        continue;
      }
      if (r.statusCode!==200) return {};
      const finalPost=postLink(r.url || url);
      if (!finalPost || (finalPost.share && !target.share) || (!target.share && target.code!==finalPost.code)) return {};
      const meta=cardFromHTML(text,finalPost,finalPost);
      meta.user=meta.user || finalPost.user || target.user;
      return meta;
    }
  } catch (_) { /* No retries on login pages, timeouts or access restrictions. */ }
  return {};
}

async function fetchCover(url, check = coverURL) {
  if (!check(url)) return null;
  try {
    const request=new Request(url);
    request.timeoutInterval=5;
    request.onRedirect=()=>null;
    const image=await request.loadImage();
    const response=request.response || {};
    if (response.statusCode!==200 || !check(response.url || url) ||
        !image || !image.size || Math.min(image.size.width,image.size.height)<120) return null;
    return resizeCover(image);
  } catch (_) { return null; }
}

function rich(text) {
  const parts = [];
  let chunk = '';
  for (const symbol of text) {
    if (chunk.length + symbol.length > 2000) {
      parts.push({type:'text',text:{content:chunk}});
      chunk = '';
    }
    chunk += symbol;
  }
  if (chunk) parts.push({type:'text',text:{content:chunk}});
  return parts;
}

function pageBody(url, title, note, fileID) {
  const properties = {[configData.fields.title]:{title:rich(title.trim())},[configData.fields.link]:{url}};
  if (note.trim()) properties['topic & 备注'] = {rich_text:rich(note)};
  if (fileID) properties[configData.fields.cover] = {files:[{name:FILE,type:'file_upload',file_upload:{id:fileID}}]};
  return {parent:{type:'data_source_id',data_source_id:configData.id},properties};
}

function sameID(a,b) {
  return String(a || '').replace(/-/g,'').toLowerCase() === String(b || '').replace(/-/g,'').toLowerCase();
}
function safeMessage(e) {
  return String(e && e.message || '操作未完成，请检查输入。')
    .replace(/(?:ntn_|secret_|Bearer\s+)[\w.-]+/ig,'[已隐藏]').slice(0,220);
}
async function notion(token, path, body, file) {
  const creating = path === 'pages';
  const stage = creating ? '创建卡片' : path.startsWith('pages/') ? '核对卡片' :
    path.startsWith('file_uploads') ? '上传封面' : '验证绑定';
  const req = new Request('https://api.notion.com/v1/' + path);
  req.method = body || file ? 'POST' : 'GET';
  req.timeoutInterval = 20;
  req.onRedirect = () => null;
  const headers = {'Authorization':'Bearer ' + token,'Notion-Version':VERSION};
  if (body) {
    headers['Content-Type'] = 'application/json';
    req.body = JSON.stringify(body);
  }
  req.headers = headers;
  if (file) req.addFileDataToMultipart(file, 'image/jpeg', 'file', FILE);
  let data;
  try { data = JSON.parse(await req.loadString()); } catch (_) { /* 仍检查 HTTP 状态 */ }
  const status = req.response && req.response.statusCode;
  if (status >= 200 && status < 300 && data && data.id) return data;
  const info = {
    400:'请检查数据库字段、输入内容和图片格式。',
    401:'请在 Scriptable 里重新绑定有效的令牌。',
    403:'请检查集成的「读取内容」与「插入内容」权限。',
    404:'请确认目标数据库已连接到该集成。',
    413:'图片太大，请移除或换一张封面。',
    429:'请求过于频繁，请稍后重试。'
  }[status];
  const code = data && /^[a-z_]+$/.test(data.code || '') ? ' · ' + data.code : '';
  const label = stage + (status ? ' · HTTP ' + status + code : ' · 未收到响应');
  const err = Error(label + '\n' + (info || '未能确认结果，请检查网络。'));
  err.uncertain = creating && !(status >= 400 && status < 500 && status !== 408);
  throw err;
}

function resizeCover(image) {
  const scale = Math.min(1, 1280 / Math.max(image.size.width, image.size.height));
  const w = Math.max(1, Math.round(image.size.width * scale));
  const h = Math.max(1, Math.round(image.size.height * scale));
  const ctx = new DrawContext();
  ctx.size = new Size(w,h);
  ctx.respectScreenScale = false;
  ctx.drawImageInRect(image,new Rect(0,0,w,h));
  return ctx.getImage();
}

async function uploadImage(token, image) {
  const file = Data.fromJPEG(image);
  if (!file) throw Error('无法读取封面，请换图或移除。');
  const upload = await notion(token,'file_uploads',{mode:'single_part',filename:FILE,content_type:'image/jpeg'});
  if (!/^[0-9a-f-]{32,36}$/i.test(upload.id)) throw Error('未取得上传编号。');
  const sent = await notion(token,'file_uploads/' + upload.id + '/send',null,file);
  if (sent.status !== 'uploaded') throw Error('封面上传尚未完成，未创建卡片。');
  return upload.id;
}

function textValue(runs) {
  return (runs || []).map(r => r.plain_text || (r.text && r.text.content) || '').join('');
}

async function save(d,token) {
  if (!token) throw Error('离线预览不能写入 Notion。');
  const notes = d.note.trim();
  const title = d.title.trim();
  let fileID=null;
  if (d.cover) {
    try { fileID=await uploadImage(token,d.cover); }
    catch (_) { d.coverFailed=true; }
  }
  const page = await notion(token,'pages',pageBody(d.url,title,notes,fileID));
  // 一旦 Notion 返回页面 ID，只做只读核对。核对失败也不再次创建。
  const result = {id:page.id,verified:false,detail:''};
  if (!/^[0-9a-f-]{32,36}$/i.test(page.id)) {
    result.detail = '页面编号格式异常，请打开数据库确认。';
    return result;
  }
  result.url = 'https://www.notion.so/' + page.id.replace(/-/g,'');
  try {
    const p = await notion(token,'pages/' + page.id);
    const props = p.properties || {};
    const missing = [];
    if (!sameID(p.id,page.id) || !sameID(p.parent && p.parent.data_source_id,configData.id) || p.in_trash) missing.push('目标库');
    if ((props[configData.fields.link] || {}).url !== d.url) missing.push('帖子链接');
    if (textValue((props[configData.fields.title] || {}).title) !== title) missing.push('标题');
    if (notes && textValue((props['topic & 备注'] || {}).rich_text) !== notes) missing.push('备注');
    if (fileID && !((props[configData.fields.cover] || {}).files || []).length) missing.push('封面图');
    result.verified = !missing.length;
    if (missing.length) result.detail = '请核对' + missing.join('、') + '。';
  } catch (e) { result.detail = safeMessage(e); }
  return result;
}

async function message(title, body) {
  const a = new Alert();
  a.title = title;
  a.message = body;
  a.addAction('好');
  await a.presentAlert();
}

function resolveFields(properties) {
  const names = Object.keys(properties || {});
  function pick(type, preferred, label) {
    const options = names.filter(k=>properties[k].type===type);
    const name = preferred.find(k=>options.includes(k)) || (options.length===1 && options[0]);
    if (!name) throw Error('请在目标库中确认'+label+'，然后重新绑定。');
    return name;
  }
  return {
    title:pick('title',[],'标题列'),
    link:pick('url',['帖子链接','Instagram 链接'],'URL 列「帖子链接」'),
    cover:pick('files',['封面图','封面'],'文件与媒体列「封面图」')
  };
}

async function bind() {
  const a = new Alert();
  a.title = '绑定 Notion';
  a.message = '请从「管理数据源」复制数据源 ID，并填写已连接该库的内部集成令牌。验证通过后保存在 Scriptable 钥匙串。';
  a.addTextField('数据源 ID',configData?.id || '');
  a.addSecureTextField('Notion 令牌', '');
  a.addAction('验证并绑定');
  a.addCancelAction('取消');
  if (await a.presentAlert() !== 0) return false;
  const id = a.textFieldValue(0).trim();
  const token = a.textFieldValue(1).trim().replace(/^Bearer\s+/i,'');
  if (!validID(id)) throw Error('请填写数据源 ID，不能使用数据库链接。');
  if (!token || /\s/.test(token)) throw Error('请输入有效的 Notion 令牌。');
  const ds = await notion(token, 'data_sources/' + id);
  if (!sameID(ds.id,id)) throw Error('返回的数据源不匹配，未更改绑定。');
  const fields=resolveFields(ds.properties);
  if (ds.properties['topic & 备注']?.type !== 'rich_text') throw Error('请在目标库中添加文本列「topic & 备注」后再绑定。');
  const data={id,token,fields};
  Keychain.set(KEY,JSON.stringify(data));
  configData=data;
  return true;
}

function summary(d) {
  return [d.title,d.note,d.url].filter(Boolean).join('\n\n');
}

async function showEditor(item,token,sharedImage) {
  const meta = token ? (item.tt ? await readTikTok(item) : await readPublic(item)) : {};
  const source=meta.item || item;
  const title=item.tt ? TT.title({...source,shared:item.shared},meta) : makeTitle(item,meta);
  const d = {title,note:'',url:source.url,cover:null,coverFailed:false};
  if (sharedImage) {
    try { d.cover=resizeCover(sharedImage); } catch (_) {}
  }
  for (;;) {
    const a = new Alert();
    a.title = token ? '收藏到 Notion' : '离线预览';
    a.message = !token ? '示例内容，不会写入 Notion。' :
      (d.cover || meta.image) ? '已识别封面' : '未取得封面，将无图保存。';
    // 原生弹窗默认选中第一个输入框，先放备注。
    a.addTextField('topic & 备注（可选）',d.note);
    a.addTextField('标题',d.title);
    a.addAction(token ? '保存' : '完成');
    a.addCancelAction('取消');
    const choice=await a.presentAlert();
    if (choice!==0 || !token) return;
    d.note=a.textFieldValue(0);
    d.title=a.textFieldValue(1).trim();
    if (!d.title || d.title.length>1800 || d.note.length>12000) {
      await message('请检查输入','标题必填，最多 1800 个字符。备注最多 12000 个字符。');
      continue;
    }
    if (!d.cover && meta.image) {
      d.cover=await fetchCover(meta.image,item.tt ? TT.cover : coverURL);
      d.coverFailed=!d.cover;
    }
    let result;
    try { result=await save(d,token); }
    catch (e) {
      const warn = new Alert();
      warn.title = e.uncertain ? '保存结果未知' : '未保存';
      warn.message = safeMessage(e) + (e.uncertain ? '\n请先检查 Notion，避免重复收藏。' : '');
      if (!e.uncertain) warn.addAction('返回编辑');
      warn.addAction('复制内容');
      warn.addCancelAction('关闭');
      const op=await warn.presentAlert();
      if (!e.uncertain && op===0) continue;
      if (op>=0) Pasteboard.copyString(summary(d));
      return;
    }
    if (!result.verified) {
      const r=new Alert();
      r.title='卡片已创建，请勿重复保存';
      r.message=result.detail + (d.coverFailed ? '\n本次未附封面。':'');
      if (result.url) r.addAction('复制卡片链接');
      r.addCancelAction('完成');
      if (await r.presentAlert()===0 && result.url) Pasteboard.copyString(result.url);
    } else if (d.coverFailed) {
      await message('已保存，未附封面','图片下载或上传失败。标题、链接和填写的备注已核对。');
    } else if (args.shortcutParameter && typeof Script.setShortcutOutput==='function') {
      Script.setShortcutOutput('已保存到 Notion');
    }
    return;
  }
}

async function manualLink() {
  const a = new Alert();
  a.title = '粘贴帖子链接';
  a.message = '支持 Instagram 和 TikTok，可直接从分享菜单运行。';
  a.addTextField('Instagram 或 TikTok 链接','');
  a.addAction('继续');
  a.addCancelAction('取消');
  if (await a.presentAlert() !== 0) return null;
  const link = parseShare([a.textFieldValue(0)]);
  if (!link) throw Error('请分享一条 Instagram 帖子、Reel 或 TikTok 视频、图文帖的链接。');
  return link;
}

async function main() {
  const param = args.shortcutParameter;
  const parts = [].concat(args.urls || [], args.plainTexts || [], param || []).filter(v => typeof v === 'string' && v.trim());
  const image = (args.images || [])[0];
  let item = parseShare(parts);
  if (Keychain.contains(KEY)) {
    try {
      const data=JSON.parse(Keychain.get(KEY));
      if (validID(data?.id) && typeof data.token==='string' && data.token && data.fields?.title && data.fields?.link && data.fields?.cover) configData=data;
    } catch (_) { /* Unreadable settings can be replaced through first-run binding. */ }
  }
  const bound=!!configData;
  if (!item && (parts.length || image || config.runsInActionExtension)) {
    item = await manualLink();
    if (!item) return;
  }
  if (!item) {
    const home=new Alert();
    home.title=APP;
    home.message=bound ? '已绑定 Notion' : '绑定后，从 Instagram 或 TikTok 的系统分享菜单收藏。';
    home.addAction(bound ? '粘贴链接收藏' : '绑定 Notion');
    home.addAction(bound ? '设置' : '离线预览');
    home.addCancelAction('取消');
    const op=await home.presentAlert();
    if (op<0) return;
    if (op===1) {
      if (bound) {
        const settings=new Alert();
        settings.title=APP;
        settings.addAction('离线预览');
        settings.addAction('重新绑定');
        settings.addDestructiveAction('解除本机绑定');
        settings.addCancelAction('取消');
        const s=await settings.presentAlert();
        if (s<0) return;
        if (s===1) { if (await bind()) await message('已更新绑定','已连接 Notion。'); return; }
        if (s===2) { Keychain.remove(KEY); return; }
      }
      return await showEditor(parseShare(['一个镜头讲完一个故事',IG+'/demo.creator/reel/Example/']),null,null);
    }
    if (!bound) {
      if (await bind()) await message('已绑定 Notion','可以从 Instagram 或 TikTok 的分享菜单运行 '+APP+'。');
      return;
    }
    item=await manualLink();
    if (!item) return;
  }
  if (!configData && !(await bind())) return;
  const token=configData.token;
  if (!token) throw Error('请先绑定 Notion。');
  await showEditor(item,token,image);
}

try { await main(); }
catch (err) { await message(APP + ' · 未完成',safeMessage(err)); }
Script.complete();
