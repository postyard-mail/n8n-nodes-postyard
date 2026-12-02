import type {
	IDataObject,
	ILoadOptionsFunctions,
	INodeListSearchResult,
	INodePropertyOptions,
} from 'n8n-workflow';
import { postyardJson, type ApiCredential } from './api';
import type { Page } from './pagination';
import type { ConversationSummary, Mailbox } from './types';

export async function mailboxOptions(
	context: ILoadOptionsFunctions,
	credential?: ApiCredential,
): Promise<INodePropertyOptions[]> {
	const { data } = (await postyardJson.call(context, {
		credential,
		method: 'GET',
		path: '/v1/mailboxes',
	})) as { data: Mailbox[] };
	return data
		.map(({ id, address, display_name: name }) => ({
			name: name ? `${name} (${address})` : address,
			value: id,
		}))
		.sort((a, b) => a.name.localeCompare(b.name));
}

export const loadOptions = {
	async getMailboxes(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
		return await mailboxOptions(this);
	},
};

export const listSearch = {
	async searchMailboxes(
		this: ILoadOptionsFunctions,
		filter?: string,
	): Promise<INodeListSearchResult> {
		const wanted = (filter ?? '').toLowerCase();
		const options = await mailboxOptions(this);
		return {
			results: options
				.filter(({ name }) => name.toLowerCase().includes(wanted))
				.map(({ name, value }) => ({ name, value: String(value) })),
		};
	},

	async searchConversations(
		this: ILoadOptionsFunctions,
		filter?: string,
		paginationToken?: string,
	): Promise<INodeListSearchResult> {
		const qs: IDataObject = { folder: 'all', limit: 50 };
		// The API takes 1 to 200 characters.
		const search = (filter ?? '').trim().slice(0, 200);
		if (search) qs.q = search;
		if (paginationToken) qs.cursor = paginationToken;
		const page = (await postyardJson.call(this, {
			method: 'GET',
			path: '/v1/conversations',
			qs,
		})) as Page<ConversationSummary>;
		return {
			results: page.items.map(({ id, subject, latest_from: from }) => ({
				name: `${subject || '(no subject)'}${from ? ` — ${from}` : ''}`,
				value: id,
			})),
			paginationToken: page.next_cursor ?? undefined,
		};
	},
};
