import { TRANSLATIONS } from './index';

describe('translation catalogs', () => {
  it('contains every English key in every registered language', () => {
    const referenceKeys = Object.keys(TRANSLATIONS['en']);
    for (const [code, dict] of Object.entries(TRANSLATIONS)) {
      const missing = referenceKeys.filter(key => !(key in dict));
      expect(missing, `${code} is missing keys`).toEqual([]);
    }
  });
});
