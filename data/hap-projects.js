/*
 * 皐月ノPROJECT · hap项目栏目
 * 这里的 hap项目指在 DSH 辅助下打包的 HarmonyOS 系统安装包（HAP）。
 * 新增条目时在 cards 数组里追加同结构对象。
 * slug 仅使用小写英文、数字和连字符；externalUrl 为空时不显示外链按钮。
 */
window.SATSUKI_HAP_PROJECTS = {
  "eyebrow": "HAP PROJECTS · 03",
  "headline": "把好用的工具，装进一枚鸿蒙 HAP。",
  "intro": "这里收录在 DSH 辅助下打包的 HarmonyOS 应用安装包（HAP）。每个项目都有自己的静态详情页，并可直接前往 GitHub 查看源码、发行说明与安装包。",
  "note": "“hap项目”收录在 DSH 辅助下打包的 HarmonyOS 应用安装包；HAP 为未签名构建，安装前请先阅读仓库中的签名与侧载说明。",
  "cards": [
    {
      "slug": "ebookreader",
      "title": "みゃー姉 — 本地电子书阅读器",
      "status": "已完成",
      "year": "2026",
      "palette": "amber",
      "summary": "面向 HarmonyOS NEXT 的本地电子书阅读器：以文件夹和标签整理书库，支持多种电子书格式，并内置阅读统计、书签批注与本地背景音乐。",
      "tags": [
        "HarmonyOS",
        "HAP",
        "电子书"
      ],
      "body": [
        "“みゃー姉”是一款基于 HarmonyOS NEXT、Stage 模型与 ArkTS / ArkUI 的本地电子书阅读器。书籍与阅读数据全部保存在本机：应用不申请网络权限，不加载远程图片，不上传数据，也没有广告或统计上报。",
        "它支持导入 EPUB、TXT、HTML、Markdown、FB2、FBZ、CBZ 等格式，可通过书架、文件夹、标签与搜索整理书库；阅读时可调整字体、字号、主题与版式，使用目录、书签、全文搜索和不同颜色的批注。",
        "应用还提供有效阅读时长与字数统计、CSV / JSON 导出、本地背景音乐、TXT 转换与拆分，以及 JSON 备份与恢复。内置的《食用指北》使用手册也能像普通电子书一样阅读、搜索和批注。"
      ],
      "notesTitle": "安装与仓库",
      "notes": [
        "安装包、源代码与发行说明都发布在 GitHub 仓库，下载与兼容性说明以仓库中的 Releases 和 README 为准。",
        "HAP 为未签名构建，不能直接安装；请使用 DevEco Studio 完成签名，或通过调试助手自动签名后再安装。",
        "应用已在 HarmonyOS 手机上完成实机验证，面向 HarmonyOS NEXT。"
      ],
      "externalUrl": "https://github.com/satsuki-nozomu/ebookreader",
      "entryNote": "项目源码、发行说明与 HAP 安装包都在 GitHub 仓库中；未签名的 HAP 需先按仓库说明完成签名再安装。"
    }
  ]
};
