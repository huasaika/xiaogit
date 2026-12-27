import fs from "node:fs";
import { createHash } from "node:crypto";
const read = path => fs.readFileSync(path, "utf8");
const script = `
${read("github.mjs")}
globalThis.xiaogitStandalone = async url => {
  if (url === "/data.json") return ${read("public/data.json")};
  if (url === "/status") return {ready:false};
  const {pathname, searchParams} = new URL(url,"https://localhost");
  return github(pathname, searchParams);
};
${read("public/app.js")}
`;
const html = read("public/index.html")
  .replace('<link rel="stylesheet" href="/style.css" />',()=>'<style>'+read("public/style.css")+'</style>')
  .replace('<script src="/icons.js"></script>',()=>'<script>'+read("node_modules/lucide/dist/umd/lucide.min.js")+'</script>')
  .replace('<script type="module" src="/app.js"></script>',()=>'<script type="module">'+script.replaceAll('</script','<\\/script')+'</script>');
fs.mkdirSync("docs",{recursive:true});
const licenses = read("LICENSE")+"\n"+read("node_modules/lucide/LICENSE");
fs.writeFileSync("docs/index.html",html+"\n<!--\n"+licenses+"\n-->\n");
for (const file of ["docs/LICENSE.txt","dsh/LICENSE","workbuddy/LICENSE","workbuddy/skills/xiaogit/LICENSE"]) fs.copyFileSync("LICENSE",file);
fs.copyFileSync("node_modules/lucide/LICENSE","docs/lucide-LICENSE.txt");

fs.copyFileSync("docs/index.html","workbuddy/skills/xiaogit/xiaogit.html");
fs.copyFileSync("docs/lucide-LICENSE.txt","workbuddy/skills/xiaogit/lucide-LICENSE.txt");
const notice = html.split('<h2 id="noticeTitle">')[1].split('<div class="prefs" id="firstChoices">')[0]
  .replace(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g, "[$2]($1)")
  .replace(/<[^>]*>/g, "").split("\n").map(line => line.trim()).filter(Boolean);
fs.writeFileSync("NOTICE.md", "# "+notice.join("\n\n")+"\n");

// GitHub Pages PWA: preserve the original self-contained plugin document above.
const pwaHtml = html
  .replace('<title>小Git书 · 发现开源好物</title>', '<title>小Git书 · 非官方 PWA 版本</title>')
  .replace('aria-label="小Git书首页"', 'aria-label="小Git书非官方 PWA 首页"')
  .replace('</svg>\n      </a>', '</svg>\n        <span class="pwa-unofficial">非官方 PWA</span>\n      </a>')
  .replace('小Git书由 bigww41 维护，用于发现公开的 GitHub 项目。', '这是非官方小Git书 PWA 独立分支，由 huasaika 维护。原项目由 <a href="https://github.com/bigww41/xiaogit" target="_blank" rel="noopener noreferrer">bigww41/xiaogit</a> 维护，采用 MIT 开源协议。本版本不是原作者的官方发布，也不代表原作者。')
  .replace('<a href="https://github.com/bigww41/xiaogit/issues/new" target="_blank" rel="noopener noreferrer">内容举报与反馈</a>', '<a href="https://github.com/huasaika/xiaogit" target="_blank" rel="noopener noreferrer">本 PWA 分支</a>')
  .replace('initial-scale=1"', 'initial-scale=1, viewport-fit=cover"')
  .replace('</head>', `<meta name="theme-color" content="#ffffff">
    <link rel="manifest" href="./manifest-v2.webmanifest">
    <link rel="icon" type="image/png" href="./icons/icon-192.png">
    <link rel="apple-touch-icon" href="./icons/apple-touch-icon.png">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <style>${read("pwa/mobile.css")}</style>
  </head>`)
  .replace('<div class="account">', `<div class="account">
    <button id="pwaInstall" type="button" hidden>安装</button>
    <button id="pwaUpdate" type="button" hidden>更新</button>`)
  .replace('</body>', `<div id="pwaStatus" role="status" hidden></div>
    <script src="./pwa.js" defer></script>
  </body>`);
fs.writeFileSync("docs/index.html", pwaHtml+"\n<!--\n"+licenses+"\n-->\n");
fs.copyFileSync("pwa/manifest.webmanifest", "docs/manifest.webmanifest");
// New manifest URL bypasses a v1 service worker still serving the old identity.
fs.copyFileSync("pwa/manifest.webmanifest", "docs/manifest-v2.webmanifest");
fs.copyFileSync("pwa/check.html", "docs/pwa-check.html");
fs.copyFileSync("pwa/pwa.js", "docs/pwa.js");
fs.cpSync("pwa/icons", "docs/icons", { recursive: true });
const precache = ["index.html", "manifest.webmanifest", "manifest-v2.webmanifest", "pwa.js", ...fs.readdirSync("docs/icons").sort().map(x => "icons/"+x)];
const hash = createHash("sha256");
for (const path of precache) hash.update(path).update(fs.readFileSync("docs/"+path));
hash.update(read("pwa/sw.js"));
fs.writeFileSync("docs/sw.js", read("pwa/sw.js").replace("__BUILD_HASH__", hash.digest("hex").slice(0,16)));
