import { fetchErrorMessage } from './commons';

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
