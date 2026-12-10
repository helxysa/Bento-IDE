import { Entity, err, ok, type Result } from '../../../shared';
import { type InvalidClaudeAccountLabelError } from './ClaudeAccountErrors';
import { ClaudeAccountLabel } from './ClaudeAccountLabel';
import {
  type ClaudeModelId,
  DEFAULT_CLAUDE_MODEL_ID,
  isClaudeModelId
} from './ClaudeModelId';

export type ClaudeAuthKind = 'oauth_cli' | 'api_token';

export interface ClaudeAccountSnapshot {
  readonly id: string;
  readonly label: string;
  readonly authKind: ClaudeAuthKind;
  readonly configDir: string | null;
  readonly defaultModel: ClaudeModelId;
  readonly createdAt: string;
}

export interface CreateClaudeAccountParams {
  readonly id: string;
  readonly label: ClaudeAccountLabel;
  readonly authKind: ClaudeAuthKind;
  readonly configDir: string | null;
  readonly defaultModel?: ClaudeModelId;
  readonly createdAt?: string;
}

export class ClaudeAccountProfile extends Entity<string> {
  private _label: ClaudeAccountLabel;
  private readonly _authKind: ClaudeAuthKind;
  private readonly _configDir: string | null;
  private _defaultModel: ClaudeModelId;
  private readonly _createdAt: string;

  private constructor(params: CreateClaudeAccountParams) {
    super(params.id);
    this._label = params.label;
    this._authKind = params.authKind;
    this._configDir = params.configDir;
    this._defaultModel = params.defaultModel ?? DEFAULT_CLAUDE_MODEL_ID;
    this._createdAt = params.createdAt ?? new Date().toISOString();
  }

  public static create(params: CreateClaudeAccountParams): ClaudeAccountProfile {
    return new ClaudeAccountProfile(params);
  }

  public static rehydrate(
    snapshot: ClaudeAccountSnapshot
  ): Result<ClaudeAccountProfile, InvalidClaudeAccountLabelError> {
    const labelResult = ClaudeAccountLabel.create(snapshot.label);
    if (!labelResult.ok) {
      return err(labelResult.error);
    }

    const model = isClaudeModelId(snapshot.defaultModel)
      ? snapshot.defaultModel
      : DEFAULT_CLAUDE_MODEL_ID;

    return ok(
      new ClaudeAccountProfile({
        id: snapshot.id,
        label: labelResult.value,
        authKind: snapshot.authKind,
        configDir: snapshot.configDir,
        defaultModel: model,
        createdAt: snapshot.createdAt
      })
    );
  }

  public get label(): ClaudeAccountLabel {
    return this._label;
  }

  public get authKind(): ClaudeAuthKind {
    return this._authKind;
  }

  public get configDir(): string | null {
    return this._configDir;
  }

  public get defaultModel(): ClaudeModelId {
    return this._defaultModel;
  }

  public rename(newLabel: ClaudeAccountLabel): void {
    this._label = newLabel;
  }

  public setDefaultModel(model: ClaudeModelId): void {
    this._defaultModel = model;
  }

  public toSnapshot(): ClaudeAccountSnapshot {
    return {
      id: this.id,
      label: this._label.value,
      authKind: this._authKind,
      configDir: this._configDir,
      defaultModel: this._defaultModel,
      createdAt: this._createdAt
    };
  }
}
