/*
 * 皐月ノPROJECT · 全站配置
 * 顶栏栏目、栏目 slug、栏目类型与站点信息都只在这里登记。
 * 保持 "window.SATSUKI_SITE = { ... };" 的 JSON 数据格式；
 * 修改后执行 python tools/build.py，让静态页面同步更新。
 */
window.SATSUKI_SITE = {
  "siteName": "皐月ノPROJECT",
  "tagline": "把微小的制作，收进一页晴空。",
  "basePath": "/satsuki-no-project",
  "githubUser": "satsuki-nozomu",
  "repoName": "satsuki-no-project",
  "repoUrl": "https://github.com/satsuki-nozomu/satsuki-no-project",
  "pagesUrl": "https://satsuki-nozomu.github.io/satsuki-no-project/",
  "defaultRoute": "project-intro",
  "copyrightYear": 2026,
  "nav": [
    {
      "slug": "project-intro",
      "label": "项目介绍",
      "type": "intro",
      "icon": "book",
      "code": "START",
      "description": "认识这座小站，以及它正在收集的每一件小事。",
      "dataFile": "data/intro.js",
      "dataGlobal": "SATSUKI_INTRO"
    },
    {
      "slug": "games",
      "label": "小游戏",
      "type": "cards",
      "icon": "gamepad",
      "code": "GAME",
      "palette": "sky",
      "description": "用几分钟的巧思，换一段轻松的游戏时间。",
      "dataFile": "data/games.js",
      "dataGlobal": "SATSUKI_GAMES"
    },
    {
      "slug": "tools",
      "label": "小工具",
      "type": "cards",
      "icon": "compass",
      "code": "TOOL",
      "palette": "pine",
      "description": "在浏览器里直接运行的计算小工具。",
      "dataFile": "data/tools.js",
      "dataGlobal": "SATSUKI_TOOLS"
    },
    {
      "slug": "hap-projects",
      "label": "hap项目",
      "type": "cards",
      "icon": "cube",
      "code": "HAP",
      "palette": "amber",
      "description": "在 DSH 辅助下打包的 HarmonyOS 应用安装包（HAP）。",
      "dataFile": "data/hap-projects.js",
      "dataGlobal": "SATSUKI_HAP_PROJECTS"
    }
  ]
};
