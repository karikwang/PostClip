# PostClip

看到值得研究的 Instagram 帖子、Reel 或 TikTok 视频、图文帖，可以在浏览器或 iPhone 上直接收藏到自己的 Notion 数据库。PostClip 会尝试获取封面，用「账号 ID + 正文」生成标题。保存前可以改标题，也可以顺手写下几句分析。

[下载浏览器扩展 1.4.0](https://github.com/karikwang/PostClip/raw/refs/heads/main/PostClip-1.4.0.zip) · [下载 iPhone 脚本 0.4](https://github.com/karikwang/PostClip/raw/refs/heads/main/PostClip-0.4.scriptable) · [历史发布记录](https://github.com/karikwang/PostClip/releases)

## 准备 Notion 数据库

两个版本可以共用一个数据库，各自在首次使用时绑定一次。

1. 保留标题列，准备「帖子链接」（URL）、「封面图」（文件与媒体）和 `topic & 备注`（文本）。旧版的「Instagram 链接」和「封面」也能识别。只用浏览器且不写备注，可以省略文本列。
2. 在 [Notion 集成管理](https://www.notion.so/my-integrations) 创建内部集成，开启读取内容和插入内容权限，复制集成令牌。
3. 打开目标数据库，在右上角「••• → 连接」中添加该集成。进入「管理数据源」，点目标数据源旁的「••• → 复制数据源 ID」。绑定时请用这个 ID，直接粘贴数据库链接会验证失败。

## 在 Chrome 或 Brave 里收藏

1. 解压浏览器安装包，把含有 `manifest.json` 的 `PostClip` 文件夹放到长期保留的位置。
2. 在 Chrome 打开 `chrome://extensions`，或在 Brave 打开 `brave://extensions`。开启「开发者模式」，点「加载已解压的扩展程序」，选择上面的文件夹。
3. 打开一条 Instagram 或 TikTok 帖子，点工具栏里的「网页收藏到 Notion」。首次使用时，在「绑定 Notion 数据库」里填入集成令牌和数据源 ID，点「验证并绑定」。
4. 左边改标题、写备注，右边确认封面，点右上角的「保存到 Notion」。浏览器首次询问图片站点权限时，允许读取该站点即可上传封面。

如果从旧版升级，把解压后的文件全部覆盖到原来加载的文件夹，再到扩展管理页点「重新加载」，即可沿用已有的 Notion 绑定。

## 在 iPhone 上收藏

1. 安装 [Scriptable](https://scriptable.app/)，在 iPhone 上下载并用 Scriptable 打开 `PostClip-0.4.scriptable`，添加脚本。
2. 在 Scriptable 里运行「PostClip 0.4」，点「绑定 Notion」，填写数据源 ID 和集成令牌。也可以先点「离线预览」试用表单。
3. 在 Instagram 或 TikTok 点分享，通过「更多」打开 iOS 系统分享菜单，选择 Scriptable 的「Run Script → PostClip 0.4」。光标会先落在备注栏，写完点「保存」就好。不写备注也可以直接保存。

如果分享菜单没有传入链接，可以复制帖子链接，在 Scriptable 里运行脚本，点「粘贴链接收藏」。无需配置快捷指令。

## 关于封面

建议打开单条作品再收藏。部分帖子受登录状态或访问权限限制，可能读不到标题或封面。遇到这种情况，可以手动改标题，TikTok 帖子也可以不带封面保存。

想在 Notion 画廊看到缩略图，请在视图设置的「布局 → 卡片预览」里选择保存封面的文件列。

浏览器的绑定信息保存在本机扩展存储中，iPhone 的绑定信息保存在 Scriptable 钥匙串中。请妥善保管集成令牌。
