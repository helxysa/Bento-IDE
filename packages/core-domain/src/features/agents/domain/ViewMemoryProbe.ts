/** Memória (bytes) do processo da view do Theia de cada aba que tem view agora. */
export interface ViewMemoryProbe {
  memoryOfViews(): Promise<ReadonlyMap<string, number>>;
}
