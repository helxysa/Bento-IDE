import { describe, expect, it } from 'vitest';
import { type ComposeProject, type ComposeService, normalizeComposeName, planWorktreeCompose, type WorktreeComposeInput } from './WorktreeCompose';

function service(name: string, extra: Partial<ComposeService> = {}): ComposeService {
  return { name, codeMount: false, dependsOn: [], ports: [], containerName: null, ...extra };
}

const backend = service('backend', {
  codeMount: true,
  dependsOn: [{ service: 'db', condition: 'service_healthy' }],
  ports: [{ target: 3000, published: '3333', protocol: 'tcp', hostIp: null }]
});

function input(worktree: ComposeProject, extra: Partial<WorktreeComposeInput> = {}): WorktreeComposeInput {
  return {
    worktree,
    original: { name: 'loja', services: worktree.services },
    worktreeDefaultName: 'loja-login',
    baseFile: '/w/loja-login/docker-compose.yml',
    tabIndex: 3,
    portOffset: 40,
    supportsMergeTags: true,
    ...extra
  };
}

describe('planWorktreeCompose', () => {
  it('normaliza o nome da pasta como o compose', () => {
    expect(normalizeComposeName('_Loja.Login 2')).toBe('lojalogin2');
  });

  it('só infra: o mesmo nome de projeto da original, sem arquivo extra', () => {
    expect(planWorktreeCompose(input({ name: 'loja-login', services: [service('db'), service('redis')] }))).toEqual({
      kind: 'share',
      projectName: 'loja',
      apps: [],
      override: null
    });
  });

  it('com app: cópia na porta da aba, original desligado e guarda que falha alto', () => {
    const plan = planWorktreeCompose(input({ name: 'loja-login', services: [service('db'), backend] }));
    expect(plan.kind === 'share' && plan.apps).toEqual([{ service: 'backend', clone: 'backend-bento-aba3', ports: ['3373'] }]);
    const override = plan.kind === 'share' ? (plan.override ?? '') : '';
    expect(override).toContain('"backend-bento-aba3":\n    extends:\n      file: "/w/loja-login/docker-compose.yml"\n      service: "backend"');
    expect(override).toContain('    ports: !override\n      - target: 3000\n        published: "3373"\n        protocol: "tcp"');
    expect(override).toContain('depends_on: !override\n      "db":\n        condition: "service_healthy"');
    expect(override).toContain('"backend":\n    profiles: ["bento-original"]\n    depends_on:\n      "bento-guard":');
    expect(override).toContain('pull_policy: never');
  });

  it('app que depende de outro app passa a depender da cópia; container_name fixo ganha sufixo', () => {
    const front = service('front', { codeMount: true, containerName: 'loja-front', dependsOn: [{ service: 'backend', condition: 'service_started' }] });
    const plan = planWorktreeCompose(input({ name: 'loja-login', services: [service('db'), backend, front] }));
    const override = plan.kind === 'share' ? (plan.override ?? '') : '';
    expect(override).toContain('container_name: "loja-front-bento-aba3"');
    expect(override).toContain('"backend-bento-aba3":\n        condition: "service_started"');
  });

  it('fica isolado quando o projeto se nomeia, já é igual, infra depende do app, compose velho ou aba sem porta', () => {
    const plain = { name: 'loja-login', services: [service('db'), backend] };
    const reasons = [
      planWorktreeCompose(input({ ...plain, name: 'nome-proprio' })),
      planWorktreeCompose(input(plain, { original: { name: 'loja-login', services: [] } })),
      planWorktreeCompose(input({ ...plain, services: [backend, service('nginx', { dependsOn: [{ service: 'backend', condition: 'service_started' }] })] })),
      planWorktreeCompose(input(plain, { supportsMergeTags: false })),
      planWorktreeCompose(input(plain, { portOffset: 0 }))
    ].map((plan) => (plan.kind === 'skip' ? plan.reason : plan.kind));
    expect(reasons).toEqual([
      'o compose já tem nome próprio (nome-proprio)',
      'a pasta já tem o mesmo nome de projeto da original',
      '"nginx" depende do app; não dá para separar o app por worktree',
      'docker compose anterior à 2.24 (sem !override)',
      'a aba não tem deslocamento de porta'
    ]);
  });
});
