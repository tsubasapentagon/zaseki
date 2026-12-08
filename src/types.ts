export interface Attendee {
  id: string;
  name: string;
  department: string;
  color: string;
}

export interface ElementBase {
  id: string;
  type: string;
  x: number;
  y: number;
}

export interface TableElement extends ElementBase {
  type: 'table';
  name: string;
  seatCount: number;
}

export interface StageElement extends ElementBase {
  type: 'stage';
  width: number;
  height: number;
}

export type LayoutElement = TableElement | StageElement;

export interface SeatingAssignment {
  seatId: string; // Format: `${tableId}-${seatIndex}`
  attendeeId: string;
}

