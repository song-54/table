type CellPosition = { row: number; column: number };

export type CellRange = { anchor: CellPosition; end: CellPosition };

export type CellChange = CellPosition & { before: string; after: string };

type CellAction = { changes: CellChange[]; range: CellRange };

const historyLimit = 100;

export class CellHistory {
  private past: CellAction[] = [];
  private future: CellAction[] = [];

  record(action: CellAction) {
    if (action.changes.length === 0) return;
    this.past.push(action);
    if (this.past.length > historyLimit) this.past.shift();
    this.future.length = 0;
  }

  undo() {
    const action = this.past.pop();
    if (action) this.future.push(action);
    return action;
  }

  redo() {
    const action = this.future.pop();
    if (action) this.past.push(action);
    return action;
  }
}
