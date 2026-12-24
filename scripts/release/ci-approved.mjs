// Release: o CI já aprovou este commit? Escreve `tested=true` (pula as etapas 1 a 3) ou
// `tested=false`. Qualquer dúvida ou falha na consulta vale false: a Release roda tudo.
// Uso: GH_TOKEN, GITHUB_REPOSITORY e GITHUB_SHA no ambiente (permissão actions: read).
import { pathToFileURL } from 'node:url';

export async function ciApproved({ repository, sha, token, api = 'https://api.github.com' }, request = fetch) {
  try {
    // Só push: o run de um PR testa o commit de merge, não este.
    const url = `${api}/repos/${repository}/actions/workflows/ci.yml/runs?head_sha=${sha}&event=push&status=success`;
    const response = await request(url, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json' },
      signal: AbortSignal.timeout(15_000)
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const { workflow_runs: runs } = await response.json();
    return runs.some((run) => run.head_sha === sha && run.event === 'push' && run.conclusion === 'success');
  } catch (error) {
    console.error(`::warning::Consulta ao CI falhou, a Release vai rodar tudo: ${error.message}`);
    return false;
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { GITHUB_REPOSITORY: repository, GITHUB_SHA: sha, GH_TOKEN: token, GITHUB_API_URL: api } = process.env;
  console.log(`tested=${await ciApproved({ repository, sha, token, api })}`);
}
