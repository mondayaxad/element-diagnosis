-- ============================================================
-- スターコネクト 04：画像の置き場所（Storage のバケット sc-media）。Preview DB 用の下書き（本番はご承認の後）
--   ・非公開のバケット。読み書きはサーバー用キー（service_role）だけ。利用者のブラウザからは直接読み書きしない
--     （画面へは、見てよい人にだけ期限つきの署名付き URL を渡す。公開ページのカードは /t/:slug/card が公開中の人だけ返す）
--   ・JPEG・WebP だけ、1枚 400KB まで（サーバーでも先頭のバイトと大きさを確かめる）
--   ・既存の表・既存のバケットには触れない。何度実行しても同じ
-- ============================================================
begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('sc-media', 'sc-media', false, 409600, array['image/jpeg', 'image/webp'])
on conflict (id) do nothing;
commit;
