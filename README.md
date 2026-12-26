# SHIRO SEKAI 白世界

เว็บแอปรวมเครื่องมือสำหรับนักพัฒนา

| ส่วน | เทคโนโลยี |
|---|---|
| Frontend | Angular 22 (standalone, signals) + SCSS |
| Backend | Spring Boot 3.5, Java 21, Spring Data JPA, Flyway |
| Database | PostgreSQL 16 (Docker) |

## โครงสร้าง

```
shiro-sekai/
├── docker-compose.yml   # PostgreSQL
├── backend/             # Spring Boot API  (พอร์ต 8080)
└── frontend/            # Angular app      (พอร์ต 4200)
```

## วิธีรัน

ต้องมี: Docker, JDK 21, Maven 3.9+, Node.js 20+

```bash
# 1) ฐานข้อมูล
docker compose up -d

# 2) Backend  (Flyway จะสร้างตารางและข้อมูลเริ่มต้นให้เอง)
cd backend
mvn spring-boot:run

# 3) Frontend  (เปิด terminal ใหม่)
cd frontend
npm install
npm start
```

เปิด http://localhost:4200  (dev server ส่งต่อ `/api` ไปที่ backend ผ่าน `proxy.conf.json`)

ตรวจ backend: http://localhost:8080/actuator/health , http://localhost:8080/api/tools

## API

| Method | Path | ใช้ทำอะไร |
|---|---|---|
| GET | `/api/tools` | รายการเครื่องมือ (จากตาราง `tools`) |
| GET | `/api/snippets` | ผลลัพธ์ที่บันทึกไว้ 200 รายการล่าสุด |
| POST | `/api/snippets` | บันทึกผลลัพธ์ `{toolSlug, title, content}` |
| DELETE | `/api/snippets/{id}` | ลบรายการ |

## เครื่องมือที่มีตอนนี้

JSON Formatter, Base64, URL Encode/Decode, Hash Generator (SHA), UUID Generator, Timestamp Converter
ทุกตัวประมวลผลในเบราว์เซอร์ ส่งไป backend เฉพาะตอนกด "บันทึกผลลัพธ์"

## เพิ่มเครื่องมือใหม่

1. เพิ่มแถวในตาราง `tools` ผ่าน migration ใหม่ เช่น `V2__add_regex_tool.sql`
2. สร้าง component ใน `frontend/src/app/tools/`
3. เพิ่ม route `tools/<slug>` ใน `frontend/src/app/app.routes.ts` (slug ต้องตรงกับในตาราง)

## ตัวแปรสภาพแวดล้อม (backend)

`DB_URL`, `DB_USER`, `DB_PASSWORD`, `CORS_ORIGINS` — ค่าเริ่มต้นตรงกับ docker-compose
รหัสผ่านใน compose เป็นค่าสำหรับ dev เท่านั้น เปลี่ยนก่อนนำไปใช้จริง

## Deploy Production (Railway)

พร้อม deploy บน Railway แบบ **container เดียว** (Spring Boot serve Angular SPA + `/api`):

```bash
# ทดสอบ production image ในเครื่องก่อน
docker compose up -d
docker build -t shiro-sekai:local .
docker run --rm --network shiro-sekai_default -p 8081:8080 \
  -e DB_URL=jdbc:postgresql://db:5432/shiro_sekai \
  -e DB_USER=shiro -e DB_PASSWORD=shiro_dev shiro-sekai:local
```

บน Railway: สร้าง Project จาก GitHub → เพิ่ม PostgreSQL → reference `DATABASE_URL` เข้า Service  
Healthcheck: `/actuator/health` (กำหนดใน `railway.json`)

ดูขั้นตอนละเอียดและตัวแปรสภาพแวดล้อมทั้งหมดได้ใน [DEPLOY.md](DEPLOY.md)
