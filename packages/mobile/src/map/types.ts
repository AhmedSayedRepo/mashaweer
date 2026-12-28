export type Point = { lat: number; lng: number };

/** Something at a place on the map. */
export type MapMark = Point & { id: string } & (
    | { kind: 'shop' | 'customer'; draggable?: boolean }
    /**
     * The courier on a motorcycle, gliding from one position to the next. `deg` is where it faces, clockwise
     * from north; StreetMap works it out from the positions.
     */
    | { kind: 'rider'; deg?: number }
    /** A name on a coloured plate, as on the dashboard. */
    | {
        kind: 'name';
        text: string;
        color: string;
        faded?: boolean;
        above?: boolean;
        moto?: boolean;
        deg?: number;
      }
    /** A small round point. A draggable one is the corner of a zone. */
    | { kind: 'dot'; color: string; draggable?: boolean }
  );

/** `grow`: drawn from its first point to its second the first time it shows. */
export type MapLine = { points: Point[]; color: string; dashed?: boolean; weight?: number; grow?: boolean };

export type MapView = Point & { zoom: number };

/** What the app tells the page. */
export type MapCommand =
  | { type: 'draw'; marks: MapMark[]; lines: MapLine[]; fitKey: string }
  | { type: 'start'; view: MapView }
  | { type: 'go'; view: MapView; animate?: boolean }
  | { type: 'fit' }
  /** Takes the zoom buttons away, for a map that is only looked at. */
  | { type: 'still' };

/** What the page tells the app. */
export type MapEvent =
  | { type: 'ready' }
  | { type: 'press'; lat: number; lng: number }
  | { type: 'mark'; id: string }
  | { type: 'moved'; id: string; lat: number; lng: number }
  | { type: 'view'; lat: number; lng: number; zoom: number };
