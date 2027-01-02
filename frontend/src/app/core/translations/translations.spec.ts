import { TRANSLATIONS } from './index';

describe('translation catalogs', () => {
  it('contains every English key in every registered language', () => {
    const referenceKeys = Object.keys(TRANSLATIONS['en']);
    for (const [code, dict] of Object.entries(TRANSLATIONS)) {
      const missing = referenceKeys.filter(key => !(key in dict));
      expect(missing, `${code} is missing keys`).toEqual([]);
    }
    expect(Object.keys(TRANSLATIONS).length).toBe(17);
  });

  it('localizes QR Code, JWT, and Swiss Round keys beyond English across all 16 non-English languages', () => {
    const en = TRANSLATIONS['en'];
    for (const [code, dict] of Object.entries(TRANSLATIONS)) {
      if (code === 'en') continue;
      expect(dict['tools.qrCode.title'], `${code} qrCode.title`).not.toBe(en['tools.qrCode.title']);
      expect(dict['tools.qrCode.stepBadge'], `${code} qrCode.stepBadge`).not.toBe(en['tools.qrCode.stepBadge']);
      expect(dict['tools.qrCode.download'], `${code} qrCode.download`).not.toBe(en['tools.qrCode.download']);
      expect(dict['tools.qrCode.guide.title'], `${code} qrCode.guide.title`).not.toBe(en['tools.qrCode.guide.title']);
      expect(dict['tools.jwt.charsCount'], `${code} jwt.charsCount`).not.toBe(en['tools.jwt.charsCount']);
      expect(dict['tools.swissRound.stepSetup'], `${code} swissRound.stepSetup`).not.toBe(en['tools.swissRound.stepSetup']);
      expect(dict['tools.swissRound.boardPlayerCol'], `${code} swissRound.boardPlayerCol`).not.toBe(en['tools.swissRound.boardPlayerCol']);
      expect(dict['tools.swissRound.advanced.title'], `${code} swissRound.advanced.title`).not.toBe(en['tools.swissRound.advanced.title']);
    }
  });
});
