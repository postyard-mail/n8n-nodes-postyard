import type { Icon, ICredentialType, INodeProperties } from 'n8n-workflow';

/** For the trigger's manual mode. The trigger tests it: there is no request to make. */
export class PostyardWebhookApi implements ICredentialType {
	name = 'postyardWebhookApi';

	displayName = 'Postyard Webhook API';

	icon: Icon = { light: 'file:../icons/postyard.svg', dark: 'file:../icons/postyard.svg' };

	documentationUrl = 'https://api.postyard.dev/llms.txt';

	properties: INodeProperties[] = [
		{
			displayName: 'Signing Secret',
			name: 'signingSecret',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'e.g. whsec_...',
			description:
				'Postyard shows it once, when you add the webhook endpoint under Agents & API > Webhooks. Each endpoint has its own. It only verifies deliveries and gives no access to mail.',
		},
	];
}
