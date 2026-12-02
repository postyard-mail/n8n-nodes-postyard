import { createHash, randomUUID } from 'node:crypto';

export interface SendAttempt {
	instanceId: string;
	workflowId: string | undefined;
	executionId: string | undefined;
	nodeId: string;
	/** `undefined` for an AI tool, whose retries get a new run index. */
	runIndex: number | undefined;
	itemIndex: number;
	path: string;
	body: unknown;
}

/**
 * The key n8n sends with a message. A retry of the same item in the same execution ("Retry On
 * Fail") gets the same key, so Postyard never sends twice; another execution, run, item or
 * message gets another key. An AI agent that sends the same message again in one execution does
 * not send it twice.
 */
export function automaticIdempotencyKey(attempt: SendAttempt): string {
	// Without an execution there is nothing that ties a retry to its first attempt.
	if (!attempt.executionId) return `n8n-${randomUUID()}`;
	const parts = [
		attempt.instanceId,
		attempt.workflowId ?? '',
		attempt.executionId,
		attempt.nodeId,
		attempt.runIndex ?? null,
		attempt.itemIndex,
		attempt.path,
		attempt.body ?? null,
	];
	return `n8n-${createHash('sha256').update(JSON.stringify(parts)).digest('hex')}`;
}

/** What the API accepts: 1 to 255 printable ASCII characters, without spaces. */
export function isIdempotencyKey(key: string): boolean {
	return /^[\x21-\x7e]{1,255}$/.test(key);
}
