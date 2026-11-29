# 想起の練習タイマー

テンプレートを選び、必要に応じて工程名・分・秒・順番を調整してから開始します。各工程の切り替え時と、最後の工程が終わったときに通知音が鳴ります。端末のロックやブラウザーのバックグラウンド制限で、通知音が遅れる場合があります。

## テンプレートを管理する

リポジトリの [templates.json](templates.json) を編集します。テンプレートには `name` と `steps` を指定します。工程には `name`、1〜59999 の整数で指定する `seconds`、任意の説明 `note` を入れます。配列に書いた順番が画面に反映されます。ページでの工程変更はその回限りです。

## 公開・プレビュー

GitHub の Settings → Pages → Build and deployment で「Deploy from a branch」を選び、`main` の `/ (root)` を公開します。

ローカル確認はこのディレクトリで `python3 -m http.server 8000` を実行し、[localhost:8000](http://localhost:8000/) を開きます。
