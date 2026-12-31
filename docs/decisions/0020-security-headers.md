# 0020 セキュリティヘッダーと CSP

- 状態：採用
- 関連：0007・0008（配信）、0017（キャッシュ）、#228

## 背景

静的なサイトで入力欄もないが、配信の設定ひとつで防げる攻撃（他サイトの枠への埋め込み、想定外のスクリプトの実行、MIME の推測）は防いでおく。採用の担当者が URL を開くサイトなので、ヘッダーの検査サービスで指摘されない状態にもしておく。

## 決定

- **CSP は HTTP ヘッダーで送る**。`integrations/security-headers.ts` がビルド後に全ページの HTML を読み、実行されるインラインスクリプト（`is:inline` の配色・遷移、Astro がまとめた module、先読みの `speculationrules`）の SHA-256 を集めて、`dist/_headers` の `/*` に書く。
  - Astro の `security.csp` は使わない。`<meta>` で出るため、meta より前にある head のスクリプトに効かず、`is:inline` のスクリプトはハッシュに入らず、`frame-ancestors` も meta では効かないため。
  - `script-src` は `'self'` とハッシュ、アクセス解析の配信元（下）だけ。`unsafe-inline`・`unsafe-eval` は許さない。`on〜` 属性のイベントハンドラーは書かない。
  - `style-src` は `'unsafe-inline'` を許す。部品の位置や時間差を `style="--i: 3"` のような変数で渡しているため。スタイルからはスクリプトを実行できない。
  - `font-src`・`img-src` は `data:` も許す（見出しのフォントの一部が CSS に埋め込まれる）。
  - `frame-ancestors 'none'`、`object-src 'none'`、`base-uri 'self'`、`form-action 'self'`。
- **アクセス解析**：Cloudflare Web Analytics を使う（2026-12-25 本人の判断）。スクリプトは Cloudflare が配信時に HTML へ差し込むので、リポジトリにもビルドにも現れない。`script-src` に `https://static.cloudflareinsights.com` だけを足す。記録の送り先は自サイトの `/cdn-cgi/rum` なので、`connect-src` は `'self'` のまま（本番で確認）。使うのをやめるときは、Cloudflare の管理画面で止めてからここも外す。
- **ほかのヘッダー**：`X-Content-Type-Options: nosniff`、`Referrer-Policy: strict-origin-when-cross-origin`、`Permissions-Policy`（カメラ・マイク・位置情報・決済・USB を使わない）、`Cross-Origin-Opener-Policy: same-origin`、`Strict-Transport-Security`（1 年）。`.dev` は最上位ドメインごとブラウザの HSTS preload リストに入っているので、`preload` と `includeSubDomains` は付けない（付けても守りは増えない）。
- 原稿にコードブロックはないので、Markdown の Shiki（inline style を出す）は止める。

## 確かめ方

- `pnpm verify:dist` が、統合とは別に全ページのインラインスクリプトを数え直し、`_headers` の CSP で許されているか、`on〜` 属性がないか、必須の指令とほかの保護ヘッダーがあるかを確かめる。公開するつもりのない種類のファイル（`.env`、ソースマップ、控えなど）と、秘密の鍵の形の文字列も、ここで止める。
- E2E（`pages.spec.ts`）は全ページでコンソールのエラーがないことを確かめる。CSP の違反はコンソールのエラーになるので、ここで落ちる。
- 本番は `curl -sI https://9me.dev/home` でヘッダーを確かめる。アクセス解析は手元と CI では差し込まれないので、本番のページをヘッドレスのブラウザで開き、コンソールに CSP の違反がなく `/cdn-cgi/rum` への送信が成功することを見る。

## 変えるとき

- インラインスクリプトを足しても、ビルドがハッシュを足すので手作業は要らない。外部の配信元（解析・埋め込みなど）を足すときは、`buildCsp` の該当する指令に足す。
