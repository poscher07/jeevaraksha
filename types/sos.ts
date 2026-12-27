export type SOSTriggerType = 'MANUAL_SOS' | 'FALL_IMPACT' | 'TIMER_OVERDUE'
export type SOSStatus = 'ACTIVE' | 'ACKNOWLEDGED'

export interface SOSAlert {
  id: string
  stationCode: string
  linemanName: string
  spotterName?: string
  feederId: string
  triggerType: SOSTriggerType
  latitude?: number
  longitude?: number
  createdAt: string
  status: SOSStatus
  acknowledgedAt?: string
}
