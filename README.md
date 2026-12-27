# KeyHub 本地 Vue Mock 演示

## 当前范围
- 当前仓库包含独立的 `frontend/` Vue 3 + TypeScript + Vite + Element Plus 本地 Mock 演示，不包含后端、Docker 或真实站点联调。
- 32 个侧栏入口和 11 个快捷入口均已接入实际 Vue 页面，无「待迁移」占位页；菜单、角色、用户、客户查看、客户统计、供应商管理统计、跑量日志、线索池、供应商成员、采购批次管理、分配规则、自动分配任务、分配设置、密钥类型配置、跑量同步配置、公告管理、客户密钥管理、模型缺口、客户结算、供应商结算、成员结算、代理配置、通知设置、OpenAPI密钥、预检工作台、检测配置、客户API配置、个人设置共 28 页通过，其余 4 项为部分通过（本地 Mock）。
- 旧 `prototype/` 目录已移除；`imgs/` 仅保留操作弹窗/表单截图；逐页验收和未核项统一记录在 `prototype-acceptance/reference-page-alignment.md`。
- 详细原始设计仍在上级目录 `docs/` 的 Word 文档中，当前状态可在该文档末尾「当前仓库实现说明」及 `openspec/` 中查看。

## 目录
- `frontend/`：Vue 前端、本地 Mock 服务、Chrome 浏览器回归。
- `openspec/changes/define-keyhub-v1/`：需求规格、设计、任务与当前实现状态说明。
- `prototype-acceptance/reference-page-alignment.md`：唯一验收清单。
- `agents.md`：参考站只读访问与本地 Mock 演练约定。
- `SOP.md`：参考站复刻通用 SOP；后续其他网站按该流程复制并替换站点信息。

## 启动
```bash
cd frontend
npm ci        # 首次安装；也可使用 npm install
npm run dev
```
访问终端输出的本地地址，默认路由为 `#/keys`。前端只使用浏览器内本地 Mock，不需要启动后端。

## 构建与测试
```bash
cd frontend
npm run build
npm run test:ui
```
`test:ui` 使用 Playwright + 本机 Chrome，阻断非本地请求，当前覆盖 31 项回归。

## Mock 数据与重置
- 浏览器本地存储键以 `keyhub.vue.` 开头，与旧原型数据隔离；主题键为 `keyhub.vue.theme.v1`。
- 顶栏「重置演示」只清理 `keyhub.vue.*` 的 Mock 数据（保留主题）并刷新。
- 演示不接收或保存真实密钥、密码、Cookie 或线上凭据；参考站只做只读核对，禁止执行保存、分配、同步、检测、发布、删除等写操作。

## 跨站复用
- 本项目是首个按通用 SOP 落地的参考站；新网站复用 `SOP.md` 的目录模板、只读侦察流程、手动登录回退、逐页清单、批次实现/签收与清理清单。
- 新站需要独立的前端存储命名空间、独立的唯一验收清单与 OpenSpec 变更，不混用 KeyHub 数据与进度。

## 参考站只读核对手动登录流程
参考站自动登录可能超时或表单未加载，**不得绕过登录**，改用手动登录后接管已登录页面：

1. 启动可见 Chrome 临时配置并开启远程调试：
   ```bash
   PROFILE=$(mktemp -d /tmp/keyhub-manual-login-XXXXXX)
   nohup "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
     --remote-debugging-port=0 --user-data-dir="$PROFILE" \
     --no-first-run --no-default-browser-check "https://n.mmnn.shop/#/login" \
     >/tmp/keyhub-manual-chrome.log 2>&1 &
   cat "$PROFILE/DevToolsActivePort"
   ```
   `DevToolsActivePort` 第一行为调试端口，第二行为浏览器路径；保留该进程和临时配置目录。
2. 由项目所有者在弹出的 Chrome 窗口手动登录；不要通过聊天发送密码，不把密码、Cookie 或凭据写入文件、日志、源码、Mock 或截图。
3. 所有者确认「已登录」后，用 Playwright `chromium.connectOverCDP('http://127.0.0.1:<端口>')` 接管已有 `n.mmnn.shop` 页面；确认 `location.hash` 不在登录页后再操作。
4. 只做已允许的只读核对：导航、查看列表/详情、搜索、筛选、排序、分页；不点击保存、创建、检测、同步、删除、发布、分配、付款、关账等按钮。核对后恢复原 hash，保留窗口供下一批核对或按约定关闭。
5. 自动登录失败时不要连续重试或尝试规避；记录为「自动登录超时，待手动登录」，按以上流程继续。

## 验收口径
- 旧侧栏入口可达不等于逐页业务通过；当前阶段为 **28 页通过、4 项部分通过、0 待迁移**。
- OpenSpec 校验：`openspec validate define-keyhub-v1 --json`。
