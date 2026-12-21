# PostClip

在桌面版 Chrome 或 Brave 中，把 Instagram 帖子和 Reels 的标题、链接和封面保存到自己的 Notion 数据库。自动标题使用「账户名: 正文」格式，例如 `chrismansour__: Throwback 12k followers from this one video😂`。读不到账户名时只填写正文。收藏时可以直接编辑标题、预览封面，也可以顺手写下对帖子的分析。

[下载 PostClip v1.3.1 安装包](https://github.com/karikwang/PostClip/raw/refs/heads/main/PostClip-1.3.1.zip) · [历史发布记录](https://github.com/karikwang/PostClip/releases)

## 安装

1. 下载并解压安装包，将含有 `manifest.json` 的 `PostClip` 文件夹放到长期保留的位置。
2. 在 Chrome 打开 `chrome://extensions`，或在 Brave 打开 `brave://extensions`，开启「开发者模式」。
3. 点「加载已解压的扩展程序」，选择 `PostClip` 文件夹。工具栏中的扩展名称为「网页收藏到 Notion」。

更新旧版时，请把新版文件覆盖到原先加载的文件夹，再点「重新加载 ↻」，即可沿用已有的 Notion 绑定。

## 第一次收藏

1. 在自己的 Notion 数据库准备标题、URL 和文件与媒体三种属性。数据库含有多个 URL 或文件属性时，将目标列分别命名为「Instagram 链接」和「封面」。
2. 创建自己的 Notion 内部集成，开启读取内容和插入内容权限，并在目标数据库的「连接」中添加该集成。在「管理数据源」里复制目标数据源 ID。
3. 打开一条 Instagram 帖子或 Reel，点 PostClip，在「绑定 Notion 数据库」中填入自己的集成令牌和数据源 ID，点「验证并绑定」。
4. 在左侧编辑标题和备注，在右侧确认封面，点右上角的「保存到 Notion」。保存成功后可以直接打开卡片。

如果想在收藏时写分析，请在数据库里准备一个名为 `topic & 备注` 的文本属性。已有这一列就可以直接使用，无需重新绑定。备注支持换行，留空时即使数据库没有这一列，也可以照常收藏。

安装包内的 `安装与使用.html` 可以直接打开，也可以从扩展的绑定设置进入。绑定信息存放在当前浏览器的扩展存储中。
