/** 動物狀態：待領養／已被領養／已下架（已下架的 API 不會回傳） */
export type AnimalStatus = 'available' | 'adopted' | 'removed';

/** 對應後端 GET /api/animals、GET /api/animals/:id 回傳的欄位 */
export interface Animal {
  id: number;
  name: string;
  species: string;
  breed: string | null;
  age: string | null;
  gender: string | null;
  size: string;
  neutered: boolean | null;
  vaccine_status: string | null;
  photo_url: string | null;
  monthly_cost: number;
  personality: string | null;
  status: AnimalStatus;
  description: string | null;
}

/** 後台 GET /api/admin/animals 多回傳的欄位（version 用於樂觀鎖） */
export interface AdminAnimal extends Animal {
  version: number;
  updated_at: string;
}

/** 瀏覽者身分：訪客／已登入未通過測驗／已登入且通過測驗 */
export type Viewer = 'guest' | 'member' | 'passed';

/** 沒有照片或照片載入失敗時使用的預設圖 */
export const DEFAULT_PHOTO = '/assets/animals/default.svg';
