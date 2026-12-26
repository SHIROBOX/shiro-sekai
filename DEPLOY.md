# Deploy Production บน Railway (Single Container)

โปรเจกต์นี้ถูกตั้งค่าให้ Build และรันเป็น **Container เดียว** บน Railway:

```
Browser ──► Spring Boot (:PORT) ──► PostgreSQL (Railway Plugin)
               ├── /              Angular SPA (static files)
               ├── /tools/*       Angular deep links (forward ไป index.html)
               ├── /api/*         REST API
               └── /actuator/health  Healthcheck
```

Angular ถูก build แบบ production แล้ว copy ไปไว้ที่ `/app/static` ใน image เดียวกับ Spring Boot
จึงไม่ต้องตั้ง CORS หรือแยกโฮสต์ frontend/backend

## ไฟล์ที่เกี่ยวข้อง

| ไฟล์ | หน้าที่ |
|---|---|
| `Dockerfile` | Multi-stage build: Node 22 → Angular, Maven + Java 21 → jar, JRE 21 → runtime |
| `docker/entrypoint.sh` | ตั้งค่า `DB_USER`/`DB_PASSWORD` (ถ้ามี) แล้วสตาร์ท JVM |
| `DatabaseUrlEnvironmentPostProcessor.java` | แปลง `DATABASE_URL` แบบ `postgresql://user:pass@host:port/db` ของ Railway ให้เป็น JDBC URL + username/password (PGJDBC ไม่รับ `user:pass@` ใน URL) |
| `railway.json` | บอก Railway ให้ใช้ Dockerfile และตรวจสุขภาพที่ `/actuator/health` |
| `backend/src/main/resources/application-prod.yml` | ตั้งค่า production (`PORT`, Hikari, compression, forward headers, health probes) |
| `.dockerignore` | ไม่ส่ง `.git`, `node_modules`, `target`, `dist` เข้า build context |

## ขั้นตอน Deploy บน Railway

1. Push โค้ดขึ้น GitHub (`origin` ปัจจุบัน: `https://github.com/SHIROBOX/shiro-sekai.git`)
2. Railway → **New Project** → **Deploy from GitHub repo** → เลือก repo นี้  
   Railway จะอ่าน `railway.json` และใช้ `Dockerfile` ที่ root โดยอัตโนมัติ
3. ใน Project เดียวกัน → **+ New** → **Database** → **PostgreSQL**
4. ใน Service → **Variables** → **+ New Variable** → **Add Reference** → เลือก PostgreSQL → `DATABASE_URL`  
   (หรือจะตั้ง `DB_URL=jdbc:postgresql://user:pass@host:port/db` แบบ JDBC URL เต็มก็ได้)
   - `DatabaseUrlEnvironmentPostProcessor` จะแปลง `postgresql://user:pass@host:port/db` เป็น `jdbc:postgresql://host:port/db` พร้อมถอดรหัส username/password ให้อัตโนมัติ
   - ไม่ต้องสร้าง `DB_USER` / `DB_PASSWORD` เพราะ credential อยู่ใน `DATABASE_URL` แล้ว
   - Railway inject `PORT` ให้เอง และ Dockerfile ตั้ง `SPRING_PROFILES_ACTIVE=prod` ไว้แล้ว
5. รอ Build + Deploy จนสถานะ **Success**  
   Flyway จะสร้างตาราง `tools`, `snippets` และข้อมูลเครื่องมือเริ่มต้นให้เองตอนสตาร์ท (ไม่ต้องรัน migration ด้วยมือ)

## ตัวแปรสภาพแวดล้อม (production)

| ตัวแปร | จำเป็น | ค่าเริ่มต้น | หมายเหตุ |
|---|---|---|---|
| `DATABASE_URL` | ✅ | — | จาก Railway Postgres (`postgresql://user:pass@host:port/db`) ถูกแปลงเป็น Spring datasource properties อัตโนมัติ |
| `DB_URL` | ทางเลือก | — | JDBC URL แบบเต็ม เช่น `jdbc:postgresql://host:port/db?sslmode=require` ถ้าตั้งค่านี้จะใช้แทน `DATABASE_URL` |
| `DB_USER`, `DB_PASSWORD` | ทางเลือก | มาจาก URL | ตั้งเพื่อ override credential ใน URL |
| `PORT` | ไม่ต้องตั้ง | `8080` | Railway inject ให้ตาม service port |
| `SPRING_PROFILES_ACTIVE` | ไม่ต้องตั้ง | `prod` | Dockerfile กำหนดไว้แล้ว |
| `DB_POOL_SIZE` | ไม่ | `10` | จำนวน connection สูงสุดของ HikariCP |
| `CORS_ORIGINS` | ไม่ | `http://localhost:4200` | ไม่จำเป็นในโหมด container เดียว ตั้งเฉพาะถ้าเรียก API จากโดเมนอื่น |
| `JAVA_OPTS` | ไม่ | — | เพิ่ม JVM option ได้ เช่น `-Xms256m` |

> **หมายเหตุด้านความปลอดภัย:** ตอนนี้ `/api/snippets` เป็น public endpoint (อ่าน/สร้าง/ลบได้โดยไม่ต้องล็อกอิน)
> ควรพิจารณาเพิ่ม authentication หรือจำกัดการเข้าถึงก่อนเปิดใช้งานจริงแบบสาธารณะ

## ตรวจสอบหลัง Deploy

แทน `<DOMAIN>` ด้วยโดเมนที่ Railway ให้ (เช่น `shiro-sekai-production.up.railway.app`):

```bash
curl https://<DOMAIN>/actuator/health     # {"status":"UP"}
curl https://<DOMAIN>/api/tools          # ได้รายการเครื่องมือ 6 รายการ
curl -I https://<DOMAIN>/tools/json-formatter   # HTTP 200 (SPA deep link)
curl -I https://<DOMAIN>/                 # HTTP 200 (หน้าแรก Angular)
```

ทดสอบเขียน/อ่าน/ลบ snippet:

```bash
curl -X POST https://<DOMAIN>/api/snippets \
  -H 'Content-Type: application/json' \
  -d '{"toolSlug":"json-formatter","title":"test","content":"{}"}'
curl https://<DOMAIN>/api/snippets
```

## ทดสอบ Image ก่อน Push ขึ้น Railway (local)

ต้องมี Docker และรันฐานข้อมูล dev ก่อน:

```bash
docker compose up -d
docker build -t shiro-sekai:local .
docker run --rm --network shiro-sekai_default -p 8081:8080 \
  -e DB_URL=jdbc:postgresql://db:5432/shiro_sekai \
  -e DB_USER=shiro \
  -e DB_PASSWORD=shiro_dev \
  shiro-sekai:local
```

เปิด http://localhost:8081 และตรวจ http://localhost:8081/actuator/health

หรือจำลองแบบ Railway โดยส่ง `DATABASE_URL` อย่างเดียว:

```bash
docker run --rm --network shiro-sekai_default -p 8081:8080 \
  -e DATABASE_URL='postgresql://shiro:shiro_dev@db:5432/shiro_sekai' \
  shiro-sekai:local
```

## แก้ปัญหาที่พบบ่อย

| อาการ | สาเหตุ / วิธีแก้ |
|---|---|
| `/actuator/health` ขึ้น `DOWN` หรือ Deploy ไม่ผ่าน healthcheck | `DATABASE_URL` ยังไม่ได้ reference ไปยัง Postgres, หรือ DB ยังไม่พร้อม → เช็ก Variables และ Logs |
| `Connection refused` / `FATAL: password authentication failed` | ตรวจ `DATABASE_URL` (หรือ `DB_USER`/`DB_PASSWORD`) ว่าตรงกับ PostgreSQL service |
| หน้าเว็บขึ้นแต่ `/api/tools` เป็น 404 | ตรวจว่า `SPRING_PROFILES_ACTIVE=prod` ถูกใช้ และ container รัน jar ตัวที่ build จาก `backend/` |
| Deep link `/tools/...` เป็น 404 | ตรวจว่า `/app/static/index.html` มีอยู่ใน image (ดู `ANGULAR_DIST=/app/static`) |
| Flyway `Validate failed: checksum mismatch` | ห้ามแก้ migration ที่เคยรันแล้ว ให้เพิ่มไฟล์ใหม่ `V2__...sql` แทน |
