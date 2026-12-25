import { MAESN_API_BASE_URL } from './commons';
import { toolPaths } from './toolpaths';

const tools: any[] = toolPaths.map(
  (toolPath) => jest.requireActual(toolPath).apiTool
);

const fetchMock = jest.fn();
global.fetch = fetchMock;

beforeEach(() => {
  fetchMock.mockReset();
});

function mockResponse(body: string, status: number) {
  fetchMock.mockImplementation(async () => new Response(body, { status }));
}

function runTool(tool: any) {
  const pathKeys = Object.keys(tool.input.shape.path?.shape ?? {});
  return tool.run({
    headers: { apiKey: 'test-api-key', accountKey: 'test-account-key' },
    path: Object.fromEntries(pathKeys.map((key) => [key, '123'])),
    query: {},
    body: {},
  });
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
