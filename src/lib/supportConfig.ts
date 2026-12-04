export const WHATSAPP_SUPPORT_DISPLAY = '+14242488528';
export const WHATSAPP_SUPPORT_DIGITS = '14242488528';

export function getWhatsAppSupportUrl(accountNumber?: string): string {
  const baseText = accountNumber
    ? `Hello Nickel Bank Customer Care, I need assistance with my account (${accountNumber}).`
    : 'Hello Nickel Bank Customer Care, I need assistance with my account.';
  return `https://wa.me/${WHATSAPP_SUPPORT_DIGITS}?text=${encodeURIComponent(baseText)}`;
}
