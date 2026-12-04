BEGIN;

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS quiz_passed BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS quiz_passed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS quiz_next_retry_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS quiz_questions (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  species TEXT NOT NULL CHECK (species IN ('cat', 'dog', 'general')),
  question_type TEXT NOT NULL CHECK (question_type IN ('boolean', 'choice')),
  prompt TEXT NOT NULL,
  options JSONB NOT NULL,
  correct_answer TEXT NOT NULL,
  explanation TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS quiz_attempts (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  species TEXT NOT NULL CHECK (species IN ('cat', 'dog')),
  questions_snapshot JSONB NOT NULL,
  answers JSONB,
  score INTEGER,
  total_questions INTEGER NOT NULL DEFAULT 10,
  passed BOOLEAN,
  wrong_questions JSONB,
  status TEXT NOT NULL DEFAULT 'in_progress' CHECK (status IN ('in_progress', 'submitted')),
  started_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  submitted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS quiz_attempts_user_status_idx
  ON quiz_attempts (user_id, status, started_at DESC);

-- 通用題目（general，6 題：3 是非 + 3 選擇）
INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'general', 'boolean', '領養毛孩是一輩子的承諾，搬家、結婚或生小孩時也不應隨意棄養。',
  '[{"key":"true","text":"是"},{"key":"false","text":"否"}]'::jsonb, 'true',
  '飼主對寵物負有終生照顧責任，人生規劃變動應提前安排妥善照顧方案。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '領養毛孩是一輩子的承諾，搬家、結婚或生小孩時也不應隨意棄養。');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'general', 'boolean', '只要毛孩看起來精神不錯，就不需要定期打疫苗或做年度健康檢查。',
  '[{"key":"true","text":"是"},{"key":"false","text":"否"}]'::jsonb, 'false',
  '定期預防針與健檢能及早發現潛在疾病並預防致命傳染病。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '只要毛孩看起來精神不錯，就不需要定期打疫苗或做年度健康檢查。');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'general', 'boolean', '替毛孩植入晶片並完成寵物登記，有助於走失時快速尋回。',
  '[{"key":"true","text":"是"},{"key":"false","text":"否"}]'::jsonb, 'true',
  '依台灣動物保護法規定，犬隻須植入晶片並辦理登記，貓咪亦建議植入晶片。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '替毛孩植入晶片並完成寵物登記，有助於走失時快速尋回。');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'general', 'choice', '以下哪種人類食物對貓狗都具有高度毒性，絕對不可餵食？',
  '[{"key":"A","text":"水煮雞胸肉（無調味）"},{"key":"B","text":"巧克力與洋蔥"},{"key":"C","text":"蒸熟的南瓜泥"},{"key":"D","text":"蘋果果肉（去籽）"}]'::jsonb, 'B',
  '巧克力中的可可鹼與洋蔥中的硫化物會對貓狗造成嚴重中毒反應。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '以下哪種人類食物對貓狗都具有高度毒性，絕對不可餵食？');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'general', 'choice', '帶回剛領養的毛孩回家後，前幾天最重要的做法是什麼？',
  '[{"key":"A","text":"立刻帶去寵物聚會認識新朋友"},{"key":"B","text":"馬上洗澡並強迫抱著安撫"},{"key":"C","text":"提供安靜安全的小空間，讓牠慢慢適應環境"},{"key":"D","text":"直接換成全新品牌的飼料"}]'::jsonb, 'C',
  '新環境會讓毛孩緊張，先給予安靜空間與時間適應能降低壓力。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '帶回剛領養的毛孩回家後，前幾天最重要的做法是什麼？');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'general', 'choice', '關於替毛孩結紮（絕育）的優點，下列何者正確？',
  '[{"key":"A","text":"可降低特定生殖系統疾病風險並避免意外繁殖"},{"key":"B","text":"結紮後毛孩就不再需要喝水"},{"key":"C","text":"結紮後永遠不需要驅蟲"},{"key":"D","text":"結紮會讓毛孩失去記憶"}]'::jsonb, 'A',
  '結紮能有效減少子宮蓄膿、乳腺腫瘤等疾病風險，並減少流浪動物產生。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '關於替毛孩結紮（絕育）的優點，下列何者正確？');

-- 貓咪專屬題目（cat，7 題：3 是非 + 4 選擇）
INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'cat', 'boolean', '養貓的家庭應做好陽台與窗戶防護（如防護網），避免貓咪墜樓發生危險。',
  '[{"key":"true","text":"是"},{"key":"false","text":"否"}]'::jsonb, 'true',
  '貓咪好奇心強且會追逐鳥蟲，未加裝防護網容易發生墜樓意外。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '養貓的家庭應做好陽台與窗戶防護（如防護網），避免貓咪墜樓發生危險。');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'cat', 'boolean', '百合花對貓咪具有極高腎毒性，甚至花粉或花瓶水都可能導致貓咪急性腎衰竭。',
  '[{"key":"true","text":"是"},{"key":"false","text":"否"}]'::jsonb, 'true',
  '百合科植物對貓咪極度危險，養貓家庭應避免擺放百合花。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '百合花對貓咪具有極高腎毒性，甚至花粉或花瓶水都可能導致貓咪急性腎衰竭。');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'cat', 'boolean', '貓咪可以長期只吃素食飼料，不需要攝取動物性蛋白質。',
  '[{"key":"true","text":"是"},{"key":"false","text":"否"}]'::jsonb, 'false',
  '貓是純肉食性動物，必須從動物性蛋白中獲取牛磺酸等必需營養素。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '貓咪可以長期只吃素食飼料，不需要攝取動物性蛋白質。');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'cat', 'choice', '家裡同時飼養多隻貓時，建議準備多少個貓砂盆？',
  '[{"key":"A","text":"無論幾隻貓都共用 1 個"},{"key":"B","text":"貓咪數量 + 1 個（例如 2 隻貓準備 3 個）"},{"key":"C","text":"每週只清一次貓砂即可"},{"key":"D","text":"放在吵雜的洗衣機旁最好"}]'::jsonb, 'B',
  '「N + 1」原則能減少貓咪因爭奪廁所而亂尿尿或泌尿道發炎的壓力。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '家裡同時飼養多隻貓時，建議準備多少個貓砂盆？');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'cat', 'choice', '如果貓咪出現頻繁進出貓砂盆卻尿不出來或哀嚎，應該怎麼處理？',
  '[{"key":"A","text":"先觀察一週再說"},{"key":"B","text":"多餵一點乾飼料"},{"key":"C","text":"可能是泌尿道阻塞，應立即就醫"},{"key":"D","text":"幫牠換新的貓抓板"}]'::jsonb, 'C',
  '尿道阻塞可能在 24～48 小時內危及生命，必須立即送醫檢查。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '如果貓咪出現頻繁進出貓砂盆卻尿不出來或哀嚎，應該怎麼處理？');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'cat', 'choice', '為什麼貓咪每天需要充足的飲水，且建議搭配濕食或流動飲水器？',
  '[{"key":"A","text":"貓咪天性不愛主動喝水，缺水易引發泌尿道與腎臟問題"},{"key":"B","text":"這樣貓咪才不會掉毛"},{"key":"C","text":"可以讓貓咪不用打疫苗"},{"key":"D","text":"為了讓貓咪睡更久"}]'::jsonb, 'A',
  '貓咪對口渴較不敏感，補充水分對預防下泌尿道症候群與腎病非常重要。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '為什麼貓咪每天需要充足的飲水，且建議搭配濕食或流動飲水器？');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'cat', 'choice', '為室內貓提供垂直空間（如貓跳台）與貓抓板的主要目的是什麼？',
  '[{"key":"A","text":"純粹裝飾客廳"},{"key":"B","text":"滿足攀爬、磨爪與巡視領地的天性，減少壓力與破壞家具"},{"key":"C","text":"代替每天清理貓砂"},{"key":"D","text":"訓練貓咪出門散步"}]'::jsonb, 'B',
  '垂直空間與磨爪處能大幅提升貓咪的安全感與心理健康。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '為室內貓提供垂直空間（如貓跳台）與貓抓板的主要目的是什麼？');

-- 狗狗專屬題目（dog，7 題：3 是非 + 4 選擇）
INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'dog', 'boolean', '帶狗狗外出散步時應全程繫好牽繩，以確保狗狗與用路人的安全。',
  '[{"key":"true","text":"是"},{"key":"false","text":"否"}]'::jsonb, 'true',
  '牽繩能防止狗狗暴衝、走失、誤食毒物或與其他動物發生衝突。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '帶狗狗外出散步時應全程繫好牽繩，以確保狗狗與用路人的安全。');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'dog', 'boolean', '狗狗在公共場所排泄後，飼主有責任隨手清理便便。',
  '[{"key":"true","text":"是"},{"key":"false","text":"否"}]'::jsonb, 'true',
  '隨手清狗便是基本公德心與法規要求，也能維持友善的寵物環境。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '狗狗在公共場所排泄後，飼主有責任隨手清理便便。');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'dog', 'boolean', '夏天正午高溫時，柏油路非常適合帶狗狗長時間赤腳散步。',
  '[{"key":"true","text":"是"},{"key":"false","text":"否"}]'::jsonb, 'false',
  '正午柏油路溫度極高，容易燙傷狗狗肉墊並導致熱衰竭，應選清晨或傍晚散步。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '夏天正午高溫時，柏油路非常適合帶狗狗長時間赤腳散步。');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'dog', 'choice', '預防狗狗感染「心絲蟲」最有效且常見的方式是什麼？',
  '[{"key":"A","text":"每月定期給予心絲蟲預防藥（並配合防蚊）"},{"key":"B","text":"每天幫狗狗洗澡"},{"key":"C","text":"只吃骨頭不吃飼料"},{"key":"D","text":"完全不讓狗狗喝水"}]'::jsonb, 'A',
  '心絲蟲經由蚊子叮咬傳播，每月定期投藥預防是最安全有效的方法。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '預防狗狗感染「心絲蟲」最有效且常見的方式是什麼？');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'dog', 'choice', '面對狗狗出現吠叫或拆家等行為問題，下列哪種做法較為恰當？',
  '[{"key":"A","text":"直接打罵體罰"},{"key":"B","text":"關在陽台不理會"},{"key":"C","text":"了解需求（如運動量不足或分離焦慮）並使用正向獎勵訓練"},{"key":"D","text":"立刻退養"}]'::jsonb, 'C',
  '體罰會增加狗狗的恐懼與攻擊性，正向訓練與滿足運動量才能真正改善行為。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '面對狗狗出現吠叫或拆家等行為問題，下列哪種做法較為恰當？');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'dog', 'choice', '帶狗狗散步的主要意義除了排泄之外，還包含什麼？',
  '[{"key":"A","text":"透過嗅聞探索釋放壓力並維持身心健康"},{"key":"B","text":"讓狗狗自己跑去追車"},{"key":"C","text":"代替吃飯"},{"key":"D","text":"沒有其他意義"}]'::jsonb, 'A',
  '嗅聞與外出刺激對狗狗的心理滿足與社會化非常重要。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '帶狗狗散步的主要意義除了排泄之外，還包含什麼？');

INSERT INTO quiz_questions (species, question_type, prompt, options, correct_answer, explanation)
SELECT 'dog', 'choice', '在沒有空調的密閉汽車內，即使開了一點窗縫，把狗狗單獨留在車上幾分鐘會發生什麼風險？',
  '[{"key":"A","text":"車內溫度會迅速飆升，極易造成致命熱衰竭（中暑）"},{"key":"B","text":"完全沒有風險"},{"key":"C","text":"狗狗會自己開冷氣"},{"key":"D","text":"只會稍微口渴"}]'::jsonb, 'A',
  '車內升溫極快，切勿在悶熱天氣將毛孩單獨留置車內。'
WHERE NOT EXISTS (SELECT 1 FROM quiz_questions WHERE prompt = '在沒有空調的密閉汽車內，即使開了一點窗縫，把狗狗單獨留在車上幾分鐘會發生什麼風險？');

COMMIT;
