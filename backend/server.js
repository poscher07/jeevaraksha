const cors = require('cors')
const express = require('express')
const fs = require('node:fs')
const { createServer } = require('node:http')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { Server } = require('socket.io')

const LOCAL_CODE_PATTERN = /^\d+$/
const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/

function normalizeLocalCode(value) {
  const localCode = String(value ?? '').trim()
  if (!LOCAL_CODE_PATTERN.test(localCode)) {
    throw new Error('localCode must contain digits only.')
  }
  return localCode
}

function requireString(value, label, maxLength) {
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > maxLength) {
    throw new Error(`${label} must be a non-empty string of at most ${maxLength} characters.`)
  }

  return value.trim()
}

function requireTimestamp(value, label) {
  const timestamp = typeof value === 'string' ? value : ''
  if (!timestamp || Number.isNaN(Date.parse(timestamp))) {
    throw new Error(`${label} must be a valid ISO timestamp.`)
  }

  return new Date(timestamp).toISOString()
}

function requirePhotoDataUri(value) {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    !/^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
  ) {
    throw new Error('photoBase64 must be a valid image data URI.')
  }

  return value
}

function formatDateLabel(timestamp) {
  return new Date(timestamp).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  })
}

function sortRecords(records) {
  return [...records].sort(
    (left, right) => Date.parse(right.requestedAt) - Date.parse(left.requestedAt)
  )
}

function sortSosAlerts(alerts) {
  return [...alerts].sort(
    (left, right) => Date.parse(right.createdAt) - Date.parse(left.createdAt)
  )
}

function createJeevaServer({
  recordsFilePath = process.env.JEEVARAKSHA_RECORDS_FILE ||
    path.join(__dirname, 'data', 'records.json'),
} = {}) {
  const app = express()
  app.use(cors({ origin: '*' }))
  app.use(express.json({ limit: '15mb' }))
  app.use(express.urlencoded({ limit: '15mb', extended: true }))
  app.get('/health', (_request, response) => {
    response.json({ status: 'ok' })
  })

  const httpServer = createServer(app)
  const io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    transports: ['polling', 'websocket'],
    maxHttpBufferSize: 1e8,
    pingTimeout: 60000,
    pingInterval: 25000,
  })
  fs.mkdirSync(path.dirname(recordsFilePath), { recursive: true })
  if (!fs.existsSync(recordsFilePath)) {
    fs.writeFileSync(recordsFilePath, '{}\n', 'utf8')
  }

  const savedRecords = JSON.parse(fs.readFileSync(recordsFilePath, 'utf8'))
  if (
    savedRecords === null ||
    typeof savedRecords !== 'object' ||
    Array.isArray(savedRecords)
  ) {
    throw new Error('Persisted station records must be a JSON object keyed by localCode.')
  }

  const stationRecords = new Map()
  const stationSosAlerts = new Map()
  for (const [storedLocalCode, stationData] of Object.entries(savedRecords)) {
    if (storedLocalCode === 'sosAlerts') continue
    let localCode
    try {
      localCode = normalizeLocalCode(storedLocalCode)
    } catch {
      throw new Error(`Invalid persisted records for station ${storedLocalCode}.`)
    }
    const records = Array.isArray(stationData) ? stationData : stationData?.records
    const sosAlerts = Array.isArray(stationData?.sosAlerts)
      ? stationData.sosAlerts
      : Array.isArray(savedRecords.sosAlerts?.[storedLocalCode])
        ? savedRecords.sosAlerts[storedLocalCode]
        : []
    if (!Array.isArray(records)) {
      throw new Error(`Invalid persisted records for station ${storedLocalCode}.`)
    }

    const normalizedRecords = records.map((record) => {
      if (!record || typeof record !== 'object' || Array.isArray(record)) {
        throw new Error(`Invalid persisted record for station ${localCode}.`)
      }
      const requestedAt = requireTimestamp(record.requestedAt, 'requestedAt')
      const status =
        record.status === 'DISCONNECTED_VERIFIED'
          ? 'DISCONNECTED_APPROVED'
          : record.status
      const disconnectProof =
        record.disconnectProof &&
        typeof record.disconnectProof === 'object' &&
        record.disconnectProof.status === 'DISCONNECTED_VERIFIED'
          ? {
              ...record.disconnectProof,
              status: 'DISCONNECTED_APPROVED',
            }
          : record.disconnectProof
      const normalizedStatus =
        record.status === 'DISCONNECTED_VERIFIED'
            ? 'DISCONNECTED_APPROVED'
            : record.status
      const lockStatus =
        record.lockStatus === 'PENDING_LOCK' ||
        record.lockStatus === 'ACTIVE_LOCK' ||
        record.lockStatus === 'RELEASED'
            ? record.lockStatus
            : normalizedStatus === 'DISCONNECTED_APPROVED'
              ? 'ACTIVE_LOCK'
              : normalizedStatus === 'WORK_COMPLETED' ||
                  normalizedStatus === 'REENERGIZED'
                ? 'RELEASED'
                : 'PENDING_LOCK'
      return {
        ...record,
        localCode,
        requestedAt,
        linemanName:
            typeof record.linemanName === 'string' && record.linemanName.trim()
              ? record.linemanName.trim()
              : 'Line Man',
        feederId:
            typeof record.feederId === 'string' && record.feederId.trim()
              ? record.feederId.trim()
              : 'Feeder 1',
        lockStatus,
        status: normalizedStatus,
        disconnectProof,
        dateLabel:
          typeof record.dateLabel === 'string' && record.dateLabel
            ? record.dateLabel
            : formatDateLabel(requestedAt),
      }
    })
    stationRecords.set(
      localCode,
      [...(stationRecords.get(localCode) || []), ...normalizedRecords]
    )
    let normalizedSosAlerts
    try {
      normalizedSosAlerts = sosAlerts.map((alert) =>
        normalizeSosAlert(alert, localCode)
      )
    } catch {
      throw new Error(`Invalid persisted SOS alerts for station ${storedLocalCode}.`)
    }
    stationSosAlerts.set(
      localCode,
      [...(stationSosAlerts.get(localCode) || []), ...normalizedSosAlerts]
    )
  }

  const persistStationRecords = () => {
    const temporaryPath = `${recordsFilePath}.${process.pid}.tmp`
    const serialized = JSON.stringify(
      Object.fromEntries(
        [...new Set([...stationRecords.keys(), ...stationSosAlerts.keys()])].map((localCode) => [
          localCode,
          {
            records: sortRecords(stationRecords.get(localCode) || []),
            sosAlerts: sortSosAlerts(stationSosAlerts.get(localCode) || []),
          },
        ])
      ),
      null,
      2
    )
    fs.writeFileSync(temporaryPath, `${serialized}\n`, 'utf8')
    fs.renameSync(temporaryPath, recordsFilePath)
  }
  persistStationRecords()

  const saveRecords = (localCode, records) => {
    localCode = normalizeLocalCode(localCode)
    const previousRecords = stationRecords.get(localCode)
    stationRecords.set(localCode, records)
    try {
      persistStationRecords()
    } catch (error) {
      if (previousRecords) {
        stationRecords.set(localCode, previousRecords)
      } else {
        stationRecords.delete(localCode)
      }
      throw error
    }
  }

  const getRecords = (localCode) =>
    sortRecords(stationRecords.get(normalizeLocalCode(localCode)) || [])

  const getSosAlerts = (localCode) =>
    sortSosAlerts(stationSosAlerts.get(normalizeLocalCode(localCode)) || [])

  function normalizeSosAlert(payload, stationCode) {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('SOS alert must be an object.')
    }
    const id = requireString(payload.id, 'id', 128)
    if (!REQUEST_ID_PATTERN.test(id)) {
      throw new Error('id contains unsupported characters.')
    }
    const triggerTypes = ['MANUAL_SOS', 'FALL_IMPACT', 'TIMER_OVERDUE']
    if (!triggerTypes.includes(payload.triggerType)) {
      throw new Error('triggerType is invalid.')
    }
    const latitude = payload.latitude
    const longitude = payload.longitude
    if (latitude !== undefined && (typeof latitude !== 'number' || !Number.isFinite(latitude) || latitude < -90 || latitude > 90)) {
      throw new Error('latitude must be between -90 and 90.')
    }
    if (longitude !== undefined && (typeof longitude !== 'number' || !Number.isFinite(longitude) || longitude < -180 || longitude > 180)) {
      throw new Error('longitude must be between -180 and 180.')
    }
    if (payload.status !== undefined && !['ACTIVE', 'ACKNOWLEDGED'].includes(payload.status)) {
      throw new Error('status is invalid.')
    }
    const normalized = {
      id,
      stationCode,
      linemanName: requireString(payload.linemanName, 'linemanName', 120),
      ...(payload.spotterName
        ? { spotterName: requireString(payload.spotterName, 'spotterName', 120) }
        : {}),
      feederId: requireString(payload.feederId, 'feederId', 80),
      triggerType: payload.triggerType,
      ...(latitude === undefined ? {} : { latitude }),
      ...(longitude === undefined ? {} : { longitude }),
      createdAt: requireTimestamp(payload.createdAt, 'createdAt'),
      status: payload.status || 'ACTIVE',
      ...(payload.acknowledgedAt
        ? { acknowledgedAt: requireTimestamp(payload.acknowledgedAt, 'acknowledgedAt') }
        : {}),
    }
    return normalized
  }

  const broadcastRecords = (localCode) => {
    localCode = normalizeLocalCode(localCode)
    const recordsForCode = getRecords(localCode)
    io.to(localCode).emit('station_records', recordsForCode)
    io.emit('station_records_global', { localCode, records: recordsForCode })
  }

  const requireJoinedStation = (socket, payload) => {
    const localCode = normalizeLocalCode(payload && payload.localCode)
    if (socket.data.localCode !== localCode) {
      throw new Error('Join this station before sending station events.')
    }
    return localCode
  }

  const findRecord = (localCode, requestId) => {
    const id = requireString(requestId, 'requestId', 128)
    if (!REQUEST_ID_PATTERN.test(id)) {
      throw new Error('requestId contains unsupported characters.')
    }
    const record = getRecords(localCode).find((item) => item.id === id)
    if (!record) {
      throw new Error('Request was not found for this station.')
    }
    return record
  }

  const findDisconnectRecord = (localCode, requestId) => {
    const id = typeof requestId === 'string' ? requestId.trim() : ''
    const exactMatch = id
      ? getRecords(localCode).find((record) => record.id === id)
      : undefined
    if (exactMatch) return exactMatch

    const activeRecords = getRecords(localCode).filter((record) =>
      ['REQUESTED', 'DISCONNECT_REJECTED'].includes(record.status)
    )
    if (activeRecords.length === 1) {
      console.warn(
        `[DISCONNECT PHOTO ID MISMATCH] code=${localCode} using sole active ticket`
      )
      return activeRecords[0]
    }
    if (activeRecords.length > 1) {
      throw new Error(
        'Disconnect ticket ID did not match; multiple active tickets exist for this station.'
      )
    }
    throw new Error('Request was not found for this station.')
  }

  const handleStationEvent = (socket, payload, action) => {
    try {
      const localCode = requireJoinedStation(socket, payload)
      action(localCode)
    } catch (error) {
      socket.emit('station_error', {
        message: error instanceof Error ? error.message : 'Invalid station event.',
        requestId: payload && payload.requestId,
      })
    }
  }

  const applyStationEvent = (localCode, event, payload) => {
    localCode = normalizeLocalCode(localCode)
    const cleanCode = localCode
    if (event === 'create_request') {
      const requestId = payload.id || payload.requestId
        ? requireString(payload.id || payload.requestId, 'id', 128)
        : randomUUID()
      if (!REQUEST_ID_PATTERN.test(requestId)) {
        throw new Error('requestId contains unsupported characters.')
      }

      const existing = getRecords(localCode).find((record) => record.id === requestId)
      if (existing) return existing

      const requestedAt = payload.requestedAt
        ? requireTimestamp(payload.requestedAt, 'requestedAt')
        : new Date().toISOString()
      const record = {
        id: requestId,
        localCode,
        linemanName: requireString(payload.linemanName, 'linemanName', 120),
        feederId: payload.feederId
          ? requireString(payload.feederId, 'feederId', 80)
          : 'Feeder 1',
        lockStatus: 'PENDING_LOCK',
        feederLine: requireString(payload.feederLine, 'feederLine', 80),
        issueMessage: requireString(payload.issueMessage, 'issueMessage', 1000),
        requestedAt,
        dateLabel: formatDateLabel(requestedAt),
        status: 'REQUESTED',
      }
      saveRecords(localCode, [record, ...getRecords(localCode)])
      return record
    }

    if (event === 'confirm_disconnect') {
      const photoBase64 = payload.photoBase64
      console.log(
        `[DISCONNECT PHOTO RECEIVED] code=${cleanCode} base64Length=${photoBase64?.length || 0}`
      )
    }

    const recordId = payload.recordId || payload.id || payload.requestId
    const record =
      event === 'confirm_disconnect'
        ? findDisconnectRecord(localCode, recordId)
        : findRecord(localCode, recordId)
    if (event === 'confirm_disconnect') {
      if (
        record.disconnectProof &&
        record.status !== 'REQUESTED' &&
        record.status !== 'DISCONNECT_REJECTED'
      ) {
        return record
      }
      if (
        record.status !== 'REQUESTED' &&
        record.status !== 'DISCONNECT_REJECTED'
      ) {
        throw new Error('Only requested or rejected work can be marked disconnected.')
      }

      const disconnectProof = {
        photoBase64: requirePhotoDataUri(payload.photoBase64),
        photoUri: requireString(payload.photoUri, 'photoUri', 2048),
        taggedMessage: requireString(payload.taggedMessage, 'taggedMessage', 500),
        timestamp: requireTimestamp(payload.timestamp, 'timestamp'),
        powerHouseOperator: requireString(
          payload.powerHouseOperator,
          'powerHouseOperator',
          120
        ),
        status: 'DISCONNECTED_PENDING_APPROVAL',
      }
      const updatedRecord = {
        ...record,
        disconnectProof,
        status: 'DISCONNECTED_PENDING_APPROVAL',
        rejectionReason: undefined,
        rejectedAt: undefined,
      }
      saveRecords(
        localCode,
        getRecords(localCode).map((item) =>
          item.id === record.id ? updatedRecord : item
        )
      )
      return updatedRecord
    }

    if (event === 'approve_disconnect') {
      if (
        record.status === 'DISCONNECTED_APPROVED' ||
        record.status === 'WORK_COMPLETED' ||
        record.status === 'REENERGIZED'
      ) {
        return record
      }
      if (
        record.status !== 'DISCONNECTED_PENDING_APPROVAL' ||
        !record.disconnectProof
      ) {
        throw new Error('Only a pending disconnect photo can be approved.')
      }

      const updatedRecord = {
        ...record,
        disconnectProof: {
          ...record.disconnectProof,
          status: 'DISCONNECTED_APPROVED',
        },
        status: 'DISCONNECTED_APPROVED',
        lockStatus: 'ACTIVE_LOCK',
      }
      saveRecords(
        localCode,
        getRecords(localCode).map((item) =>
          item.id === record.id ? updatedRecord : item
        )
      )
      return updatedRecord
    }

    if (event === 'reject_disconnect') {
      const rejectionReason = requireString(
        payload.rejectionReason,
        'rejectionReason',
        500
      )
      if (
        record.status === 'DISCONNECT_REJECTED' &&
        record.rejectionReason === rejectionReason
      ) {
        return record
      }
      if (
        record.status !== 'DISCONNECTED_PENDING_APPROVAL' ||
        !record.disconnectProof
      ) {
        throw new Error('Only a pending disconnect photo can be rejected.')
      }

      const rejectedAt = payload.rejectedAt
        ? requireTimestamp(payload.rejectedAt, 'rejectedAt')
        : new Date().toISOString()
      const rejectionHistory = Array.isArray(record.rejectionHistory)
        ? record.rejectionHistory
        : []
      const updatedRecord = {
        ...record,
        disconnectProof: {
          ...record.disconnectProof,
          status: 'DISCONNECT_REJECTED',
        },
        status: 'DISCONNECT_REJECTED',
        rejectionReason,
        rejectedAt,
        rejectionHistory: [...rejectionHistory, { reason: rejectionReason, rejectedAt }],
      }
      saveRecords(
        localCode,
        getRecords(localCode).map((item) =>
          item.id === record.id ? updatedRecord : item
        )
      )
      return updatedRecord
    }

    if (event === 'confirm_completion') {
      if (record.completionProof) return record
      if (record.status !== 'DISCONNECTED_APPROVED') {
        throw new Error('The disconnect photo must be approved before completion.')
      }

      const completionProof = {
        photoBase64: requirePhotoDataUri(payload.photoBase64),
        photoUri: requireString(payload.photoUri, 'photoUri', 2048),
        taggedMessage: requireString(payload.taggedMessage, 'taggedMessage', 500),
        timestamp: requireTimestamp(payload.timestamp, 'timestamp'),
        status: 'WORK_COMPLETED',
      }
      const updatedRecord = {
        ...record,
        completionProof,
        status: 'WORK_COMPLETED',
        lockStatus: 'RELEASED',
      }
      saveRecords(
        localCode,
        getRecords(localCode).map((item) =>
          item.id === record.id ? updatedRecord : item
        )
      )
      return updatedRecord
    }

    if (event === 'reenergize_line') {
      if (record.status === 'REENERGIZED') return record
      if (record.status !== 'WORK_COMPLETED') {
        throw new Error('Work must be completed before the line can be re-energized.')
      }
      const activeLocks = getRecords(localCode).filter(
        (item) =>
          item.feederId === (record.feederId || 'Feeder 1') &&
          item.status === 'DISCONNECTED_APPROVED' &&
          item.lockStatus === 'ACTIVE_LOCK'
      )
      if (activeLocks.length > 0) {
        throw new Error(
          `Cannot re-energize ${record.feederId || 'Feeder 1'} while ${activeLocks.length} active lock(s) remain.`
        )
      }

      const updatedRecord = {
        ...record,
        status: 'REENERGIZED',
        reenergizedAt: new Date().toISOString(),
      }
      saveRecords(
        localCode,
        getRecords(localCode).map((item) =>
          item.id === record.id ? updatedRecord : item
        )
      )
      return updatedRecord
    }

    throw new Error('Unsupported station event.')
  }

  const sendStationRecords = (response, localCode) => {
    response.json({
      localCode,
      records: getRecords(localCode),
      sosAlerts: getSosAlerts(localCode),
    })
  }

  const sendStationState = (response, localCode) => {
    response.json({
      localCode,
      records: getRecords(localCode),
      sosAlerts: getSosAlerts(localCode),
    })
  }

  const getSosStationCode = (request) => {
    const pathCode = request.params.code
    const bodyCode = request.body?.stationCode
    if (pathCode !== undefined) {
      const stationCode = normalizeLocalCode(pathCode)
      if (
        bodyCode !== undefined &&
        normalizeLocalCode(bodyCode) !== stationCode
      ) {
        throw new Error('stationCode must match the station code in the path.')
      }
      return stationCode
    }
    return normalizeLocalCode(bodyCode)
  }

  const saveSosAlert = (stationCode, payload) => {
    const alert = normalizeSosAlert(
      { ...payload, status: 'ACTIVE', acknowledgedAt: undefined },
      stationCode
    )
    const alerts = getSosAlerts(stationCode)
    const existing = alerts.find((item) => item.id === alert.id)
    if (existing) {
      return { alert: existing, sosAlerts: alerts }
    }

    stationSosAlerts.set(stationCode, [alert, ...alerts])
    try {
      persistStationRecords()
    } catch (error) {
      stationSosAlerts.set(stationCode, alerts)
      throw error
    }
    io.to(stationCode).emit('sos:triggered', alert)
    io.to(stationCode).emit('sos:state', {
      stationCode,
      sosAlerts: getSosAlerts(stationCode),
    })
    return {
      alert,
      sosAlerts: getSosAlerts(stationCode),
    }
  }

  const saveSosAcknowledgment = (stationCode, id) => {
    const alertId = requireString(id, 'id', 128)
    const alerts = getSosAlerts(stationCode)
    const alert = alerts.find((item) => item.id === alertId)
    if (!alert) throw new Error('SOS alert was not found for this station.')
    if (alert.status === 'ACKNOWLEDGED') {
      return { alert, sosAlerts: alerts }
    }

    const updated = {
      ...alert,
      status: 'ACKNOWLEDGED',
      acknowledgedAt: new Date().toISOString(),
    }
    stationSosAlerts.set(
      stationCode,
      alerts.map((item) => (item.id === alertId ? updated : item))
    )
    try {
      persistStationRecords()
    } catch (error) {
      stationSosAlerts.set(stationCode, alerts)
      throw error
    }
    io.to(stationCode).emit('sos:acknowledged', updated)
    io.to(stationCode).emit('sos:state', {
      stationCode,
      sosAlerts: getSosAlerts(stationCode),
    })
    return { alert: updated, sosAlerts: getSosAlerts(stationCode) }
  }

  app.get('/api/stations/:code', (request, response) => {
    try {
      sendStationState(response, normalizeLocalCode(request.params.code))
    } catch (error) {
      response.status(400).json({
        message: error instanceof Error ? error.message : 'Invalid station code.',
      })
    }
  })

  const handleCreateSos = (request, response) => {
    try {
      const payload = request.body || {}
      const stationCode = getSosStationCode(request)
      const result = saveSosAlert(stationCode, payload)
      response.json({
        ok: true,
        alert: result.alert,
        sosAlerts: result.sosAlerts,
      })
    } catch (error) {
      response.status(400).json({
        message: error instanceof Error ? error.message : 'Invalid SOS alert.',
      })
    }
  }

  const handleAcknowledgeSos = (request, response) => {
    try {
      const stationCode = getSosStationCode(request)
      const result = saveSosAcknowledgment(stationCode, request.params.id)
      response.json({
        ok: true,
        alert: result.alert,
        sosAlerts: result.sosAlerts,
      })
    } catch (error) {
      response.status(400).json({
        message: error instanceof Error ? error.message : 'Unable to acknowledge SOS.',
      })
    }
  }

  app.post('/api/sos', handleCreateSos)
  app.post('/api/stations/:code/sos', handleCreateSos)
  app.post('/api/sos/:id/acknowledge', handleAcknowledgeSos)
  app.post('/api/stations/:code/sos/:id/acknowledge', handleAcknowledgeSos)

  app.get('/api/records/:localCode', (request, response) => {
    let localCode
    try {
      localCode = normalizeLocalCode(request.params.localCode)
    } catch (error) {
      response.status(400).json({
        message: error instanceof Error ? error.message : 'Invalid station code.',
      })
      return
    }

    sendStationRecords(response, localCode)
  })

  const handleRestAction = (event) => (request, response) => {
    try {
      const localCode = normalizeLocalCode(request.params.localCode)
      const payload = request.body || {}
      if (
        event === 'create_request' &&
        payload.localCode !== undefined &&
        normalizeLocalCode(payload.localCode) !== localCode
      ) {
        throw new Error('localCode must match the request path.')
      }
      const record = applyStationEvent(localCode, event, payload)
      broadcastRecords(localCode)
      response.json({
        ok: true,
        record,
        records: getRecords(localCode),
      })
    } catch (error) {
      response.status(400).json({
        message: error instanceof Error ? error.message : 'Invalid station update.',
      })
    }
  }

  app.post('/api/records/:localCode/request', handleRestAction('create_request'))
  app.post('/api/records/:localCode/disconnect', handleRestAction('confirm_disconnect'))
  app.post('/api/records/:localCode/approve-disconnect', handleRestAction('approve_disconnect'))
  app.post('/api/records/:localCode/reject-disconnect', handleRestAction('reject_disconnect'))
  app.post('/api/records/:localCode/complete', handleRestAction('confirm_completion'))
  app.post('/api/records/:localCode/reenergize', handleRestAction('reenergize_line'))
  app.use('/api', (_request, response) => {
    response.status(404).json({ error: 'Not found' })
  })
  app.use((error, _request, response, next) => {
    if (error?.type === 'entity.too.large') {
      response.status(413).json({ error: 'Request body exceeds the 15 MB limit.' })
      return
    }
    next(error)
  })

  io.on('connection', (socket) => {
    socket.on('join_station', (payload) => {
      let localCode
      try {
        localCode = normalizeLocalCode(payload && payload.localCode)
      } catch (error) {
        socket.emit('station_error', {
          message: error instanceof Error ? error.message : 'Invalid station code.',
        })
        return
      }

      const previousLocalCode = socket.data.localCode
      if (previousLocalCode && previousLocalCode !== localCode) {
        socket.leave(previousLocalCode)
      }
      socket.data.localCode = localCode
      socket.join(localCode)
      socket.emit('station_records', {
        localCode,
        records: getRecords(localCode),
        sosAlerts: getSosAlerts(localCode),
      })
      socket.emit('sos:state', {
        stationCode: localCode,
        sosAlerts: getSosAlerts(localCode),
      })
    })

    socket.on('sos:create', (payload, acknowledge) => {
      try {
        const localCode = requireJoinedStation(socket, payload)
        const result = saveSosAlert(localCode, payload || {})
        if (typeof acknowledge === 'function') {
          acknowledge({
            ok: true,
            alert: result.alert,
            sosAlerts: result.sosAlerts,
          })
        }
      } catch (error) {
        const result = {
          ok: false,
          message: error instanceof Error ? error.message : 'Invalid SOS alert.',
        }
        if (typeof acknowledge === 'function') {
          acknowledge(result)
        } else {
          socket.emit('station_error', result)
        }
      }
    })

    socket.on('create_request', (payload) => {
      try {
        const localCode = normalizeLocalCode(payload && payload.localCode)
        applyStationEvent(localCode, 'create_request', payload || {})
        broadcastRecords(localCode)
      } catch (error) {
        socket.emit('station_error', {
          message: error instanceof Error ? error.message : 'Invalid station request.',
          requestId: payload && (payload.id || payload.requestId),
        })
      }
    })

    socket.on('confirm_disconnect', (payload) => {
      handleStationEvent(socket, payload, (localCode) => {
        applyStationEvent(localCode, 'confirm_disconnect', payload)
        broadcastRecords(localCode)
      })
    })

    socket.on('approve_disconnect', (payload) => {
      handleStationEvent(socket, payload, (localCode) => {
        applyStationEvent(localCode, 'approve_disconnect', payload)
        broadcastRecords(localCode)
      })
    })

    socket.on('reject_disconnect', (payload) => {
      handleStationEvent(socket, payload, (localCode) => {
        applyStationEvent(localCode, 'reject_disconnect', payload)
        broadcastRecords(localCode)
      })
    })

    socket.on('confirm_completion', (payload) => {
      handleStationEvent(socket, payload, (localCode) => {
        applyStationEvent(localCode, 'confirm_completion', payload)
        broadcastRecords(localCode)
      })
    })

    socket.on('reenergize_line', (payload) => {
      handleStationEvent(socket, payload, (localCode) => {
        applyStationEvent(localCode, 'reenergize_line', payload)
        broadcastRecords(localCode)
      })
    })

    socket.on('disconnect', () => {
      delete socket.data.localCode
    })
  })

  return { app, httpServer, io, stationRecords, stationSosAlerts }
}

if (require.main === module) {
  const { httpServer } = createJeevaServer()
  const port = Number(process.env.PORT) || 3000
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Jeeva Raksha API listening on port ${port}`)
  })
  httpServer.on('error', (error) => {
    console.error('Jeeva Raksha API failed to start:', error)
    process.exitCode = 1
  })
}

module.exports = { createJeevaServer }
