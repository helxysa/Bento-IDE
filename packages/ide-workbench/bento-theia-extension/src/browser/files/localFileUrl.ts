/**
 * Endereço que a aba do editor carrega para um arquivo local (PDF, imagem): o `GET /file?<uri>` do
 * próprio backend do Theia (mesma origem, cookie de conexão `SameSite=Strict`, `sendFile` com
 * Range: o arquivo não é lido inteiro no renderer). Só a URI que a pessoa abriu entra no endereço.
 */
export function localFileUrl(fileUri: string): string {
  if (!fileUri.startsWith('file:///')) {
    throw new Error(`Só arquivo local abre na aba: ${fileUri}`);
  }
  return `/file?${encodeURIComponent(fileUri)}`;
}
