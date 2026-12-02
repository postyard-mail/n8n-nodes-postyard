import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class PostyardApi implements ICredentialType {
	name = 'postyardApi';

	displayName = 'Postyard API';

	icon: Icon = { light: 'file:../icons/postyard.svg', dark: 'file:../icons/postyard.svg' };

	documentationUrl = 'https://api.postyard.dev/llms.txt';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			placeholder: 'e.g. py_live_...',
			description:
				'Create one in the Postyard app under Agents & API > API Keys, with the smallest preset that does the job. Reading needs mail.read, drafts need mail.draft and sending needs mail.send. Do not use an Admin key here.',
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

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/v1/me',
			method: 'GET',
		},
	};
}
