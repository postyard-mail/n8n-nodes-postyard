import { createHmac, timingSafeEqual } from 'node:crypto';

/** Deliveries older or newer than this are refused (replay protection). */
export const TIMESTAMP_TOLERANCE_SECONDS = 5 * 60;

export interface WebhookDelivery {
	secret: string;
	id: string | undefined;
	timestamp: string | undefined;
	/** Space-separated `v1,<base64>` values: two while a rotated secret is still valid. */
	signatures: string | undefined;
	rawBody: Buffer;
	nowSeconds: number;
}

/** Whether it looks like a Postyard signing secret: `whsec_` and at least 24 bytes in base64. */
export function isSigningSecret(secret: string): boolean {
	const encoded = /^whsec_([A-Za-z0-9+/]+={0,2})$/.exec(secret)?.[1];
	return encoded !== undefined && Buffer.from(encoded, 'base64').length >= 24;
}

/** Standard Webhooks (https://www.standardwebhooks.com): HMAC-SHA256 over `id.timestamp.body`. */
export function isValidDelivery(delivery: WebhookDelivery): boolean {
	const { secret, id, timestamp, signatures, rawBody, nowSeconds } = delivery;
	if (!id || !timestamp || !signatures || !secret.startsWith('whsec_')) return false;
	if (!/^\d{1,15}$/.test(timestamp)) return false;
	if (Math.abs(nowSeconds - Number(timestamp)) > TIMESTAMP_TOLERANCE_SECONDS) return false;

	const key = Buffer.from(secret.slice('whsec_'.length), 'base64');
	if (key.length === 0) return false;
	const expected = createHmac('sha256', key).update(`${id}.${timestamp}.`).update(rawBody).digest();

	let valid = false;
	for (const candidate of signatures.split(' ')) {
		if (!candidate.startsWith('v1,')) continue;
		const received = Buffer.from(candidate.slice('v1,'.length), 'base64');
		// Every candidate is compared, so the time taken says nothing about which one matched.
		if (received.length === expected.length && timingSafeEqual(received, expected)) valid = true;
	}
	return valid;
}
