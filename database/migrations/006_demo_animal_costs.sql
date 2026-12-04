-- Fill published costs for unchanged demo records created before monthly_cost existed.
UPDATE animals AS animal
SET monthly_cost = demo.monthly_cost
FROM (VALUES
  ('豆漿', '貓咪', '米克斯（白貓）', '1 歲 2 個月', '親人愛撒嬌，喜歡曬太陽與逗貓棒，已完成基本疫苗接種。', 1500),
  ('阿財', '狗狗', '台灣土狗（米克斯）', '2 歲', '個性穩重聰明，會基本坐下與握手指令，適合喜歡戶外散步的家庭。', 2200),
  ('麻糬', '狗狗', '柴犬', '3 歲', '溫順安靜，已結紮且完成晶片植入，期待一個溫暖的新家。', 2800)
) AS demo(name, species, breed, age, description, monthly_cost)
WHERE animal.monthly_cost IS NULL
  AND (animal.name, animal.species, animal.breed, animal.age, animal.description)
    = (demo.name, demo.species, demo.breed, demo.age, demo.description);
