const el = id => document.getElementById(id);
const key = location.hash.slice(1);
const notesProperty = 'topic & 备注';
let dirty=false, cachedCover;
let draft, config, feishuConfig, localURL, saving=false, binding=false, mode='notion';
const selected=()=>PC.modes[mode];
const ready=()=>selected().every(k=>k==='notion'?config:feishuConfig);
const status=msg=>{el('status').textContent=msg;};

function defaultTitle(draft) {
  const title = draft.title || draft.url;
  const url = new URL(draft.url);
  const postPath = url.pathname.match(/^\/(?:([\w.]{1,30})\/)?(?:p|reels?|tv)\/[\w-]+\/?$/i);
  const isPost = /(^|\.)instagram\.com$/i.test(url.hostname) && (draft.reel || postPath);
  if (!isPost) return title;

  // Instagram localizes the byline, while the caption can itself contain quotes and colons.
  const username = draft.username || postPath?.[1];
  const text = (draft.title || '').trim();
  const wrapper = /^([^\r\n]*?)[:：]\s*(["“„”«‹‘「『])/u.exec(text);
  let caption = text;
  if (wrapper && /instagram/i.test(wrapper[1])) {
    const endings = {'"':'"', '“':'”', '„':'“”', '”':'”', '«':'»', '‹':'›', '‘':'’', '「':'」', '『':'』'};
    if (endings[wrapper[2]].includes(text.slice(-1))) {
      caption = text.slice(wrapper[0].length, -1).trim();
    }
  }
  caption = caption.replace(/\s*[\r\n]\s*/gu, ' ');
  return [username, caption].filter(Boolean).join(': ') || draft.url;
}

async function api(c,path,method='GET',body) {
  const headers={'Authorization':'Bearer '+c.token,'Notion-Version':'2026-03-11'};
  if(body && !(body instanceof FormData)) {
    headers['Content-Type']='application/json';
    body=JSON.stringify(body);
  }

  let response, data;
  try {
    response=await fetch('https://api.notion.com/v1'+path,{method,headers,body,redirect:'error',signal:AbortSignal.timeout(22000)});
    data=await response.json();
  } catch (_) { throw PC.failure('Notion 未返回有效响应。',path==='/pages'); }
  if(!response.ok) {
    if(path==='/pages' && response.status===400 && data.message?.includes(notesProperty))
      throw Error('请检查「topic & 备注」文本列。');
    throw PC.failure('Notion HTTP '+response.status+'，请检查字段、授权和网络。',path==='/pages' && (response.status>=500 || response.status===408));
  }
  return data;
}
async function sendFeishu(url,access,body,upload) {
  const headers=access ? {Authorization:'Bearer '+access} : {};
  if (upload) {
    body=new FormData();
    for (const [k,v] of Object.entries(upload.parts)) body.append(k,v);
    body.append('file',upload.cover.file,upload.cover.name);
  } else if (body) {
    headers['Content-Type']='application/json';
    body=JSON.stringify(body);
  }
  const r=await fetch(url,{method:body?'POST':'GET',headers,body,credentials:'omit',redirect:'error',signal:AbortSignal.timeout(22000)});
  return {status:r.status,data:await r.json()};
}
function update() {
  const committed=draft?.results && Object.values(draft.results).some(v=>v.id||v.uncertain);
  const locked=saving||!!draft?.saved||!!committed;
  for(const id of ['notes','title']) el(id).readOnly=locked;
  el('choice').disabled=locked;
  const recoverFile=committed&&!draft.saved&&draft.hadLocalFile&&!cachedCover;
  el('file').disabled=locked && !(recoverFile&&!saving);
  for(const id of ['mode','ds','address','token','appId','secret','bind','forget']) el(id).disabled=locked||binding;
  el('heading').textContent=ready()?'收藏到 '+PC.labels[mode]:'收藏帖子';
  el('save').disabled=(recoverFile&&!el('file').files[0])||dirty||binding||saving||!ready()||!draft?.url||!!draft.saved||!(draft.tiktok||el('file').files[0]||el('choice').value);
  el('save').hidden=!!draft?.saved;
  el('forget').hidden=!config&&!feishuConfig;
  const remaining=selected().filter(k=>!draft?.results?.[k]?.id&&!draft?.results?.[k]?.uncertain);
  el('save').textContent=saving?'正在保存…':committed&&remaining.length===1?'仅重试'+PC.labels[remaining[0]]:'保存';
}
function preview(){
  if(localURL) URL.revokeObjectURL(localURL);
  const file=el('file').files[0];
  el('filename').textContent=file?.name || '预览';
  el('filename').title=file?.name || '';
  localURL=file ? URL.createObjectURL(file) : '';
  const url=localURL||el('choice').value;
  el('preview').hidden=!url;
  if(url) {
    if(!draft?.saved && !draft?.results && !saving) el('status').textContent='';
    el('preview').src=url;
  } else {
    el('preview').removeAttribute('src');
    if (draft?.tiktok && !saving && !draft.saved) el('status').textContent='本次不附封面，其他内容照常保存。';
  }
  update();
}
el('file').onchange=preview;
el('choice').onchange=()=>{el('file').value='';preview();};
el('preview').onerror=()=>{
  if(draft?.results) return;
  if (draft?.tiktok && !saving && !draft.saved && !localURL) {
    if (draft.frame && el('choice').value!==draft.frame) {
      el('choice').value=draft.frame;
      preview();
      el('status').textContent='原封面不可用，已切换到当前画面。';
    } else {
      el('choice').value='';
      preview();
      el('status').textContent='封面不可用，可直接保存或选择本地图片。';
    }
    return;
  }
  if(!saving && !draft?.saved) el('status').textContent='图片无法预览，请回到帖子重新读取封面，或选择本地图片。';
};
function sections(){
  el('notionGroup').hidden=el('mode').value==='feishu';
  el('feishuGroup').hidden=el('mode').value==='notion';
}
function showSettings(){
  dirty=false;
  el('mode').value=mode;
  el('ds').value=config?.id||'';
  el('address').value=feishuConfig?.address||'';
  el('appId').value=feishuConfig?.appId||'';
  el('secret').value=el('token').value='';
  el('secret').placeholder=feishuConfig?'留空沿用原密钥':'';
  el('token').placeholder=config?'留空沿用原令牌':'';
  el('binding').textContent=ready()?'当前保存到 '+PC.labels[mode]:'请先绑定保存位置。';
  sections();update();
}
const settingsChanged=()=>{
  dirty=true;
  sections();update();
  el('binding').textContent='请先验证并保存设置。收起设置可放弃本次更改。';
};
el('mode').onchange=settingsChanged;
for(const id of ['ds','token','address','appId','secret']) el(id).oninput=settingsChanged;
el('settings').ontoggle=()=>{
  if (!el('settings').open && dirty && !binding) showSettings();
};
el('bind').onclick=async()=>{
  if (saving||binding) return;
  binding=true;update();
  el('binding').textContent='正在检查授权和字段…';
  try {
    const m=el('mode').value;
    let c=config,f=feishuConfig;
    if(m!=='feishu'){
      c={token:el('token').value.trim().replace(/^Bearer\s+/i,'')||config?.token,id:el('ds').value.trim()};
      if(!c.token||!/^([a-f\d]{32}|[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12})$/i.test(c.id)) throw Error('请填写 Notion 令牌和数据源 ID。');
      const ds=await api(c,'/data_sources/'+c.id);
      if (ds.id.replace(/-/g,'').toLowerCase()!==c.id.replace(/-/g,'').toLowerCase()) throw Error('数据源不匹配。');
      const props=Object.values(ds.properties).filter(Boolean);
      const find=(type,names=[])=>names.map(n=>props.find(p=>p.type===type&&p.name===n)).find(Boolean)||
        (props.filter(p=>p.type===type).length===1&&props.find(p=>p.type===type));
      const title=find('title'),link=find('url',['帖子链接','Instagram 链接']),image=find('files',['封面图','封面']);
      if(!title||!link||!image) throw Error('请检查 Notion 的标题、帖子链接和封面图列。');
      Object.assign(c,{title:title.id,link:link.id,image:image.id,name:ds.title?.map(t=>t.plain_text).join('')||'Notion'});
    }
    if(m!=='notion'){
      const id=el('appId').value.trim();
      f=PC.baseConfig(el('address').value,id,el('secret').value || (id===feishuConfig?.appId?feishuConfig.secret:''));
      await PC.feishu(f,sendFeishu);
    }
    await chrome.storage.local.set({config:c||null,feishuConfig:f||null,mode:m});
    config=c;feishuConfig=f;mode=m;
    showSettings();el('settings').open=false;
    status('将保存到 '+PC.labels[mode]+'。');
  }catch(e){el('binding').textContent=e.message+' 原设置未更改。';}
  finally{binding=false;update();}
};
el('forget').onclick=async()=>{
  if(binding||saving||!confirm('清除当前浏览器的全部绑定？已收藏的内容不会被删除。'))return;
  await chrome.storage.local.remove(['config','mode','feishuConfig']);
  config=feishuConfig=null;mode='notion';showSettings();status('已清除本机绑定。');
};
function noteProperties(notes) {
  if (!notes.trim()) return {};
  // Keep each Notion text segment within 2000 UTF-16 units without splitting emoji.
  const rich_text = [];
  let content = '';
  for (const char of notes) {
    if (content.length + char.length > 2000) {
      rich_text.push({type:'text', text:{content}});
      content = '';
    }
    content += char;
  }
  rich_text.push({type:'text', text:{content}});
  if (rich_text.length > 100) throw Error('备注过长，请缩短后再保存。');
  return {[notesProperty]:{rich_text}};
}
async function getCover(){
  let blob=el('file').files[0];
  if(!blob && draft.frame && el('choice').value===draft.frame) {
    blob=await (await fetch(draft.frame)).blob();
  }
  if(!blob){
    const url=new URL(el('choice').value);
    const granted=await chrome.permissions.request({origins:[url.origin+'/*']});
    if(!granted) throw Error('读取封面需要此图片域名的权限，也可以选择本地图片。');
    const response=await fetch(url.href,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
    if(!response.ok) throw Error('封面下载失败，请换图或选本地图片。');
    blob=await response.blob();
  }
  const ext={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[blob.type];
  if(!ext||!blob.size||blob.size>=5000000) throw Error('请选择小于 5 MB 的 JPG、PNG 或 WebP 图片。');
  return {name:'cover.'+ext,size:blob.size,file:blob};
}
async function uploadCover(c,{name:filename,file:blob}){
  const upload=await api(c,'/file_uploads','POST',{filename,content_type:blob.type});
  const form=new FormData();form.append('file',blob,filename);
  const sent=await api(c,'/file_uploads/'+upload.id+'/send','POST',form);
  if(sent.status!=='uploaded')throw Error('图片尚未上传完成。');
  return {files:[{name:filename,type:'file_upload',file_upload:{id:upload.id}}]};
}
async function saveNotion(d,cover){
  const c=config;
  const properties=noteProperties(d.note),warnings=[];
  if (PC.platform(d.url)) {
    const ds=await api(c,'/data_sources/'+c.id);
    const v=PC.source(ds.properties[PC.sourceKey],d.url,warnings,true);
    if(v) properties[PC.sourceKey]=v;
  }
  if (cover) properties[c.image]=await uploadCover(c,cover);
  const page=await api(c,'/pages','POST',{parent:{type:'data_source_id',data_source_id:c.id},properties:{
    [c.title]:{title:[{text:{content:d.title}}]},[c.link]:{url:d.url},...properties
  }});
  if (!page.id) throw PC.failure('Notion 没有返回卡片编号。',true);
  return {id:page.id,url:page.url,warnings};
}
function renderResults(){
  const r=draft.results;
  const done=selected().filter(k=>r[k]?.id);
  const retry=selected().filter(k=>!r[k]?.id&&!r[k]?.uncertain);
  draft.saved=!retry.length;
  status(draft.message);
  el('save').hidden=!!draft.saved;
  for(const k of done) {
    const link=el(k==='notion'?'result':'fResult');
    if(/^https:\/\//.test(r[k].url||'')) {link.href=r[k].url;link.hidden=false;}
    link.textContent=k==='notion'?'打开 Notion':'打开飞书';
  }
}
async function save(){
  const title=el('title').value.trim(),note=el('notes').value;
  if(!title) throw Error('请填写标题。');
  // Request host permission directly within the user's click gesture.
  let cover=null;
  if(draft.results&&cachedCover) cover=cachedCover;
  else if (el('file').files[0]||el('choice').value) {
    try {cover=await getCover();}
    catch(e){throw Error(e.message+(draft.tiktok?' 可以选择「不保存封面」。':''));}
  } else if (!draft.tiktok) throw Error('请选择封面。');
  cachedCover=cover;
  draft.chosenCover=el('choice').value;
  draft.hadLocalFile=!!el('file').files[0];
  const d={title,note,url:draft.url};
  draft.notes=note;draft.editedTitle=title;
  draft.results=draft.results||{};
  draft.clientToken=draft.clientToken||crypto.randomUUID();
  draft.targetMode=mode;
  draft.destinations={notion:config?.id,feishu:feishuConfig?.address};
  const result=await PC.deliver(mode,draft.results,async k=>{
    if (k==='notion') return saveNotion(d,cover);
    const service=await PC.feishu(feishuConfig,sendFeishu);
    return service.create(d,cover,draft.clientToken);
  });
  draft.message=result.info;
  renderResults();
  if (!result.done.length&&!result.unknown.length) {
    delete draft.results;delete draft.targetMode;delete draft.clientToken;
  }
  try { await chrome.storage.session.set({[key]:draft}); }
  catch (_) {status(result.info+'\n未能缓存本次状态，请不要刷新后重复提交。');}
}
el('save').onclick=async()=>{
  if(dirty||saving||binding||draft?.saved||!ready())return;
  saving=true;update();status('正在保存…');
  try {await save();}catch(e){status(e.message);}finally{saving=false;update();}
};
async function init(){
  await chrome.storage.local.setAccessLevel?.({accessLevel:'TRUSTED_CONTEXTS'});
  draft=(await chrome.storage.session.get(key))[key];
  const data=await chrome.storage.local.get(['config','feishuConfig','mode']);
  config=data.config;feishuConfig=data.feishuConfig;
  mode=data.mode||'notion';
  if (draft?.targetMode) {
    mode=draft.targetMode;
    if (selected().some(k=>draft.destinations?.[k] !== (k==='notion'?config?.id:feishuConfig?.address))) {
      draft.saved=true;
      el('save').hidden=true;
      status(draft.message+'\n绑定已变化，请先核对原收藏。');return;
    }
  }
  showSettings();
  el('settings').open=!ready();
  if(!draft?.url){status(draft?.error||'请回到原网页重新点扩展。');return;}
  el('source').textContent=el('source').title=draft.url;
  el('title').value=draft.editedTitle||defaultTitle(draft).slice(0,1800);
  el('notes').value=draft.notes||'';
  const addFrame=()=>{if(draft.frame) el('choice').add(new Option('当前可见画面（截图）',draft.frame));};
  if(!draft.tiktok) addFrame();
  draft.urls.forEach((url,i)=>el('choice').add(new Option(draft.tiktok ? (i ? 'TikTok 备选图片' : 'TikTok 封面') : draft.reel ? 'Instagram Reel 封面' : '候选图片 '+(i+1),url)));
  if(draft.tiktok) {
    addFrame();
    el('choice').add(new Option('不保存封面',''));
  }
  if(!draft.tiktok && !draft.frame && !draft.urls.length)el('status').textContent=draft.reel
    ? 'Instagram 未返回这条 Reel 的封面。可重新打开帖子后再试，或选择本地封面。'
    : '当前页面没有可用的候选图片，请选本地封面。';
  if (draft.results && draft.chosenCover!==undefined) el('choice').value=draft.chosenCover;
  if (draft.results && draft.hadLocalFile && !draft.saved) {
    draft.message+='\n刷新后无法读取上次的本地图片，请重新选择同一张图片再重试。';
    el('choice').value='';
  }
  preview();if(draft.results) renderResults();else if(draft.saved){el("result").href=draft.saved;el("result").hidden=false;status("已保存到 Notion");}
}
init().catch(e=>el('status').textContent=e.message);
