# TODOアプリ

ブラウザだけで使えるシンプルなTODO管理アプリです。`index.html` を開くだけで動作し、TODOの登録日と完了日を自動記録します。さらに月ごとのカレンダーで、いつ登録していつ完了したかを振り返れます。

## できること

- TODOの追加、完了切り替え、削除
- `localStorage` への自動保存
- 登録日の自動記録
- 完了時の完了日自動記録
- 未完了 / 完了済み / すべて の絞り込み
- 月送り付きカレンダーでの履歴確認

## ファイル構成

- [index.html](/C:/codex/active/diary/index.html): 画面の構造
- [styles.css](/C:/codex/active/diary/styles.css): UIスタイル
- [app.js](/C:/codex/active/diary/app.js): TODO管理、保存、カレンダー描画
- [app.test.js](/C:/codex/active/diary/app.test.js): Nodeベースの簡易テスト
- [manual-test.md](/C:/codex/active/diary/manual-test.md): ブラウザでの確認手順

## 使い方

1. [index.html](/C:/codex/active/diary/index.html) をブラウザで開きます。
2. 入力欄にTODOを入れて `追加` を押します。
3. チェックボックスで完了にすると、その日の完了日が自動で記録されます。
4. 画面下部のカレンダーで、登録日と完了日を月ごとに確認できます。

## テスト

以下でロジックの回帰確認ができます。

```bash
node app.test.js
```

ブラウザでの手動確認は [manual-test.md](/C:/codex/active/diary/manual-test.md) を参照してください。
