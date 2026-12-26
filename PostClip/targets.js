// Shared by the browser extension and the single-file Scriptable build.
const PC = (() => {
  const modes = {notion:['notion'], feishu:['feishu'], both:['notion','feishu']};
  const labels = {notion:'Notion',feishu:'飞书',both:'Notion 和飞书'};
  const sourceKey='来源平台', noteKey='topic & 备注';
  function platform(url) {
    const hit=/^https?:\/\/(?:[a-z0-9-]+\.)*(instagram|tiktok)\.com(?::\d+)?(?:[/?#]|$)/i.exec(url);
    return !hit ? '' : hit[1].toLowerCase()==='tiktok' ? 'TikTok' : 'Instagram';
  }
  function option(options,value) {
    return (options||[]).find(x=>x.name?.toLowerCase()===value.toLowerCase());
  }
  // Never create new choices as a side effect of saving a post.
  function source(field,url,warnings,notion) {
    const value=platform(url);
    if (!field || !value) return;
    if (field.type===(notion?'rich_text':1)) return notion ? {rich_text:[{type:'text',text:{content:value}}]} : value;
    if (field.type===(notion?'select':3)) {
      const found=option(notion ? field.select?.options : field.property?.options,value);
      if (found) return notion ? {select:found.id ? {id:found.id} : {name:found.name}} : found.name;
      warnings.push('请先在「来源平台」添加单选项 '+value+'，本条该列留空。');
    } else warnings.push('「来源平台」应为单选或文本，本条该列留空。');
  }
  function parseBase(input) {
    const s=input.trim();
    const url=/^https:\/\/((?:[a-z0-9-]+\.)*feishu\.cn)\/(base|wiki)\/([a-zA-Z0-9_-]+)\/?\?([^#\s]+)(?:#.*)?$/i.exec(s);
    if (url) {
      const table=/(?:^|&)table=(tbl[a-zA-Z0-9_-]+)(?:&|$)/.exec(url[4]);
      if (table) {
        const kind=url[2].toLowerCase();
        return {[kind]:url[3],table:table[1],address:'https://'+url[1]+'/'+kind+'/'+url[3]+'?table='+table[1]};
      }
    }
    const raw=/^([a-zA-Z0-9_-]+)[/\s]+(tbl[a-zA-Z0-9_-]+)$/.exec(s);
    if (raw) return {base:raw[1],table:raw[2],address:raw[1]+'/'+raw[2]};
    throw Error('请打开飞书多维表格的具体数据表，粘贴含 table=tbl… 的 /base/ 或 /wiki/ 网址。');
  }
  function baseConfig(input,id,secret) {
    const target=parseBase(input);
    if (!/^cli_[a-zA-Z0-9_-]+$/.test(id.trim()) || !secret.trim() || /\s/.test(secret.trim())) throw Error('请填写飞书自建应用的 App ID 和 App Secret。');
    return {...target,appId:id.trim(),secret:secret.trim()};
  }
  function schema(items) {
    function named(keys,types,fallback) {
      const f=keys.map(k=>items.find(x=>x.field_name===k)).find(Boolean);
      if (f) return types.includes(f.type) ? f : null;
      if (!fallback) return;
      const matches=items.filter(fallback);
      return matches.length===1 ? matches[0] : null;
    }
    const title=named(['Username&标题','标题','名称'],[1],f=>f.is_primary&&f.type===1&&![noteKey,sourceKey].includes(f.field_name));
    const link=named(['帖子链接','Instagram 链接','链接','URL'],[15,1],f=>f.type===15);
    const cover=named(['封面图','封面'],[17],f=>f.type===17);
    const note=named([noteKey,'备注'],[1]);
    const src=items.find(f=>f.field_name===sourceKey);
    const missing=[];
    if (!title) missing.push('标题（文本）');
    if (!link) missing.push('帖子链接（超链接）');
    if (!cover) missing.push('封面图（附件）');
    if (missing.length) throw Error('请检查飞书字段 '+missing.join('、')+'。');
    const chosen=[title,link,cover,note,src].filter(Boolean);
    if (new Set(chosen.map(f=>f.field_name)).size!==chosen.length)
      throw Error('请为标题、链接、封面和备注分别设置独立字段。');
    return {title,link,cover,note,src};
  }
  function failure(message,uncertain) {
    const err=Error(message);
    err.uncertain=!!uncertain;
    return err;
  }
  // The host is fixed. Never forward credentials to a URL supplied in a share.
  async function feishu(cfg,send) {
    const root='https://open.feishu.cn/open-apis/';
    let access;
    async function call(stage,route,body,upload,create=false) {
      let response;
      try { response=await send(root+route,access,body,upload); } catch (_) {}
      const status=response?.status, data=response?.data;
      if (status>=200 && status<300 && data?.code===0) return data;
      const code=Number.isInteger(data?.code) ? data.code : null;
      const unclear=create && (!status || status>=500 || status===408 || (status<400 && (code===null || [1254002,1254030,1255040].includes(code))));
      const hint=!status?'请检查网络。':!access?'请检查 App ID 和 App Secret。':
        [1254003,1254004,1254040,1254041].includes(code)?'请检查数据表网址和授权。':
        code===1254062?'请检查「来源平台」的单选项。':
        status===403 || [99991672,1254302,1254301,91403,1061004].includes(code)?'请检查应用权限和数据表编辑权限。':
        status===429?'请稍后再试。':'请检查字段类型及应用权限。';
      throw failure('飞书'+stage+'失败'+(code?'（'+code+'）':status?'（HTTP '+status+'）':'')+'。'+hint,unclear);
    }
    access=(await call('登录','auth/v3/tenant_access_token/internal',{app_id:cfg.appId,app_secret:cfg.secret})).tenant_access_token;
    if (typeof access!=='string'||!access) throw Error('未取得飞书访问凭证。');
    let base=cfg.base;
    if (cfg.wiki) {
      let node;
      try {node=(await call('读取知识库','wiki/v2/spaces/get_node?token='+encodeURIComponent(cfg.wiki))).data?.node;}
      catch(_) {throw Error('无法读取飞书知识库节点，请开通 wiki:node:read 并授权该节点，或填写 app_token/table_id。');}
      if (node?.obj_type!=='bitable'||!node.obj_token) throw Error('此知识库节点未关联多维表格。');
      base=node.obj_token;
    }
    const path='bitable/v1/apps/'+encodeURIComponent(base)+'/tables/'+encodeURIComponent(cfg.table);
    const all=[], pages=new Set();
    let next='';
    do {
      const data=(await call('读取字段',path+'/fields?page_size=100'+(next?'&page_token='+encodeURIComponent(next):''))).data;
      if (!Array.isArray(data?.items)) throw Error('无法读取飞书字段。');
      all.push(...data.items);
      if (!data.has_more) break;
      next=data.page_token;
      if (!next||pages.has(next)||pages.size>50) throw Error('飞书字段列表不完整。');
      pages.add(next);
    } while(next);
    const f=schema(all);
    async function create(d,cover,uuid) {
      const warnings=[];
      const fields={
        [f.title.field_name]:d.title,
        [f.link.field_name]:f.link.type===15 ? {link:d.url,text:d.url} : d.url
      };
      if (d.note.trim()) {
        if (!f.note) throw Error('飞书缺少「topic & 备注」文本列。请添加后重试，或清空备注。');
        fields[f.note.field_name]=d.note;
      }
      const v=source(f.src,d.url,warnings,false);
      if (v) fields[sourceKey]=v;
      if (cover) {
        const parts={file_name:cover.name,parent_type:'bitable_image',parent_node:base,size:String(cover.size)};
        const ret=await call('上传封面','drive/v1/medias/upload_all',null,{parts,cover});
        if (!ret.data?.file_token) throw Error('飞书未返回附件编号，未创建记录。');
        fields[f.cover.field_name]=[{file_token:ret.data.file_token}];
      }
      const ret=await call('新增记录',path+'/records?client_token='+encodeURIComponent(uuid),{fields},null,true);
      const id=ret.data?.record?.record_id;
      if (!id) throw failure('飞书未返回记录编号，请检查表格后再操作。',true);
      const url=cfg.address.startsWith('https://') ? parseBase(cfg.address).address+'&record='+encodeURIComponent(id) : '';
      return {id,url,warnings};
    }
    return {create,fields:f};
  }
  // Completed and ambiguous destinations are never posted a second time in this editor.
  async function deliver(mode,state,write) {
    const targets=modes[mode];
    const todo=targets.filter(k=>!state[k]?.id&&!state[k]?.uncertain);
    await Promise.all(todo.map(async k=>{
      try { state[k]=await write(k); }
      catch(e) { state[k]={error:e.message||'保存失败',uncertain:!!e.uncertain}; }
    }));
    const done=targets.filter(k=>state[k].id);
    const unknown=targets.filter(k=>state[k].uncertain);
    const retry=targets.filter(k=>!state[k].id&&!state[k].uncertain);
    const info=targets.map(k=>{
      const v=state[k];
      return labels[k]+(v.id?' 已保存'+(v.warnings?.length?' · '+v.warnings.join(' '):''):
        v.uncertain?' 结果未知，请先核对，勿重复保存。':' 未保存 · '+v.error);
    });
    return {done,unknown,retry,info:info.join('\n')};
  }
  return {modes,labels,sourceKey,platform,source,baseConfig,feishu,deliver,failure};
})();
