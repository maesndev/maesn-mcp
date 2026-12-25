import { z } from 'zod';
import { checkStoredHeaders, fetchErrorMessage, MAESN_API_BASE_URL } from '../../commons';

const inputSchema = z.object({
  headers: z.object({
    apiKey: z.string().describe('Your maesn X-API-KEY. This field is optional if you have stored your credentials in the .env file.').optional(),
    accountKey: z.string().describe('Your maesn X-ACCOUNT-KEY. This field is optional if you have stored your credentials in the .env file.').optional(),
  }).optional(),
  query: z
    .object({
      pagination: z
        .object({
          page: z.number().optional().describe('Page number'),
          limit: z
            .number()
            .optional()
            .describe('Number of entries per page you want returned'),
        })
        .optional()
        .describe('Pagination options'),
      lastModifiedAt: z
        .string()
        .optional()
        .describe('Filter bills modified after this date in ISO format'),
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
        .describe(
          'Set to true if you want to retrieve the raw data from the target system'
        ),
    })
    .optional(),
});

export const apiTool = {
  name: 'getBills',
  description: 'Get a list of bills',
  input: inputSchema,
  run: async ({ headers, query }: z.infer<typeof inputSchema>) => {
    const url = new URL(
      `${MAESN_API_BASE_URL}/accounting/bills`
    );
    if (query?.pagination) {
      if (query.pagination.page)
        url.searchParams.append('page', query.pagination.page.toString());
      if (query?.pagination.limit)
        url.searchParams.append('limit', query.pagination.limit.toString());
    }
    if (query?.lastModifiedAt)
      url.searchParams.append('lastModifiedAt', query.lastModifiedAt);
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

      const mapped = data.data.map((bill: any) => ({
        id: bill.id,
        accountId: bill.accountId,
        addresses: bill.addresses,
        billDate: bill.billDate,
        billNumber: bill.billNumber,
        contactId: bill.contactId,
        createdDate: bill.createdDate,
        currency: bill.currency,
        deliveryDate: bill.deliveryDate,
        dueDate: bill.dueDate,
        fileId: bill.fileId,
        journalCode: bill.journalCode,
        lineItems: bill.lineItems,
        name: bill.name,
        oneLineAddress: bill.oneLineAddress,
        paidDate: bill.paidDate,
        paymentDays: bill.paymentDays,
        paymentStatus: bill.paymentStatus,
        paymentTermId: bill.paymentTermId,
        reference: bill.reference,
        shippingDate: bill.shippingDate,
        shippingType: bill.shippingType,
        status: bill.status,
        taxRule: bill.taxRule,
        taxText: bill.taxText,
        totalDiscountAmount: bill.totalDiscountAmount,
        totalDiscountPercentage: bill.totalDiscountPercentage,
        totalGrossAmount: bill.totalGrossAmount,
        totalNetAmount: bill.totalNetAmount,
        totalTaxAmount: bill.totalTaxAmount,
        updatedDate: bill.updatedDate,
      }));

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
