# 安全加固：修复两处中危 XSS（JSON-LD 注入 / GitHub Card 脚本注入）

> 对应博客仓 issue h1s97x/h1s97x.github.io#44，来源为 CNB 安全审查报告。
> 两处问题**都落在本主题包内**，博客仓无法修复，故在此提交。

- 影响版本：`<= 0.1.5`
- 建议版本：`0.1.6`
- 性质：构建期注入。利用前提是**能控制 Markdown 内容**（转载投稿、外部 PR、上游同步内容）；非公开可利用的运行时漏洞。

---

## 1. `src/pages/posts/[...slug].astro`：JSON-LD 的 `</script>` 未转义

```astro
<script is:inline slot="head" type="application/ld+json" set:html={JSON.stringify(jsonLd)}></script>
```

`JSON.stringify` 只转义引号和反斜杠，`<` 原样输出。文章标题 / 描述 / 标签里写 `</script><script>alert(1)</script>` 就能闭合内联脚本并注入任意 JS。

**修复**：序列化后再转义 `< > &` 与 `U+2028/U+2029`，JSON 语义不变。

### 复现（构建后页面源码）

标题为 `Pwn</script><script>alert(document.cookie)</script>` 时：

```html
<!-- 修复前 -->
<script type="application/ld+json">{"headline":"Pwn</script><script>alert(document.cookie)</script>"}</script>
<!--                       ^ 脚本在这里被提前闭合，后面的 <script> 变成了真脚本 -->
```

## 2. `src/plugins/rehype-component-github-card.mjs`：`repo` 字符串拼接进内联脚本

```js
fetch('https://api.github.com/repos/${repo}', { ... })
```

`repo` 直接来自 `::github{repo="..."}` 指令，只校验了 `includes("/")`。

**实测输出**（`repo = a/b');alert(document.cookie);//`）：

```js
fetch('https://api.github.com/repos/a/b');alert(document.cookie);//', { referrerPolicy: "no-referrer" })...
```

字符串被闭合成两条独立语句，注入生效。`toHtml` 对 `<script>` 是 raw-text 输出，不会兜底转义。

**修复（两层）**：

1. 白名单 `/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/`，不匹配直接返回 `hidden` div（沿用现有 `Invalid repository` 分支风格）
2. 参数改用 `JSON.stringify(repo)` 注入，不再裸拼

---

## 补丁

见附件 `2026-astro-theme-fuwari-xss.patch`，基于 `0.1.5` 的 `src/` 生成，可直接应用：

```bash
git apply 2026-astro-theme-fuwari-xss.patch
```

唯一冲突风险点是 `[...slug].astro` 的 `jsonLd` 附近；若已在做 Astro 6/7 迁移（`entry.render()` → `render(entry)`），改的是别的行，互不影响。

## 验证结果

**GitHub Card**（`repo` 白名单）

| 输入 | 修复前 | 修复后 |
|---|---|---|
| `h1s97x/Pixy` | 正常 | 正常 |
| `a/b');alert(document.cookie);//` | **注入生效** | hidden div |
| `a/b"><script>alert(1)</script>` | **注入生效** | hidden div |
| `my-org/my.repo_name`、`A1/x-y.z` | 正常 | 正常 |

**JSON-LD**（转义后往返 `JSON.parse` 与原文完全一致，语义不变）

| 检查 | 修复前 | 修复后 |
|---|---|---|
| 输出含 `</script>` 字面量 | 是 | 否 |
| 输出含 `<script` 字面量 | 是 | 否 |
| 往返 parse 后与原对象一致 | — | 是 |

## 端到端验证（在本博客仓真实构建产物上跑）

临时插入一篇标题为 `Pwn</script><script>alert(document.cookie)</script>`、正文包含 `::github{repo="a/b');alert(document.cookie);//"}` 的探针文章，`astro build` 后检查产物：

**JSON-LD** —— 正常闭合，内容为合法 JSON，转义后 `JSON.parse` 能还原原始标题：

```html
<script type="application/ld+json">{"@context":"https://schema.org","@type":"BlogPosting","headline":"Pwn\u003c/script\u003e\u003cscript\u003ealert(document.cookie)\u003c/script\u003e",...}</script>
```

内联体里 `<` 出现次数 **0**，整段被浏览器当作单个 script 处理。

**GitHub Card** —— 注入的 `repo` 产出 `hidden` div，页面上没有任何 `alert(` 脚本：

```html
<div class="hidden">Invalid repository. ("repo" attributte must be in the format "owner/repo")</div>
```

**回归** —— 158 篇文章全部渲染正常（`Indexed 163 pages`）。修复不改变任何正常文章的产物结构。

### 排除的误报

最初怀疑 `Layout.astro` 的 `<meta property="og:title" content={pageTitle}>` 也没转义。实测**证伪**——Astro 对表达式型属性值做了转义，`"` → `&quot;`、`<` → `&lt;`，注入逃不出属性。

这一条花了不少时间，原因是 `grep` 在产物里看到的是：

```html
<meta property="og:title" content="Pwn</script><script>alert(document.cookie)</script> - ...">
```

看着像裸露的 `</script>`，但按 HTML tokenizer 语义，这段位于 `<head>` 里、不在任何 script 元素内，`</script>` / `<script>` 只是属性值里的普通字符——浏览器不会执行。**审计产物别只 grep，要按 tokenizer 边界判断。**

## 已知遗留（不属于本补丁范围）

- 博客仓没有 CSP。静态站上 `Content-Security-Policy` 是这类注入的有效兜底，建议后续单独开一轮。

## 上游参考

上游 Fuwari 对 GitHub Card 内联脚本有同样写法，建议一并报给上游（若是从上游继承的代码）。

## 备注

博客仓未加 CSP。对这类注入，CSP 是有效的兜底，但属独立议题，不阻塞本修复。
