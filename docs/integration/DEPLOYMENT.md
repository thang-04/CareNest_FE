# Deploy Web lên VPS (Docker + Caddy + GitHub Actions)

Luồng: push lên `main` (merge PR từ `release/*`; PR vào `main` chỉ chạy verify, commit chỉ sửa tài liệu không chạy) ⇒ `.github/workflows/deploy.yml` chạy `npm run verify` ⇒ rsync source lên `/root/CAPSTONE/CareNest_FE` ⇒ VPS chạy `docker compose up -d --build` (build Vite trong Docker ngay trên VPS) ⇒ CI đồng bộ file site Caddy và reload nếu file đổi ⇒ Caddy trên host phục vụ `https://thuonghong.carenest.edu.vn`.

```
Trình duyệt ─HTTPS─▶ Caddy host (giữ 80/443 cho mọi site trên server, HTTPS tự động)
                       ├─ /      ─▶ 127.0.0.1:18300  container carenest-web (nginx:alpine + dist, mạng host)
                       └─ /api/  ─▶ 127.0.0.1:18310  BE (BE:compose.vps.yaml)
```

Thư mục trên VPS:

```
/root/CAPSTONE/
├── CareNest_BE/              (để sau)
├── CareNest_FE/              source do CI rsync (Dockerfile, compose.yaml, src/, package.json…)
└── caddy/
    └── carenest-web.caddy    CI đồng bộ từ deploy/caddy/carenest-web.caddy; import từ /etc/caddy/Caddyfile
```

| File trong repo | Vai trò |
| --- | --- |
| `Dockerfile` | Build Vite (Node 22) rồi copy `dist` vào nginx:alpine |
| `docker/nginx/default.conf.template` | nginx trong container (cổng nghe = `NGINX_LISTEN`, VPS: `127.0.0.1:18300`): SPA fallback cho `BrowserRouter`, cache `/assets`, `index.html` no-cache |
| `compose.yaml` | Build (mạng host) + chạy container `carenest-web` bằng mạng host, nghe `127.0.0.1:18300` |
| `.dockerignore` | Loại file khỏi docker build và khỏi rsync lên VPS |
| `deploy/caddy/carenest-web.caddy` | Site Caddy cho subdomain; sửa ở repo, CI đẩy lên VPS (không sửa tay trên VPS — lần deploy sau sẽ ghi đè) |
| `deploy/caddy/carenest-dev.caddy` | Site dev: `/api/*` tới API dev, còn lại tới FE dev |
| `deploy/remote-deploy.sh` | Chạy trên VPS cho cả production và dev: `prepare` giữ image đang chạy và `compose.yaml` cũ; `deploy` build, chạy, chờ HTTP 200, không đạt ⇒ tự rollback (mục Rollback) |
| `.github/workflows/deploy.yml` | verify → gửi script, `prepare` → rsync source → `remote-deploy.sh deploy` qua SSH → đồng bộ site Caddy (reload khi đổi, lỗi ⇒ khôi phục file cũ) → kiểm HTTPS (fail ⇒ rollback) |

rsync dùng `--delete`: file trên VPS không còn trong repo sẽ bị xoá, trừ file khớp `.dockerignore` (vd. `.env` đặt tay, `.incoming/` chứa script deploy, `.rollback/` chứa bản để quay lại). Không để dữ liệu khác trong `/root/CAPSTONE/CareNest_FE`.

Vì sao mạng host: VPS mất chain iptables của Docker (bridge không ra Internet, không tạo được network mới); gốc ở tầng k8s của server, ngoài quyền nhóm ⇒ không sửa iptables, không restart Docker — xem `docs/knowledge/TROUBLESHOOTING.md`.

## Mạng host: quy tắc và bảng cổng

Mọi service CareNest trên VPS (FE, sau này BE, Keycloak, Postgres, AI) chạy `network_mode: host` và gọi nhau qua `127.0.0.1:<port>` (không có DNS theo tên service).

- **Chỉ bind `127.0.0.1`**, không `0.0.0.0`: firewalld/ufw trên VPS đang tắt ⇒ cổng bind ra ngoài là lộ thẳng Internet. Kiểm sau mỗi lần thêm service: `sudo ss -ltnp | grep <port>` chỉ thấy `127.0.0.1:<port>`.
- **Chọn cổng chưa dùng** (server chung): `sudo ss -ltnp | grep :<port>` rỗng rồi mới ghi vào bảng.
- Chỉ service cần truy cập từ trình duyệt/app mới có site Caddy; Postgres, AI không có.

| Service | Cổng `127.0.0.1` | Site Caddy |
| --- | --- | --- |
| `carenest-web` (FE) | 18300 | `thuonghong.carenest.edu.vn` |
| `carenest-web-dev` (FE nhánh dev) | 18301 | `dev.carenest.edu.vn` (`deploy/caddy/carenest-dev.caddy`) |
| api (BE) | 18310 (`BE:compose.vps.yaml`, prefix `/api`; route `/api/*` trong site FE; 8080 của server là app khác) | dùng chung `thuonghong.carenest.edu.vn` |
| api dev (BE nhánh dev) | 18311 (`BE:compose.dev.yaml`) | route `/api/*` của `dev.carenest.edu.vn` |
| Keycloak dev | 18322, management 18323 | `auth-dev.carenest.edu.vn` (site repo BE) |
| Keycloak, Postgres, AI | chưa chốt — điền khi deploy BE | Keycloak: file site riêng của repo BE |

## Chế độ build: mock hoặc BE thật

Mặc định (chưa đặt Variables) image build với `VITE_AUTH_MODE=mock`, `VITE_USE_MOCK=true`: đăng nhập bằng tài khoản demo (chip dưới form đăng nhập, danh sách đủ ở `src/mocks/seed.js`), dữ liệu mock lưu localStorage của trình duyệt. `VITE_*` nhúng vào bundle lúc build, đổi giá trị ⇒ chạy lại workflow.

Bản dev đọc Variables của environment `dev` (`VITE_AUTH_MODE=gateway`, `VITE_USE_MOCK=false`, `VITE_API_BASE_URL=/api`); production đọc Variables cấp repo như cũ.

Nối BE thật (BE chạy ở `127.0.0.1:18310`, đã bật gateway `CARENEST_AUTH_ENABLED=true` theo `BE:docs/system/DEPLOYMENT.md`): GitHub › Settings › Secrets and variables › Actions › **Variables** › đặt `VITE_AUTH_MODE=gateway`, `VITE_USE_MOCK=false`, `VITE_API_BASE_URL=/api` (khớp `handle /api/*` của Caddy, cùng origin nên cookie phiên gateway path `/api/auth` dùng được), rồi chạy lại workflow. `gateway` đăng nhập qua `/api/auth/*` (`docs/integration/AUTH_FLOW.md`) và bật luôn các màn đã nối BE qua `beClient` (`SCHOOL_CONFIG_API` trong `src/config/env.js`). Kiểm tra: `curl -s https://thuonghong.carenest.edu.vn/api/auth/csrf` trả 200 `{code, desc, data}`. Phía BE: `CARENEST_AUTH_WEB_ORIGIN=https://thuonghong.carenest.edu.vn`.

## Cài một lần trên VPS

Server hiện tại (Ubuntu 24.04, VPS riêng, từ 16/12/2026): CI SSH bằng `root`, mọi thứ của CareNest nằm trong `/root/CAPSTONE`; Caddy (systemd, `/etc/caddy/Caddyfile`) giữ cổng 80/443. Không cài nginx host, không certbot. Cài đặt nền (Docker, Caddy, ufw, SSH key, Docker Hub) cho cả 3 repo: `BE:docs/system/DEPLOYMENT.md` mục "Cài một lần".

1. **DNS:** bản ghi A `thuonghong` và `dev` của `carenest.edu.vn` trỏ IP VPS. Kiểm tra `dig +short thuonghong.carenest.edu.vn` ra đúng IP **trước** deploy đầu (sai DNS ⇒ Caddy xin chứng chỉ thất bại và thử lại liên tục).
2. **Gói cần có:** `docker compose version`, `rsync`, `setfacl` (`apt-get install -y rsync acl`).
3. **SSH key riêng cho CI** (trên máy cá nhân):
   ```bash
   ssh-keygen -t ed25519 -f carenest-deploy -C github-actions -N ""
   ```
   Dán `carenest-deploy.pub` vào `/root/.ssh/authorized_keys` (`.ssh` 700, file 600). Thử `ssh -i carenest-deploy root@<IP>`. SSH chỉ cho root đăng nhập bằng key: `PermitRootLogin prohibit-password`.
   > Key này có quyền root: chỉ dùng cho CI, chỉ lưu trong GitHub Secrets.
4. **Caddy đọc site trong `/root`** (root có quyền 700): cho user `caddy` đi qua, không cho liệt kê:
   ```bash
   mkdir -p /root/CAPSTONE/caddy
   setfacl -m u:caddy:x /root
   systemctl cat caddy | grep -i protecthome      # phải rỗng
   printf '{\n\temail <email>\n}\nimport /root/CAPSTONE/caddy/*.caddy\n' > /etc/caddy/Caddyfile
   caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile && systemctl reload caddy
   ```
   CI chép `deploy/caddy/carenest-web.caddy` (hoặc `carenest-dev.caddy`) vào thư mục này rồi `sudo -n systemctl reload caddy`; root không cần file sudoers. Reload lỗi ⇒ CI trả file cũ. CI FE chỉ ghi file site của mình, không xoá file của repo khác.
5. **Kiểm sau deploy đầu:** `curl -sI http://127.0.0.1:18300/ | head -1` ra `200`; `sudo -u caddy cat /root/CAPSTONE/caddy/carenest-web.caddy >/dev/null && echo READ_OK`.

## Cấu hình GitHub (repo CareNest_FE)

1. Settings › Secrets and variables › Actions › **Secrets**:
   - `VPS_HOST`: IP VPS
   - `VPS_PORT`: `22` (bắt buộc điền)
   - `VPS_USER`: `root`
   - `VPS_SSH_KEY`: toàn bộ private key `carenest-deploy`, gồm dòng BEGIN/END
2. **Variables** (tuỳ chọn): `VITE_AUTH_MODE` (mặc định `mock`), `VITE_USE_MOCK` (mặc định `true`), `VITE_API_BASE_URL` (mặc định `/api`).
3. Settings › Environments › tạo `production` (có thể bật Required reviewers để duyệt trước mỗi lần deploy).

Thư mục deploy cố định trong workflow (`APP_DIR` trong `.github/workflows/deploy.yml`). Không cần GHCR/registry: image build ngay trên VPS (cần VPS ra được Internet qua mạng host để pull `node:22-alpine`, `nginx:alpine` và chạy `npm ci`). Workflow chạy khi push `main` (verify + deploy) và PR vào `main` (chỉ verify); commit chỉ sửa tài liệu bỏ qua (đổi 2026-10-31, trước đó chạy mỗi commit vào `dev` từ 2026-10-21). Environment `production` phải cho phép deploy từ `main`. Nút "Run workflow" chỉ hiện sau khi file workflow đã có trên nhánh mặc định của repo. Job `verify` fail (test/lint/format/build) ⇒ không deploy. CI chỉ ghi `/root/CAPSTONE/caddy/carenest-web.caddy` (reload khi nội dung đổi); không sửa `/etc/caddy/Caddyfile`.

## Kiểm tra sau deploy

- Tab Actions: 2 job `verify`, `deploy` xanh (bước `Smoke test HTTPS` gọi `https://thuonghong.carenest.edu.vn/` từ runner).
- VPS: `sudo ss -ltnp | grep 18300` chỉ thấy `127.0.0.1:18300`.
- VPS: `cd /root/CAPSTONE/CareNest_FE && docker compose ps` thấy `carenest-web` Up; `curl -I https://thuonghong.carenest.edu.vn` trả 200.
- Trình duyệt: F5 ở route con (vd. `/children`, `/login`) không 404.
- Lỗi HTTPS: `journalctl -u caddy -n 50 --no-pager | grep -i carenest`.

## Rollback

**Tự động (`deploy/remote-deploy.sh`):** trước khi rsync source, bước `prepare` gắn tag `:previous` cho image đang chạy (`carenest-web:previous`, dev: `carenest-web-dev:previous`) và chép `compose.yaml` cũ vào `.rollback/`. Build lỗi ⇒ job đỏ, container cũ không bị đụng. Bản mới không trả 200 ở `127.0.0.1:<cổng>` trong khoảng 20 giây, hoặc smoke HTTPS fail ⇒ trả `compose.yaml` cũ, gắn lại `:latest` về image trước, tạo lại container, kiểm 200. Job luôn đỏ; log ghi `ROLLED BACK` hoặc `ROLLBACK FAILED`. `docker image prune` chỉ chạy sau khi bản mới đạt.

Giới hạn: chỉ giữ **một** bản liền trước; sau rollback, source trên VPS vẫn là bản mới (chỉ `compose.yaml` và image quay về); file site Caddy không thuộc phần này (bước `Apply Caddy site` tự khôi phục khi reload lỗi); lần deploy đầu chưa có bản để quay lại.

**Tay** (khi `ROLLBACK FAILED`, hoặc muốn về bản trước dù deploy đã xanh; dev đổi thư mục, `-p carenest-fe-dev` và ba biến theo mục Môi trường dev):
```bash
cd /root/CAPSTONE/CareNest_FE
docker image inspect carenest-web:previous --format '{{.Created}}'   # có image trước không
docker tag carenest-web:previous carenest-web:latest
docker compose -p carenest-fe up -d --no-build --force-recreate
curl -sI http://127.0.0.1:18300/ | head -1
```

Về bản cũ hơn nữa: GitHub › Actions › mở run của commit cũ › Re-run jobs (rsync source và file Caddy cũ rồi build lại), hoặc revert qua PR vào `main`.

Gỡ site: xoá dòng `import /root/CAPSTONE/caddy/*.caddy` khỏi Caddyfile (hoặc khôi phục bản `.bak`), `caddy validate` rồi `systemctl reload caddy`.

## Môi trường dev (nhánh `dev`)

Push `dev` (merge PR) ⇒ cùng workflow, job `deploy` chọn đích theo nhánh: rsync vào `/root/CAPSTONE/CareNest_FE-dev`, `docker compose -p carenest-fe-dev` với `WEB_CONTAINER=carenest-web-dev`, `WEB_IMAGE=carenest-web-dev:latest`, `WEB_LISTEN=127.0.0.1:18301` (mặc định của `compose.yaml` là giá trị production), đồng bộ `deploy/caddy/carenest-dev.caddy` ⇒ `https://dev.carenest.edu.vn` (`/api/*` ⇒ API dev 18311 của `BE:compose.dev.yaml`, BE: `BE:docs/system/DEPLOYMENT.md` mục Môi trường dev).

- GitHub › Environments › `dev` (deployment branch `dev`) giữ Variables riêng: `VITE_AUTH_MODE=gateway`, `VITE_USE_MOCK=false`, `VITE_API_BASE_URL=/api`. `VPS_*` là repository secret hoặc chép vào environment `dev`.
- Deploy BE dev (và bật gateway trên Keycloak dev) trước FE dev; FE dev lên trước ⇒ `/api` trả 502, không đăng nhập được.
- Release: tạo `release/*` từ `dev` đã test ⇒ PR vào `main` ⇒ production.

## Chạy thử ở máy local

```bash
docker build -t carenest-web . && docker run --rm -p 3000:80 carenest-web   # mở http://localhost:3000
```
