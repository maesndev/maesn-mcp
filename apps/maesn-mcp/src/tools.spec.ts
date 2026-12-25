import { MAESN_API_BASE_URL } from './commons';
import { toolPaths } from './toolpaths';

const tools: any[] = toolPaths.map(
  (toolPath) => jest.requireActual(toolPath).apiTool
);

interface Tool {
  name: string;
  input: { shape: object };
}

const isDelete = ({ name }: Tool) => name.startsWith('delete');
const isWrite = ({ name }: Tool) => /^(create|put|patch)/.test(name);
// Gets without an id return a list
const isList = ({ name, input }: Tool) =>
  name.startsWith('get') &&
  name !== 'getDocumentExtensions' &&
  !('path' in input.shape);

const supportsRawData = ({ name }: Tool) =>
  name.startsWith('get') &&
  !['getAsyncTask', 'getDocumentExtensions'].includes(name);

const fetchMock = jest.fn();
global.fetch = fetchMock;

beforeEach(() => {
  fetchMock.mockReset();
});

function mockResponse(body: string, status: number) {
  fetchMock.mockImplementation(async () => new Response(body, { status }));
}

function runTool(tool: any, query = {}) {
  const pathKeys = Object.keys(tool.input.shape.path?.shape ?? {});
  return tool.run({
    headers: { apiKey: 'test-api-key', accountKey: 'test-account-key' },
    path: Object.fromEntries(pathKeys.map((key) => [key, '123'])),
    query,
    body: {},
  });
}

function mockSuccess(body: object) {
  mockResponse(JSON.stringify({ errors: null, rawData: null, ...body }), 200);
}

// The output of a tool that is expected to succeed
async function toolOutput(...args: Parameters<typeof runTool>) {
  const result = await runTool(...args);
  expect(result.isError).toBeUndefined();
  expect(result.content).toHaveLength(1);
  return JSON.parse(result.content[0].text);
}

// The URL as fetch would request it
function requestedUrl() {
  expect(fetchMock).toHaveBeenCalledTimes(1);
  return new URL(fetchMock.mock.calls[0][0]);
}

describe('getGoodsReceipt', () => {
  it('calls the goodsReceipts route', async () => {
    mockResponse(JSON.stringify({ data: { id: '123' } }), 200);
    const tool = tools.find(({ name }) => name === 'getGoodsReceipt');

    const result = await runTool(tool);

    expect(requestedUrl().href).toBe(
      `${MAESN_API_BASE_URL}/accounting/goodsReceipts/123`
    );
    expect(result.isError).toBeUndefined();
    expect(JSON.parse(result.content[0].text)).toEqual({ id: '123' });
  });
});

describe.each(tools)('$name: failed requests', (tool) => {
  it("returns the API's error message", async () => {
    const body = JSON.stringify({ message: 'companyId is required' });
    mockResponse(body, 400);

    expect(await runTool(tool)).toEqual({
      isError: true,
      content: [
        {
          type: 'text',
          text: `Error: Fetch failed with status 400: ${body}`,
        },
      ],
    });
  });

  it('returns the status if the response is not JSON', async () => {
    mockResponse('<html>Bad Gateway</html>', 502);

    const result = await runTool(tool);

    expect(result.isError).toBe(true);
    expect(result.content[0].text).toContain('Fetch failed with status 502');
  });
});

describe.each(tools.filter(isWrite))('$name: partial errors', (tool) => {
  // Invoices return invoiceId instead of id
  const data = { id: '123', invoiceId: '123' };

  it('returns only the entity if nothing failed', async () => {
    mockSuccess({ data, meta: { partialErrors: [], warnings: [] } });

    expect(Object.values(await toolOutput(tool))).toEqual(['123']);
  });

  it('returns the entity, what failed and that the call succeeded', async () => {
    mockSuccess({ data });
    const entity = await toolOutput(tool);
    const partialErrors = [
      { code: 'FILE_UPLOAD_FAILED', message: 'invoice.pdf was not uploaded' },
    ];

    mockSuccess({ data, meta: { partialErrors } });

    expect(await toolOutput(tool)).toEqual({
      partialErrorsNote: expect.stringContaining('main operation succeeded'),
      partialErrors,
      ...entity,
    });
  });
});

describe.each(tools.filter((tool) => !isDelete(tool) && !isList(tool)))(
  '$name: warnings',
  (tool) => {
    it("adds the API's warnings to the output", async () => {
      const data = { id: '123' };
      const warnings = ['The endpoint is deprecated'];
      mockSuccess({ data });
      const output = await toolOutput(tool);

      mockSuccess({ data, meta: { warnings } });

      expect(await toolOutput(tool)).toEqual({ warnings, ...output });
    });
  }
);

describe.each(tools.filter(isList))('$name: pagination', (tool) => {
  const data = [{ id: '1' }, { id: '2' }];

  it('returns the pagination and warnings next to the entries', async () => {
    const pagination = { total: 7, perPage: 2, currentPage: 1, totalPages: 4 };
    const warnings = ['The endpoint is deprecated'];
    mockSuccess({ data, meta: { pagination, warnings } });

    expect(await toolOutput(tool)).toEqual({
      pagination,
      warnings,
      data: [expect.any(Object), expect.any(Object)],
    });
  });

  it('returns the same shape if the API sends no pagination', async () => {
    mockSuccess({ data });

    expect(await toolOutput(tool)).toEqual({
      data: [expect.any(Object), expect.any(Object)],
    });
  });
});

describe.each(tools.filter(supportsRawData))('$name: raw data', (tool) => {
  const entity = { id: '123' };
  const data = isList(tool) ? [entity] : entity;
  const rawData = { extraField: 'extra data' };

  it('is returned next to the unified data if it was requested', async () => {
    mockSuccess({ data, rawData });
    const output = await toolOutput(tool);
    expect(output).not.toHaveProperty('rawData');
    fetchMock.mockClear();

    expect(await toolOutput(tool, { rawData: true })).toEqual({
      ...output,
      rawData,
    });
    expect(requestedUrl().searchParams.get('rawData')).toBe('true');
  });
});

describe('getJournalEntries', () => {
  it('returns the taskId of asynchronous target systems', async () => {
    const warnings = ['The endpoint is deprecated'];
    mockSuccess({ data: { taskId: '456' }, meta: { warnings } });
    const tool = tools.find(({ name }) => name === 'getJournalEntries');

    expect(await toolOutput(tool)).toEqual({
      taskId: '456',
      message: expect.stringContaining('Call getAsyncTask with this taskId'),
      warnings,
    });
  });
});

describe('getAsyncTask', () => {
  it('returns large results in chunks', async () => {
    const pagination = { total: 1, perPage: 1, currentPage: 1, totalPages: 1 };
    const responseData = Array.from({ length: 101 }, (_, id) => ({ id }));
    mockSuccess({
      data: { status: 'FINISHED', information: null, responseData },
      meta: { pagination },
    });
    const tool = tools.find(({ name }) => name === 'getAsyncTask');

    expect(await toolOutput(tool)).toEqual({
      status: 'FINISHED',
      information: null,
      pagination,
      responseData: {
        totalItems: 101,
        offset: 0,
        returnedItems: 100,
        hasMore: true,
        items: responseData.slice(0, 100),
      },
    });
  });
});
