-- 動物資料表
-- 選填欄位（breed、age、gender、neutered、vaccine_status、photo_url、description）
-- 為 NULL 時，前端會顯示「收容所尚未提供」。
-- neutered：TRUE = 已結紮、FALSE = 未結紮、NULL = 收容所尚未提供
-- status：available = 待領養、adopted = 已被領養、removed = 已下架（API 與清單皆不顯示）
CREATE TABLE IF NOT EXISTS animals (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  species VARCHAR(50) NOT NULL,
  breed VARCHAR(100),
  age VARCHAR(50),
  gender VARCHAR(20),
  size VARCHAR(20) NOT NULL,
  neutered BOOLEAN,
  vaccine_status TEXT,
  photo_url TEXT,
  monthly_cost INTEGER NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'available'
    CHECK (status IN ('available', 'adopted', 'removed')),
  description TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- 豆豆：待領養，所有欄位都有值（含照片）
INSERT INTO animals (name, species, breed, age, gender, size, neutered, vaccine_status, photo_url, monthly_cost, status, description)
SELECT '豆豆', '狗狗', '米克斯', '約 2 歲', '男生', '中型', TRUE, '已打兩劑', '/assets/animals/doudou.svg', 2500, 'available',
       '個性溫和親人，喜歡被摸肚子，散步時很守規矩。看到其他狗狗會先在旁邊觀察，熟了之後就會一起玩。'
WHERE NOT EXISTS (SELECT 1 FROM animals WHERE name = '豆豆');

-- 阿福：已被領養
INSERT INTO animals (name, species, breed, age, gender, size, neutered, vaccine_status, photo_url, monthly_cost, status, description)
SELECT '阿福', '狗狗', '黃金獵犬', '5 歲', '男生', '大型', TRUE, '已完成年度疫苗', NULL, 3500, 'adopted',
       '憨厚貪吃的大暖男，已經找到愛他的家人了。'
WHERE NOT EXISTS (SELECT 1 FROM animals WHERE name = '阿福');

-- 橘子：已下架（API 與清單都不會出現）
INSERT INTO animals (name, species, breed, age, gender, size, neutered, vaccine_status, photo_url, monthly_cost, status, description)
SELECT '橘子', '貓咪', '虎斑橘貓', '6 個月', '男生', '小型', FALSE, '已打第一劑', NULL, 1800, 'removed',
       '好奇心旺盛的小吃貨，活潑好動，能與其他貓咪和平相處。'
WHERE NOT EXISTS (SELECT 1 FROM animals WHERE name = '橘子');

INSERT INTO animals (name, species, breed, age, gender, size, neutered, vaccine_status, photo_url, monthly_cost, status, description)
SELECT '豆漿', '貓咪', '米克斯（白貓）', '1 歲 2 個月', '女生', '小型', TRUE, '已完成基本疫苗', NULL, 1500, 'available',
       '親人愛撒嬌，喜歡曬太陽與逗貓棒。'
WHERE NOT EXISTS (SELECT 1 FROM animals WHERE name = '豆漿');

INSERT INTO animals (name, species, breed, age, gender, size, neutered, vaccine_status, photo_url, monthly_cost, status, description)
SELECT '阿財', '狗狗', '台灣土狗（米克斯）', '2 歲', '男生', '中型', FALSE, '已打一劑', NULL, 2200, 'available',
       E'個性穩重聰明，會基本坐下與握手指令，適合喜歡戶外散步的家庭。\n剛來收容所時有點怕生，現在已經會主動靠近志工討摸摸。\n需要每天至少兩次散步，精力充沛，適合有院子或附近有公園的家庭。'
WHERE NOT EXISTS (SELECT 1 FROM animals WHERE name = '阿財');

-- 麻糬：示範選填欄位未提供（性別、是否結紮、疫苗、照片皆為 NULL）
INSERT INTO animals (name, species, breed, age, gender, size, neutered, vaccine_status, photo_url, monthly_cost, status, description)
SELECT '麻糬', '狗狗', '柴犬', '3 歲', NULL, '中型', NULL, NULL, NULL, 2800, 'available',
       '溫順安靜，已完成晶片植入，期待一個溫暖的新家。'
WHERE NOT EXISTS (SELECT 1 FROM animals WHERE name = '麻糬');
