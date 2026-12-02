import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

/**
 * For the trigger's automatic mode only. It is its own type so that a key that manages webhooks is
 * never in the list of credentials for the Postyard node, which an AI agent can use.
 */
export class PostyardTriggerApi implements ICredentialType {
	name = 'postyardTriggerApi';

	displayName = 'Postyard Trigger API';

	icon: Icon = { light: 'file:../icons/postyard.svg', dark: 'file:../icons/postyard.svg' };

	documentationUrl = 'https://api.postyard.dev/llms.txt';

	properties: INodeProperties[] = [
		{
			displayName:
				'Use a key with the "Read, draft and webhooks" preset. It cannot send, and manages only the webhooks it created, at most 8. Only the automatic mode of Postyard Trigger needs it. The manual mode works without any key.',
			name: 'presetNotice',
			type: 'notice',
			default: '',
		},
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'e.g. py_live_...',
			description:
				'Create one in the Postyard app under Agents & API > API Keys, with the preset Read, draft and webhooks, and limit it to the domains this workflow needs. An Admin key that is not limited works too, but can do everything in your organization.',
		},
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'hidden',
			default: 'https://api.postyard.dev',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	// Refused for a key that may not manage webhooks.
	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/v1/webhooks',
			method: 'GET',
		},
	};
}
