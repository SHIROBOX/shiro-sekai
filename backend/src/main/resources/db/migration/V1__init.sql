CREATE TABLE tools (
    id          BIGSERIAL PRIMARY KEY,
    slug        VARCHAR(60)  NOT NULL UNIQUE,
    name        VARCHAR(100) NOT NULL,
    description VARCHAR(255) NOT NULL,
    category    VARCHAR(60)  NOT NULL,
    sort_order  INT          NOT NULL DEFAULT 0
);

CREATE TABLE snippets (
    id         BIGSERIAL PRIMARY KEY,
    tool_slug  VARCHAR(60)  NOT NULL,
    title      VARCHAR(120) NOT NULL,
    content    TEXT         NOT NULL,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE INDEX idx_snippets_created_at ON snippets (created_at DESC);

INSERT INTO tools (slug, name, description, category, sort_order) VALUES
  ('json-formatter', 'JSON Formatter',  'จัดรูปแบบ ย่อ และตรวจความถูกต้องของ JSON',        'ข้อมูล',        10),
  ('base64',         'Base64',          'แปลงข้อความเป็น Base64 และกลับ รองรับ UTF-8',        'เข้ารหัส',      20),
  ('url-codec',      'URL Encode / Decode', 'เข้ารหัสหรือถอดรหัสข้อความสำหรับใช้ใน URL',      'เข้ารหัส',      30),
  ('hash',           'Hash Generator',  'สร้างค่า SHA-1, SHA-256, SHA-384, SHA-512',         'เข้ารหัส',      40),
  ('uuid',           'UUID Generator',  'สร้าง UUID v4 ครั้งละหลายค่า',                       'ตัวช่วยสร้างค่า', 50),
  ('timestamp',      'Timestamp Converter', 'แปลง Unix timestamp กับวันเวลา',                 'ตัวช่วยสร้างค่า', 60);
