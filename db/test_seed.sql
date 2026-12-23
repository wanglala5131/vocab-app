-- 只給測試資料庫用：e2e 測試的資料都屬於這個使用者（api/test/sign-in.ts 的 TEST_USER_ID）
-- 密碼先隨便填，測試登入前會換成測試密碼
INSERT INTO users (id, email, password_hash)
OVERRIDING SYSTEM VALUE
VALUES (5, 'test@example.com', 'not-a-real-hash');

-- 指定 id 不會動到序號，要自己往後調，不然之後新增的使用者會拿到 5 而撞號
SELECT setval(pg_get_serial_sequence('users', 'id'), 5);
