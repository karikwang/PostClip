# PostClip

看到值得研究的 Instagram 帖子、Reel 或 TikTok 视频、图文帖，可以在浏览器或 iPhone 上直接收藏到 Notion 或飞书多维表格，也可以一次保存到两边。

PostClip 会尝试获取封面，用「账号 ID + 正文」生成标题，并根据链接填写来源平台。保存前可以改标题，也可以顺手写下几句分析。

[下载浏览器扩展 1.5.0](https://github.com/karikwang/PostClip/releases/download/1.5.0/PostClip-1.5.0.zip) · [下载 iPhone 脚本 0.5](https://github.com/karikwang/PostClip/releases/download/1.5.0/PostClip-0.5.scriptable) · [历史发布记录](https://github.com/karikwang/PostClip/releases)

## 准备收藏表

浏览器和 iPhone 可以共用同一张表。首次使用时，在各自的设置里选好保存位置，之后每次收藏点一次「保存」即可。

| 字段名 | Notion | 飞书多维表格 |
| --- | --- | --- |
| Username&标题 | 标题 | 文本，也可命名为「标题」 |
| 帖子链接 | URL | 超链接或文本 |
| 封面图 | 文件与媒体 | 附件 |
| topic & 备注 | 文本 | 文本 |
| 来源平台 | 单选或文本 | 单选或文本 |

「来源平台」用单选时，先添加 `Instagram` 和 `TikTok` 两个选项。PostClip 只匹配已有选项，普通网页留空。旧表没有这一列也能继续用，历史记录不会改变。不写备注时，可以省略备注列。

## 绑定保存位置

### Notion

1. 在 [Notion 集成管理](https://www.notion.so/my-integrations) 创建内部集成，开启读取和插入内容权限，复制集成令牌。
2. 打开目标数据库，在「••• → 连接」中添加该集成。进入「管理数据源」，点目标数据源旁的「••• → 复制数据源 ID」。
3. 在 PostClip 里填写数据源 ID 和令牌。旧版的「Instagram 链接」和「封面」列也能识别。

### 飞书多维表格

1. 在[飞书开发者后台](https://open.feishu.cn/app)创建企业自建应用，找到 App ID 和 App Secret。
2. 申请获取字段信息 `base:field:read`、新增记录 `base:record:create` 和上传素材 `docs:document.media:upload` 权限。用知识库链接时，还要开通 `wiki:node:read`。按工作区要求发布应用并完成审批。
3. 打开目标多维表格，在右上角「•••」中找到「添加文档应用」，添加刚才的应用并授予编辑权限。开启高级权限的表还需检查应用对目标数据表和字段的访问权限。
4. 打开具体数据表，复制地址栏中含 `table=tbl…` 的完整网址。在 PostClip 里填上网址、App ID 和 App Secret。支持 `/base/` 和 `/wiki/` 链接，也可填写 `app_token/table_id`。

如果想同时保存到两边，请在设置里选择「同时保存到 Notion 和飞书」，分别完成绑定。浏览器将凭证保存在本机扩展存储中，iPhone 使用 Scriptable 钥匙串。请只在自己信任的设备上填写密钥。

## 在 Chrome 或 Brave 里收藏

1. 解压浏览器安装包，把含有 `manifest.json` 的 `PostClip` 文件夹放到长期保留的位置。
2. 在 Chrome 打开 `chrome://extensions`，或在 Brave 打开 `brave://extensions`。开启「开发者模式」，点「加载已解压的扩展程序」，选择上面的文件夹。
3. 打开单条帖子，点工具栏里的「PostClip · 网页收藏」。首次使用时，展开「保存位置与绑定」，选好目标，填好凭证后点「验证并保存设置」。
4. 左边改标题、写备注，右边确认封面，点右上角的「保存」。浏览器首次询问图片站点权限时，允许读取该站点即可上传封面。

从旧版升级时，把解压后的文件全部覆盖到原来加载的文件夹，包括新增的 `targets.js`，再到扩展管理页点「重新加载」，即可沿用已有的 Notion 绑定。

## 在 iPhone 上收藏

1. 安装 [Scriptable](https://scriptable.app/)，用它打开下载的 `PostClip-0.5.scriptable` 并添加脚本。
2. 在 Scriptable 里运行「PostClip 0.5」，点「设置保存位置」。如果已绑定，点「设置 → 切换保存位置」。公开版 0.4 的 Notion 绑定会自动读取。
3. 在 Instagram 或 TikTok 点分享，通过「更多」打开 iOS 系统分享菜单，选择「Run Script → PostClip 0.5」。光标先落在备注栏，写完点「保存」就好。也可以留空直接保存。

如果分享菜单没有传入链接，可以复制帖子链接，在 Scriptable 里运行脚本，点「粘贴链接收藏」。无需配置快捷指令。

## 关于封面和重试

建议先打开单条作品。部分帖子受登录状态或访问权限限制，可能读不到标题或封面。可以手动改标题，iPhone 和浏览器里的 TikTok 帖子都可以不带封面保存。想在 Notion 画廊看到缩略图，请在「布局 → 卡片预览」里选择保存封面的文件列。

同时保存时，两边分别上传封面并创建记录。如果只有一边成功，在同一张表单里点「仅重试…」即可补写失败的一边。如果提示「结果未知」，先打开对应的表核对。重新分享会开始一次新的收藏。
