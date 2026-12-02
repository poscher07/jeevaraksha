const cors = require('cors')
const express = require('express')
const { createServer } = require('node:http')
const { randomUUID } = require('node:crypto')
const { Server } = require('socket.io')

const LOCAL_CODE_PATTERN = /^\d+$/
const REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/
const MAX_PHOTO_BASE64_LENGTH = 8 * 1024 * 1024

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

function requirePhotoBase64(value) {
  if (
    typeof value !== 'string' ||
    value.length === 0 ||
    value.length > MAX_PHOTO_BASE64_LENGTH ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(value) ||
    value.length % 4 !== 0
  ) {
    throw new Error('photoBase64 must be a valid base64 image smaller than 8 MB.')
  }

  return value
}

function createJeevaServer() {
  const app = express()
  app.use(cors({ origin: '*' }))
  app.use(express.json({ limit: '1mb' }))
  app.get('/health', (_request, response) => {
    response.json({ status: 'ok' })
  })

  const httpServer = createServer(app)
  const io = new Server(httpServer, {
    cors: {
      origin: '*',
      methods: ['GET', 'POST'],
    },
    maxHttpBufferSize: 10 * 1024 * 1024,
  })
  const stationRecords = new Map()

  const getRecords = (localCode) => stationRecords.get(localCode) || []

  const broadcastRecords = (localCode) => {
    io.to(localCode).emit('station_records', {
      localCode,
      records: getRecords(localCode),
    })
  }

  const requireJoinedStation = (socket, payload) => {
    const localCode = payload && payload.localCode
    if (typeof localCode !== 'string' || !LOCAL_CODE_PATTERN.test(localCode)) {
      throw new Error('localCode must contain digits only.')
    }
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

  io.on('connection', (socket) => {
    socket.on('join_station', (payload) => {
      const localCode = payload && payload.localCode
      if (typeof localCode !== 'string' || !LOCAL_CODE_PATTERN.test(localCode)) {
        socket.emit('station_error', { message: 'localCode must contain digits only.' })
        return
      }

      const previousLocalCode = socket.data.localCode
      if (previousLocalCode && previousLocalCode !== localCode) {
        socket.leave(previousLocalCode)
      }
      socket.data.localCode = localCode
      socket.join(localCode)
      socket.emit('station_records', { localCode, records: getRecords(localCode) })
    })

    socket.on('create_request', (payload) => {
      handleStationEvent(socket, payload, (localCode) => {
        const requestId = payload.requestId
          ? requireString(payload.requestId, 'requestId', 128)
          : randomUUID()
        if (!REQUEST_ID_PATTERN.test(requestId)) {
          throw new Error('requestId contains unsupported characters.')
        }

        const existing = getRecords(localCode).find((record) => record.id === requestId)
        if (existing) {
          socket.emit('station_records', { localCode, records: getRecords(localCode) })
          return
        }

        const record = {
          id: requestId,
          linemanName: requireString(payload.linemanName, 'linemanName', 120),
          feederLine: requireString(payload.feederLine, 'feederLine', 80),
          issueMessage: requireString(payload.issueMessage, 'issueMessage', 1000),
          requestedAt: payload.requestedAt
            ? requireTimestamp(payload.requestedAt, 'requestedAt')
            : new Date().toISOString(),
          status: 'REQUESTED',
        }
        stationRecords.set(localCode, [record, ...getRecords(localCode)])
        broadcastRecords(localCode)
      })
    })

    socket.on('confirm_disconnect', (payload) => {
      handleStationEvent(socket, payload, (localCode) => {
        const record = findRecord(localCode, payload.requestId)
        if (record.status !== 'REQUESTED') {
          throw new Error('Only requested work can be marked disconnected.')
        }

        record.disconnectProof = {
          photoBase64: requirePhotoBase64(payload.photoBase64),
          taggedMessage: requireString(payload.taggedMessage, 'taggedMessage', 500),
          timestamp: requireTimestamp(payload.timestamp, 'timestamp'),
          powerHouseOperator: requireString(
            payload.powerHouseOperator,
            'powerHouseOperator',
            120
          ),
          status: 'DISCONNECTED_VERIFIED',
        }
        record.status = 'DISCONNECTED_VERIFIED'
        broadcastRecords(localCode)
      })
    })

    socket.on('confirm_completion', (payload) => {
      handleStationEvent(socket, payload, (localCode) => {
        const record = findRecord(localCode, payload.requestId)
        if (record.status !== 'DISCONNECTED_VERIFIED') {
          throw new Error('Work must be verified disconnected before completion.')
        }

        record.completionProof = {
          photoBase64: requirePhotoBase64(payload.photoBase64),
          taggedMessage: requireString(payload.taggedMessage, 'taggedMessage', 500),
          timestamp: requireTimestamp(payload.timestamp, 'timestamp'),
          status: 'WORK_COMPLETED',
        }
        record.status = 'WORK_COMPLETED'
        broadcastRecords(localCode)
      })
    })

    socket.on('reenergize_line', (payload) => {
      handleStationEvent(socket, payload, (localCode) => {
        const record = findRecord(localCode, payload.requestId)
        if (record.status !== 'WORK_COMPLETED') {
          throw new Error('Work must be completed before the line can be re-energized.')
        }

        record.status = 'REENERGIZED'
        record.reenergizedAt = new Date().toISOString()
        broadcastRecords(localCode)
      })
    })

    socket.on('disconnect', () => {
      delete socket.data.localCode
    })
  })

  return { app, httpServer, io, stationRecords }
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
