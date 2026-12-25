# Installation and launch guide / دليل التثبيت والإطلاق

This guide covers local development, editing content through the hosted Pages CMS admin, and publishing the site to GitHub Pages at `https://ysa.ai.studio`. The Arabic version follows the English one below.

> **Current status:** everything in this repository is prepared and verified locally. The workspace is not a Git repository yet, so the hosted Pages CMS screen, the GitHub Actions workflows and the GitHub Pages deployment have **not** been exercised end to end. The owner performs the GitHub/DNS steps below once.

---

# English

## 1. Requirements

- **Node.js `>=22.23.4`** (developed and verified on Node 24.18.0) and the bundled npm (the repository uses npm workspaces and a lockfile).
- **Google Chrome** installed locally only if you want to run the browser smoke suite (`npm run test:e2e`). Playwright is a dev dependency and does not download browser binaries.
- A **GitHub account** — `YosefRamadan` for this launch — with a repository for the site.
- A **Pages CMS** account at [app.pagescms.org](https://app.pagescms.org) (free hosted CMS, GitHub login) for editing content from any device.
- Access to the DNS settings of `ysa.ai.studio` for the custom domain.

On Windows PowerShell, npm scripts may be blocked by execution policy. Use `cmd /c "npm.cmd <script>"`, for example `cmd /c "npm.cmd run verify"`.

## 2. Run and verify locally

```bash
npm ci               # install exactly what package-lock.json pins
npm run dev          # regenerate tokens, start the Astro dev server
npm run build        # regenerate tokens, build the static site into apps/web/dist
npm run preview      # serve the built site locally (http://localhost:4321)
npm test             # unit and content tests (Vitest)
npm run test:e2e     # build, then run the Playwright smoke suite in installed Chrome
npm run verify       # tokens + typecheck + lint + unit tests + production build
npm run format:check # Prettier check (run `npm run format` to fix)
```

`npm run build` produces a fully static site in `apps/web/dist`:

- `/` (English) and `/ar/` (Arabic, RTL)
- `/privacy/`, `/terms/`, `/ar/privacy/`, `/ar/terms/`
- `404.html`, `sitemap.xml`, `robots.txt`, `CNAME`, `.nojekyll`
- `og/og-default.png`, `icons/icon.svg`, `site.webmanifest`, hashed `_astro/` assets and any uploaded `work/` images

No server, database or runtime API is required.

### Environment variables (optional build overrides)

The real launch defaults live in `packages/content/data/settings.json` and are editable from Pages CMS:

- Site URL: `https://ysa.ai.studio`
- Contact email: `studioysa9@gmail.com`
- Social profiles: LinkedIn (`https://www.linkedin.com/in/yosef-ramadan-241264453/`) and GitHub (`https://github.com/YosefRamadan/`)

Two optional build-time variables override those values without editing content files:

| Variable               | Overrides                | Notes                                                                                                                              |
| ---------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_SITE_URL`      | `siteUrl`                | Absolute `http(s)` URL without credentials, query or hash. Trailing slashes are stripped. Used for canonical/hreflang/OG/JSON-LD, sitemap, robots and the `CNAME` host. |
| `PUBLIC_CONTACT_EMAIL` | `contactEmail`           | Valid email address used by every `mailto:` button and link.                                                                       |

Missing or blank variables fall back to `settings.json`. An invalid value fails the build with an actionable error instead of shipping a broken URL or address. In GitHub Actions, set them as repository **Variables** (`Settings → Secrets and variables → Actions → Variables`) if you need an override; you do not need them for the normal launch.

## 3. Editing content with Pages CMS (hosted admin)

The site uses **Pages CMS** instead of a local admin or a custom backend. Pages CMS is a free hosted Git-based CMS: you sign in with GitHub, edit forms generated from the root `.pages.yml`, and each save commits the updated JSON/media file to the repository. GitHub Actions then rebuilds and deploys the site. No password, token, database or admin page lives in this repository.

### 3.1 What you can edit

| Pages CMS section | File                           | What it controls                                                                                                                                  |
| ----------------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Site settings** | `packages/content/data/settings.json` | Public site URL (canonical origin, sitemap, `CNAME`), contact email, and the ordered list of social links (`platform`, `label`, `href`).           |
| **Site copy**     | `packages/content/data/site.json`     | Every visible string in English and Arabic: meta/SEO, navigation, mobile menu, boot overlay, hero, studio, work labels, contact, footer, 404 page. |
| **Legal pages**   | `packages/content/data/legal.json`    | Privacy policy and terms of use in English and Arabic: title, lead, update date, sections/paragraphs, contact block and back-home label.           |
| **Projects**      | `packages/content/data/projects.json` | Version 4 project list, including the flagship `ysa-studio-platform`: status, year, bilingual title/summary/subtitle/client/status badge, highlights, stack, website URL, platform map layers and screenshots. |
| **Project screenshots** (Media) | `apps/web/public/work` via `/work` | Screenshot library for the four image fields (desktop/mobile × light/dark). Accepts WebP, PNG, JPG or JPEG up to 8 MB and renames uploads to lowercase URL-safe names. |

Still images embedded in the layout (such as the Open Graph image and icons) are generated brand assets, not content entries.

### 3.2 Activate Pages CMS after the repository is on GitHub

1. Create the GitHub repository under `YosefRamadan` and push the `main` branch (see section 4).
2. Go to [app.pagescms.org](https://app.pagescms.org) and **sign in with GitHub**.
3. Install/authorize the Pages CMS GitHub App for the `YosefRamadan` account and grant it access to the site repository.
4. Search for and open the repository. Pages CMS reads `.pages.yml` from the default branch (`main`) and shows **Site settings**, **Site copy**, **Legal pages** and **Projects** plus the **Project screenshots** media library.
5. Open an existing entry, make a small edit and save. Check the commit on GitHub and the **Deploy to GitHub Pages** workflow run. Once that works, continue editing from Pages CMS.

The **Deploy site** button in the Pages CMS sidebar starts `.github/workflows/deploy.yml` manually (workflow dispatch). Every normal save already triggers a deployment through its commit to `main`, so this button is only a convenience for redeploying without a content change.

### 3.3 Editing rules

- **Both languages are required.** In **Site copy** and **Legal pages**, English and Arabic have the same fields. In **Projects**, `title` and `summary` are required in both languages; every optional bilingual field (`subtitle`, `client`, `statusLabel`, `highlights`, `stack`, layer `label`/`caption`) must be filled in **both** languages or left empty in both.
- **Optional project fields are all-or-nothing per field.** If an optional field is invalid or missing in one language, the project still appears, but that optional field is silently omitted. Required fields (`id`, `status`, `year`, bilingual `title` and `summary`) must be valid or the project is skipped.
- **Keep the flagship pinned.** The project with id `ysa-studio-platform` is always shown first. Do not change its id. Its status, year, text, highlights, stack, layers, website URL and screenshots are editable like any other project.
- **Project ids** are permanent lowercase identifiers (`atlas-platform`); renaming an id does not rename existing screenshot files, so upload/select images again if you change an id. Duplicate ids keep the first entry.
- **Project order** in the list is the display order after the flagship.
- **Screenshots replace the generative visual only when all four exist.** Upload desktop light, desktop dark, mobile light and mobile dark through the image pickers. A partial set is ignored and the project falls back to its layers diagram (or no visual if it has no layers). Capture light and dark at the same window size so the theme swap does not jump.
- **Legal text** is plain-language and contains no hard-coded email address: the contact button always uses **Site settings → Contact email**. Update the **Last updated** text (for example `24 December 2026` / `24 ديسمبر 2026`) whenever you change the policy or terms.
- **Changing the domain:** edit **Site settings → Public site URL** and rebuild; `CNAME`, canonical links, sitemap, robots and structured data all follow it. Then update the custom domain and DNS record at GitHub/your registrar as described in section 4.
- **No secrets in the repository.** Never commit `.env` files, credentials, or the legacy ignored `apps/admin/.data/` folder.

### 3.4 If you prefer not to use Pages CMS

Everything Pages CMS writes is plain JSON under `packages/content/data/`. You can edit those files locally or directly on GitHub and commit the change. Follow the rules above and run `npm run verify` before pushing. The `work` screenshots referenced by `projects.json` must exist under `apps/web/public/work/` with lowercase hyphenated names matching `/work/<name>.(webp|png|jpg|jpeg)`.

## 4. Publish to GitHub Pages

The workflow `.github/workflows/deploy.yml` builds the site and publishes `apps/web/dist` to GitHub Pages on every push to `main`. `.github/workflows/ci.yml` runs the format check, `npm run verify` and `npm run test:e2e`.

### 4.1 Create the repository and push (one time, by the owner)

The workspace is currently not a Git repository. From the project folder:

```bash
git init
git branch -M main
git status                 # review files before committing; exclude unrelated local folders and secrets
git add .
git commit -m "Launch YSA STUDIO"
git remote add origin https://github.com/YosefRamadan/<repository-name>.git
git push -u origin main
```

Use a **public** repository on the free GitHub plan for GitHub Pages, or any visibility allowed by your plan. Check that `git status` does not include `.env`, `apps/admin/.data/`, `node_modules/`, `dist/`, test output or unrelated local folders before committing.

### 4.2 Enable GitHub Pages

1. In the repository, open **Settings → Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions** (not *Deploy from a branch*).
3. Run or wait for **Deploy to GitHub Pages** (`deploy.yml`) to finish without errors.
4. Under **Custom domain**, enter `ysa.ai.studio` and save.
5. After DNS is configured and GitHub verifies it, enable **Enforce HTTPS**.

The workflow already requests the required permissions (`contents: read`, `pages: write`, `id-token: write`) and passes `.nojekyll` through the artifact upload (`include-hidden-files: true`), so the `_astro` directory is served correctly.

### 4.3 Configure DNS for `ysa.ai.studio`

At the DNS provider for `ai.studio`, add a record:

| Type    | Name / Host                         | Value / Target             | TTL         |
| ------- | ----------------------------------- | -------------------------- | ----------- |
| `CNAME` | `ysa` (or `ysa.ai.studio` if your provider asks for the full name) | `YosefRamadan.github.io`   | Auto / 1 h |

Do not include a repository name or trailing path in the target. Wait for DNS propagation (usually minutes, up to a day), then confirm GitHub pages shows the domain as verified and enable **Enforce HTTPS**.

### 4.4 Launch checklist

1. `npm run verify` and `npm run format:check` pass locally (and `npm run test:e2e` with Chrome installed).
2. GitHub **CI** workflow is green on `main` and the **Deploy to GitHub Pages** workflow completes.
3. Open `https://ysa.ai.studio/`, `/ar/`, `/privacy/`, `/terms/`, `/ar/privacy/`, `/ar/terms/`, `/sitemap.xml`, `/robots.txt` and a non-existent path (serves `404.html`).
4. Confirm the padlock/HTTPS works and the footer shows the LinkedIn, GitHub, Privacy policy and Terms of use links.
5. In Pages CMS, save a small copy edit, confirm a commit lands on `main` and the deploy rebuilds; then test the **Deploy site** action.
6. `https://ysa.ai.studio/CNAME` contains `ysa.ai.studio` and the site loads its styles (proves `.nojekyll` was preserved).
7. Optional: check **Settings → Pages → GitHub Actions** history and repository **Variables** do not hold stale overrides.

## 5. Troubleshooting

| Symptom | Likely cause and fix |
| --- | --- |
| Build stops with `Invalid packages/content/data/settings.json` | `siteUrl`, `contactEmail` or a social link is invalid. Fix it in **Site settings**; each social needs a known platform (`linkedin`, `github`, `x`, `instagram`, `youtube`, `website`), a label and an `http(s)` URL. |
| Build stops with `Invalid site content at ...` | A required field in **Site copy** or **Legal pages** is empty, missing or invalid in one language. The path in the message names the exact field (`ar.hero.titleLead`, `en.legal.privacy.sections[0]`, …). Fill both languages. |
| Build stops with `Invalid PUBLIC_SITE_URL` / `Invalid PUBLIC_CONTACT_EMAIL` | An override variable is set incorrectly. Remove it or correct it in repository **Variables** / your local environment. |
| Build stops with `Unsupported projects.json version ... Expected version 4.` | The top-level `"version": 4` key in `projects.json` was changed. Restore it; `.pages.yml` preserves it on normal saves through `settings.content.merge`. |
| A project does not appear | Its `id`, `status`, `year`, English title/summary or Arabic title/summary is missing or invalid (or its id duplicates an earlier entry). Fix required fields. |
| New project shows no highlights/stack/layers/screenshots/website | That optional field is incomplete in one language or invalid. Complete both languages; screenshots need all four images. |
| Uploaded screenshot is rejected | Wrong type or over 8 MB. Use WebP, PNG, JPG or JPEG under 8 MB. Pages CMS renames it safely; keep files lowercase. |
| Flagship no longer shows the generative platform map | One or more screenshots were added to the flagship; a complete four-image set intentionally switches it to the screenshot showcase. Remove the screenshot fields to return to the layers diagram. |
| Pages CMS does not list the repository | Install/authorise the Pages CMS GitHub App for the account that owns the repository and grant access to it; make sure `.pages.yml` is on `main`. |
| Deploy job fails with a Pages/permission error | **Settings → Pages → Source** must be **GitHub Actions**, and Pages must be available for the repository/plan. Re-run the workflow after fixing it. |
| Site loads unstyled or `_astro` files 404 | The artifact lost `.nojekyll`, or Pages is deploying from a branch instead of Actions. Keep `include-hidden-files: true` in `deploy.yml` and Source = GitHub Actions. |
| Custom domain shows 404 or no HTTPS | DNS record must point `ysa` to `YosefRamadan.github.io` (no repo name), **Custom domain** must be saved as `ysa.ai.studio`, and `CNAME` must contain that host. Wait for DNS, then enable **Enforce HTTPS**. |
| Manual workflow run asks for `payload` | `deploy.yml` accepts the JSON payload Pages CMS sends. Enter `{}` when running it by hand from the Actions tab. |
| Edit saved but site looks unchanged | Check the resulting commit on `main` and the **Deploy to GitHub Pages** run; wait for completion and hard-refresh the page. |

## 6. Security and ownership notes

- Pages CMS authentication happens through GitHub OAuth and the Pages CMS GitHub App; this repository stores no tokens or passwords. Access is controlled by who has write access to the GitHub repository.
- The retired local admin (`apps/admin`) is no longer part of the workspace. The ignored folder `apps/admin/.data/` is left untouched on the owner's disk; never commit it and never upload it anywhere.
- GitHub Pages, Pages CMS and DNS are external services with their own availability and terms.
- The hosted Pages CMS interface and GitHub Actions execution remain unverified until the repository is pushed and the steps in sections 3–4 are completed.

---

# العربية

يغطي هذا الدليل التشغيل المحلي، وتحرير المحتوى عبر لوحة **Pages CMS** المستضافة، ونشر الموقع على GitHub Pages على العنوان `https://ysa.ai.studio`.

> **الحالة الحالية:** كل ما في هذا المستودع مُجهَّز ومُتحقَّق منه محليًا. مساحة العمل ليست مستودع Git بعد، لذلك لم تُجرَّب واجهة Pages CMS المستضافة ولا ملفات GitHub Actions ولا النشر على GitHub Pages من طرف إلى طرف. ينفّذ المالك خطوات GitHub وDNS أدناه مرة واحدة.

## 1. المتطلبات

- **Node.js `>=22.23.4`** (طُوِّر واختُبر على Node 24.18.0) مع npm المرفق (المستودع يستخدم npm workspaces وملف قفل).
- **Google Chrome** مثبَّت محليًا فقط إذا أردت تشغيل حزمة اختبارات المتصفح (`npm run test:e2e`). حزمة Playwright اعتماد تطويري فقط ولا تنزّل متصفحات.
- **حساب GitHub** — `YosefRamadan` لهذا الإطلاق — مع مستودع للموقع.
- **حساب Pages CMS** على [app.pagescms.org](https://app.pagescms.org) (نظام إدارة محتوى مستضاف مجاني بتسجيل دخول GitHub) لتحرير المحتوى من أي جهاز.
- صلاحية الوصول إلى إعدادات DNS للنطاق `ysa.ai.studio` لتخصيص النطاق.

على Windows PowerShell قد تمنع سياسة التنفيذ تشغيل سكربتات npm. استخدم `cmd /c "npm.cmd <script>"`، مثل `cmd /c "npm.cmd run verify"`.

## 2. التشغيل والتحقق محليًا

```bash
npm ci               # تثبيت الاعتماديات المطابقة تمامًا لملف package-lock.json
npm run dev          # توليد الرموز التصميمية ثم تشغيل خادم Astro للتطوير
npm run build        # توليد الرموز ثم بناء الموقع الثابت في apps/web/dist
npm run preview      # معاينة النسخة المبنية محليًا (http://localhost:4321)
npm test             # اختبارات الوحدات والمحتوى (Vitest)
npm run test:e2e     # البناء ثم اختبارات Playwright في Chrome المثبَّت
npm run verify       # الرموز + فحص الأنواع + ESLint + الاختبارات + بناء الإنتاج
npm run format:check # فحص تنسيق Prettier (استخدم `npm run format` للإصلاح)
```

ينتج `npm run build` موقعًا ثابتًا كاملًا في `apps/web/dist` يتضمن:

- `/` (الإنجليزية) و `/ar/` (العربية، RTL)
- `/privacy/` و `/terms/` و `/ar/privacy/` و `/ar/terms/`
- `404.html` و `sitemap.xml` و `robots.txt` و `CNAME` و `.nojekyll`
- `og/og-default.png` و `icons/icon.svg` و `site.webmanifest` وأصول `_astro/` وصور `work/` المرفوعة

لا يحتاج الموقع إلى خادم أو قاعدة بيانات أو واجهة برمجية وقت التشغيل.

### متغيرات البيئة (تجاوزات اختيارية وقت البناء)

القيم الحقيقية الافتراضية للإطلاق موجودة في `packages/content/data/settings.json` وقابلة للتحرير من Pages CMS:

- عنوان الموقع: `https://ysa.ai.studio`
- بريد التواصل: `studioysa9@gmail.com`
- الحسابات الاجتماعية: LinkedIn ‏(`https://www.linkedin.com/in/yosef-ramadan-241264453/`) وGitHub ‏(`https://github.com/YosefRamadan/`)

يتجاوز متغيرا البناء الاختياريان التاليان هذه القيم دون تعديل ملفات المحتوى:

| المتغير                | يستبدل                   | ملاحظات                                                                                                                            |
| ---------------------- | ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `PUBLIC_SITE_URL`      | `siteUrl`                | رابط `http(s)` مطلق دون بيانات دخول أو استعلام أو hash، وتُحذف الشرطة المائلة الأخيرة. يُستخدم في canonical وhreflang وOG وJSON-LD وsitemap وrobots ومضيف ملف `CNAME`. |
| `PUBLIC_CONTACT_EMAIL` | `contactEmail`           | بريد إلكتروني صحيح تستخدمه كل أزرار وروابط `mailto:`.                                                                               |

إذا كان المتغير غير موجود أو فارغًا يعود البناء إلى قيم `settings.json`. القيمة غير الصالحة تُوقف البناء برسالة واضحة بدل نشر رابط أو بريد معطوب. في GitHub Actions أضفهما كـ **Variables** في المستودع (`Settings → Secrets and variables → Actions → Variables`) عند الحاجة إلى تجاوز؛ ولا تحتاجهما في الإطلاق العادي.

## 3. تحرير المحتوى عبر Pages CMS (لوحة الإدارة المستضافة)

يستخدم الموقع **Pages CMS** بدل لوحة محلية أو خادم خلفي مخصص. هو نظام إدارة محتوى مستضاف مجاني قائم على Git: تسجّل الدخول بحساب GitHub، وتحرّر نماذج تُبنى من الملف `.pages.yml` في جذر المستودع، وكل عملية حفظ تُنشئ commit للملف JSON أو الوسائط في المستودع. بعدها يعيد GitHub Actions بناء الموقع ونشره. لا توجد كلمات مرور أو رموز وصول أو قواعد بيانات أو صفحة إدارة داخل هذا المستودع.

### 3.1 ما الذي يمكنك تحريره

| قسم Pages CMS | الملف | ما الذي يتحكم فيه |
| --- | --- | --- |
| **Site settings** | `packages/content/data/settings.json` | عنوان الموقع العام (أساس canonical وsitemap و`CNAME`) وبريد التواصل وقائمة الروابط الاجتماعية المرتّبة (`platform` و`label` و`href`). |
| **Site copy** | `packages/content/data/site.json` | كل نص ظاهر بالإنجليزية والعربية: meta/SEO والتنقّل وقائمة الجوال وشاشة الإقلاع والهيرو والاستوديو والأعمال وتسميات قسم العمل والتواصل والتذييل وصفحة 404. |
| **Legal pages** | `packages/content/data/legal.json` | سياسة الخصوصية وشروط الاستخدام بالإنجليزية والعربية: العنوان والمقدمة وتاريخ التحديث والأقسام والفقرات وكتلة التواصل ونص العودة للرئيسية. |
| **Projects** | `packages/content/data/projects.json` | قائمة المشاريع بصيغة الإصدار 4، ومنها المشروع الرئيسي `ysa-studio-platform`: الحالة والسنة والعنوان والملخص والعنوان الفرعي والعميل وشارة الحالة (بالإنجليزية والعربية) وأبرز النقاط والتقنيات ورابط الموقع وطبقات خريطة المنصّة ولقطات الشاشة. |
| **Project screenshots** (الوسائط) | `apps/web/public/work` عبر `/work` | مكتبة لقطات حقول الصور الأربعة (سطح المكتب/الجوال × الفاتح/الداكن). تقبل WebP وPNG وJPG وJPEG حتى 8 ميغابايت وتعيد تسمية الملفات المرفوعة بأسماء أحرف صغيرة آمنة للروابط. |

الصور الثابتة في التصميم (مثل صورة Open Graph والأيقونات) أصول هوية مولّدة وليست عناصر محتوى.

### 3.2 تفعيل Pages CMS بعد رفع المستودع إلى GitHub

1. أنشئ مستودع GitHub تحت `YosefRamadan` وادفع الفرع `main` (انظر القسم 4).
2. افتح [app.pagescms.org](https://app.pagescms.org) وسجّل الدخول عبر **GitHub**.
3. ثبّت/فوّض تطبيق Pages CMS على GitHub لحساب `YosefRamadan` وامنحه صلاحية الوصول إلى مستودع الموقع.
4. ابحث عن المستودع وافتحه. يقرأ Pages CMS الملف `.pages.yml` من الفرع الافتراضي (`main`) ويعرض **Site settings** و**Site copy** و**Legal pages** و**Projects** مع مكتبة الوسائط **Project screenshots**.
5. افتح عنصرًا موجودًا، أجرِ تعديلًا بسيطًا واحفظه. تحقّق من commit على GitHub ومن تشغيل مسار **Deploy to GitHub Pages**. بعد نجاح ذلك تابع التحرير من Pages CMS.

زر **Deploy site** في الشريط الجانبي لـ Pages CMS يشغّل الملف `.github/workflows/deploy.yml` يدويًا (workflow dispatch). كل حفظ عادي يُطلق عملية نشر تلقائيًا عبر commit إلى `main`، لذا فالزر مجرد وسيلة لإعادة النشر دون تعديل محتوى.

### 3.3 قواعد التحرير

- **اللغتان مطلوبتان.** في **Site copy** و**Legal pages** تتطابق الحقول بين الإنجليزية والعربية. وفي **Projects** يُشترط وجود `title` و`summary` باللغتين؛ وكل حقل ثنائي اللغة اختياري (`subtitle` و`client` و`statusLabel` و`highlights` و`stack` و`label`/`caption` للطبقات) يجب تعبئته **باللغتين** أو تركه فارغًا فيهما.
- **الحقول الاختيارية للمشروع تُقبل كاملة أو تُهمل.** إذا كان حقل اختياري غير مكتمل في إحدى اللغتين أو غير صالح، يظهر المشروع لكن يُحذف ذلك الحقل الاختياري بصمت. أما الحقول الإلزامية (`id` و`status` و`year` و`title` و`summary` باللغتين) فيجب أن تكون صالحة وإلا يُتجاهل المشروع.
- **أبقِ المشروع الرئيسي أولًا.** المشروع ذو المعرف `ysa-studio-platform` يظهر دائمًا في المقدمة؛ لا تغيّر معرفه. حالته وسنته ونصوصه وأبرز نقاطه وتقنياته وطبقاته ورابط موقعه ولقطاته قابلة للتحرير مثل أي مشروع آخر.
- **معرفات المشاريع** ثابتة بأحرف لاتينية صغيرة وشرطات (`atlas-platform`). تغيير المعرف لا يعيد تسمية ملفات اللقطات القديمة، لذا اختر الصور من جديد عند تغيير المعرف. عند تكرار المعرف يُعتمد أول عنصر.
- **ترتيب المشاريع** في القائمة هو ترتيب العرض بعد المشروع الرئيسي.
- **اللقطات تستبدل الرسم التوليدي فقط عند اكتمال الأربع.** ارفع سطح المكتب فاتح وداكن والجوال فاتح وداكن عبر حقول الصور. المجموعة الناقصة تُهمل ويعود المشروع إلى مخطط الطبقات (أو بلا رسم إن لم توجد طبقات). التقط الفاتح والداكن بنفس حجم النافذة كي لا يتغيّر التخطيط عند تبديل السمة.
- **النصوص القانونية** مكتوبة بلغة واضحة ولا تحتوي بريدًا مكتوبًا داخلها: زر التواصل يستخدم دائمًا **Site settings → Contact email**. حدّث نص **Last updated** (مثل `24 December 2026` / `24 ديسمبر 2026`) عند أي تعديل على السياسة أو الشروط.
- **تغيير النطاق:** عدّل **Site settings → Public site URL** ثم أعد البناء؛ تتبعه تلقائيًا روابط canonical وsitemap وrobots والبيانات المنظّمة وملف `CNAME`. ثم حدّث النطاق المخصص وسجل DNS في GitHub ومزوّد النطاق كما في القسم 4.
- **لا أسرار في المستودع.** لا ترفع ملفات `.env` أو بيانات دخول أو المجلد القديم المتجاهَل `apps/admin/.data/`.

### 3.4 إن فضّلت عدم استخدام Pages CMS

كل ما يكتبه Pages CMS ملفات JSON عادية تحت `packages/content/data/`. يمكنك تعديلها محليًا أو مباشرة على GitHub ثم عمل commit. اتبع القواعد أعلاه وشغّل `npm run verify` قبل الدفع. يجب أن توجد صور `work` المشار إليها في `projects.json` تحت `apps/web/public/work/` بأسماء أحرف صغيرة وشرطات مطابقة للنمط `/work/<name>.(webp|png|jpg|jpeg)`.

## 4. النشر على GitHub Pages

المسار `.github/workflows/deploy.yml` يبني الموقع وينشر `apps/web/dist` على GitHub Pages عند كل دفعة إلى `main`. أما `.github/workflows/ci.yml` فيشغّل فحص التنسيق و`npm run verify` و`npm run test:e2e`.

### 4.1 إنشاء المستودع والدفع (مرة واحدة، من المالك)

مساحة العمل ليست مستودع Git حاليًا. من مجلد المشروع:

```bash
git init
git branch -M main
git status                 # راجع الملفات قبل الـ commit واستبعد أي مجلدات محلية غير ذات صلة والأسرار
git add .
git commit -m "Launch YSA STUDIO"
git remote add origin https://github.com/YosefRamadan/<repository-name>.git
git push -u origin main
```

استخدم مستودعًا **عامًا** مع الخطة المجانية لـ GitHub Pages، أو أي ظهور تسمح به خطتك. تأكد من أن `git status` لا يتضمن `.env` أو `apps/admin/.data/` أو `node_modules/` أو `dist/` أو مخرجات الاختبارات أو مجلدات محلية غير ذات صلة قبل الـ commit.

### 4.2 تفعيل GitHub Pages

1. في المستودع افتح **Settings → Pages**.
2. تحت **Build and deployment → Source** اختر **GitHub Actions** (وليس *Deploy from a branch*).
3. شغّل أو انتظر مسار **Deploy to GitHub Pages** (`deploy.yml`) حتى يكتمل دون أخطاء.
4. تحت **Custom domain** أدخل `ysa.ai.studio` واحفظ.
5. بعد إعداد DNS وتحقق GitHub منه فعّل **Enforce HTTPS**.

المسار يطلب الصلاحيات المطلوبة (`contents: read` و`pages: write` و`id-token: write`) ويمرّر `.nojekyll` ضمن حزمة النشر (`include-hidden-files: true`) حتى يُخدَم مجلد `_astro` بشكل صحيح.

### 4.3 إعداد DNS للنطاق `ysa.ai.studio`

في مزوّد DNS لنطاق `ai.studio` أضف السجل:

| النوع   | الاسم / Host                         | القيمة / Target            | TTL         |
| ------- | ------------------------------------ | -------------------------- | ----------- |
| `CNAME` | `ysa` (أو `ysa.ai.studio` إن كان المزوّد يطلب الاسم الكامل) | `YosefRamadan.github.io`   | تلقائي / ساعة |

لا تضف اسم المستودع أو مسارًا إلى القيمة. انتظر انتشار DNS (عادة دقائق وحتى يوم)، ثم تأكد من أن GitHub أظهر النطاق كمتعرَّف عليه وفعّل **Enforce HTTPS**.

### 4.4 قائمة التحقق قبل الإطلاق

1. نجاح `npm run verify` و`npm run format:check` محليًا (و`npm run test:e2e` عند توفر Chrome).
2. نجاح مسار **CI** على `main` واكتمال مسار **Deploy to GitHub Pages**.
3. فتح `https://ysa.ai.studio/` و`/ar/` و`/privacy/` و`/terms/` و`/ar/privacy/` و`/ar/terms/` و`/sitemap.xml` و`/robots.txt` ومسار غير موجود (يعرض `404.html`).
4. التأكد من عمل HTTPS وظهور روابط LinkedIn وGitHub وسياسة الخصوصية وشروط الاستخدام في التذييل.
5. حفظ تعديل بسيط في Pages CMS والتأكد من وصول commit إلى `main` وإعادة البناء، ثم تجربة زر **Deploy site**.
6. احتواء `https://ysa.ai.studio/CNAME` على `ysa.ai.studio` وتحميل الأنماط بنجاح (دليل الحفاظ على `.nojekyll`).
7. اختياريًا: مراجعة سجل **Settings → Pages → GitHub Actions** وعدم وجود تجاوزات قديمة في **Variables**.

## 5. حل المشكلات

| العَرَض | السبب المحتمل والحل |
| --- | --- |
| توقف البناء برسالة `Invalid packages/content/data/settings.json` | قيمة `siteUrl` أو `contactEmail` أو أحد الروابط الاجتماعية غير صالحة. صحّحها في **Site settings**؛ كل رابط يحتاج منصّة معروفة (`linkedin` أو `github` أو `x` أو `instagram` أو `youtube` أو `website`) وتسمية ورابط `http(s)`. |
| توقف البناء برسالة `Invalid site content at ...` | حقل إلزامي في **Site copy** أو **Legal pages** فارغ أو ناقص أو غير صالح في إحدى اللغتين. المسار في الرسالة يحدد الحقل بالضبط (`ar.hero.titleLead` أو `en.legal.privacy.sections[0]`...). املأ اللغتين. |
| توقف البناء برسالة `Invalid PUBLIC_SITE_URL` / `Invalid PUBLIC_CONTACT_EMAIL` | متغير التجاوز مضبوط بشكل خاطئ. احذفه أو صحّحه في **Variables** بالمستودع أو في بيئتك المحلية. |
| توقف البناء برسالة `Unsupported projects.json version ... Expected version 4.` | تغيّر المفتاح العلوي `"version": 4` في `projects.json`. أعده كما هو؛ يحافظ `.pages.yml` عليه في الحفظ العادي عبر `settings.content.merge`. |
| مشروع لا يظهر | حقول `id` أو `status` أو `year` أو العنوان/الملخص الإنجليزي أو العربي ناقصة أو غير صالحة (أو أن المعرف مكرر لعنصر سابق). صحّح الحقول الإلزامية. |
| مشروع جديد بلا أبرز نقاط أو تقنيات أو طبقات أو لقطات أو رابط | ذلك الحقل الاختياري غير مكتمل في إحدى اللغتين أو غير صالح. أكمله باللغتين؛ وللقطات يجب رفع الصور الأربع. |
| رفض صورة مرفوعة | النوع غير مدعوم أو الحجم يتجاوز 8 ميغابايت. استخدم WebP أو PNG أو JPG أو JPEG بحجم أقل من 8 ميغابايت. يعيد Pages CMS تسميتها بأمان؛ أبقِ الأسماء بأحرف صغيرة. |
| اختفاء خريطة المنصّة التوليدية من المشروع الرئيسي | أُضيفت لقطة شاشة أو أكثر للمشروع الرئيسي؛ مجموعة الصور الأربع الكاملة تبدّله عمدًا إلى معرض اللقطات. احذف حقول اللقطات للعودة إلى مخطط الطبقات. |
| Pages CMS لا يعرض المستودع | ثبّت/فوّض تطبيق Pages CMS على GitHub للحساب المالك للمستودع وامنحه الصلاحية؛ وتأكد من وجود `.pages.yml` على `main`. |
| فشل النشر بخطأ صفحات/صلاحيات | يجب أن يكون **Settings → Pages → Source** على **GitHub Actions** وأن تكون Pages متاحة للمستودع/الخطة. أعد تشغيل المسار بعد الإصلاح. |
| الموقع بلا تنسيق أو ملفات `_astro` تعطي 404 | فقدت الحزمة ملف `.nojekyll` أو أن Pages ينشر من فرع بدل Actions. أبقِ `include-hidden-files: true` في `deploy.yml` و Source = GitHub Actions. |
| النطاق المخصص يعطي 404 أو بلا HTTPS | يجب أن يشير سجل DNS من `ysa` إلى `YosefRamadan.github.io` (بدون اسم المستودع)، وأن يُحفظ **Custom domain** باسم `ysa.ai.studio`، وأن يحتوي `CNAME` على هذا المضيف. انتظر DNS ثم فعّل **Enforce HTTPS**. |
| التشغيل اليدوي للمسار يطلب `payload` | يقبل `deploy.yml` حمولة JSON التي يرسلها Pages CMS. أدخل `{}` عند تشغيله يدويًا من تبويب Actions. |
| حُفظ التعديل لكن الموقع لم يتغير | تحقق من commit الناتج على `main` ومن تشغيل **Deploy to GitHub Pages**، وانتظر اكتماله ثم حدّث الصفحة تحديثًا قسريًا. |

## 6. ملاحظات الأمان والملكية

- مصادقة Pages CMS تتم عبر GitHub OAuth وتطبيق Pages CMS على GitHub؛ لا يخزّن هذا المستودع أي رموز أو كلمات مرور. الوصول محكوم بمن يملك صلاحية الكتابة في مستودع GitHub.
- لوحة الإدارة المحلية السابقة (`apps/admin`) لم تعد جزءًا من مساحة العمل. بقي المجلد المتجاهَل `apps/admin/.data/` على قرص المالك دون مساس؛ لا تعمل له commit ولا ترفعه إلى أي مكان.
- GitHub Pages وPages CMS وDNS خدمات خارجية لها توفّرها وشروطها الخاصة.
- تبقى واجهة Pages CMS المستضافة وتشغيل GitHub Actions غير مُجرَّبين حتى يُرفع المستودع وتُستكمل خطوات القسمين 3–4.
