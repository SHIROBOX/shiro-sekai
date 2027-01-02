import type { I18nService, TranslationDict } from '../../core/i18n.service';

const EN_DICT: TranslationDict = {
  'login.badge': 'Account Login',
  'login.googleBtn': 'Continue with Google Mail',
  'login.orLabel': 'or',
  'login.identifierLabel': 'Username (or Email)',
  'login.identifierPlaceholder': 'Enter username or email...',
  'login.passwordLabel': 'Password',
  'login.passwordPlaceholder': 'Enter password...',
  'login.submitBtn': 'Sign In',
  'login.submittingBtn': 'Signing in...',
  'login.goSwissBtn': 'Open Swiss Round',
  'login.logoutBtn': 'Sign Out',
  'login.googlePlaceholderNotice': 'Google Mail login will be connected in a future step. You can sign in with your Username and Password below.',
  'login.registeredSuccess': 'User created! You can now sign in with your username and password.',
  'login.loginSuccess': 'Signed in successfully!',
  'login.errIdentifierRequired': 'Please enter your username or email.',
  'login.errPasswordRequired': 'Please enter your password.',
  'login.errInvalidCredentials': 'Invalid username or password.',
  'login.errBackend': 'Could not connect to the server or PostgreSQL database.',
  'login.registerLink': "Don't have a user? Register a new user right away",
  'login.showPassword': 'Show password',
  'login.hidePassword': 'Hide password'
};

const TH_DICT: TranslationDict = {
  'login.badge': 'บัญชีผู้ใช้งาน',
  'login.googleBtn': 'เข้าสู่ระบบด้วย Google Mail',
  'login.orLabel': 'หรือ',
  'login.identifierLabel': 'ชื่อผู้ใช้งาน (หรือ Email)',
  'login.identifierPlaceholder': 'กรอกชื่อผู้ใช้งานหรืออีเมล...',
  'login.passwordLabel': 'รหัสผ่าน',
  'login.passwordPlaceholder': 'กรอกรหัสผ่าน...',
  'login.submitBtn': 'เข้าสู่ระบบ',
  'login.submittingBtn': 'กำลังเข้าสู่ระบบ...',
  'login.goSwissBtn': 'เข้าสู่หน้า Swiss Round',
  'login.logoutBtn': 'ออกจากระบบ',
  'login.googlePlaceholderNotice': 'ปุ่ม Google Mail เตรียมไว้สำหรับการเชื่อมต่อภายหลัง ตอนนี้สามารถเข้าสู่ระบบด้วยชื่อผู้ใช้งานและรหัสผ่านด้านล่างได้ทันทีค่ะ',
  'login.registeredSuccess': 'สร้าง user ใหม่เรียบร้อยแล้ว! สามารถกรอกรหัสผ่านเพื่อเข้าสู่ระบบได้เลย',
  'login.loginSuccess': 'เข้าสู่ระบบสำเร็จแล้ว!',
  'login.errIdentifierRequired': 'กรุณากรอกชื่อผู้ใช้งาน (หรือ Email)',
  'login.errPasswordRequired': 'กรุณากรอกรหัสผ่าน',
  'login.errInvalidCredentials': 'ชื่อผู้ใช้งานหรือรหัสผ่านไม่ถูกต้อง',
  'login.errBackend': 'เชื่อมต่อเซิร์ฟเวอร์หรือฐานข้อมูล PostgreSQL ไม่ได้',
  'login.registerLink': 'หากไม่มี user สามารถสมัคร user ใหม่ได้ทันที',
  'login.showPassword': 'แสดงรหัสผ่าน',
  'login.hidePassword': 'ซ่อนรหัสผ่าน'
};

export const LOGIN_TRANSLATIONS: Record<string, TranslationDict> = {
  en: EN_DICT,
  th: TH_DICT,
  ja: { ...EN_DICT, 'login.submitBtn': 'ログイン' },
  'zh-CN': { ...EN_DICT, 'login.submitBtn': '登录' },
  'zh-TW': { ...EN_DICT, 'login.submitBtn': '登入' },
  ko: { ...EN_DICT, 'login.submitBtn': '로그인' },
  fr: { ...EN_DICT, 'login.submitBtn': 'Se connecter' },
  de: { ...EN_DICT, 'login.submitBtn': 'Anmelden' },
  es: { ...EN_DICT, 'login.submitBtn': 'Iniciar sesión' },
  pt: { ...EN_DICT, 'login.submitBtn': 'Entrar' },
  ru: { ...EN_DICT, 'login.submitBtn': 'Войти' },
  id: { ...EN_DICT, 'login.submitBtn': 'Masuk' },
  vi: { ...EN_DICT, 'login.submitBtn': 'Đăng nhập' },
  hi: { ...EN_DICT, 'login.submitBtn': 'लॉगिन' },
  bn: { ...EN_DICT, 'login.submitBtn': 'লগইন' },
  lo: { ...EN_DICT, ...TH_DICT, 'login.submitBtn': 'ເຂົ້າສູ່ລະບົບ' },
  my: { ...EN_DICT, 'login.submitBtn': 'ဝင်ရောက်ရန်' }
};

const registeredServices = new WeakSet<I18nService>();

export function registerLoginTranslations(i18n: I18nService): void {
  if (registeredServices.has(i18n)) return;
  registeredServices.add(i18n);
  for (const [code, dict] of Object.entries(LOGIN_TRANSLATIONS)) {
    i18n.registerTranslations(code, dict);
  }
}
