import { defineConfig } from "astro/config";
import fuwariTheme, { fuwariIntegrations } from "astro-theme-fuwari";

// 转载声明卡的样式：主题包只管通用排版，这类「本站内容约定」留在博客仓，
// 以 CSS 字符串交给主题的 userStyles 选项输出。
// （原先走自建 siteStyles 集成 + injectScript("page-ssr", import css)，Astro 7 起不再产出样式）
import { reprintCss } from "./src/styles/reprint-css.ts";
// https://astro.build/config
export default defineConfig({
	site: "https://h1s97x.github.io/",
	trailingSlash: "always",
	integrations: [
		// 主题包：拥有布局/组件/路由/集合 schema 与 markdown 配置，博客只提供内容
		fuwariTheme({
			// 站点自有 CSS（转载声明卡等），主题排在主题样式之后输出
			userStyles: [reprintCss],
			// 侧栏个人链接。CNB 没有品牌图标，用 code-blocks 代替
			profileConfig: {
				links: [
					{
						name: "GitHub",
						icon: "fa6-brands:github",
						url: "https://github.com/h1s97x",
					},
					{
						name: "CNB",
						icon: "material-symbols:code-blocks-rounded",
						url: "https://cnb.cool/u/h1s97x",
					},
					{
						name: "Bilibili",
						icon: "fa6-brands:bilibili",
						url: "https://space.bilibili.com/156170194",
					},
					{
						name: "Email",
						icon: "fa6-solid:envelope",
						url: "mailto:yang1297656998@outlook.com",
					},
				],
			},
			// 评论系统（Giscus）。provider 亦可改为 "utterances"（需相应配置）。
			commentConfig: {
				provider: "giscus",
				giscus: {
					repo: "h1s97x/H1S97X.github.io",
					repoId: "R_kgDOJq3IOw",
					category: "Announcements",
					categoryId: "DIC_kwDOJq3IO84C0cUU",
				},
			},
		}),
		// 主题自带依赖的 Astro 集成（verbose 配置封装在主题包内）
		...fuwariIntegrations(),
	],
});
