export type DamageType = 'Pothole' | 'Deep hole' | 'Crack' | 'Surface damage' | 'Surface deterioration' | 'Waterlogging' | 'Other';
export type SeverityLevel = 'High' | 'Medium' | 'Low' | 'Needs review';
export type PriorityLevel = 'High' | 'Medium' | 'Low';
export type ReportStatus = 'Open' | 'In Progress' | 'Assigned' | 'Resolved' | 'Rejected';
export type UserRole = 'citizen' | 'admin' | 'operator';

export interface BoundingBox {
  id?: string;
  x: number; // percentage 0-100 or pixel coordinate
  y: number;
  width: number;
  height: number;
  label: DamageType;
  confidence: number;
  sourceClass?: string;
  sourceModel?: string;
  classIndex?: number;
}

export interface PreprocessingMetadata {
  resizedDimensions: string;
  noiseRemoval: string;
  contrastEnhancement: string;
  colorSpace: string;
  inferenceTimeMs: number;
  model: string;
}

export interface PriorityBreakdown {
  severityScore: number | null;
  severityWeighted: number | null;
  reportCountScore: number;
  reportCountWeighted: number;
  damageTypeScore: number;
  damageTypeWeighted: number;
  recencyScore: number;
  recencyWeighted: number;
  totalScore: number;
  level: PriorityLevel;
}

export interface RoadDamageReport {
  id: number;
  reportNumber: string;
  damageType: DamageType;
  severity: SeverityLevel;
  confidence: number;
  latitude: number;
  longitude: number;
  roadName: string;
  landmark?: string;
  imageUrl: string;
  annotatedImageUrl?: string;
  originalImageUrl?: string;
  reportedByName?: string;
  reportedByContact?: string;
  timestamp: string;
  detectedAt: string;
  status: ReportStatus;
  priorityScore: number;
  priorityLevel: PriorityLevel;
  numberOfReports: number;
  clusterId?: string;
  duplicateOf?: string;
  notes?: string;
  assignedTeam?: string;
  assignedWorkerId?: number;
  repairInstructions?: string;
  resolutionNotes?: string;
  resolvedAt?: string;
  bboxes?: BoundingBox[];
  preprocessing?: PreprocessingMetadata;
  breakdown?: PriorityBreakdown;
}

export interface MaintenanceWorker {
  id: number;
  name: string;
  role: string;
  contact: string;
  availability: 'Available' | 'Unavailable' | 'On Leave' | 'Assigned';
  teamId?: string;
  teamName?: string;
}

export interface RepairUpdate {
  id: number;
  reportId: number;
  workUpdate?: string;
  completionNotes?: string;
  beforePhoto?: string;
  afterPhoto?: string;
  createdAt: string;
}

export interface RoadDamageCluster {
  id: string;
  title: string;
  centerLat: number;
  centerLng: number;
  reportCount: number;
  firstReportedAt: string;
  latestReportedAt: string;
  mainDamageType: DamageType;
  highestSeverity: SeverityLevel;
  combinedPriorityScore: number;
  status: ReportStatus;
  roadName: string;
  reports?: RoadDamageReport[];
}

export interface MaintenanceTeam {
  id: string;
  name: string;
  district: string;
  contact: string;
  status: 'Available' | 'Dispatched' | 'On-Site' | 'Off-Duty';
  activeAssignedCount: number;
}

export interface SystemSettings {
  clusteringRadiusMeters: number;
  yoloConfidenceThreshold: number;
  weightSeverity: number;
  weightReportCount: number;
  weightDamageType: number;
  weightRecency: number;
}
