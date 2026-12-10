export abstract class Entity<TId> {
  private readonly _id: TId;

  protected constructor(id: TId) {
    this._id = id;
  }

  public get id(): TId {
    return this._id;
  }

  public equals(other?: Entity<TId>): boolean {
    if (!other) {
      return false;
    }
    if (this === other) {
      return true;
    }
    return this._id === other._id;
  }
}
