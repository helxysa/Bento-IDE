import http from 'node:http';
import { type AddressInfo } from 'node:net';
import { describe, expect, it } from 'vitest';
import { probeLocalUrl } from './LocalAppProbe';

describe('probeLocalUrl', () => {
  it('qualquer status conta como de pé; porta fechada e host de fora dão null', async () => {
    const server = http.createServer((_req, res) => {
      res.writeHead(404);
      res.end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = (server.address() as AddressInfo).port;
    expect(await probeLocalUrl(`http://localhost:${port}/x`)).toBe(404);
    server.close();
    expect(await probeLocalUrl(`http://localhost:${port}/`, 500)).toBeNull();
    expect(await probeLocalUrl('http://example.com/')).toBeNull();
  });
});
