import { z } from 'zod';

export const MAESN_API_BASE_URL = 'https://api.maesn.dev';

function checkStoredApiKey(headers: any) {
  const fromHeader = headers?.apiKey;
  if (!process.env.API_KEY && !fromHeader) {
    process.stderr.write('API key is missing.');
  }
  return fromHeader ?? process.env.API_KEY ?? '';
}

function checkStoredAccountKey(headers: any) {
  const fromHeader = headers?.accountKey;
  if (!process.env.ACCOUNT_KEY && !fromHeader) {
    process.stderr.write('Account key is missing.');
  }
  return fromHeader ?? process.env.ACCOUNT_KEY ?? '';
}

// Page sizes accepted by the unified API
export const pageLimitSchema = z
  .union([z.literal(5), z.literal(10), z.literal(20), z.literal(50), z.literal(100)])
  .describe('Number of entries per page. Allowed values: 5, 10, 20, 50, 100');

// Includes the API's error body so the model can see why a request was rejected
export async function fetchErrorMessage(response: Response) {
  const body = await response.text().catch(() => '');
  return `Fetch failed with status ${response.status}${body ? `: ${body}` : ''}`;
}

export function checkStoredHeaders(headers: any) {
  const apiKey = checkStoredApiKey(headers);
  const accountKey = checkStoredAccountKey(headers);
  return {apiKey, accountKey};
}

// What the API sends besides data, see BaseResponseDto in the API spec
interface ApiResponse {
  meta?: {
    pagination?: unknown;
    partialErrors?: unknown[] | null;
    warnings?: unknown[] | null;
  } | null;
  rawData?: unknown;
}

const PARTIAL_ERRORS_NOTE =
  'The main operation succeeded, e.g. the entity was created or updated. Only the secondary operations listed in partialErrors failed. Do not repeat this call, because that could create a duplicate.';

function nonEmpty<T>(value: T) {
  return value && Object.keys(value).length > 0 ? value : undefined;
}

// Builds the result of a successful call. output is what the tool returns for the data of the API response.
// Lists come with their pagination, because they may be incomplete.
// Partial errors and warnings are only added if the API sent any, and come first so they are not cut off in long results.
// The target system's raw data is only added if the caller asked for it
export function successResult(
  { meta, rawData }: ApiResponse,
  output: object,
  includeRawData = false
) {
  const partialErrors = nonEmpty(meta?.partialErrors);

  // JSON.stringify leaves out the fields that are undefined
  const result = {
    partialErrorsNote: partialErrors && PARTIAL_ERRORS_NOTE,
    partialErrors,
    warnings: nonEmpty(meta?.warnings),
    ...(Array.isArray(output)
      ? { pagination: meta?.pagination, data: output }
      : output),
    rawData: includeRawData ? nonEmpty(rawData) : undefined,
  };

  return {
    content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
  };
}
