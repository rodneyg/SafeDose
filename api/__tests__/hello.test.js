/* eslint-env jest */
const handler = require('../hello');

function mockRes() {
  return {
    statusCode: null,
    body: null,
    headers: {},
    setHeader(name, value) { this.headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(body) { this.body = body; return this; },
  };
}

describe('GET /api/hello', () => {
  it('returns the greeting without caching or logging', () => {
    const log = jest.spyOn(console, 'log').mockImplementation(() => {});
    const res = mockRes();

    handler({ method: 'GET' }, res);

    expect(res.statusCode).toBe(200);
    expect(res.body).toEqual({ message: 'Hello!' });
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it.each(['POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD'])('rejects %s with the allowed method', method => {
    const res = mockRes();

    handler({ method }, res);

    expect(res.statusCode).toBe(405);
    expect(res.headers.Allow).toBe('GET');
    expect(res.headers['Cache-Control']).toBe('no-store');
    expect(res.body).toEqual({ error: 'Method Not Allowed' });
  });
});
