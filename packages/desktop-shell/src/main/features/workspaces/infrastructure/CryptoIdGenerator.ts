import crypto from 'node:crypto';
import { type IdGenerator } from '@bento/core-domain';

export class CryptoIdGenerator implements IdGenerator {
  public next(): string {
    return crypto.randomUUID();
  }
}
