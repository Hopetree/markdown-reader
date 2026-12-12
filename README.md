# Markdown Reader（Manifest V3 扩展）

把本地 Markdown 文件拖进 Chromium 系浏览器，直接得到排版后的文档预览。预览包含 CommonMark/GFM 基础语法、代码高亮、任务列表、表格，以及 Mermaid 流程图/时序图/类图等增强。阅读器采用左（已打开文档 + 标题提纲）/ 右（正文）两栏布局。

- 版本：`0.1.2`（`manifest.json` 是唯一版本来源）
- 技术基线：Manifest V3、Vite 7、TypeScript 5.9（strict）、ESM
- 实际装载验证：Chromium 161.0.8214.0（Linux，`--load-extension`），扩展 ID `hcmeajonifhhomomnhcplcmhdkkojiek`
- GitHub Actions：已在 `main` push、`v0.1.0` tag 与 `v0.1.1` tag 上实际运行并通过；`v0.1.2` Release 附件为 `markdown-reader-0.1.2.zip`。

![Markdown 文件两栏预览](docs/screenshots/viewer.png)

![阅读器空状态（尚未打开文档时）](docs/screenshots/viewer-empty.png)

## 快速开始

```bash
npm ci
npm run build
# chrome://extensions -> 打开“开发者模式” -> “加载已解压的扩展程序” -> 选择 dist/
```

装载后：

1. 在扩展详情页打开 **“允许访问文件网址 / Allow access to file URLs”**。这是 Chrome 对 `file://` 的独立开关，不是扩展能自己申请的权限。
2. 把 `.md` 文件拖进阅读器页面，或直接打开磁盘上的 `.md` 文件；页面会被替换为阅读视图。
3. 也可以点击工具栏图标 → **打开阅读器**，在阅读器页面拖放文件或点击 **打开** 选择文件。打开后左侧会列出本标签页已打开的文档和标题提纲，右侧只显示正文；文件网址权限关闭时，阅读器仍可用这种方式工作。

## 功能验收矩阵

| 需求 | 实现位置 | 验证方式与结果 |
| --- | --- | --- |
| 拖入 Markdown 文件触发预览 | `manifest.json` 的 `content_scripts`（`file:///*`）；`src/content/index.ts`；`src/shared/url.ts` | 真实 Chromium 打开 `file:///.../scratch/sample.md`：`data-md-reader-processed=true`、`#md-reader-root` 存在、标题变为 `sample.md — Markdown Reader` |
| 阅读器页面拖放/选择文件 | `viewer.html`；`src/viewer/main.ts` | Playwright 驱动真实文件选择框与合成 `drop` 事件：均渲染出 `Dropped` / `Markdown Reader Test` 标题 |
| 预览态不再显示拖放框 | `viewer.html`；`src/viewer/main.ts`；`src/viewer/viewer.css` | 打开文档后 `#dropzone` 的 `hidden` 为 true、`#document-panel` 可见；只有关闭全部文档回到空状态时拖放框才重新出现 |
| 两栏布局：左侧顶部品牌/版本/操作 + 文档菜单 + 提纲 / 右侧正文 | `viewer.html`；`src/viewer/viewer.css`；`src/viewer/main.ts` | 真实 Chromium 1280×900：无顶栏；左栏 280px（24–304），正文 932px（324–1256），互不重叠；左栏顶部显示 `Markdown Reader v0.1.2`，`打开`/`设置` 为同一行成对按钮，`文件访问：开` 与按钮同排；≤900px 侧栏折到正文上方，内容占满宽度 |
| 已打开文档列表、切换与关闭 | `src/viewer/main.ts`；`src/viewer/viewer.css` | 连续打开 `sample.md`、`layout-b.md`：左侧计数 2、当前项高亮；点击列表切换正文与提纲；关闭当前项自动切到下一项；关闭最后一项回到空状态 |
| 标题提纲与跳转 | `src/viewer/outline.ts`；`src/viewer/main.ts`；`tests/outline.test.ts` | `sample.md` 提纲为 6 项（Markdown Reader Test / Lists / Table / Code / Flowchart / Quote）；点击 Code 后页面滚动且该项高亮；单测覆盖重复标题去重、空标题、Unicode |
| CommonMark/GFM 基础语法 | `src/renderer/markdown.ts`（marked 18） | `sample.md` 实际渲染出标题、粗斜体、行内代码、链接、嵌套列表、任务列表、表格、引用、代码块；截图见上 |
| 代码高亮 | `src/renderer/markdown.ts`（highlight.js `lib/common`） | 代码块带 `hljs language-ts` 类，内部有 6 个高亮 `span`；截图可见 TS 代码着色 |
| Mermaid 流程图 | `src/renderer/mermaid.ts`；`src/renderer/mermaid-entry.ts`；`src/renderer/shims/elkjs.ts` | `sample.md` 的 `flowchart TD` 渲染出 1 个 `<svg>`；额外测试 `sequenceDiagram`、`classDiagram`、`flowchart LR` 共 3 个 SVG，0 错误 |
| Mermaid 错误降级 | `src/renderer/mermaid.ts` | 故意写坏语法：显示中文提示 `图表错误：无法解析该图表，原始代码已保留。`，原始错误详情只写入控制台，并保留原始代码块，不抛出未捕获异常 |
| HTML 安全过滤 | `src/renderer/markdown.ts`（DOMPurify） | `<script>`、`onerror`、`javascript:` 链接测试：`window.__pwned` 为 false，脚本/事件属性/危险链接数量均为 0 |
| 设置：Mermaid 开关 | `options.html`；`src/options/main.ts`；`src/shared/settings.ts` | 取消勾选后 `chrome.storage.local.settings.mermaidEnabled=false`；Markdown 页显示“图表已在设置中关闭。”且 0 个 SVG；重新勾选恢复 |
| 设置：代码高亮开关 | 同上 | 选项页可切换并持久化；内容页按设置渲染 |
| 文件网址权限检测与降级 | `src/shared/file-access.ts`；`src/popup/main.ts`；`src/options/main.ts`；`src/viewer/main.ts` | 真实把 profile 的 `newAllowFileAccess` 改为 false 后重启：popup 显示 `文件网址访问：已关闭` 与启用按钮；file:// 页面保持原始文本；阅读器显示关闭提示，但拖放/选择仍能渲染 |
| Popup | `popup.html`；`src/popup/main.ts` | 实际打开：显示版本 `v0.1.2`、权限状态；`打开阅读器` 打开 `viewer.html`；`设置` 打开 `options.html` |
| Options | `options.html`；`src/options/main.ts` | 实际打开：权限卡片、两个渲染开关、存储说明、重置默认值、版本信息；切换写入 storage |
| Service worker 被回收后恢复 | `src/background/service-worker.ts`；`src/shared/message-handler.ts` | 通过 CDP `Target.closeTarget` 关闭 SW，再由 popup 发 `GET_STATUS` 自动拉起；返回 `v0.1.2` / `文件网址访问：已开启` |
| 首次安装 | `src/background/service-worker.ts` 的 `onInstalled` | 首次加载扩展时自动打开 `viewer.html?welcome=1`，显示欢迎说明 |
| 扩展更新 | 同 `onInstalled`（仅 `reason === 'install'` 才开欢迎页）；`settings.ts` 的 schema 版本 | 更新时不会覆盖已有设置；未实际执行“版本升级”场景，见“未执行/待确认” |
| 空文件/非 Markdown/超大文件 | `src/shared/file.ts`；`src/viewer/main.ts`；`src/content/index.ts` | 空文件：`“empty.md”是空文件。`；非 `.md`：提示仅支持 `.md`；>5MB：显示精确字节数与上限；内容脚本对超大文件保留原始文本 |
| 仅识别 `.md` | `src/shared/constants.ts`；`src/shared/url.ts`；`src/content/index.ts`；`src/viewer/main.ts` | 单测覆盖 `.md`/`.MD` 接受、`.markdown`/`.mdown`/`.mkd`/`.txt` 拒绝；真实 Chromium 打开 `bad.markdown`：无 `#md-reader-root`、无 `data-md-reader-processed`，保持原文 |
| 多文件拖放/选择 | `src/shared/file.ts`（`planMarkdownFiles`）；`src/viewer/main.ts`；`viewer.html` | 真实 Chromium 一次选择 `one.md`、`two.md`、`old.markdown`、`note.txt`：列表出现 2 项、当前为 `one.md`，状态提示已打开 2 个、另有 2 个未打开；合成 drop 两个 `.md`：计数从 2 变 4，当前为 `drop-a.md` |
| 图表/文档渲染异常 | `src/viewer/main.ts`；`src/shared/async.ts` | 真实 Chromium 注入 `querySelector`/`replaceChildren` 抛错：分别显示 `图表渲染失败，请刷新页面后重试。`、`无法显示该文档，请刷新页面后重试。`；关闭当前文档时强制 `replaceChildren` 抛错同样显示后者，`pageErrors` 为空 |
| 存储失败/消息失败 | `src/shared/settings.ts`；`src/shared/messages.ts` | 单元测试覆盖 `get`/`set` reject、非法消息、超时；调用方均有 `try/catch` 或 `{ok:false}` 返回 |
| 核心纯逻辑单测 | `tests/*.test.ts` | `npm test`：12 个文件、**93 tests passed** |
| 一条命令构建 | `scripts/build.mjs`；三个 Vite 配置 | `npm run build` 成功，`check-dist` 输出 `dist OK: 20 files, 6.01 MB` |
| 打包 | `scripts/zip.mjs` | `npm run zip` 生成 `artifacts/markdown-reader-0.1.2.zip`（约 1.54 MB，20 个文件） |
| CI 流水线 | `.github/workflows/ci.yml` | 本地静态测试校验触发条件、npm scripts、action SHA、Node 版本、版本不硬编码；`main` push run 48782241973 与 `v0.1.0` tag run 48783392683 均成功，后者产出 Release |

## 目录结构

```text
.
├── manifest.json                 # MV3 单一事实来源（版本、权限、入口、CSP）
├── package.json / package-lock.json
├── tsconfig.json
├── LICENSE
├── vite.pages.config.ts          # popup/options/viewer + background
├── vite.content.config.ts        # content script（IIFE）
├── vite.mermaid.config.ts        # 懒加载的 Mermaid 独立 bundle
├── src/
│   ├── background/service-worker.ts
│   ├── content/index.ts + content.css
│   ├── popup/main.ts + popup.css
│   ├── options/main.ts + options.css
│   ├── viewer/main.ts + viewer.css
│   ├── viewer/outline.ts         # 标题 id 与提纲生成（纯逻辑，可单测）
│   ├── renderer/
│   │   ├── markdown.ts           # marked + DOMPurify + highlight.js
│   │   ├── mermaid.ts            # 懒加载、逐图渲染、错误降级
│   │   ├── mermaid-entry.ts
│   │   ├── markdown.css
│   │   └── shims/elkjs.ts        # 排除 EPL/GPL 的 ELK
│   └── shared/                   # 常量、类型、zod 消息协议、设置、文件/URL 校验
├── tests/                        # vitest 单元测试（含 outline.test.ts）
├── scripts/                      # build/watch/zip/version/release/icons/check-dist
├── public/icons/                 # 16/32/48/128 PNG
├── docs/screenshots/             # 实际运行截图
└── .github/workflows/ci.yml
```

`dist/` 与 `artifacts/` 是构建产物，不入库。

## 技术基线

- **Manifest V3**：`background.service_worker` 为 `type: "module"`；无 `background.persistent`。
- **Vite + TypeScript**：`strict`、`noUncheckedIndexedAccess`、`noImplicitOverride`、`verbatimModuleSyntax` 等；`tsc --noEmit` 通过。
- **ESM**：页面与 background 使用 ES module；MV3 的 content script 不能是 ESM，因此 content 单独打成 IIFE，运行时再用 `import(chrome.runtime.getURL('mermaid.js'))` 懒加载 Mermaid。
- **Manifest 单一事实来源**：`manifest.json` 同时被 Vite 复制进 `dist/`、被 `zip.mjs` 读取版本、被 `check-tag-version.mjs` 校验 tag；workflow 不写版本常量。
- **三个 bundle**：页面/background、content、Mermaid 分开，避免把 5.6MB 的 Mermaid 塞进每个 file:// 页面首屏。

## 脚本

| 脚本 | 作用 |
| --- | --- |
| `npm ci` | 按锁文件安装精确版本 |
| `npm run dev` | 三个 Vite watcher 持续构建到 `dist/`；改完在 `chrome://extensions` 点“重新加载”，再刷新页面 |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Vitest 单次运行（CI 使用） |
| `npm run test:watch` | Vitest watch |
| `npm run build` | 清空 `dist/` → 三次 Vite 构建 → `check-dist` 静态校验 |
| `npm run zip` | 读取 manifest 版本，生成 `artifacts/markdown-reader-<version>.zip` |
| `npm run version:check -- v0.1.2` | 校验 tag 与 manifest 版本一致；不一致退出码 1 |
| `npm run release` | 仅 CI 使用：要求 `GITHUB_REF_NAME`，用 `gh release create` 创建 Release |
| `npm run icons` | 用 sharp 重新生成 16/32/48/128 图标 |
| `npm run check:dist` | 单独运行产物静态校验（内联脚本、远程资源、eval/new Function、CSP、source map 等） |

所有脚本都是 Node ESM，不依赖 bash 通配符、`rm -rf`、`cp` 等 shell 语法；本地 macOS 与 CI Linux 走同一套命令。

## 开发（watch + 手动重载）

```bash
npm run dev
```

- 三个 Vite 构建会持续写入 `dist/`。
- 打开 `chrome://extensions`，找到 Markdown Reader，点刷新按钮重新加载扩展。
- 改了 content script 后，已经打开的 `file://` 页面也要刷新；扩展页面的 HMR 不适用于“已加载的扩展”形态，因为 Chrome 从磁盘读取的是构建后的文件。
- 改 `manifest.json` 后必须重新加载扩展；`vite.pages.config.ts` 会在构建时复制它。

## 权限用途

| 权限/匹配 | 谁使用 | 为什么必须 | 拒绝/缺失时的行为 |
| --- | --- | --- | --- |
| `storage` | background 初始化默认设置；popup/options/viewer 读写设置；content 读取渲染开关 | 只需保存两个布尔开关和 schema 版本；`chrome.storage.local` 是 MV3 推荐的持久化方式 | 读写失败时使用默认设置并显示错误/提示；不会静默崩溃 |
| `host_permissions: file:///*` | content script 在本地 Markdown 页自动渲染；viewer 读取用户选择的文件 | 功能就是“打开本地 Markdown 文件”；没有这个匹配，Chrome 不会把 content script 注入 `file://` 页面 | 扩展仍可安装；file:// 页面不自动渲染；阅读器仍可通过文件选择/拖放工作 |
| Chrome 的“允许访问文件网址”开关 | 用户手动开启 | Chrome 对 `file://` 的独立安全开关，扩展无法自行开启 | popup/options 显示 `文件网址访问：已关闭` 与启用入口；viewer 显示提示；不静默失败 |

没有申请 `tabs`、`scripting`、`activeTab`、`<all_urls>` 或任何远程主机权限。`chrome.tabs.create` 不需要 `tabs` 权限；`chrome.runtime.openOptionsPage` 也不需要额外权限。

Chrome 的 match pattern 不能只按 `.md` 后缀收窄 host 权限，所以 `file:///*` 仍是较宽的匹配；content script 入口先用 `isMarkdownFileUrl()` 过滤，非 `.md` 文件立即返回，不改 DOM、不注入样式。

## 依赖与选型

版本均为精确版本（`package.json` + `package-lock.json` 锁定）。许可证来自各包 `package.json` / LICENSE 文件；未引入 GPL/AGPL/SSPL 或许可证不明的包。

| 库 | 版本 | 用途 | 许可证 | 为什么不用自研 |
| --- | --- | --- | --- | --- |
| `marked` | 18.4.1 | CommonMark/GFM 解析 | MIT | 解析器要覆盖规范、边界和 GFM 扩展；自研会重复造轮子且难保证正确性 |
| `dompurify` | 3.5.1 | 渲染后 HTML 消毒 | MPL-2.0 OR Apache-2.0（本项目按 Apache-2.0 使用） | 安全关键路径；自研 sanitizer 风险不可接受 |
| `highlight.js` | 11.12.0 | 代码高亮 | BSD-3-Clause | 语言定义和 tokenizer 成熟；自研不现实 |
| `mermaid` | 12.4.1 | 流程图/时序图/类图等 | MIT | 图形语法与布局引擎非常复杂；自研无法在合理范围覆盖 |
| `zod` | 4.6.7 | 跨上下文消息运行时校验 | MIT | 需要类型 + 运行时双重约束；手写校验容易漏字段/漏类型 |
| `fflate` | 0.8.4 | 构建期 zip | MIT | 纯 JS、跨平台、无原生依赖；自研 zip 无意义 |
| `sharp` | 0.35.6 | 构建期生成 PNG 图标 | Apache-2.0 | 只用于 `npm run icons`，不进入扩展运行时 |
| `vite` | 7.3.8 | 构建 | MIT | 官方构建工具；不手写打包器 |
| `typescript` | 5.9.3 | 类型检查/编译 | Apache-2.0 | 官方编译器 |
| `vitest` | 4.1.12 | 单元测试 | MIT | 与 Vite 同生态；不手写测试运行器 |
| `jsdom` | 31.2.0 | 单测 DOM 环境 | MIT | 测试环境；不自研 DOM |
| `@types/chrome` | 0.3.10 | Chrome API 类型 | MIT | 类型定义 |
| `@types/node` | 22.20.8 | Node 类型 | MIT | 类型定义 |

**Mermaid 的 ELK 依赖**：Mermaid 默认布局可能使用 `elkjs`（EPL-2.0 OR GPL-3.0-or-later），不在允许清单内。本项目在 `vite.content.config.ts` / `vite.mermaid.config.ts` 中把 `elkjs/lib/elk.bundled.js` alias 到 `src/renderer/shims/elkjs.ts`，并把 Mermaid 初始化为 `layout: 'dagre'`。因此**依赖 ELK 的图（例如 architecture-beta、flowchart-elk）不受支持**，会得到明确的错误提示；dagre 的 flowchart、sequence、class 等正常。这是许可证取舍，不是遗漏。

## 自研说明（本可以用库但选择自研的逐条理由）

1. **Markdown 代码块 renderer（约 30 行）而不是 `marked-highlight`**
   - 判据：库不满足组合需求。Mermaid 占位符和代码高亮都要接管 marked 的同一个 `code` hook；`marked-highlight` 会拥有该 hook，叠加使用需要额外适配层，反而增加不确定性和依赖。高亮本身仍由 highlight.js 完成，不是自研 tokenizer。
2. **消息路由 `src/shared/message-handler.ts`（约 40 行）而不是消息路由库**
   - 判据：体积/收益。协议只有 3 条消息，且需要 zod 的判别联合 + 类型化返回；通用路由库不会替我们做业务校验，反而引入额外抽象。路由逻辑本身是纯函数，已有 9 个单测。
3. **设置存储包装 `src/shared/settings.ts` 而不是 `webextension-polyfill` 等**
   - 判据：库不覆盖语义。这里的关键是 schema 版本、非法记录归一化、读写失败降级；polyfill 只解决 Promise 化，不解决这些。存储读写仍走 `chrome.storage.local`。
4. **三个 Vite 配置 + `scripts/build.mjs` 而不是 `@crxjs/vite-plugin`**
   - 判据：manifest 单一事实来源 + 兼容风险。CRXJS 会接管 manifest 生成/入口推导；本项目希望 `manifest.json` 是唯一事实来源，三个显式 bundle 约 60 行构建胶水，且避免额外插件与 Vite 7/TS 5.9 的兼容性验证成本。
5. **`scripts/check-dist.mjs` 静态产物校验**
   - 判据：没有成熟库覆盖“扩展 CSP + 内联脚本 + 远程资源 + eval/new Function + source map”这组 MV3 交付约束；这是约 100 行构建期检查，不进入运行时。
6. **`scripts/make-icons.mjs` 图标生成**
   - 判据：这是一次性构建资产，sharp 负责实际栅格化；引入图标库/设计系统对 4 个固定尺寸没有收益。
7. **UI 不引入 React/Vue**
   - 判据：只有 3 个很小的页面、没有共享状态树；框架运行时会增加包体和构建复杂度，收益不足。DOM 操作集中在各页 `main.ts`，逻辑已尽量下沉到可单测的 shared/renderer。
8. **`scripts/release.mjs` 用 `gh` CLI**
   - 判据：Release 创建是 CI 编排，不是业务逻辑；`gh` 是 GitHub 官方 CLI，避免在 YAML 里写 shell 通配符或手写 API 客户端。

## 存储结构

只持久化设置，键为 `settings`：

```json
{
  "schemaVersion": 1,
  "mermaidEnabled": true,
  "highlightEnabled": true
}
```

- 不存储文档内容、文件名、路径、浏览历史或任何用户数据。
- `readSettings` 对缺失、非对象、非法字段做归一化；`writeSettings` 合并 patch 后写回，失败返回 `{ok:false,error}`，调用方回退到默认值/提示。
- **为什么当前不需要迁移**：schema 版本从 1 开始，读取时按字段归一化，旧记录（例如只有部分字段）会被补默认值；没有历史版本需要转换。未来若做不兼容变更，递增 `schemaVersion` 并在 `normalizeSettings` 中按版本转换；当前不预置空迁移。

## 错误与边界行为

| 场景 | 行为 |
| --- | --- |
| 非 Markdown 文件 | 阅读器显示支持的扩展名，不渲染 |
| 空文件 / 仅空白 | 显示 `是空文件`，不渲染 |
| 超过 5MB | 显示精确字节数与上限；content 脚本保留原始文本，不尝试渲染 |
| 文件读取失败 | `try/catch` 后显示错误状态，不产生未捕获异常 |
| 网络失败 | 扩展不请求网络；唯一懒加载是扩展包内的 `mermaid.js`，失败时显示“无法加载图表渲染器：…”并保留源码 |
| 权限关闭/撤销 | popup/options 显示 `文件网址访问：已关闭` + 启用入口；viewer 显示提示但仍支持拖放/选择；file:// 页面不自动渲染 |
| 存储读失败 | 使用默认设置并显示错误提示 |
| 存储写失败 | 保留原值/回滚 UI，显示错误 |
| 空消息/非法消息 | zod 校验失败，返回 `{ok:false,error}`，不抛异常 |
| 消息超时/接收端不存在 | 10 秒超时或 `lastError` 转为 `{ok:false,error}` |
| Service worker 被回收 | 所有状态在 storage；下次消息/启动时重新初始化；已实测关闭后由 popup 拉起 |
| 首次安装 | 写入默认设置（仅当键不存在），打开欢迎阅读器页 |
| 扩展更新 | 不覆盖已有设置；`onInstalled` 只在 install 时开欢迎页 |
| Mermaid 语法错误 | 单图错误状态 + 原始代码保留；其他图继续渲染 |
| 多文件拖放/选择 | 一次可打开多个 `.md`；无效文件逐个报告并跳过，合法文件继续打开 |

## 安全与合规

- **无远程代码**：所有 JS 随扩展打包；没有 CDN、没有动态 `<script src>`、没有远程模块。
- **无 `eval` / `new Function`**：`check-dist` 对 `dist/**/*.js` 做正则检查，构建时失败即阻断。
- **CSP**：`script-src 'self'; object-src 'self';`，无 `unsafe-eval` / `unsafe-inline`。
- **无密钥/Token**：仓库与产物中没有凭据；CI 的 `GITHUB_TOKEN` 由 GitHub 注入，不写入文件。
- **无遥测、无无关网络**：扩展运行时不发任何请求；Mermaid 从扩展包内加载。
- **最小权限**：只有 `storage` + `file:///*`；没有 `<all_urls>`。
- **HTML 消毒**：marked 输出经 DOMPurify；禁止 `style`、表单、iframe、object、embed、link、meta、base；外链加 `noopener noreferrer`；图片懒加载。
- **不发布商店**：workflow 不包含任何商店凭据、签名、公证或审核提交。

## 构建与打包

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run zip
```

- `npm run build` 产出 `dist/`，并运行 `check-dist`；当前产物 20 个文件、约 6.01MB，其中 `mermaid.js` 约 5.6MB（gzip 约 1.3MB），`content.js` 约 326KB（gzip 约 106KB），`content.css` 约 5KB。
- `npm run zip` 产出 `artifacts/markdown-reader-0.1.2.zip`；zip 根目录直接是 `manifest.json`、`background.js` 等，便于解压后“加载已解压”。
- 体积影响：Mermaid 只在页面出现 ` ```mermaid ` 代码块时才懒加载；普通 Markdown 页面不会下载 5.6MB 的 bundle。`content.js` 首屏仍约 326KB，主要来自 marked/DOMPurify/highlight.js。
- 干净检出可复现：`dist/`、`artifacts/`、`node_modules/`、`*.zip` 都在 `.gitignore` 中；构建只依赖锁文件。

## CI/CD（GitHub Actions）

文件：`.github/workflows/ci.yml`。

### 触发

- `push` 到任意分支：跑 `build` job（`npm ci` → `typecheck` → `test` → `build` → `zip` → 上传 artifact）。
- `pull_request`：同上。
- `push` 形如 `v*` 的 tag：额外跑 `release` job，创建 GitHub Release 并上传 zip。
- 没有配置任何商店发布、签名或凭据步骤。

### Job 与产物

| Job | 触发 | 内容 | 产物 |
| --- | --- | --- | --- |
| `build` | push / PR / tag | `npm ci`、`npm run typecheck`、`npm test`、`npm run build`、`npm run zip` | artifact `markdown-reader-dist`（`dist/`）与 `markdown-reader-zip`（`artifacts/*.zip`），保留 14 天 |
| `release` | 仅 `v*` tag，`needs: build` | `npm ci`、`npm run version:check`、下载 zip artifact、`npm run release` | GitHub Release，附件为 `markdown-reader-<manifest.version>.zip` |

### 版本一致性

- `scripts/zip.mjs` 从 `manifest.json` 读版本，生成 `markdown-reader-<version>.zip`。
- `scripts/check-tag-version.mjs` 读取 `GITHUB_REF_NAME`（或参数），要求等于 `v${manifest.version}`；不一致退出 1，`release` job 失败。
- workflow 中没有硬编码 `0.1.0` 或 zip 文件名；静态测试会检查这一点。

### 权限与固定版本

- 顶层 `permissions: contents: read`；只有 `release` job 覆盖为 `contents: write` 并额外申请 `actions: read`（跨 job 下载构建产物所需）；其余权限一律不声明。
- Node 固定 `22.20.0`，使用官方 `actions/setup-node`。
- 所有 action 固定到完整 40 位 SHA，并在行尾注释版本：
  - `actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1`（v7.0.1）
  - `actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce`（v7.2.0）
  - `actions/upload-artifact@bbbca2ddaa5d8feaa63e36b76fdaad77386f024f`（v7.0.0）
  - `actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333`（v8.0.2）
- 除 GitHub 官方 action 外没有第三方 action。

### 已验证声明

**GitHub Actions 已在 GitHub 上实际运行。** 已确认：

- `main` push run `48782241973`：`completed / success`。
- `v0.1.0` tag run `48783392683`：`build` 与 `release` 两个 job 均 success；Release 为 https://github.com/Hopetree/markdown-reader/releases/tag/v0.1.0，附件 `markdown-reader-0.1.0.zip`（1,612,759 字节）。
- `v0.1.1` tag run `48939105787`：`build` 与 `release` 两个 job 均 success；Release 为 https://github.com/Hopetree/markdown-reader/releases/tag/v0.1.1，附件 `markdown-reader-0.1.1.zip`（1,613,067 字节）。
- `v0.1.2` tag run `48939976612`：`build` 与 `release` 两个 job 均 success；Release 为 https://github.com/Hopetree/markdown-reader/releases/tag/v0.1.2，附件 `markdown-reader-0.1.2.zip`（1,613,072 字节）。

本地仍保留的静态校验：

- `tests/manifest.test.ts` 的 “CI workflow static checks”：检查 workflow 使用仓库 npm script、所有 `uses:` 固定 40 位 SHA、包含 `pull_request` / `v*` tag / 读写权限 / `if: startsWith(...)`、Node 版本固定、未硬编码扩展版本。
- `npm run typecheck`、`npm test`、`npm run build`、`npm run zip` 本地均通过。
- YAML 语法未用 GitHub 官方 linter 跑过；静态测试只做文本级断言。

最近一次发版后检查：

1. 看新的 `main` push run 的 `typecheck/test/build/zip` 四步是否通过，artifact `markdown-reader-dist` 与 `markdown-reader-zip` 是否都能下载，zip 内是否以 `manifest.json` 为根。
2. 如要再发版，打与 manifest 一致的 tag，确认 `release` job 的 `version:check` 与附件名；版本不一致 tag 的失败分支目前只有本地 `version:check` 证据。

## 实际验证记录

### 环境

- Chromium 161.0.8214.0（Chromium snapshot，Linux x64；早期完整验收）
- Google Chrome for Testing 153.0.8010.12（本轮 `.md`/多文件复验）
- 启动参数：`--headless=new --no-sandbox --disable-gpu --no-first-run --disable-default-apps --user-data-dir=var/profile-final3 --load-extension=dist --disable-extensions-except=dist --allow-file-access-from-files --remote-debugging-port=9231`
- 扩展 ID：`hcmeajonifhhomomnhcplcmhdkkojiek`
- Playwright 1.66（`node_modules/playwright`（本机 Playwright 安装目录））通过 CDP 连接

### 已实际执行

| 步骤 | 结果 |
| --- | --- |
| `npm ci` / `npm run typecheck` / `npm test` / `npm run build` | 通过；测试 93 个全绿；`dist OK: 20 files, 6.01 MB` |
| 加载未打包扩展 | `chrome://extensions` 显示 `Unpacked extension Markdown Reader 0.1.2`，大小 6.0 MB，Loaded from `<项目目录>/dist`；未看到扩展自身的加载错误卡片 |
| 打开 `file://.../sample.md` | 自动渲染；标题、列表、任务列表、表格、代码高亮、Mermaid 流程图、引用均出现；无 console/page error |
| 阅读器文件选择 + 合成拖放 | 均渲染成功 |
| 两栏布局 + 文档列表 + 提纲 | 真实 Chromium 1280×900：左栏 280px、正文 932px，互不重叠；打开 `sample.md` 后拖放框隐藏，提纲 6 项，点击 Code 滚动并高亮；打开 `layout-b.md` 后列表 2 项，可切换/关闭；关闭最后一项回到空状态 |
| 响应式折叠 | 同一构建在 900px 宽：左侧栏（文档菜单 + 提纲）折到正文上方，正文占满 868px；600px 宽：单列，`scrollWidth` 600；两者均无横向滚动。320px 弹窗：`scrollWidth` 320，按钮完整可见 |
| Popup | 版本/权限状态正确；`打开阅读器` / `设置` 可打开对应页面 |
| Options | 两个开关可保存；storage 值正确；重置默认值可用 |
| 权限撤销 | popup 显示 `文件网址访问：已关闭`；file:// 页面保持原文；viewer 显示提示但仍可拖放渲染 |
| SW 回收 | CDP 关闭后由 popup 消息自动拉起 |
| 错误路径 | 坏 Mermaid、危险 HTML、超大文件、空文件、非 `.md` 均有确定提示；多文件中无效项跳过、有效项继续打开；坏 Mermaid 显示 `图表错误：无法解析该图表，原始代码已保留。`，原始解析详情只写入控制台 |
| 多文件打开 | 一次选择 2 个 `.md` + 2 个无效文件：列表 2 项、当前 `one.md`、状态提示 2 个未打开；合成 drop 2 个 `.md`：计数 4、当前 `drop-a.md` |
| `npm run dev` | 三个 watcher 启动并完成一次构建；`timeout` 结束后无残留进程 |
| 新两栏 UI 截图 | `docs/screenshots/viewer.png`（两份 `.md` 的多文件阅读态）、`docs/screenshots/viewer-empty.png`（空状态，含“仅支持 .md”提示）、`docs/screenshots/content.png`（file:// 内容视图）、`docs/screenshots/popup.png`、`docs/screenshots/options.png` |

### 未实际执行 / 待确认

| 项目 | 原因 | 推送/后续第一件事 |
| --- | --- | --- |
| 在普通桌面 Chrome 的“加载已解压”对话框中人工点击加载 | 本环境只有无头 Chromium，通过命令行 `--load-extension` 装载；没有人工 GUI 点击 | 在一台普通 Chrome/Edge 上按“快速开始”步骤装载，确认扩展页无警告、file:// 开关可用 |
| 扩展更新（版本升级）场景 | 尝试把副本 manifest 改为 0.1.3 并调用 `chrome.developerPrivate.reload`；该无头测试配置把扩展标记为 corrupted/disabled（与 `runtime.reload()` 同类的环境问题），未能完成 | 在普通 Chrome 中先装 0.1.2、改设置，再用后续版本覆盖同一目录并点“重新加载”，确认设置保留、欢迎页不再弹出 |
| 故意推送版本不一致的 tag | 未执行；避免污染远端 tag | 本地 `npm run version:check -- v9.9.9` 已覆盖失败分支，可在临时 tag 上再验证 `release` job 失败 |
| macOS 本地运行 | 本机是 Linux；脚本只用 Node API，但未在 macOS 实跑 | 在 macOS 上跑 `npm ci && npm run typecheck && npm test && npm run build && npm run zip` |
| Mermaid 的 ELK 图（architecture-beta / flowchart-elk） | 主动排除 EPL/GPL 的 elkjs；预期报错 | 若产品必须支持，需要先确认许可证取舍，再引入 ELK 或换布局 |
| 无头环境 `chrome://extensions` 的 “Your parent has disabled extension permissions” 提示 | 这是测试 Chromium 环境/命令行策略产生的管理提示，不是 manifest 错误；未在普通桌面 Chrome 复核 | 普通 Chrome 装载后确认该提示不存在 |

## 假设与待确认

### 已采用的最小合理假设

1. **“拖入浏览器”包含两种入口**：拖到已打开的 `file://` Markdown 页面（Chrome 会导航到该文件，content script 接管），或在阅读器页面拖放文件。阅读器空状态显示拖放区；打开文档后拖放区隐藏，但仍可直接把文件拖到页面上打开新文档。没有在任意 `https://` 页面上做全局 drop 拦截，因为那需要更宽的 host 权限/注入范围，违背最小权限。
2. **需要用户开启 Chrome 的“允许访问文件网址”**。这是 Chrome 的安全模型，扩展无法代开；关闭时阅读器仍可通过文件选择/拖放工作。
3. **Markdown 方言**：CommonMark + GFM（marked 默认），原始 HTML 经 DOMPurify 消毒后保留安全子集。
4. **文件大小上限 5MB**：功能描述未给上限；5MB 是防止单页渲染卡死的保守值，错误信息给出精确字节数。
5. **只识别 `.md`**：扩展名大小写不敏感；`.markdown`、`.mdown`、`.mkd` 不再打开。功能描述未要求其他方言扩展名，因此收窄到 `.md`。
6. **Mermaid 布局固定 dagre**；ELK 依赖的图不支持（许可证原因）。
7. **不持久化文档内容/历史**；只保存两个渲染开关。左侧“已打开文档”列表是当前标签页的内存状态，刷新或关闭标签页即清空；没有把文件内容写进 storage，避免引入额外的隐私/配额/迁移问题。
8. **UI 为简体中文，品牌名 Markdown Reader 保留英文**；没有 i18n 框架/语言切换、主题系统、账号、遥测（按边界要求不做）。

### 待确认

1. **是否需要在任意网页上接收拖放**（不要求用户先开文件网址权限）？若需要，必须扩大 host 权限或使用 `activeTab` + 注入，涉及权限取舍，当前未做。
2. **5MB 上限是否合适**？是否需要做成可配置项？
3. **ELK 图（architecture-beta、flowchart-elk）是否是必须能力**？如果是，需要确认 EPL-2.0/GPL-3.0 的许可证取舍，或改用其他允许的布局库。
4. **GitHub Actions 的 action 版本**（checkout v7、setup-node v7、upload-artifact v7、download-artifact v8）是当前环境解析到的最新版本；未在 GitHub 上验证存在性。若不存在，需要换成 GitHub 当前可用的官方版本并重新固定 SHA。
5. **是否需要 Firefox 支持**？当前只针对 Chromium MV3；Firefox 的 `browser.*`/权限模型/`file://` 行为不同，未做兼容。

## 已知限制

- **Service worker 生命周期**：SW 随时可能被回收；代码不依赖常驻内存，设置每次从 storage 读，消息到达时重新初始化。没有后台长任务/定时器。
- **开发期热更新**：扩展页面从 `dist/` 读文件，Vite HMR 不能直接作用于已加载扩展；`npm run dev` 只负责重建，必须在 `chrome://extensions` 手动 Reload，content script 还要刷新页面。
- **Mermaid 体积**：`mermaid.js` 约 5.6MB（gzip 1.3MB），仅在出现 Mermaid 代码块时加载；首屏 content.js 约 326KB。
- **Mermaid 渲染在 content script 中同步插入 SVG**：超大/复杂图可能造成短暂卡顿；没有 Web Worker。
- **仅 `file://`**：不支持 `http(s)://` 上的 Markdown 预览；没有网络抓取。
- **已打开文档列表不持久化**：只在当前标签页内存中保留，刷新/关闭即清空；重新打开同一路径的文件需要再次选择。
- **提纲只覆盖标题**：由 `h1`–`h6` 生成，最多 6 级缩进；无标题文档显示空提示，不扫描正文中的加粗/列表作为提纲。
- **窄屏折叠**：≤900px 时左侧文档菜单与提纲折到正文上方，≤640px 时两栏改为单列；桌面两栏是主布局。
- **浏览器差异**：只在 Chromium 161 测试；Chrome/Edge 的较旧版本（最低声明 116）未逐一测试；Firefox/Safari 未支持。
- **文件网址权限是 Chrome 级开关**：扩展只能检测和引导，不能强制开启；企业策略可能直接禁用。
- **没有商店签名/公证**：`dist/` 与 zip 是未签名构建，适合本地加载/内部使用。
- **GitHub Actions 已实际运行**：`main` push 与 `v0.1.0` tag 均通过；`v0.1.1` 与 `v0.1.2` tag 的构建与 Release 见下一节。

## 许可证

本项目代码以 MIT 许可证发布（见 `LICENSE`）。第三方依赖的许可证见“依赖与选型”表；`elkjs` 未被引入。
