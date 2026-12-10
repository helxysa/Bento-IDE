export abstract class ValueObject<TProps extends object> {
  protected readonly props: Readonly<TProps>;

  protected constructor(props: TProps) {
    this.props = Object.freeze({ ...props });
  }

  public equals(other?: ValueObject<TProps>): boolean {
    if (!other) {
      return false;
    }
    if (this === other) {
      return true;
    }
    const thisEntries = Object.entries(this.props);
    const otherEntries = Object.entries(other.props);
    if (thisEntries.length !== otherEntries.length) {
      return false;
    }
    const otherMap = new Map(otherEntries);
    return thisEntries.every(([key, value]) => otherMap.get(key) === value);
  }
}
