-- 日文重音參考資料，所有人共用。資料來自 Kanjium（https://github.com/mifunetoshiro/kanjium）的 accents.txt，
-- 授權 CC BY-SA 4.0（https://creativecommons.org/licenses/by-sa/4.0/）。作者指定的出處文字：
-- "The pitch accent notation, verb particle data, phonetics, homonyms and other additions or modifications
-- to EDICT, KANJIDIC or KRADFILE were provided by Uros O. through his free database."
-- 讀音是空字串代表只有假名的字（例如 ああ），跟原檔一樣。匯入時去掉了重複的列，匯入方式見 import_ja_pitch_accents.sql
CREATE TABLE ja_pitch_accents (
    word TEXT NOT NULL CHECK(word <> ''),
    reading TEXT NOT NULL,
    accent TEXT NOT NULL CHECK(accent <> ''),
    PRIMARY KEY (word, reading)
);
