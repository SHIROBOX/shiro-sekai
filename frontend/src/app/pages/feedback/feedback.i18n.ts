import { I18nService } from '../../core/i18n.service';
import type { TranslationDict } from '../../core/translations/types';

const EN_DICT: TranslationDict = {
  'tools.feedback.title': 'Feedback & Suggestions',
  'tools.feedback.desc': 'Report a bug or share suggestions directly with our team at shirobox.jp@gmail.com.',
  'tools.feedback.formTitle': 'Send Feedback or Report an Issue',
  'tools.feedback.targetHint': 'Sent directly to shirobox.jp@gmail.com',
  'tools.feedback.nameLabel': 'Your Name',
  'tools.feedback.namePlaceholder': 'Enter your name...',
  'tools.feedback.emailLabel': 'Your Email',
  'tools.feedback.emailPlaceholder': 'name@example.com',
  'tools.feedback.topicLabel': 'Topic',
  'tools.feedback.topicSuggestion': 'Suggestion',
  'tools.feedback.topicBug': 'Report an Issue',
  'tools.feedback.detailsLabel': 'Details',
  'tools.feedback.detailsPlaceholder': 'Describe the issue or suggestion in detail...',
  'tools.feedback.attachmentLabel': 'Attachment Image (Optional)',
  'tools.feedback.attachmentHint': 'Supports PNG, JPG, WebP, GIF (max 5 MB)',
  'tools.feedback.chooseImageBtn': 'Choose Image',
  'tools.feedback.removeImageBtn': 'Remove Image',
  'tools.feedback.resetBtn': 'Clear Form',
  'tools.feedback.submitBtn': 'Send Feedback',
  'tools.feedback.sendingBtn': 'Sending...',
  'tools.feedback.mailtoFallbackBtn': 'Open Email App Instead',
  'tools.feedback.errNameRequired': 'Please enter your name.',
  'tools.feedback.errEmailInvalid': 'Please enter a valid email address.',
  'tools.feedback.errDetailsRequired': 'Please enter details before sending.',
  'tools.feedback.errImageType': 'Only image files (PNG, JPG, WebP, GIF) are supported.',
  'tools.feedback.errImageSize': 'Attachment image must be 5 MB or smaller.',
  'tools.feedback.statusSuccess': 'Thank you! Your message has been sent to shirobox.jp@gmail.com.',
  'tools.feedback.statusMailNotConfigured': 'Email server is not configured yet (set MAIL_USERNAME and MAIL_PASSWORD on the backend), or use your email app below.',
  'tools.feedback.statusSendFailed': 'Could not send feedback right now. Please try again or send via your email app.',
  'tools.feedback.guide.title': 'Feedback Guide',
  'tools.feedback.guide.kicker': 'SHIRO-CHAN SAYS',
  'tools.feedback.guide.intro': 'Found a bug or have an idea for a new tool on shiro-sekai.work? Fill out this form and your message goes directly to our inbox!',
  'tools.feedback.guide.step1Title': '1. Name & Email',
  'tools.feedback.guide.step1Body': 'Enter your name and email address so we know who reached out and can reply directly if needed.',
  'tools.feedback.guide.step2Title': '2. Choose Topic & Details',
  'tools.feedback.guide.step2Body': 'Pick "Report an Issue" or "Suggestion" from the dropdown and write clear details or steps to reproduce.',
  'tools.feedback.guide.step3Title': '3. Attach Image & Send',
  'tools.feedback.guide.step3Body': 'Optionally attach a screenshot (up to 5 MB), then click Send to email shirobox.jp@gmail.com.',
  'tools.feedback.guide.notesTitle': 'Email Delivery Info',
  'tools.feedback.guide.note1': 'Messages are delivered to shirobox.jp@gmail.com with the subject "คุณได้รับ คำแนะนำจาก shiro-sekai.work".',
  'tools.feedback.guide.note2': 'Your Reply-To email is attached so we can follow up easily, and optional screenshots are sent as email attachments.'
};

const TH_DICT: TranslationDict = {
  'tools.feedback.title': 'ข้อเสนอแนะและแจ้งปัญหา',
  'tools.feedback.desc': 'แจ้งปัญหาการใช้งานหรือส่งข้อเสนอแนะถึงทีมงานโดยตรงที่ shirobox.jp@gmail.com',
  'tools.feedback.formTitle': 'กรอกรายละเอียดข้อเสนอแนะ',
  'tools.feedback.targetHint': 'ส่งตรงถึง shirobox.jp@gmail.com',
  'tools.feedback.nameLabel': 'ชื่อผู้แจ้ง',
  'tools.feedback.namePlaceholder': 'กรอกชื่อของคุณ...',
  'tools.feedback.emailLabel': 'Email ผู้แจ้ง',
  'tools.feedback.emailPlaceholder': 'name@example.com',
  'tools.feedback.topicLabel': 'เรื่องที่แจ้ง',
  'tools.feedback.topicSuggestion': 'เสนอแนะ',
  'tools.feedback.topicBug': 'แจ้งปัญหา',
  'tools.feedback.detailsLabel': 'รายละเอียด',
  'tools.feedback.detailsPlaceholder': 'พิมพ์รายละเอียดปัญหาที่พบ หรือคำแนะนำเพิ่มเติม...',
  'tools.feedback.attachmentLabel': 'รูปภาพแนบ (ไม่บังคับ)',
  'tools.feedback.attachmentHint': 'รองรับไฟล์ PNG, JPG, WebP, GIF ขนาดไม่เกิน 5 MB',
  'tools.feedback.chooseImageBtn': 'เลือกรูปภาพ',
  'tools.feedback.removeImageBtn': 'ลบรูปภาพ',
  'tools.feedback.resetBtn': 'ล้างข้อมูล',
  'tools.feedback.submitBtn': 'ส่งข้อเสนอแนะ',
  'tools.feedback.sendingBtn': 'กำลังส่ง...',
  'tools.feedback.mailtoFallbackBtn': 'ส่งผ่านแอปอีเมลแทน',
  'tools.feedback.errNameRequired': 'กรุณากรอกชื่อผู้แจ้ง',
  'tools.feedback.errEmailInvalid': 'กรุณากรอก Email ให้ถูกต้อง',
  'tools.feedback.errDetailsRequired': 'กรุณากรอกรายละเอียดก่อนส่ง',
  'tools.feedback.errImageType': 'รองรับเฉพาะไฟล์รูปภาพ (PNG, JPG, WebP, GIF) เท่านั้น',
  'tools.feedback.errImageSize': 'ไฟล์รูปภาพต้องมีขนาดไม่เกิน 5 MB',
  'tools.feedback.statusSuccess': 'ส่งข้อเสนอแนะไปยัง shirobox.jp@gmail.com เรียบร้อยแล้ว ขอบคุณค่ะ!',
  'tools.feedback.statusMailNotConfigured': 'เซิร์ฟเวอร์ยังไม่ได้ตั้งค่าบัญชีส่งอีเมล (MAIL_USERNAME / MAIL_PASSWORD) หรือสามารถกดส่งผ่านแอปอีเมลด้านล่างได้ทันทีค่ะ',
  'tools.feedback.statusSendFailed': 'ส่งอีเมลไม่สำเร็จในขณะนี้ กรุณาลองใหม่อีกครั้งหรือส่งผ่านแอปอีเมลแทนค่ะ',
  'tools.feedback.guide.title': 'คู่มือการใช้งานหน้าข้อเสนอแนะ',
  'tools.feedback.guide.kicker': 'ชิโร่แนะนำ',
  'tools.feedback.guide.intro': 'พบปัญหาการใช้งานหรืออยากแนะนำเครื่องมือใหม่ ๆ บน shiro-sekai.work สามารถแจ้งผ่านหน้านี้เพื่อส่งถึงทีมงานได้ทันทีค่ะ',
  'tools.feedback.guide.step1Title': '1. กรอกชื่อและ Email ผู้แจ้ง',
  'tools.feedback.guide.step1Body': 'ระบุชื่อและ Email ของคุณเพื่อให้ทีมงานทราบผู้ติดต่อและสามารถตอบกลับทางอีเมลได้สะดวก',
  'tools.feedback.guide.step2Title': '2. เลือกเรื่องที่แจ้งและรายละเอียด',
  'tools.feedback.guide.step2Body': 'เลือกหัวข้อ "แจ้งปัญหา" หรือ "เสนอแนะ" จากรายการ และกรอกรายละเอียดหรือขั้นตอนที่พบปัญหา',
  'tools.feedback.guide.step3Title': '3. แนบรูปภาพ (ถ้ามี) และกดส่ง',
  'tools.feedback.guide.step3Body': 'สามารถแนบภาพหน้าจอประกอบได้สูงสุด 5 MB (ไม่บังคับ) จากนั้นกดส่งเพื่อส่งข้อมูลไปยัง shirobox.jp@gmail.com',
  'tools.feedback.guide.notesTitle': 'รายละเอียดการส่งอีเมล',
  'tools.feedback.guide.note1': 'ระบบจะส่งอีเมลไปยัง shirobox.jp@gmail.com พร้อมหัวข้อ "คุณได้รับ คำแนะนำจาก shiro-sekai.work"',
  'tools.feedback.guide.note2': 'ข้อมูล ชื่อผู้แจ้ง Email เรื่องที่แจ้ง รายละเอียด และรูปภาพแนบ จะถูกส่งครบถ้วนในอีเมลเดียว'
};

export const FEEDBACK_TRANSLATIONS: Record<string, TranslationDict> = {
  en: EN_DICT,
  th: TH_DICT,
  ja: {
    ...EN_DICT,
    'tools.feedback.title': 'ご意見・不具合報告',
    'tools.feedback.desc': 'バグ報告やご提案を shirobox.jp@gmail.com 宛に直接送信できます。',
    'tools.feedback.topicSuggestion': 'ご提案',
    'tools.feedback.topicBug': '不具合報告',
    'tools.feedback.submitBtn': '送信する'
  },
  'zh-CN': {
    ...EN_DICT,
    'tools.feedback.title': '意见反馈与问题报告',
    'tools.feedback.desc': '将问题反馈或功能建议直接发送至 shirobox.jp@gmail.com。',
    'tools.feedback.topicSuggestion': '功能建议',
    'tools.feedback.topicBug': '问题报告',
    'tools.feedback.submitBtn': '发送反馈'
  },
  'zh-TW': {
    ...EN_DICT,
    'tools.feedback.title': '意見回饋與問題回報',
    'tools.feedback.desc': '將問題回報或功能建議直接寄送至 shirobox.jp@gmail.com。',
    'tools.feedback.topicSuggestion': '功能建議',
    'tools.feedback.topicBug': '問題回報',
    'tools.feedback.submitBtn': '送出回饋'
  },
  ko: {
    ...EN_DICT,
    'tools.feedback.title': '의견 및 오류 제보',
    'tools.feedback.desc': '오류 제보나 개선 제안을 shirobox.jp@gmail.com 으로 바로 보낼 수 있습니다.',
    'tools.feedback.topicSuggestion': '개선 제안',
    'tools.feedback.topicBug': '문제 제보',
    'tools.feedback.submitBtn': '보내기'
  },
  fr: { ...EN_DICT, 'tools.feedback.title': 'Commentaires et suggestions' },
  de: { ...EN_DICT, 'tools.feedback.title': 'Feedback & Vorschläge' },
  es: { ...EN_DICT, 'tools.feedback.title': 'Comentarios y sugerencias' },
  pt: { ...EN_DICT, 'tools.feedback.title': 'Feedback e sugestões' },
  ru: { ...EN_DICT, 'tools.feedback.title': 'Обратная связь' },
  id: { ...EN_DICT, 'tools.feedback.title': 'Saran & Laporan Masalah' },
  vi: { ...EN_DICT, 'tools.feedback.title': 'Góp ý & Báo lỗi' },
  hi: { ...EN_DICT, 'tools.feedback.title': 'सुझाव और समस्या रिपोर्ट' },
  bn: { ...EN_DICT, 'tools.feedback.title': 'মতামত ও সমস্যা প্রতিবেদন' },
  lo: {
    ...EN_DICT,
    ...TH_DICT,
    'tools.feedback.title': 'ຂໍ້ສະເໜີແນະ ແລະ ແຈ້ງບັນຫາ'
  },
  my: { ...EN_DICT, 'tools.feedback.title': 'အကြံပြုချက်နှင့် ပြဿနာတိုင်ကြားရန်' }
};

const registeredServices = new WeakSet<I18nService>();

export function registerFeedbackTranslations(i18n: I18nService): void {
  if (registeredServices.has(i18n)) return;
  registeredServices.add(i18n);
  for (const [code, dict] of Object.entries(FEEDBACK_TRANSLATIONS)) {
    i18n.registerTranslations(code, dict);
  }
}
