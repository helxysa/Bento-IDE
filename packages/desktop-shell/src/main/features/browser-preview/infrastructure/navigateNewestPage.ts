import { type PageTargetInfo, pickScreencastTarget } from '@bento/core-domain';
import { CdpConnection } from './CdpConnection';

/** Navega a página mais nova numa conexão CDP curta; sem página aberta, cria uma. */
export async function navigateNewestPage(wsUrl: string, url: string): Promise<void> {
  const cdp = await CdpConnection.open(wsUrl);
  try {
    const { targetInfos } = (await cdp.send('Target.getTargets')) as { targetInfos: PageTargetInfo[] };
    const target = pickScreencastTarget(targetInfos);
    if (!target) {
      await cdp.send('Target.createTarget', { url });
      return;
    }
    const { sessionId } = (await cdp.send('Target.attachToTarget', { targetId: target.targetId, flatten: true })) as {
      sessionId: string;
    };
    await cdp.send('Page.navigate', { url }, sessionId);
    await cdp.send('Target.detachFromTarget', { sessionId }).catch(() => undefined);
  } finally {
    cdp.close();
  }
}
