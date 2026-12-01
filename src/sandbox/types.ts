export type SimulationMode = 'modeA' | 'modeB';

export type EditorTool =
  | 'select'
  | 'add-station'
  | 'add-amr'
  | 'add-amr-ur'
  | 'add-ur-station'
  | 'add-object'
  | 'add-sensor'
  | 'add-camera'
  | 'add-wise'
  | 'add-router'
  | 'draw-route';

export type StationKind = 'station' | 'wait' | 'buffer' | 'charge';

export interface StationNode {
  id: string;
  code: string; // e.g. 'A', 'B', 'C', 'D', 'F', 'G'
  name: string;
  kind: StationKind;
  x: number; // Map coordinate (0..1024)
  y: number; // Map coordinate (0..490)
  color: string;
  note?: string;
}

export type RobotKind = 'amr' | 'amr-ur';

export interface RobotUnit {
  id: string;
  name: string; // e.g. 'M1', 'M2', 'M3'
  kind: RobotKind;
  x: number;
  y: number;
  angle: number; // radians
  color: string; // Accent strip / badge color (body is grey rectangle)
  urReach?: number; // px radius if kind === 'amr-ur'
  note?: string;
}

export interface StationUR {
  id: string;
  name: string; // e.g. 'UR-C', 'UR-A'
  x: number;
  y: number;
  reach: number; // px radius
  color: string;
  note?: string;
}

export type AssetKind = 'sensor' | 'camera' | 'wise' | 'router';

export interface IIoTAsset {
  id: string;
  name: string;
  kind: AssetKind;
  x: number;
  y: number;
  angle: number; // for camera FOV direction
  fovDeg?: number;
  fovRange?: number;
  color: string;
  note?: string;
}

export type KittingPartType = 'ring' | 'block';
export type KittingOrder = 'A' | 'B';
export type KittingFault = 'none' | 'missingS3';

export interface KittingConfig {
  enabled: boolean;
  order: KittingOrder; // A: ring-block-ring, B: block-ring-block
  fault: KittingFault; // 'none' | 'missingS3'
  urId: string;        // e.g. 'ur-a'
  feedStationId: string; // e.g. 'st-feed-a' (F)
  trayStationId: string; // e.g. 'st-a' (A)
  trayObjectId: string;  // e.g. 'obj-1'
  cameraAssetId?: string; // e.g. 'as-cam-a'
}

export interface WorkObject {
  id: string;
  name: string; // e.g. 'ตะกร้า #1' or 'ถาดจัดชุด #1 (S1–S3)'
  color: string;
  initialStationId?: string;
  x: number;
  y: number;
  isKittingTray?: boolean;
}

export interface RoutePoint {
  x: number;
  y: number;
  stationId?: string; // Optional snap reference to a station
}

export interface RobotRoute {
  id: string;
  name: string; // e.g. 'เส้นทาง M1 (A → B)'
  robotId: string;
  color: string;
  loop: boolean;
  points: RoutePoint[];
}

export type FlowStepAction =
  | 'move'          // AMR moves along a route (forward or reverse)
  | 'convoy-move'   // 2–3 AMRs move in single-lane platoon/convoy along one route with safe spacing
  | 'pick-station'  // AMR-UR picks object from station onto AMR deck
  | 'transfer-amr'  // AMR-UR transfers object from itself to another AMR
  | 'ur-load'       // Station UR picks object from station and loads onto AMR deck
  | 'ur-unload'     // Station UR picks object from AMR and places at station
  | 'ur-kit'        // Station UR picks ring/block parts from feed F into tray S1-S3 at A
  | 'sensor-check'  // Photo sensor / WISE verifies presence or condition (pass or hold)
  | 'qc-inspect'    // Vision camera inspects work/tray (generic or kitting S1-S3)
  | 'wait';         // Robot / system pauses (e.g. queue wait)

export interface FlowStep {
  id: string;
  title: string;
  action: FlowStepAction;
  duration: number; // seconds
  robotId?: string; // Acting AMR or AMR-UR (or Lead AMR in convoy-move)
  targetRobotId?: string; // Receiving AMR (for transfer-amr)
  convoyRobotIds?: string[]; // Ordered [lead, follower1, follower2?] for convoy-move
  convoySpacing?: number; // Safe distance in px between consecutive AMRs (default 24)
  urId?: string; // Acting Station UR (for ur-load / ur-unload / ur-kit)
  routeId?: string; // Route to follow (for move / convoy-move)
  reverseRoute?: boolean;
  stationId?: string; // Target/source station (for pick-station / ur-load / ur-unload / ur-kit / qc-inspect)
  feedStationId?: string; // Source feed station F (for ur-kit)
  objectId?: string; // Object/tray being moved/kitted/inspected
  cameraAssetId?: string; // Camera inspecting the station/tray (for qc-inspect)
  sensorAssetId?: string; // Photo sensor or WISE checking status (for sensor-check)
  sensorPass?: boolean; // For sensor-check: true (default) = pass & continue, false = hold
  qcPass?: boolean; // For generic qc-inspect (non-kitting): true (default) = pass, false = hold
  note?: string;
}

export interface SandboxProject {
  version: '2.0';
  name: string;
  updatedAt: string;
  stations: StationNode[];
  robots: RobotUnit[];
  stationURs: StationUR[];
  assets: IIoTAsset[];
  objects: WorkObject[];
  routes: RobotRoute[];
  steps: FlowStep[];
  kitting?: KittingConfig;
}

// Runtime simulation state for rendering
export interface SimRobotState {
  id: string;
  x: number;
  y: number;
  angle: number;
  status: string;
  carryingObjectId: string | null;
  armEndX?: number; // World X of mobile UR end-effector
  armEndY?: number; // World Y of mobile UR end-effector
  armHoldingObjectId?: string | null;
}

export interface SimStationURState {
  id: string;
  x: number;
  y: number;
  armEndX: number;
  armEndY: number;
  status: string;
  holdingObjectId: string | null;
  holdingPartType?: KittingPartType | null;
  outOfReach?: boolean;
  outOfReachReason?: string;
  outOfReachTarget?: { x: number; y: number };
}

export interface SimObjectState {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  angle: number;
  holderType: 'station' | 'amr' | 'ur-mobile' | 'ur-station' | 'free';
  holderLabel: string;
  isKittingTray?: boolean;
  traySlots?: {
    S1: KittingPartType | null;
    S2: KittingPartType | null;
    S3: KittingPartType | null;
  };
}

export interface SimKittingPart {
  id: string;
  type: KittingPartType;
  location: 'feed' | 'ur' | 'tray';
  slotId?: 'S1' | 'S2' | 'S3';
  x: number;
  y: number;
}

export interface SimKittingState {
  enabled: boolean;
  order: KittingOrder;
  fault: KittingFault;
  recipe: { S1: KittingPartType; S2: KittingPartType; S3: KittingPartType };
  actualSlots: { S1: KittingPartType | null; S2: KittingPartType | null; S3: KittingPartType | null };
  parts: SimKittingPart[];
  qcStatus: 'pending' | 'inspecting' | 'pass' | 'hold';
  qcBadgeText: string;
  qcReason?: string;
  showQcFrame: boolean;
  scanProgress: number;
  missingSlots: ('S1' | 'S2' | 'S3')[];
  trayObjectId: string;
  cameraAssetId?: string;
}

export interface SimConvoyVisual {
  stepId: string;
  robotIds: string[];
  color: string;
  active: boolean;
  spacing: number;
}

export interface SimAssetCheckVisual {
  assetId: string;
  kind: 'sensor' | 'camera';
  status: 'checking' | 'pass' | 'hold';
  label: string;
  x: number;
  y: number;
}

export interface SimulationFrame {
  mode: SimulationMode;
  time: number;
  totalDuration: number;
  activeStepIndex: number;
  activeStepTitle: string;
  robots: Record<string, SimRobotState>;
  stationURs: Record<string, SimStationURState>;
  objects: Record<string, SimObjectState>;
  kitting?: SimKittingState;
  activeConvoy?: SimConvoyVisual;
  activeAssetCheck?: SimAssetCheckVisual;
}

export type SelectionTarget =
  | { type: 'station'; id: string }
  | { type: 'robot'; id: string }
  | { type: 'ur'; id: string }
  | { type: 'asset'; id: string }
  | { type: 'object'; id: string }
  | { type: 'route'; id: string }
  | null;
