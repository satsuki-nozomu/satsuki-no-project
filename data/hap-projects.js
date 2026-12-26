/*
 * 皐月ノPROJECT · hap项目栏目
 * 这里的 hap项目指用户制作的 HarmonyOS 系统安装包（HAP）。
 * 当前只有 ebookreader 一个真实项目；新增条目时在 cards 数组里追加同结构对象。
 * slug 仅使用小写英文、数字和连字符；externalUrl 为空时不显示外链按钮。
 */
window.SATSUKI_HAP_PROJECTS = {
  "eyebrow": "HAP PROJECTS · 03",
  "headline": "把好用的工具，装进一枚鸿蒙 HAP。",
  "intro": "这里收录我制作的 HarmonyOS 应用安装包（HAP）。每个项目都有自己的静态详情页，并可直接前往 GitHub 查看源码、发行说明与安装包。",
  "note": "“hap项目”收录面向 HarmonyOS 的应用安装包；安装前请先阅读仓库中的签名与侧载说明。",
  "cards": [
    {
      "slug": "ebookreader",
      "title": "みゃー姉 — 本地电子书阅读器",
      "status": "已完成",
      "year": "2026",
      "palette": "amber",
      "summary": "基于 HarmonyOS NEXT 与 ArkTS 的本地电子书阅读器，支持 EPUB、TXT 等格式；最新版 v1.4.0 带来离线手册、阅读统计与 BGM。",
      "tags": [
        "HarmonyOS",
        "HAP",
        "电子书"
      ],
      "body": [
        "“みゃー姉”是一款基于 HarmonyOS NEXT、Stage 模型与 ArkTS / ArkUI 的本地电子书阅读器。它支持导入 EPUB、TXT 等多种格式，把书架、阅读进度、书签与批注保存在应用本地。",
        "当前 v1.4.0 版本支持按字符锚点恢复阅读进度、有效阅读计时、统计图表、本地 BGM 与《食用指北》离线手册，并保留文件夹分组、阅读主题与 TXT 转换等能力。应用不申请网络权限，也没有广告或统计上报。"
      ],
      "notesTitle": "版本与安装",
      "notes": [
        "当前版本为 v1.4.0；最终 HAP 位于仓库 dist/ebookreader-entry-default-unsigned.hap。",
        "构建产物是未签名 HAP，安装前需要在 DevEco Studio 配置签名，或使用调试助手完成自动签名。",
        "应用面向 HarmonyOS NEXT，最低兼容 API 12；当前交付尚未在真机或模拟器上完成安装验证。"
      ],
      "externalUrl": "https://github.com/satsuki-nozomu/ebookreader",
      "entryNote": "项目源码、发行说明与 HAP 安装包都在 GitHub 仓库中；当前 HAP 未签名，请先阅读仓库说明并完成签名再安装。"
    }
  ]
};
