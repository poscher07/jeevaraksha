export type RecordStatus =
  | 'REQUESTED'
  | 'DISCONNECTED_PENDING_APPROVAL'
  | 'DISCONNECT_REJECTED'
  | 'DISCONNECTED_APPROVED'
  | 'WORK_COMPLETED'
  | 'REENERGIZED'

export type LockStatus = 'PENDING_LOCK' | 'ACTIVE_LOCK' | 'RELEASED'

export interface RejectionHistoryEntry {
  reason: string
  rejectedAt: string
}

export interface SafetyProof {
  photoBase64: string
  photoUri: string
  taggedMessage: string
  timestamp: string
  status?:
    | 'DISCONNECTED_VERIFIED'
    | 'DISCONNECTED_PENDING_APPROVAL'
    | 'DISCONNECT_REJECTED'
    | 'DISCONNECTED_APPROVED'
    | 'WORK_COMPLETED'
}

export interface DisconnectProof extends SafetyProof {
  powerHouseOperator: string
  status:
    | 'DISCONNECTED_VERIFIED'
    | 'DISCONNECTED_PENDING_APPROVAL'
    | 'DISCONNECT_REJECTED'
    | 'DISCONNECTED_APPROVED'
}

export interface CompletionProof extends SafetyProof {
  status: 'WORK_COMPLETED'
}

export interface LineRecord {
  id: string
  localCode: string
  linemanName?: string
  feederId?: string
  lockStatus?: LockStatus
  feederLine: string
  issueMessage: string
  requestedAt: string
  dateLabel: string
  status: RecordStatus
  disconnectProof?: DisconnectProof
  completionProof?: CompletionProof
  rejectionReason?: string
  rejectedAt?: string
  rejectionHistory?: RejectionHistoryEntry[]
  reenergizedAt?: string
  syncStatus?: 'SYNCED' | 'LOCAL_ONLY'
}

export type StationRecord = LineRecord
