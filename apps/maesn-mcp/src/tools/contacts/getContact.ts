import { z } from 'zod';
import { checkStoredHeaders, fetchErrorMessage, MAESN_API_BASE_URL } from '../../commons';

const inputSchema = z.object({
  headers: z.object({
    apiKey: z.string().describe('Your maesn X-API-KEY').optional(),
    accountKey: z.string().describe('Your maesn X-ACCOUNT-KEY').optional(),
  }).optional(),
  path: z.object({
    contactId: z.string().describe('The unique id of the contact'),
  }),
  query: z.object({
    environmentName: z
      .string()
      .optional()
      .describe("The name of the environment you're trying to access"),
    companyId: z
      .string()
      .optional()
      .describe("The id of the company you're trying to access"),
    rawData: z
      .boolean()
      .optional()
      .default(false)
      .describe(
        'Set to true if you want to retrieve the raw data from the target system'
      ),
  }).optional(),
});

export const apiTool = {
  name: 'getContact',
  description: 'Get a contact by id',
  input: inputSchema,
  run: async ({ headers, path, query }: z.infer<typeof inputSchema>) => {
    const url = new URL(
      `${MAESN_API_BASE_URL}/accounting/contacts/${path.contactId}`
    );
    if (query?.environmentName)
      url.searchParams.append('environmentName', query.environmentName);
    if (query?.companyId) url.searchParams.append('companyId', query.companyId);
    if (query?.rawData)
      url.searchParams.append('rawData', query.rawData.toString());

    const {apiKey, accountKey} = checkStoredHeaders(headers);

    try {


      const response = await fetch(url.toString(), {
        headers: {
          'X-API-KEY': apiKey,
          'X-ACCOUNT-KEY': accountKey,
        },
      });

      if (!response.ok) {
        throw new Error(await fetchErrorMessage(response));
      }

      const data = await response.json();
      const contact = data.data;
      const mapped = {
        id: contact.id,
        addresses: contact.addresses,
        companyName: contact.companyName,
        contactType: contact.contactType,
        contactPersons: contact.contactPersons,
        documentId: contact.documentId,
        emailAddresses: contact.emailAddresses,
        number: contact.number,
        phoneNumbers: contact.phoneNumbers,
        projectId: contact.projectId,
        updatedDate: contact.updatedDate,
        vatId: contact.vatId,
      };

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(mapped, null, 2),
          },
        ],
      };
    } catch (error: any) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: `Error: ${error.message}`,
          },
        ],
      };
    }
  },
};
