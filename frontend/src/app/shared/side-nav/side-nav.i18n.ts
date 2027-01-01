import { I18nService } from '../../core/i18n.service';
import type { TranslationDict } from '../../core/translations/types';

export const SIDE_NAV_TRANSLATIONS: Record<string, TranslationDict> = {
  en: {
    'nav.sideTitle': 'Tools Menu',
    'nav.sideAria': 'Side navigation',
    'nav.sideClose': 'Hide navigation',
    'nav.sideOpen': 'Open navigation',
    'nav.feedback': 'Feedback'
  },
  th: {
    'nav.sideTitle': 'เมนูเครื่องมือ',
    'nav.sideAria': 'เมนูนำทางด้านข้าง',
    'nav.sideClose': 'ซ่อนเมนู',
    'nav.sideOpen': 'เปิดเมนู',
    'nav.feedback': 'ข้อเสนอแนะ'
  },
  ja: {
    'nav.sideTitle': 'ツールメニュー',
    'nav.sideAria': 'サイドナビゲーション',
    'nav.sideClose': 'メニューを隠す',
    'nav.sideOpen': 'メニューを開く',
    'nav.feedback': 'ご意見・報告'
  },
  'zh-CN': {
    'nav.sideTitle': '工具导航',
    'nav.sideAria': '侧边导航栏',
    'nav.sideClose': '收起菜单',
    'nav.sideOpen': '展开菜单',
    'nav.feedback': '意见反馈'
  },
  'zh-TW': {
    'nav.sideTitle': '工具導覽',
    'nav.sideAria': '側邊導覽列',
    'nav.sideClose': '收合選單',
    'nav.sideOpen': '展開選單',
    'nav.feedback': '意見回饋'
  },
  ko: {
    'nav.sideTitle': '도구 메뉴',
    'nav.sideAria': '사이드 내비게이션',
    'nav.sideClose': '메뉴 숨기기',
    'nav.sideOpen': '메뉴 열기',
    'nav.feedback': '의견 보내기'
  },
  fr: {
    'nav.sideTitle': 'Menu des outils',
    'nav.sideAria': 'Navigation latérale',
    'nav.sideClose': 'Masquer le menu',
    'nav.sideOpen': 'Ouvrir le menu',
    'nav.feedback': 'Commentaires'
  },
  de: {
    'nav.sideTitle': 'Werkzeugmenü',
    'nav.sideAria': 'Seitennavigation',
    'nav.sideClose': 'Menü ausblenden',
    'nav.sideOpen': 'Menü öffnen',
    'nav.feedback': 'Feedback'
  },
  es: {
    'nav.sideTitle': 'Menú de herramientas',
    'nav.sideAria': 'Navegación lateral',
    'nav.sideClose': 'Ocultar menú',
    'nav.sideOpen': 'Abrir menú',
    'nav.feedback': 'Comentarios'
  },
  pt: {
    'nav.sideTitle': 'Menu de ferramentas',
    'nav.sideAria': 'Navegação lateral',
    'nav.sideClose': 'Ocultar menu',
    'nav.sideOpen': 'Abrir menu',
    'nav.feedback': 'Feedback'
  },
  ru: {
    'nav.sideTitle': 'Меню инструментов',
    'nav.sideAria': 'Боковая навигация',
    'nav.sideClose': 'Скрыть меню',
    'nav.sideOpen': 'Открыть меню',
    'nav.feedback': 'Обратная связь'
  },
  id: {
    'nav.sideTitle': 'Menu Alat',
    'nav.sideAria': 'Navigasi samping',
    'nav.sideClose': 'Sembunyikan menu',
    'nav.sideOpen': 'Buka menu',
    'nav.feedback': 'Saran'
  },
  vi: {
    'nav.sideTitle': 'Danh mục công cụ',
    'nav.sideAria': 'Thanh điều hướng bên',
    'nav.sideClose': 'Ẩn menu',
    'nav.sideOpen': 'Mở menu',
    'nav.feedback': 'Góp ý'
  },
  hi: {
    'nav.sideTitle': 'टूल मेनू',
    'nav.sideAria': 'साइड नेविगेशन',
    'nav.sideClose': 'मेनू छिपाएं',
    'nav.sideOpen': 'मेनू खोलें',
    'nav.feedback': 'सुझाव'
  },
  bn: {
    'nav.sideTitle': 'টুল মেনু',
    'nav.sideAria': 'সাইড নেভিগেশন',
    'nav.sideClose': 'মেনু লুকান',
    'nav.sideOpen': 'মেনু খুলুন',
    'nav.feedback': 'মতামত'
  },
  lo: {
    'nav.sideTitle': 'ເມນູເຄື່ອງມື',
    'nav.sideAria': 'ແຖບນຳທາງດ້ານຂ້າງ',
    'nav.sideClose': 'ເຊື່ອງເມນູ',
    'nav.sideOpen': 'ເປີດເມນູ',
    'nav.feedback': 'ຂໍ້ສະເໜີແນະ'
  },
  my: {
    'nav.sideTitle': 'ကိရိယာ မီနူး',
    'nav.sideAria': 'ဘေးဘက် လမ်းညွှန်',
    'nav.sideClose': 'မီနူး ဝှက်ရန်',
    'nav.sideOpen': 'မီနူး ဖွင့်ရန်',
    'nav.feedback': 'အကြံပြုချက်'
  }
};

const registeredServices = new WeakSet<I18nService>();

export function registerSideNavTranslations(i18n: I18nService): void {
  if (registeredServices.has(i18n)) return;
  registeredServices.add(i18n);
  for (const [code, dict] of Object.entries(SIDE_NAV_TRANSLATIONS)) {
    i18n.registerTranslations(code, dict);
  }
}
