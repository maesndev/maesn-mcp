import { fetchErrorMessage, successResult } from './commons';

describe('fetchErrorMessage', () => {
  it('contains the status and the body', async () => {
    const response = new Response('{"message":"Invalid date"}', {
      status: 400,
    });
    expect(await fetchErrorMessage(response)).toBe(
      'Fetch failed with status 400: {"message":"Invalid date"}'
    );
  });

  it('contains only the status if there is no body', async () => {
    const response = new Response(null, { status: 401 });
    expect(await fetchErrorMessage(response)).toBe(
      'Fetch failed with status 401'
    );
  });
});

describe('successResult', () => {
  const output = { id: '123', name: undefined };
  const partialErrors = [
    { code: 'FILE_UPLOAD_FAILED', message: 'invoice.pdf was not uploaded' },
  ];
  const warnings = ['The endpoint is deprecated'];

  it.each([
    ['is missing', undefined],
    ['is null', null],
    ['is empty', {}],
    ['has only empty fields', { partialErrors: [], warnings: null }],
  ])('returns only the output if meta %s', (_, meta) => {
    expect(successResult({ meta }, output)).toEqual({
      content: [{ type: 'text', text: '{\n  "id": "123"\n}' }],
    });
  });

  it('returns lists with their pagination', () => {
    const pagination = { total: 7, perPage: 5, currentPage: 1, totalPages: 2 };
    const result = successResult({ meta: { pagination, warnings } }, [output]);

    expect(JSON.parse(result.content[0].text)).toEqual({
      warnings,
      pagination,
      data: [{ id: '123' }],
    });
  });

  it('puts partial errors and warnings before the output', () => {
    const result = successResult({ meta: { partialErrors, warnings } }, output);

    const parsed = JSON.parse(result.content[0].text);
    expect(Object.keys(parsed)).toEqual([
      'partialErrorsNote',
      'partialErrors',
      'warnings',
      'id',
    ]);
    expect(parsed.partialErrorsNote).toContain('main operation succeeded');
    expect(parsed.partialErrors).toEqual(partialErrors);
    expect(parsed.warnings).toEqual(warnings);
  });

  it.each([
    ['an object', { extraField: 'extra data' }],
    ['a list', [{ extraField: 'extra data' }]],
    ['a string', '<invoice/>'],
  ])('returns raw data that is %s if it was requested', (_, rawData) => {
    const result = successResult({ rawData }, output, true);

    expect(JSON.parse(result.content[0].text)).toEqual({ id: '123', rawData });
  });

  it.each([
    ['was not requested', { extraField: 'extra data' }, false],
    ['is null', null, true],
    ['is empty', [], true],
  ])('leaves out raw data that %s', (_, rawData, includeRawData) => {
    const result = successResult({ rawData }, output, includeRawData);

    expect(JSON.parse(result.content[0].text)).toEqual({ id: '123' });
  });

  it('adds the note only for partial errors', () => {
    const result = successResult({ meta: { warnings } }, output);

    expect(JSON.parse(result.content[0].text)).toEqual({ warnings, id: '123' });
  });
});
