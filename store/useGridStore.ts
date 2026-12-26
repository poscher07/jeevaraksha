import AsyncStorage from '@react-native-async-storage/async-storage'
import { create } from 'zustand'
import { io, type Socket } from 'socket.io-client'
import { BACKEND_URL } from '../utils/config'
import type {
  CompletionProof,
  DisconnectProof,
  LockStatus,
  RecordStatus,
  SafetyProof,
  StationRecord,
} from '../types/grid'

export type {
  CompletionProof,
  DisconnectProof,
  LockStatus,
  LineRecord,
  RecordStatus,
  RejectionHistoryEntry,
  SafetyProof,
  StationRecord,
} from '../types/grid'

interface CreateRequestInput {
  linemanName: string
  feederLine: string
  issueMessage: string
  feederId?: string
}

interface ProofInput {
  photoBase64: string
  photoUri: string
  taggedMessage: string
  timestamp: string
}

type StationEvent =
  | 'create_request'
  | 'confirm_disconnect'
  | 'approve_disconnect'
  | 'reject_disconnect'
  | 'confirm_completion'
  | 'reenergize_line'

interface PendingCommand {
  event: StationEvent
  payload: Record<string, string>
}

interface GridState {
  role: 'line-man' | 'power-house' | null
  name: string
  localCode: string
  records: StationRecord[]
  isConnected: boolean
  isConnecting: boolean
  connectionError: string | null
  setRole: (role: 'line-man' | 'power-house') => void
  setName: (name: string) => void
  setLocalCode: (code: string) => void
  joinStation: () => boolean
  reconnectStation: () => void
  startBackgroundSync: () => () => void
  createRequest: (input: CreateRequestInput) => string | null
  confirmDisconnect: (
    requestId: string,
    proof: ProofInput,
    powerHouseOperator: string
  ) => void
  approveDisconnect: (recordId: string) => void
  rejectDisconnect: (recordId: string, rejectionReason: string) => void
  confirmCompletion: (requestId: string, proof: ProofInput) => void
  reenergizeLine: (requestId: string) => void
  clearActiveSession: () => void
  resetState: () => void
  validateLocalCode: (code: string) => boolean
}

let stationSocket: Socket | null = null
const pendingCommands: PendingCommand[] = []
const recordCacheWrites = new Map<string, Promise<void>>()
const commandsInFlight = new Set<string>()
const syncsInFlight = new Set<string>()

const isNumericLocalCode = (code: string) => /^\d+$/.test(code)
const normalizeLocalCode = (value: unknown) => String(value ?? '').trim()
const getRecordCacheKey = (localCode: string) =>
  `@jeevaraksha_records_${localCode}`

const parseJsonSafe = async (response: Response): Promise<unknown | null> => {
  const contentType = response.headers.get('content-type')?.toLowerCase() || ''
  const body = await response.text()
  if (!contentType.includes('application/json') && !contentType.includes('+json')) {
    return null
  }

  try {
    return JSON.parse(body) as unknown
  } catch {
    return null
  }
}

const formatDateLabel = (timestamp: string) =>
  new Date(timestamp).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })

const statusRank: Record<RecordStatus, number> = {
  REQUESTED: 0,
  DISCONNECTED_PENDING_APPROVAL: 1,
  DISCONNECT_REJECTED: 2,
  DISCONNECTED_APPROVED: 3,
  WORK_COMPLETED: 4,
  REENERGIZED: 5,
}

const isRecordStatus = (value: unknown): value is RecordStatus =>
  typeof value === 'string' &&
  Object.prototype.hasOwnProperty.call(statusRank, value)

const isSafetyProof = (value: unknown): value is SafetyProof =>
  typeof value === 'object' &&
  value !== null &&
  'photoBase64' in value &&
  typeof value.photoBase64 === 'string' &&
  'photoUri' in value &&
  typeof value.photoUri === 'string' &&
  'taggedMessage' in value &&
  typeof value.taggedMessage === 'string' &&
  'timestamp' in value &&
  typeof value.timestamp === 'string'

const isStationRecord = (value: unknown): value is StationRecord =>
  typeof value === 'object' &&
  value !== null &&
  !Array.isArray(value) &&
  'id' in value &&
  typeof value.id === 'string' &&
  'localCode' in value &&
  typeof value.localCode === 'string' &&
  (!('linemanName' in value) ||
    value.linemanName === undefined ||
    typeof value.linemanName === 'string') &&
  (!('feederId' in value) ||
    value.feederId === undefined ||
    typeof value.feederId === 'string') &&
  (!('lockStatus' in value) ||
    value.lockStatus === undefined ||
    value.lockStatus === 'PENDING_LOCK' ||
    value.lockStatus === 'ACTIVE_LOCK' ||
    value.lockStatus === 'RELEASED') &&
  'feederLine' in value &&
  typeof value.feederLine === 'string' &&
  'issueMessage' in value &&
  typeof value.issueMessage === 'string' &&
  'requestedAt' in value &&
  typeof value.requestedAt === 'string' &&
  'status' in value &&
  isRecordStatus(value.status) &&
  (!('dateLabel' in value) || typeof value.dateLabel === 'string') &&
  (!('syncStatus' in value) ||
    value.syncStatus === 'SYNCED' ||
    value.syncStatus === 'LOCAL_ONLY') &&
  (!('disconnectProof' in value) ||
    value.disconnectProof === undefined ||
    (isSafetyProof(value.disconnectProof) &&
      'powerHouseOperator' in value.disconnectProof &&
      typeof value.disconnectProof.powerHouseOperator === 'string')) &&
  (!('completionProof' in value) ||
    value.completionProof === undefined ||
    isSafetyProof(value.completionProof)) &&
  (!('rejectionReason' in value) ||
    value.rejectionReason === undefined ||
    typeof value.rejectionReason === 'string') &&
  (!('rejectedAt' in value) ||
    value.rejectedAt === undefined ||
    typeof value.rejectedAt === 'string') &&
  (!('rejectionHistory' in value) ||
    value.rejectionHistory === undefined ||
    (Array.isArray(value.rejectionHistory) &&
      value.rejectionHistory.every(
        (entry) =>
          typeof entry === 'object' &&
          entry !== null &&
          'reason' in entry &&
          typeof entry.reason === 'string' &&
          'rejectedAt' in entry &&
          typeof entry.rejectedAt === 'string'
      )))

const normalizeLegacyRecord = (value: unknown) => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return value
  }

  const record = value as Record<string, unknown>
  const isLegacyVerified = record.status === 'DISCONNECTED_VERIFIED'
  const status = isLegacyVerified ? 'DISCONNECTED_APPROVED' : record.status
  const rawProof = record.disconnectProof
  const disconnectProof =
    isLegacyVerified &&
    typeof rawProof === 'object' &&
    rawProof !== null &&
    !Array.isArray(rawProof)
      ? { ...rawProof, status: 'DISCONNECTED_APPROVED' }
      : rawProof
  const lockStatus: LockStatus =
    record.lockStatus === 'PENDING_LOCK' ||
    record.lockStatus === 'ACTIVE_LOCK' ||
    record.lockStatus === 'RELEASED'
      ? record.lockStatus
      : status === 'DISCONNECTED_APPROVED'
        ? 'ACTIVE_LOCK'
        : status === 'WORK_COMPLETED' || status === 'REENERGIZED'
          ? 'RELEASED'
          : 'PENDING_LOCK'

  return {
    ...record,
    ...(isLegacyVerified ? { status, disconnectProof } : {}),
    linemanName:
      typeof record.linemanName === 'string' && record.linemanName.trim()
        ? record.linemanName
        : 'Line Man',
    feederId:
      typeof record.feederId === 'string' && record.feederId.trim()
        ? record.feederId
        : 'Feeder 1',
    lockStatus,
  }
}

const addLocalCode = (value: unknown, localCode: string) =>
  typeof value === 'object' && value !== null && !Array.isArray(value)
    ? { ...value, localCode }
    : value

const mergeRecords = (
  serverRecords: StationRecord[],
  localRecords: StationRecord[]
) => {
  const merged = new Map(localRecords.map((record) => [record.id, record]))

  for (const serverRecord of serverRecords) {
    const localRecord = merged.get(serverRecord.id)
    if (
      localRecord?.syncStatus === 'LOCAL_ONLY' &&
      statusRank[localRecord.status] > statusRank[serverRecord.status]
    ) {
      continue
    }
    merged.set(serverRecord.id, serverRecord)
  }

  return [...merged.values()].sort(
    (left, right) => Date.parse(right.requestedAt) - Date.parse(left.requestedAt)
  )
}

const getRecordFeederId = (record: StationRecord) =>
  record.feederId?.trim() || 'Feeder 1'

export const selectActiveLocks = (
  records: readonly StationRecord[],
  stationCode: string,
  feederId: string
) =>
  records.filter(
    (record) =>
      normalizeLocalCode(record.localCode) === normalizeLocalCode(stationCode) &&
      getRecordFeederId(record) === (feederId.trim() || 'Feeder 1') &&
      record.status === 'DISCONNECTED_APPROVED' &&
      (record.lockStatus || 'ACTIVE_LOCK') === 'ACTIVE_LOCK'
  )

export const activeLocks = selectActiveLocks

export const isFeederLocked = (
  records: readonly StationRecord[],
  stationCode: string,
  feederId: string
) => selectActiveLocks(records, stationCode, feederId).length > 0

export const getLockedByNames = (
  records: readonly StationRecord[],
  stationCode: string,
  feederId: string
) => [
  ...new Set(
    selectActiveLocks(records, stationCode, feederId).map(
      (record) => record.linemanName?.trim() || 'Line Man'
    )
  ),
]

export const lockedByNames = getLockedByNames

const persistRecords = (localCode: string, records: StationRecord[]) => {
  const key = getRecordCacheKey(localCode)
  const previousWrite = recordCacheWrites.get(localCode) || Promise.resolve()
  const write = previousWrite.catch(() => undefined).then(async () => {
    const stripPhotoData = (record: StationRecord) => ({
      ...record,
      disconnectProof: record.disconnectProof
        ? { ...record.disconnectProof, photoBase64: '' }
        : undefined,
      completionProof: record.completionProof
        ? { ...record.completionProof, photoBase64: '' }
        : undefined,
    })
    const cacheAttempts = [
      records.map((record, index) => (index === 0 ? record : stripPhotoData(record))),
      records.map(stripPhotoData),
    ]
    let lastError: unknown
    for (const cacheRecords of cacheAttempts) {
      try {
        await AsyncStorage.setItem(key, JSON.stringify(cacheRecords))
        return
      } catch (error) {
        lastError = error
      }
    }

    throw lastError
  })

  recordCacheWrites.set(localCode, write)
  void write.catch((error: unknown) => {
    if (useGridStore.getState().localCode !== localCode) return
    const message = error instanceof Error ? error.message : 'Unknown storage error.'
    useGridStore.setState({
      connectionError: `Unable to save local station records: ${message}`,
    })
  })
}

const restoreRecords = async (localCode: string) => {
  const cachedValue = await AsyncStorage.getItem(getRecordCacheKey(localCode))
  if (cachedValue === null) return

  const parsedValue: unknown = JSON.parse(cachedValue)
  if (!Array.isArray(parsedValue)) {
    throw new Error('The saved station records are not a valid list.')
  }

  const cachedRecords = parsedValue.map((value: unknown) => {
    const record = normalizeLegacyRecord(addLocalCode(value, localCode))
    if (!isStationRecord(record)) {
      throw new Error('A saved station record is missing required fields.')
    }

    return {
      ...record,
      dateLabel: record.dateLabel || formatDateLabel(record.requestedAt),
      syncStatus: record.syncStatus || 'SYNCED',
    }
  })

  const state = useGridStore.getState()
  if (state.localCode !== localCode) return

  const records = mergeRecords(state.records, cachedRecords)
  useGridStore.setState({ records })
  persistRecords(localCode, records)
}

const joinConnectedStation = (localCode: string) => {
  if (!stationSocket?.connected) return
  stationSocket.emit('join_station', { localCode })
}

const requestPathByEvent: Record<StationEvent, string> = {
  create_request: 'request',
  confirm_disconnect: 'disconnect',
  approve_disconnect: 'approve-disconnect',
  reject_disconnect: 'reject-disconnect',
  confirm_completion: 'complete',
  reenergize_line: 'reenergize',
}

const getCommandKey = ({ event, payload }: PendingCommand) =>
  `${event}:${payload.localCode}:${payload.requestId || payload.recordId}`

const applyServerRecords = (localCode: string, values: unknown) => {
  if (!Array.isArray(values)) {
    throw new Error('The station server returned an invalid records list.')
  }
  const normalizedValues = values.map((value) =>
    normalizeLegacyRecord(addLocalCode(value, localCode))
  )
  if (!normalizedValues.every(isStationRecord)) {
    throw new Error('The station server returned an invalid records list.')
  }

  const serverRecords = normalizedValues.map((record) => ({
    ...record,
    dateLabel: record.dateLabel || formatDateLabel(record.requestedAt),
    syncStatus: 'SYNCED' as const,
  }))
  const serverRecordsById = new Map(serverRecords.map((record) => [record.id, record]))
  for (let index = pendingCommands.length - 1; index >= 0; index -= 1) {
    const command = pendingCommands[index]
    if (command.payload.localCode !== localCode) continue

    const record = serverRecordsById.get(
      command.payload.requestId || command.payload.recordId
    )
    const actionIsSynced =
      record !== undefined &&
      (command.event === 'create_request' ||
        (command.event === 'confirm_disconnect' &&
          !!record.disconnectProof &&
          record.status !== 'DISCONNECT_REJECTED' &&
          record.disconnectProof.photoBase64 === command.payload.photoBase64) ||
        (command.event === 'approve_disconnect' &&
          ['DISCONNECTED_APPROVED', 'WORK_COMPLETED', 'REENERGIZED'].includes(
            record.status
          )) ||
        (command.event === 'reject_disconnect' &&
          record.rejectionHistory?.some(
            (entry) =>
              entry.reason === command.payload.rejectionReason &&
              entry.rejectedAt === command.payload.rejectedAt
          )) ||
        (command.event === 'confirm_completion' && !!record.completionProof) ||
        (command.event === 'reenergize_line' && record.status === 'REENERGIZED'))
    if (actionIsSynced) {
      pendingCommands.splice(index, 1)
    }
  }

  const state = useGridStore.getState()
  if (state.localCode !== localCode) return

  const localOnlyRecords = state.records.filter(
    (record) =>
      record.syncStatus === 'LOCAL_ONLY' && !serverRecordsById.has(record.id)
  )
  const records = [...serverRecords, ...localOnlyRecords].sort(
    (left, right) => Date.parse(right.requestedAt) - Date.parse(left.requestedAt)
  )
  const hasPendingCommands = pendingCommands.some(
    (command) => command.payload.localCode === localCode
  )
  useGridStore.setState({
    records,
    connectionError: hasPendingCommands ? state.connectionError : null,
  })
  persistRecords(localCode, records)
}

const postCommand = async (command: PendingCommand) => {
  const commandKey = getCommandKey(command)
  if (commandsInFlight.has(commandKey)) return

  commandsInFlight.add(commandKey)
  try {
    const localCode = normalizeLocalCode(command.payload.localCode)
    const response = await fetch(
      `${BACKEND_URL}/api/records/${encodeURIComponent(localCode)}/${requestPathByEvent[command.event]}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(command.payload),
      }
    )
    const result = await parseJsonSafe(response)
    if (result === null) return
    if (!response.ok) {
      const message =
        typeof result === 'object' &&
        result !== null &&
        'message' in result &&
        typeof result.message === 'string'
          ? result.message
          : `Station server returned HTTP ${response.status}.`
      throw new Error(message)
    }
    if (
      typeof result !== 'object' ||
      result === null ||
      !('records' in result)
    ) {
      throw new Error('The station server returned an invalid update response.')
    }

    applyServerRecords(localCode, result.records)
    const index = pendingCommands.findIndex(
      (pendingCommand) => getCommandKey(pendingCommand) === commandKey
    )
    if (index >= 0) pendingCommands.splice(index, 1)
  } catch (error) {
    const localCode = normalizeLocalCode(command.payload.localCode)
    console.error(
      `[station-sync] ${command.event} REST request failed for station ${localCode}:`,
      error
    )
    if (
      useGridStore.getState().localCode === localCode &&
      pendingCommands.some(
        (pendingCommand) => getCommandKey(pendingCommand) === commandKey
      )
    ) {
      const message = error instanceof Error ? error.message : 'Unknown network error.'
      console.error(`[Station sync] ${command.event} REST update failed`, error)
      useGridStore.setState({
        connectionError: `Unable to sync station update: ${message}`,
      })
    }
  } finally {
    commandsInFlight.delete(commandKey)
  }
}

const sendOrQueue = (event: StationEvent, payload: Record<string, string>) => {
  const command = { event, payload }
  const commandKey = getCommandKey(command)
  if (!pendingCommands.some((pendingCommand) => getCommandKey(pendingCommand) === commandKey)) {
    pendingCommands.push(command)
  }
  void postCommand(command)
}

const syncStationRecords = async (localCode: string) => {
  if (!isNumericLocalCode(localCode) || syncsInFlight.has(localCode)) return
  syncsInFlight.add(localCode)
  try {
    for (const command of [...pendingCommands]) {
      if (command.payload.localCode === localCode) await postCommand(command)
    }
    const response = await fetch(
      `${BACKEND_URL}/api/records/${encodeURIComponent(localCode)}`
    )
    const result = await parseJsonSafe(response)
    if (result === null) return
    if (!response.ok) {
      throw new Error(`Station server returned HTTP ${response.status}.`)
    }
    if (
      typeof result !== 'object' ||
      result === null ||
      !('records' in result)
    ) {
      throw new Error('The station server returned an invalid records response.')
    }
    applyServerRecords(localCode, result.records)
  } catch (error) {
    if (useGridStore.getState().localCode === localCode) {
      const message = error instanceof Error ? error.message : 'Unknown network error.'
      useGridStore.setState({
        connectionError: `Unable to refresh station records: ${message}`,
      })
    }
  } finally {
    syncsInFlight.delete(localCode)
  }
}

const getStationSocket = () => {
  if (stationSocket) return stationSocket

  stationSocket = io(BACKEND_URL, {
    autoConnect: false,
    transports: ['polling', 'websocket'],
    upgrade: true,
    rememberUpgrade: false,
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 5000,
    timeout: 60000,
  })

  stationSocket.on('connect', () => {
    const localCode = useGridStore.getState().localCode
    useGridStore.setState({
      isConnected: true,
      isConnecting: false,
      connectionError: null,
    })
    if (isNumericLocalCode(localCode)) joinConnectedStation(localCode)
  })

  stationSocket.on('disconnect', () => {
    useGridStore.setState({
      isConnected: false,
      isConnecting: stationSocket?.active ?? false,
      connectionError: 'Offline. Updates are saved locally and will sync after reconnecting.',
    })
  })

  stationSocket.on('connect_error', (error: Error) => {
    useGridStore.setState({
      isConnected: false,
      isConnecting: stationSocket?.active ?? true,
      connectionError: `Unable to reach the station server: ${error.message}`,
    })
  })

  stationSocket.on(
    'station_records',
    (payload: unknown) => {
      const state = useGridStore.getState()
      const localCode = normalizeLocalCode(state.localCode)
      let records: unknown

      if (Array.isArray(payload)) {
        if (
          payload.some(
            (record) =>
              typeof record === 'object' &&
              record !== null &&
              'localCode' in record &&
              normalizeLocalCode(record.localCode) !== localCode
          )
        ) {
          return
        }
        records = payload
      } else if (
        typeof payload === 'object' &&
        payload !== null &&
        'localCode' in payload &&
        normalizeLocalCode(payload.localCode) === localCode &&
        'records' in payload
      ) {
        records = payload.records
      } else {
        return
      }

      if (Array.isArray(records)) applyServerRecords(localCode, records)
    }
  )

  stationSocket.on(
    'station_records_global',
    (payload: { localCode?: string; records?: unknown }) => {
      const state = useGridStore.getState()
      const localCode = normalizeLocalCode(state.localCode)
      if (
        normalizeLocalCode(payload.localCode) !== localCode ||
        !Array.isArray(payload.records)
      ) {
        return
      }

      applyServerRecords(localCode, payload.records)
    }
  )

  stationSocket.on('station_error', (payload: { message?: string }) => {
    useGridStore.setState({
      connectionError: payload.message || 'The station server rejected an update.',
    })
  })

  return stationSocket
}

const emitStationCommand = (
  event: StationEvent,
  payload: Record<string, string>
) => {
  const socket = getStationSocket()
  if (socket.connected) {
    socket.emit(event, payload)
    return
  }

  socket.once('connect', () => socket.emit(event, payload))
  socket.connect()
}

function updateLocalRecord(
  requestId: string,
  allowedStatus: RecordStatus | RecordStatus[],
  update: Partial<StationRecord>
) {
  const state = useGridStore.getState()
  const currentRecord = state.records.find((record) => record.id === requestId)
  const allowedStatuses = Array.isArray(allowedStatus)
    ? allowedStatus
    : [allowedStatus]
  if (!currentRecord || !allowedStatuses.includes(currentRecord.status)) {
    useGridStore.setState({
      connectionError: 'This request is not in the correct state for that action.',
    })
    return false
  }

  const records = state.records.map((record) =>
    record.id === requestId
      ? { ...record, ...update, syncStatus: 'LOCAL_ONLY' as const }
      : record
  )
  useGridStore.setState({
    records,
    connectionError: null,
  })
  persistRecords(state.localCode, records)
  return true
}

export const useGridStore = create<GridState>((set, get) => ({
  role: null,
  name: '',
  localCode: '',
  records: [],
  isConnected: false,
  isConnecting: false,
  connectionError: null,

  setRole: (role) => set({ role }),
  setName: (name) => set({ name }),
  setLocalCode: (code) => {
    const localCode = code.replace(/[^0-9]/g, '')
    set((state) =>
      state.localCode === localCode
        ? { localCode }
        : { localCode, records: [] }
    )
  },

  joinStation: () => {
    const localCode = get().localCode
    if (!isNumericLocalCode(localCode)) {
      set({ connectionError: 'Enter a station code containing digits only.' })
      return false
    }

    set({ connectionError: null })
    void restoreRecords(localCode).catch((error: unknown) => {
      if (get().localCode !== localCode) return
      const message = error instanceof Error ? error.message : 'Unknown storage error.'
      set({ connectionError: `Unable to load local station records: ${message}` })
    })
    const socket = getStationSocket()
    if (socket.connected) {
      set({ isConnecting: false })
      joinConnectedStation(localCode)
    } else {
      set({ isConnected: false, isConnecting: true })
      socket.connect()
    }
    return true
  },

  reconnectStation: () => {
    const localCode = get().localCode
    if (!isNumericLocalCode(localCode)) return

    const socket = getStationSocket()
    if (socket.connected) {
      joinConnectedStation(localCode)
      return
    }

    set({ isConnected: false, isConnecting: true, connectionError: null })
    socket.connect()
  },

  startBackgroundSync: () => {
    const localCode = get().localCode
    if (!isNumericLocalCode(localCode)) return () => undefined

    void syncStationRecords(localCode)
    const interval = setInterval(() => {
      if (get().localCode === localCode) void syncStationRecords(localCode)
    }, 3000)
    return () => clearInterval(interval)
  },

  createRequest: ({ linemanName, feederLine, issueMessage, feederId }) => {
    const localCode = normalizeLocalCode(get().localCode)
    const { validateLocalCode } = get()
    const cleanFeederId = feederId?.trim() || 'Feeder 1'
    if (
      !validateLocalCode(localCode) ||
      !linemanName.trim() ||
      !feederLine.trim() ||
      !issueMessage.trim() ||
      cleanFeederId.length > 80
    ) {
      set({ connectionError: 'A valid station, lineman, feeder, and issue are required.' })
      return null
    }

    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    const requestedAt = new Date().toISOString()
    const cleanLinemanName = linemanName.trim()
    const record: StationRecord = {
      id,
      localCode,
      linemanName: cleanLinemanName,
      feederId: cleanFeederId,
      lockStatus: 'PENDING_LOCK',
      feederLine: feederLine.trim(),
      issueMessage: issueMessage.trim(),
      requestedAt,
      dateLabel: formatDateLabel(requestedAt),
      status: 'REQUESTED',
      syncStatus: 'LOCAL_ONLY',
    }
    const records = [record, ...get().records]
    set({ records, connectionError: null })
    persistRecords(localCode, records)
    const requestPayload = {
      id,
      localCode,
      requestId: id,
      linemanName: cleanLinemanName,
      feederId: cleanFeederId,
      feederLine: record.feederLine,
      issueMessage: record.issueMessage,
      requestedAt,
    }
    sendOrQueue('create_request', requestPayload)
    const socket = getStationSocket()
    if (!socket.connected) socket.connect()
    socket.emit('create_request', requestPayload)
    return id
  },

  confirmDisconnect: (requestId, proof, powerHouseOperator) => {
    if (!powerHouseOperator.trim()) {
      set({ connectionError: 'Power House operator name is required.' })
      return
    }

    const disconnectProof: DisconnectProof = {
      ...proof,
      powerHouseOperator: powerHouseOperator.trim(),
      status: 'DISCONNECTED_PENDING_APPROVAL',
    }
    if (!updateLocalRecord(requestId, ['REQUESTED', 'DISCONNECT_REJECTED'], {
      disconnectProof,
      status: 'DISCONNECTED_PENDING_APPROVAL',
      rejectionReason: undefined,
      rejectedAt: undefined,
    })) {
      return
    }

    sendOrQueue('confirm_disconnect', {
      localCode: get().localCode,
      id: requestId,
      recordId: requestId,
      requestId,
      ...proof,
      powerHouseOperator: disconnectProof.powerHouseOperator,
    })
    emitStationCommand('confirm_disconnect', {
      localCode: get().localCode,
      id: requestId,
      recordId: requestId,
      requestId,
      ...proof,
      powerHouseOperator: disconnectProof.powerHouseOperator,
    })
  },

  approveDisconnect: (recordId) => {
    const record = get().records.find((item) => item.id === recordId)
    if (!record?.disconnectProof) {
      set({ connectionError: 'A disconnect photo is required before approval.' })
      return
    }

    if (!updateLocalRecord(recordId, 'DISCONNECTED_PENDING_APPROVAL', {
      status: 'DISCONNECTED_APPROVED',
      lockStatus: 'ACTIVE_LOCK',
      disconnectProof: {
        ...record.disconnectProof,
        status: 'DISCONNECTED_APPROVED',
      },
    })) {
      return
    }

    sendOrQueue('approve_disconnect', {
      localCode: get().localCode,
      recordId,
    })
  },

  rejectDisconnect: (recordId, rejectionReason) => {
    const reason = rejectionReason.trim()
    if (!reason || reason.length > 500) {
      set({ connectionError: 'A valid photo rejection reason is required.' })
      return
    }

    const record = get().records.find((item) => item.id === recordId)
    if (!record?.disconnectProof) {
      set({ connectionError: 'A disconnect photo is required before rejection.' })
      return
    }

    const rejectedAt = new Date().toISOString()
    const rejectionHistory = [
      ...(record.rejectionHistory || []),
      { reason, rejectedAt },
    ]
    if (!updateLocalRecord(recordId, 'DISCONNECTED_PENDING_APPROVAL', {
      status: 'DISCONNECT_REJECTED',
      disconnectProof: {
        ...record.disconnectProof,
        status: 'DISCONNECT_REJECTED',
      },
      rejectionReason: reason,
      rejectedAt,
      rejectionHistory,
    })) {
      return
    }

    sendOrQueue('reject_disconnect', {
      localCode: get().localCode,
      recordId,
      rejectionReason: reason,
      rejectedAt,
    })
  },

  confirmCompletion: (requestId, proof) => {
    const completionProof: CompletionProof = {
      ...proof,
      status: 'WORK_COMPLETED',
    }
    if (
      !updateLocalRecord(requestId, 'DISCONNECTED_APPROVED', {
        completionProof,
        status: 'WORK_COMPLETED',
        lockStatus: 'RELEASED',
      })
    ) {
      return
    }

    sendOrQueue('confirm_completion', {
      localCode: get().localCode,
      id: requestId,
      recordId: requestId,
      requestId,
      ...proof,
    })
    emitStationCommand('confirm_completion', {
      localCode: get().localCode,
      id: requestId,
      recordId: requestId,
      requestId,
      ...proof,
    })
  },

  reenergizeLine: (requestId) => {
    const record = get().records.find((item) => item.id === requestId)
    if (
      record &&
      isFeederLocked(get().records, get().localCode, getRecordFeederId(record))
    ) {
      set({
        connectionError: `Cannot re-energize ${getRecordFeederId(record)} while another lineman still holds an active lock.`,
      })
      return
    }

    if (!updateLocalRecord(requestId, 'WORK_COMPLETED', {
      status: 'REENERGIZED',
      reenergizedAt: new Date().toISOString(),
    })) {
      return
    }

    sendOrQueue('reenergize_line', {
      localCode: get().localCode,
      requestId,
    })
  },

  clearActiveSession: () => {
    set({ role: null, name: '', localCode: '' })
  },

  resetState: () => {
    pendingCommands.length = 0
    if (stationSocket) {
      stationSocket.removeAllListeners()
      stationSocket.disconnect()
      stationSocket = null
    }
    set({
      role: null,
      name: '',
      localCode: '',
      records: [],
      isConnected: false,
      isConnecting: false,
      connectionError: null,
    })
  },

  validateLocalCode: (code) => isNumericLocalCode(code),
}))
