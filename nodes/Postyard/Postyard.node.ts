import type {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { listSearch, loadOptions } from '../shared/methods';
import { runOperation } from './actions';
import { conversationDescription } from './descriptions/conversation';
import { draftDescription } from './descriptions/draft';
import { mailboxDescription } from './descriptions/mailbox';
import { messageDescription } from './descriptions/message';
import { sendDescription } from './descriptions/send';

/**
 * Programmatic style: sends carry an idempotency key made from the execution, lists follow
 * cursors, attachments become binary data, and updating a draft reads it first.
 */
export class Postyard implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Postyard',
		name: 'postyard',
		icon: { light: 'file:../../icons/postyard.svg', dark: 'file:../../icons/postyard.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Read email, draft replies and send from mailboxes on your own domains with Postyard',
		defaults: {
			name: 'Postyard',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'postyardApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Conversation', value: 'conversation' },
					{ name: 'Draft', value: 'draft' },
					{ name: 'Mailbox', value: 'mailbox' },
					{ name: 'Message', value: 'message' },
					{ name: 'Send', value: 'send' },
				],
				default: 'message',
			},
			...conversationDescription,
			...draftDescription,
			...mailboxDescription,
			...messageDescription,
			...sendDescription,
		],
	};

	methods = { listSearch, loadOptions };

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const returnData: INodeExecutionData[] = [];
		for (let i = 0; i < this.getInputData().length; i++) {
			try {
				returnData.push(...(await runOperation(this, i)));
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error, { itemIndex: i });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}
		return [returnData];
	}
}
