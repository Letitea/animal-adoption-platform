# 🐾 毛孩找家 — 動物領養平台

這是一個以 **Docker Compose** 整合 **Angular（前端）+ Node.js（後端 API）+ PostgreSQL（資料庫）** 的動物領養平台初始專案空殼。啟動後即可開啟首頁，並即時從後端 API 與 PostgreSQL 讀取預設的待領養毛孩資料。

---

## 系統架構與預設埠號

| 服務 | 技術棧 | 容器名稱 | 預設網址 / Port |
| --- | --- | --- | --- |
| **前端 (Frontend)** | Angular 22 + Nginx | `animal-adoption-frontend` | [http://localhost:4200](http://localhost:4200) |
| **後端 (Backend)** | Node.js 20 + Express | `animal-adoption-backend` | [http://localhost:3000](http://localhost:3000) |
| **資料庫 (Database)** | PostgreSQL 16 | `animal-adoption-db` | `localhost:5432` |

> Nginx 會在容器內自動將 `/api/*` 反向代理轉發至後端 `http://backend:3000/api/*`，因此前後端不會有 CORS 跨網域問題。

---

## 一、事前準備（首次使用必看）

只需要安裝 **Git** 與 **Docker** 即可啟動本系統，**不需要手動安裝 Node.js、Angular CLI 或 PostgreSQL**。

### 1. 安裝 Git
- **Windows**：前往 [Git 官網](https://git-scm.com/download/win) 下載安裝檔，一路按 Next 完成即可。
- **macOS**：打開「終端機 (Terminal)」執行 `xcode-select --install`（或透過 [Homebrew](https://brew.sh/) 執行 `brew install git`）。
- **Ubuntu / Debian**：執行 `sudo apt update && sudo apt install -y git`。

### 2. 安裝並啟動 Docker
- **Windows / macOS**：
  1. 前往 [Docker Desktop 官網](https://www.docker.com/products/docker-desktop/) 下載對應版本（Windows 選 AMD64 / ARM64；Mac 依晶片選 Apple Silicon 或 Intel）。
  2. 安裝完成後**務必開啟 Docker Desktop 應用程式**，等待畫面左下角出現 **Engine running（綠燈）**。
  3. *(僅 Windows)* 若提示需要更新 WSL 2，請依畫面指示或以系統管理員身分開啟 PowerShell 執行 `wsl --install` 後重開機。
- **Linux**：請依 [Docker 官方文件](https://docs.docker.com/engine/install/) 安裝 Docker Engine 與 `docker-compose-plugin`。

安裝完成後，打開終端機（Windows 可用 PowerShell 或 Git Bash）確認指令可用：

```bash
docker --version
docker compose version
```

---

## 二、快速啟動系統（3 步驟）

### 步驟 1：取得專案程式碼

```bash
git clone <你的專案 Git 網址>
cd animal-adoption-platform
```

### 步驟 2：（選用）建立環境變數檔

專案已內建預設值，若想自訂資料庫帳密或 Port，可先複製範本：

- **macOS / Linux / Git Bash**：
  ```bash
  cp .env.example .env
  ```
- **Windows PowerShell**：
  ```powershell
  Copy-Item .env.example .env
  ```

### 步驟 3：建置並啟動所有容器

在專案根目錄（有 `docker-compose.yml` 的資料夾）執行：

```bash
docker compose up --build
```

> 第一次啟動會需要下載基礎映像檔並編譯 Angular 前端，約需 1～3 分鐘。  
> 若想在背景執行（不佔用終端機視窗），可加上 `-d`：
> ```bash
> docker compose up -d --build
> ```

---

## 三、驗證系統是否成功啟動

當終端機看到 `animal-adoption-backend` 顯示 `Backend API listening on http://0.0.0.0:3000` 且前端也啟動完成後，打開瀏覽器確認：

1. **前端首頁**：[http://localhost:4200](http://localhost:4200)
   - 頁面下方會顯示 5 隻預設毛孩卡片（豆豆、阿福、豆漿、阿財、麻糬）；阿福已被領養，卡片標示「已找到家」。已下架的橘子不會出現在清單中。
   - 點任一張卡片會進到 `/animals/:id` 詳細頁，顯示照片、名字、種類、性別、年齡、體型、是否結紮、疫苗狀況、個性描述、每月預估花費共 10 個欄位；收容所沒提供的欄位會顯示「收容所尚未提供」（可看麻糬）。
2. **後端健康檢查 API**：[http://localhost:3000/api/health](http://localhost:3000/api/health)
   - 回傳 `"status": "ok"` 與 `"database": "connected"`。
3. **動物 API**：

   | 方法與路徑 | 說明 |
   | --- | --- |
   | `GET /api/health` | 健康檢查（含資料庫連線狀態） |
   | `GET /api/animals` | 動物清單 `{ count, data }`，不含已下架（`removed`）的動物 |
   | `GET /api/animals/:id` | 單隻動物 `{ data }`；編號不是正整數、不存在或已下架都回 `404 { "error": "ANIMAL_NOT_FOUND" }` |
   | `GET /api/recommendations` | 依登入會員的住宅、坪數與每月預算推薦待領養動物；套房或 10 坪以下不推薦大型犬 |

4. **後台 API**（需管理員登入；訪客 `401`、一般會員 `403 沒有權限`）：

   | 方法與路徑 | 說明 |
   | --- | --- |
   | `GET /api/admin/animals`、`GET /api/admin/animals/:id` | 全部動物（含已下架），含 `version` |
   | `POST /api/admin/animals` | 新增（狀態為待領養）。必填：名字、照片、種類、體型、每月預估花費（0 到 100,000 的整數）；選填：性格等 |
   | `PUT /api/admin/animals/:id` | 編輯，須帶 `version`；被其他人改過回 `409 version_conflict` |
   | `PATCH /api/admin/animals/:id/status` | `{ status, version }`：`adopted` 已被領養、`removed` 下架、`available` 重新上架 |
   | `POST /api/admin/photos` | 上傳照片（請求本文即檔案）；PNG／JPEG／WebP 且小於 10 MB，回傳 `{ photo_url }` |
   | `GET /api/admin/users` | 會員與管理員清單 |
   | `POST /api/admin/users/:id/admin` | 任何管理員都能把一般會員設為管理員 |
   | `DELETE /api/admin/users/:id/admin` | 只有系統管理員能移除管理員（降回一般會員）；系統管理員本身不能被移除 |

   每次新增、編輯、變更狀態都會寫入 `animal_audit_log`（誰、什麼時間、改了什麼）。上傳的照片存在 Docker volume `animal_photos`。

> 既有資料庫請依下方「既有資料庫升級」步驟套用 migration，以保留原本的動物與會員資料。

### 暫時的登入／測驗狀態（開發用）

詳細頁透過登入工作階段判斷訪客或會員。衛教測驗功能完成前，可在登入後從瀏覽器 DevTools Console 切換測驗狀態，再重新整理頁面。

```js
localStorage.removeItem('quiz_passed');           // 已登入、未通過測驗 → 「先完成衛教測驗」
localStorage.setItem('quiz_passed', 'true');      // 已登入且通過測驗 → 「申請領養」
```

切換後重新整理頁面即可。`/login`、`/quiz`、`/animals/:id/apply` 目前是「開發中」佔位頁。

### 執行測試

需要本機安裝 Node.js 24：

```bash
cd backend && npm install && npm test    # API 測試（node:test + supertest，不需要資料庫）
cd frontend && npm install && npm test   # 詳細頁顯示邏輯的單元測試
```

---

## 四、常用 Docker 管理指令

| 目的 | 指令 |
| --- | --- |
| 背景啟動系統 | `docker compose up -d` |
| 重新建置並啟動（修改程式或 Dockerfile 後） | `docker compose up -d --build` |
| 查看各服務運行狀態 | `docker compose ps` |
| 即時查看所有服務 log | `docker compose logs -f` |
| 停止並移除容器（**保留**資料庫資料） | `docker compose down` |
| 停止容器並**清空資料庫**（重新執行 `init.sql`） | `docker compose down -v` |

---

## 五、專案目錄結構

```text
animal-adoption-platform/
├── backend/                  # Node.js + Express 後端 API
│   ├── src/
│   │   ├── app.js            # createApp(db)：所有 API 路由 (/api/health, /api/animals, /api/animals/:id)
│   │   ├── db.js             # PostgreSQL 連線池設定
│   │   └── index.js          # 啟動伺服器（listen 與關機處理）
│   ├── test/
│   │   └── animals.test.js   # API 測試（注入假的 db）
│   ├── Dockerfile
│   └── package.json
├── database/
│   └── init.sql              # PostgreSQL 初始化建表與預設測試資料
├── frontend/                 # Angular 22 前端專案
│   ├── src/app/
│   │   ├── app.component.*   # 外殼：導覽列、路由頁面、頁尾
│   │   ├── app.routes.ts     # 路由：/、/animals/:id
│   │   ├── app.config.ts     # HttpClient 與 Router 設定
│   │   ├── animal.model.ts   # 動物資料型別
│   │   ├── viewer.service.ts # 登入工作階段與瀏覽者身分
│   │   ├── animal-list/      # 首頁毛孩清單
│   │   └── animal-detail/    # 毛孩詳細頁與顯示邏輯（含單元測試）
│   ├── src/assets/animals/   # 毛孩照片與預設圖
│   ├── Dockerfile            # 多階段建置並交由 Nginx 提供服務
│   ├── nginx.conf            # 前端靜態檔與 /api/ 反向代理設定
│   ├── proxy.conf.json       # 本機開發用的 API proxy 設定
│   └── package.json
├── .env.example              # 環境變數範本
├── docker-compose.yml        # 一鍵編排 db + backend + frontend
└── README.md
```

---

## 六、常見問題排解 (Troubleshooting)

1. **出現 `Cannot connect to the Docker daemon` 或類似錯誤**  
   → 請確認電腦上的 **Docker Desktop** 已經開啟並完成啟動（左下角顯示綠燈）。
2. **出現 `port is already allocated`（Port 4200 / 3000 / 5432 已被佔用）**  
   → 表示電腦上已有其他程式佔用了該 Port。可先執行 `cp .env.example .env`（或 `Copy-Item .env.example .env`），修改 `.env` 裡的 `FRONTEND_PORT`、`BACKEND_PORT` 或 `POSTGRES_PORT` 後再重新 `docker compose up -d`。

## 既有資料庫升級

新 volume 會自動套用 SQL。已有 volume 時，在專案根目錄依序執行下列命令。資料庫升級成功後，再重建前後端。

```sh
docker compose up -d --wait db
docker compose exec -T db sh -c 'psql -v ON_ERROR_STOP=1 -U $POSTGRES_USER -d $POSTGRES_DB -f /docker-entrypoint-initdb.d/01-users.sql -f /docker-entrypoint-initdb.d/02-auth.sql -f /docker-entrypoint-initdb.d/03-animals.sql -f /docker-entrypoint-initdb.d/04-admin-animals.sql -f /docker-entrypoint-initdb.d/04-quiz.sql -f /docker-entrypoint-initdb.d/05-home-settings.sql -f /docker-entrypoint-initdb.d/06-demo-animal-costs.sql -f /docker-entrypoint-initdb.d/07-adoption-applications.sql'
docker compose up -d --build
```

## 會員入口與管理員建置

首頁提供 `/register` 和 `/login`。一般會員登入後會進入 `/home-settings`，管理員登入後會進入 `/admin`。

推薦模組可用登入的會員工作階段呼叫 `GET /api/home-settings`。回傳 `null` 表示尚未設定，已設定則回傳 `housingType`（`studio`、`apartment` 或 `townhouse`）、`areaPing`、`hasBalconyOrYard`、`monthlyBudget` 和 `hasActivitySpace`（未填時為 `null`）。`PUT /api/home-settings` 使用相同欄位儲存本人設定。管理員可由管理頁輸入會員 Email 查閱設定。

### 系統管理員

後端啟動時，若資料庫裡還沒有系統管理員，會依 `.env` 的 `SYSTEM_ADMIN_EMAIL`／`SYSTEM_ADMIN_PASSWORD` 建立一位（預設 `admin@example.com`／`ChangeMe123`，**正式部署前務必修改**）。若該 Email 已註冊，會把該帳號升為系統管理員並改用設定的密碼。已有系統管理員後，再改這兩個變數不會有任何作用。

- 系統管理員與管理員都能在 `/admin/users` 把一般會員設為管理員。
- 只有系統管理員能移除管理員（降回一般會員，立即失去後台權限）。
- 管理員在 `/admin/animals` 新增、編輯、標記已被領養、下架或重新上架動物。訪客開啟後台網址會被帶到登入頁，一般會員會看到「沒有權限」。

也可以用下列命令另外預建一般管理員：

以下 PowerShell 命令會隱藏密碼輸入，並透過標準輸入傳給容器。

```powershell
$adminPassword = Read-Host '管理員密碼' -AsSecureString
[System.Net.NetworkCredential]::new('', $adminPassword).Password | docker compose exec -T backend node src/create-admin.js admin@example.com
Remove-Variable adminPassword
```
