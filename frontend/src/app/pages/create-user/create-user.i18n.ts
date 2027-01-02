import type { I18nService, TranslationDict } from '../../core/i18n.service';

const EN_DICT: TranslationDict = {
  'createUser.badge': 'Create New User',
  'createUser.usernameLabel': 'Username',
  'createUser.usernamePlaceholder': 'e.g. shiro_01',
  'createUser.usernameHint': 'Use 3-60 characters: letters, numbers, dot (.), underscore (_), or hyphen (-).',
  'createUser.passwordLabel': 'Password',
  'createUser.passwordPlaceholder': 'At least 6 characters...',
  'createUser.confirmPasswordLabel': 'Confirm Password',
  'createUser.confirmPasswordPlaceholder': 'Re-enter password...',
  'createUser.emailLabel': 'Email',
  'createUser.emailPlaceholder': 'name@example.com',
  'createUser.displayNameLabel': 'Display Name',
  'createUser.displayNamePlaceholder': 'Name shown on screen...',
  'createUser.submitBtn': 'Create User',
  'createUser.submittingBtn': 'Creating...',
  'createUser.backToLoginLink': 'Already have a user? Back to Sign In',
  'createUser.errUsernameRequired': 'Please enter a username.',
  'createUser.errInvalidUsername': 'Username must be 3-60 characters (letters, numbers, ., _, - only).',
  'createUser.errPasswordRequired': 'Please enter a password.',
  'createUser.errPasswordLength': 'Password must be between 6 and 100 characters.',
  'createUser.errPasswordMismatch': 'Password and Confirm Password do not match.',
  'createUser.errEmailRequired': 'Please enter an email address.',
  'createUser.errInvalidEmail': 'Please enter a valid email address.',
  'createUser.errDisplayNameRequired': 'Please enter a display name.',
  'createUser.errDisplayNameTooLong': 'Display name must be 100 characters or fewer.',
  'createUser.errDuplicateUsername': 'This username is already taken.',
  'createUser.errDuplicateEmail': 'This email is already registered.',
  'createUser.errBackend': 'Could not connect to the server or PostgreSQL database.',
  'createUser.showPassword': 'Show password',
  'createUser.hidePassword': 'Hide password'
};

const TH_DICT: TranslationDict = {
  'createUser.badge': 'สมัคร user ใหม่',
  'createUser.usernameLabel': 'ชื่อผู้ใช้งาน',
  'createUser.usernamePlaceholder': 'เช่น shiro_01',
  'createUser.usernameHint': 'ใช้ตัวอักษรภาษาอังกฤษ ตัวเลข . _ หรือ - ความยาว 3-60 ตัวอักษร',
  'createUser.passwordLabel': 'รหัสผ่าน',
  'createUser.passwordPlaceholder': 'อย่างน้อย 6 ตัวอักษร...',
  'createUser.confirmPasswordLabel': 'ยืนยันรหัสผ่าน',
  'createUser.confirmPasswordPlaceholder': 'กรอกรหัสผ่านอีกครั้ง...',
  'createUser.emailLabel': 'อีเมล (Email)',
  'createUser.emailPlaceholder': 'name@gmail.com',
  'createUser.displayNameLabel': 'ชื่อที่แสดง',
  'createUser.displayNamePlaceholder': 'ชื่อที่ต้องการให้แสดงในระบบ...',
  'createUser.submitBtn': 'สร้างผู้ใช้งาน',
  'createUser.submittingBtn': 'กำลังบันทึก...',
  'createUser.backToLoginLink': 'มีผู้ใช้งานแล้ว? กลับไปหน้า Login',
  'createUser.errUsernameRequired': 'กรุณากรอกชื่อผู้ใช้งาน',
  'createUser.errInvalidUsername': 'ชื่อผู้ใช้งานต้องยาว 3-60 ตัวอักษร (ใช้ A-Z, 0-9, ., _, - ได้เท่านั้น)',
  'createUser.errPasswordRequired': 'กรุณากรอกรหัสผ่าน',
  'createUser.errPasswordLength': 'รหัสผ่านต้องมีความยาว 6-100 ตัวอักษร',
  'createUser.errPasswordMismatch': 'รหัสผ่านและยืนยันรหัสผ่านไม่ตรงกัน',
  'createUser.errEmailRequired': 'กรุณากรอกอีเมล (Email)',
  'createUser.errInvalidEmail': 'รูปแบบอีเมลไม่ถูกต้อง',
  'createUser.errDisplayNameRequired': 'กรุณากรอกชื่อที่แสดง',
  'createUser.errDisplayNameTooLong': 'ชื่อที่แสดงต้องไม่เกิน 100 ตัวอักษร',
  'createUser.errDuplicateUsername': 'ชื่อผู้ใช้งานนี้ถูกใช้แล้ว',
  'createUser.errDuplicateEmail': 'อีเมลนี้ถูกลงทะเบียนไว้แล้ว',
  'createUser.errBackend': 'เชื่อมต่อเซิร์ฟเวอร์หรือฐานข้อมูล PostgreSQL ไม่ได้',
  'createUser.showPassword': 'แสดงรหัสผ่าน',
  'createUser.hidePassword': 'ซ่อนรหัสผ่าน'
};

export const CREATE_USER_TRANSLATIONS: Record<string, TranslationDict> = {
  en: EN_DICT,
  th: TH_DICT,
  ja: { ...EN_DICT, 'createUser.badge': '新規ユーザー登録', 'createUser.submitBtn': 'ユーザー作成' },
  'zh-CN': { ...EN_DICT, 'createUser.badge': '注册新用户', 'createUser.submitBtn': '创建用户' },
  'zh-TW': { ...EN_DICT, 'createUser.badge': '註冊新使用者', 'createUser.submitBtn': '建立使用者' },
  ko: { ...EN_DICT, 'createUser.badge': '새 사용자 등록', 'createUser.submitBtn': '사용자 생성' },
  fr: { ...EN_DICT, 'createUser.badge': 'Créer un utilisateur', 'createUser.submitBtn': 'Créer' },
  de: { ...EN_DICT, 'createUser.badge': 'Benutzer erstellen', 'createUser.submitBtn': 'Erstellen' },
  es: { ...EN_DICT, 'createUser.badge': 'Crear usuario', 'createUser.submitBtn': 'Crear usuario' },
  pt: { ...EN_DICT, 'createUser.badge': 'Criar usuário', 'createUser.submitBtn': 'Criar usuário' },
  ru: { ...EN_DICT, 'createUser.badge': 'Регистрация', 'createUser.submitBtn': 'Создать' },
  id: { ...EN_DICT, 'createUser.badge': 'Buat Pengguna', 'createUser.submitBtn': 'Buat Pengguna' },
  vi: { ...EN_DICT, 'createUser.badge': 'Tạo người dùng', 'createUser.submitBtn': 'Tạo tài khoản' },
  hi: { ...EN_DICT, 'createUser.badge': 'नया उपयोगकर्ता', 'createUser.submitBtn': 'उपयोगकर्ता बनाएं' },
  bn: { ...EN_DICT, 'createUser.badge': 'নতুন ব্যবহারকারী', 'createUser.submitBtn': 'তৈরি করুন' },
  lo: { ...EN_DICT, ...TH_DICT, 'createUser.badge': 'ສະໝັກຜູ້ໃຊ້ໃໝ່', 'createUser.submitBtn': 'ສ້າງຜູ້ໃຊ້' },
  my: { ...EN_DICT, 'createUser.badge': 'အသုံးပြုသူအသစ်', 'createUser.submitBtn': 'အကောင့်ဖန်တီးမည်' }
};

const registeredServices = new WeakSet<I18nService>();

export function registerCreateUserTranslations(i18n: I18nService): void {
  if (registeredServices.has(i18n)) return;
  registeredServices.add(i18n);
  for (const [code, dict] of Object.entries(CREATE_USER_TRANSLATIONS)) {
    i18n.registerTranslations(code, dict);
  }
}
