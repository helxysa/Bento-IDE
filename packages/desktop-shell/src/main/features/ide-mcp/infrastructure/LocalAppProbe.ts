import http from 'node:http';

const PROBE_TIMEOUT_MS = 3000;

/** Status HTTP de um endereço local (qualquer resposta conta como "de pé"); null se nada responde. */
export function probeLocalUrl(url: string, timeoutMs = PROBE_TIMEOUT_MS): Promise<number | null> {
  const target = new URL(url);
  if (target.hostname !== 'localhost' && target.hostname !== '127.0.0.1') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const request = http.get({ host: '127.0.0.1', port: target.port, path: `${target.pathname}${target.search}`, timeout: timeoutMs }, (response) => {
      response.resume();
      resolve(response.statusCode ?? null);
    });
    request.on('timeout', () => request.destroy());
    request.on('error', () => resolve(null));
  });
}
