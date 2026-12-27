import { buildQrPayload } from './qr-code';

describe('buildQrPayload', () => {
  it('encodes a URL', () => {
    expect(buildQrPayload('url', { url: 'https://shiro-sekai.com' }, '')).toBe('https://shiro-sekai.com');
  });

  it('encodes Wi-Fi credentials', () => {
    expect(
      buildQrPayload('wifi', { ssid: 'ShiroNet', password: 'secret', encryption: 'WPA', hidden: 'false' }, '')
    ).toBe('WIFI:T:WPA;S:ShiroNet;P:secret;H:false;;');
  });

  it('encodes WhatsApp with a message', () => {
    expect(buildQrPayload('whatsapp', { phone: '+66 81 234 5678', message: 'Hi' }, ''))
      .toBe('https://wa.me/66812345678?text=Hi');
  });

  it('encodes a vCard', () => {
    expect(buildQrPayload('vcard', { name: 'Shiro', phone: '123', email: 'a@b.com', org: 'SS' }, ''))
      .toBe('BEGIN:VCARD\nVERSION:3.0\nFN:Shiro\nTEL:123\nEMAIL:a@b.com\nORG:SS\nEND:VCARD');
  });
});
