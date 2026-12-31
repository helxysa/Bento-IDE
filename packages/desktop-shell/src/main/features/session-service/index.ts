/** O que o app usa. As peças do serviço, que carregam o `node-pty`, só o `bootstrap/sessionService.ts` importa (FF-109). */
export { ServiceSessionAdapter } from './infrastructure/ServiceSessionAdapter';
export { ServiceAgentProbe, ServiceClaudeSessionReader, ServiceSessionScreens, ServiceTabSessionStates } from './infrastructure/serviceSessionReaders';
export { sessionAddressOf } from './infrastructure/sessionAddress';
export { ServiceTabProcessScanner } from './infrastructure/ServiceTabProcessScanner';
export { SessionServiceClient } from './infrastructure/SessionServiceClient';
export { createWindowsSessionLaunch } from './infrastructure/windowsSessionLaunch';
