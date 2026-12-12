import 'server-only';
import { loadCard } from '../../card';
import type { CardState } from '../../cardState';
import { api, GoogleApiError } from './api';
import { googleConfig, type GoogleConfig } from './config';
import { buildClass, buildObject, type GoogleBusiness, type GoogleCustomer } from './design';
import { saveUrl } from './jwt';

export type GoogleCard = { business: GoogleBusiness; customer: GoogleCustomer & { id: string }; state: CardState };

export async function cardForSerial(serial: string): Promise<GoogleCard | null> {
  const card = await loadCard(serial);
  return card ? { business: card.business as GoogleBusiness, customer: card.customer, state: card.state } : null;
}

// One class per business. Re-sent once per process (and whenever the shop changes),
// so a changed shop location or nearby text reaches Google.
const classSent = new Map<string, string>();
export async function ensureClass(cfg: GoogleConfig, b: GoogleBusiness, force = false) {
  const body = buildClass(cfg, b);
  const key = JSON.stringify(body);
  if (!force && classSent.get(body.id) === key) return body.id;
  await api.upsert(cfg, 'loyaltyClass', body);
  classSent.set(body.id, key);
  return body.id;
}

/**
 * Save flow: make sure the class and this customer's object exist with today's
 * numbers, then hand back the signed "Save to Google Wallet" link.
 */
export async function saveLink(serial: string): Promise<{ url: string } | { error: 'not_configured' | 'not_found' }> {
  const cfg = googleConfig();
  if (!cfg) return { error: 'not_configured' };
  const card = await cardForSerial(serial);
  if (!card) return { error: 'not_found' };
  let cls = await ensureClass(cfg, card.business);
  const obj = buildObject(cfg, card.business, card.customer, card.state);
  try {
    await api.upsert(cfg, 'loyaltyObject', obj);
  } catch (e) {
    // Class gone on Google's side (our per-process cache was stale): send it again, retry once.
    if (!(e instanceof GoogleApiError && (e.status === 404 || e.status === 400))) throw e;
    cls = await ensureClass(cfg, card.business, true);
    await api.upsert(cfg, 'loyaltyObject', obj);
  }
  return { url: saveUrl(cfg, { classId: cls, objectId: obj.id }) };
}
