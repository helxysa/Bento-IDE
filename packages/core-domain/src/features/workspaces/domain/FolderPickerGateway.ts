export interface PickFolderOptions {
  readonly title?: string;
  readonly buttonLabel?: string;
  readonly defaultPath?: string;
}

export interface FolderPickerGateway {
  pickFolder(options?: PickFolderOptions): Promise<string | null>;
}
