const assert = require('node:assert/strict')
const fs = require('node:fs')
const { once } = require('node:events')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')
const { randomUUID } = require('node:crypto')
const { io: createClient } = require('socket.io-client')
const { createJeevaServer } = require('./server')

function createTestServer(context, recordsFilePath) {
  const filePath =
    recordsFilePath || path.join(os.tmpdir(), `jeevaraksha-${randomUUID()}.json`)
  const service = createJeevaServer({ recordsFilePath: filePath })
  context.after(() => fs.rmSync(filePath, { force: true }))
  return service
}

function nextEvent(socket, eventName) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(eventName, handleEvent)
      reject(new Error(`Timed out waiting for ${eventName}.`))
    }, 5000)
    const handleEvent = (payload) => {
      clearTimeout(timer)
      resolve(payload)
    }
    socket.once(eventName, handleEvent)
  })
}

function recordsFromEvent(payload) {
  return Array.isArray(payload) ? payload : payload.records
}

test('station requests follow disconnect, completion, and re-energize states', async (context) => {
  const service = createTestServer(context)
  service.httpServer.listen(0, '127.0.0.1')
  await once(service.httpServer, 'listening')
  const address = service.httpServer.address()
  const client = createClient(`http://127.0.0.1:${address.port}`, {
    transports: ['websocket'],
    reconnection: false,
  })

  context.after(async () => {
    client.disconnect()
    await new Promise((resolve) => service.io.close(resolve))
  })
  await new Promise((resolve, reject) => {
    client.once('connect', resolve)
    client.once('connect_error', reject)
  })

  const initialRecords = nextEvent(client, 'station_records')
  client.emit('join_station', { localCode: '577201' })
  assert.deepEqual((await initialRecords).records, [])

  const createdRecords = nextEvent(client, 'station_records')
  client.emit('create_request', {
    localCode: '577201',
    requestId: 'request-1',
    linemanName: 'Ramesh Kumar',
    feederLine: 'F12',
    issueMessage: 'Tree fallen on F12',
    requestedAt: '2026-12-03T00:00:00.000Z',
  })
  const created = recordsFromEvent(await createdRecords)[0]
  assert.equal(created.id, 'request-1')
  assert.equal(created.status, 'REQUESTED')
  assert.equal(created.linemanName, 'Ramesh Kumar')
  assert.equal(created.feederId, 'Feeder 1')
  assert.equal(created.lockStatus, 'PENDING_LOCK')
  assert.equal(created.dateLabel, 'Dec 3, 2026')

  const photoBase64 = `data:image/jpeg;base64,${Buffer.from('test image').toString('base64')}`
  const disconnectedRecords = nextEvent(client, 'station_records')
  client.emit('confirm_disconnect', {
    localCode: '577201',
    requestId: 'request-1',
    photoBase64,
    photoUri: 'file:///power-house-proof.jpg',
    taggedMessage: 'Breaker opened and tagged',
    timestamp: '2026-12-03T00:01:00.000Z',
    powerHouseOperator: 'Suresh Patel',
  })
  const disconnected = recordsFromEvent(await disconnectedRecords)[0]
  assert.equal(disconnected.status, 'DISCONNECTED_PENDING_APPROVAL')
  assert.equal(disconnected.disconnectProof.powerHouseOperator, 'Suresh Patel')
  assert.equal(disconnected.disconnectProof.photoUri, 'file:///power-house-proof.jpg')

  const prematureCompletion = nextEvent(client, 'station_error')
  client.emit('confirm_completion', {
    localCode: '577201',
    requestId: 'request-1',
    photoBase64,
    photoUri: 'file:///lineman-proof.jpg',
    taggedMessage: 'Repair complete',
    timestamp: '2026-12-03T00:02:00.000Z',
  })
  assert.match((await prematureCompletion).message, /must be approved/)

  const rejectedRecords = nextEvent(client, 'station_records')
  client.emit('reject_disconnect', {
    localCode: '577201',
    recordId: 'request-1',
    rejectionReason: 'Wrong line disconnected',
    rejectedAt: '2026-12-03T00:01:30.000Z',
  })
  const rejected = recordsFromEvent(await rejectedRecords)[0]
  assert.equal(rejected.status, 'DISCONNECT_REJECTED')
  assert.equal(rejected.rejectionReason, 'Wrong line disconnected')
  assert.equal(rejected.rejectionHistory.length, 1)

  const resentRecords = nextEvent(client, 'station_records')
  client.emit('confirm_disconnect', {
    localCode: '577201',
    requestId: 'request-1',
    photoBase64,
    photoUri: 'file:///power-house-proof-retake.jpg',
    taggedMessage: 'Correct breaker opened and tagged',
    timestamp: '2026-12-03T00:02:00.000Z',
    powerHouseOperator: 'Suresh Patel',
  })
  const resent = recordsFromEvent(await resentRecords)[0]
  assert.equal(resent.status, 'DISCONNECTED_PENDING_APPROVAL')
  assert.equal(resent.rejectionReason, undefined)
  assert.equal(resent.rejectedAt, undefined)
  assert.equal(resent.rejectionHistory.length, 1)

  const approvedRecords = nextEvent(client, 'station_records')
  client.emit('approve_disconnect', {
    localCode: '577201',
    recordId: 'request-1',
  })
  const approved = recordsFromEvent(await approvedRecords)[0]
  assert.equal(approved.status, 'DISCONNECTED_APPROVED')
  assert.equal(approved.lockStatus, 'ACTIVE_LOCK')

  const completedRecords = nextEvent(client, 'station_records')
  client.emit('confirm_completion', {
    localCode: '577201',
    requestId: 'request-1',
    photoBase64,
    photoUri: 'file:///lineman-proof.jpg',
    taggedMessage: 'Repair complete',
    timestamp: '2026-12-03T00:02:00.000Z',
  })
  const completed = recordsFromEvent(await completedRecords)[0]
  assert.equal(completed.status, 'WORK_COMPLETED')
  assert.equal(completed.lockStatus, 'RELEASED')
  assert.equal(completed.completionProof.taggedMessage, 'Repair complete')
  assert.equal(completed.completionProof.photoUri, 'file:///lineman-proof.jpg')

  const reenergizedRecords = nextEvent(client, 'station_records')
  client.emit('reenergize_line', { localCode: '577201', requestId: 'request-1' })
  const reenergized = recordsFromEvent(await reenergizedRecords)[0]
  assert.equal(reenergized.status, 'REENERGIZED')
  assert.ok(reenergized.reenergizedAt)
})

test('each lineman keeps an independent feeder lock until their completion photo', async (context) => {
  const service = createTestServer(context)
  service.httpServer.listen(0, '127.0.0.1')
  await once(service.httpServer, 'listening')
  const address = service.httpServer.address()

  context.after(async () => {
    await new Promise((resolve) => service.io.close(resolve))
  })

  const post = (action, body) =>
    fetch(`http://127.0.0.1:${address.port}/api/records/577201/${action}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  const photoBase64 = 'data:image/jpeg;base64,dGVzdA=='
  const createAndApprove = async (id, linemanName) => {
    const createdResponse = await post('request', {
      id,
      linemanName,
      feederId: 'Feeder 2',
      feederLine: 'F12',
      issueMessage: `Work request for ${linemanName}`,
    })
    assert.equal(createdResponse.status, 200)
    const created = (await createdResponse.json()).record
    assert.equal(created.lockStatus, 'PENDING_LOCK')
    assert.equal(created.feederId, 'Feeder 2')

    const disconnectResponse = await post('disconnect', {
      requestId: id,
      photoBase64,
      photoUri: 'file:///disconnect-proof.jpg',
      taggedMessage: 'Breaker isolated',
      timestamp: new Date().toISOString(),
      powerHouseOperator: 'Station Operator',
    })
    assert.equal(disconnectResponse.status, 200)
    const approvalResponse = await post('approve-disconnect', {
      recordId: id,
    })
    assert.equal(approvalResponse.status, 200)
    assert.equal((await approvalResponse.json()).record.lockStatus, 'ACTIVE_LOCK')
  }
  const complete = (requestId) =>
    post('complete', {
      requestId,
      photoBase64,
      photoUri: 'file:///work-done.jpg',
      taggedMessage: 'Work done',
      timestamp: new Date().toISOString(),
    })

  await createAndApprove('lineman-one', 'Ravi')
  await createAndApprove('lineman-two', 'Kiran')

  const firstCompletion = await complete('lineman-one')
  assert.equal(firstCompletion.status, 200)
  assert.equal((await firstCompletion.json()).record.lockStatus, 'RELEASED')

  const blockedReenergize = await post('reenergize', {
    requestId: 'lineman-one',
  })
  assert.equal(blockedReenergize.status, 400)
  assert.match((await blockedReenergize.json()).message, /1 active lock/)

  const secondCompletion = await complete('lineman-two')
  assert.equal(secondCompletion.status, 200)
  assert.equal((await secondCompletion.json()).record.lockStatus, 'RELEASED')

  const reenergizedResponse = await post('reenergize', {
    requestId: 'lineman-one',
  })
  assert.equal(reenergizedResponse.status, 200)
  const records = (await reenergizedResponse.json()).records
  assert.equal(records.length, 2)
  assert.equal(records.find((record) => record.id === 'lineman-one').status, 'REENERGIZED')
  assert.equal(records.find((record) => record.id === 'lineman-two').status, 'WORK_COMPLETED')
})

test('create requests reach station clients before the sender joins a room', async (context) => {
  const recordsFilePath = path.join(os.tmpdir(), `jeevaraksha-global-${randomUUID()}.json`)
  const service = createTestServer(context, recordsFilePath)
  service.httpServer.listen(0, '127.0.0.1')
  await once(service.httpServer, 'listening')
  const address = service.httpServer.address()
  const lineman = createClient(`http://127.0.0.1:${address.port}`, {
    transports: ['websocket'],
    reconnection: false,
  })
  const powerHouse = createClient(`http://127.0.0.1:${address.port}`, {
    transports: ['websocket'],
    reconnection: false,
  })

  context.after(async () => {
    lineman.disconnect()
    powerHouse.disconnect()
    await new Promise((resolve) => service.io.close(resolve))
  })
  await Promise.all(
    [lineman, powerHouse].map(
      (client) =>
        new Promise((resolve, reject) => {
          client.once('connect', resolve)
          client.once('connect_error', reject)
        })
    )
  )

  const joined = nextEvent(powerHouse, 'station_records')
  powerHouse.emit('join_station', { localCode: ' 577201 ' })
  assert.deepEqual((await joined).records, [])

  const roomUpdate = nextEvent(powerHouse, 'station_records')
  const globalUpdate = nextEvent(lineman, 'station_records_global')
  lineman.emit('create_request', {
    id: 'socket-request',
    localCode: ' 577201 ',
    linemanName: 'Anita Rao',
    feederLine: 'F10',
    issueMessage: 'Branch near conductor',
    requestedAt: '2026-12-03T00:00:00.000Z',
  })
  const roomRecords = recordsFromEvent(await roomUpdate)
  const globalPayload = await globalUpdate
  assert.equal(roomRecords[0].id, 'socket-request')
  assert.equal(roomRecords[0].localCode, '577201')
  assert.equal(globalPayload.localCode, '577201')
  assert.deepEqual(globalPayload.records, roomRecords)

  const response = await fetch(
    `http://127.0.0.1:${address.port}/api/records/%20577201%20/request`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        id: 'rest-request',
        localCode: ' 577201 ',
        linemanName: 'Ramesh Kumar',
        feederLine: 'F12',
        issueMessage: 'Tree fallen on F12',
      }),
    }
  )
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.deepEqual(Object.keys(result), ['ok', 'record', 'records'])
  assert.equal(result.ok, true)
  assert.equal(result.record.id, 'rest-request')
  assert.equal(result.record.status, 'REQUESTED')
  assert.equal(result.record.localCode, '577201')
  assert.equal(result.records.length, 2)

  const persistedRecords = JSON.parse(fs.readFileSync(recordsFilePath, 'utf8'))
  assert.deepEqual(Object.keys(persistedRecords), ['577201'])
  assert.equal(service.stationRecords.has(' 577201 '), false)
  assert.equal(service.stationRecords.get('577201').length, 2)
})

test('disconnect photos accept id aliases and only reconcile unambiguous active tickets', async (context) => {
  const service = createTestServer(context)
  service.httpServer.listen(0, '127.0.0.1')
  await once(service.httpServer, 'listening')
  const address = service.httpServer.address()

  context.after(async () => {
    await new Promise((resolve) => service.io.close(resolve))
  })

  const post = (action, body) =>
    fetch(`http://127.0.0.1:${address.port}/api/records/577201/${action}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  const createRequest = async (id) => {
    const response = await post('request', {
      id,
      linemanName: 'Automated Sync Test',
      feederLine: 'TEST-NO-OP',
      issueMessage: 'Automated photo sync test; no field action required.',
    })
    assert.equal(response.status, 200)
    return response.json()
  }
  const disconnect = (id) =>
    post('disconnect', {
      id,
      photoBase64: 'data:image/jpeg;base64,dGVzdA==',
      photoUri: 'file:///test-proof.jpg',
      taggedMessage: 'Automated photo sync test; no field action required.',
      timestamp: new Date().toISOString(),
      powerHouseOperator: 'Automated Sync Test',
    })

  await createRequest('photo-alias-request')
  const aliasResponse = await disconnect('photo-alias-request')
  assert.equal(aliasResponse.status, 200)
  const aliasResult = await aliasResponse.json()
  assert.equal(aliasResult.record.id, 'photo-alias-request')
  assert.equal(aliasResult.record.status, 'DISCONNECTED_PENDING_APPROVAL')
  assert.equal(
    aliasResult.record.disconnectProof.photoBase64,
    'data:image/jpeg;base64,dGVzdA=='
  )

  await createRequest('photo-fallback-request')
  const fallbackResponse = await disconnect('stale-request-id')
  assert.equal(fallbackResponse.status, 200)
  const fallbackResult = await fallbackResponse.json()
  assert.equal(fallbackResult.record.id, 'photo-fallback-request')
  assert.equal(fallbackResult.record.status, 'DISCONNECTED_PENDING_APPROVAL')

  await createRequest('another-active-request')
  await createRequest('second-active-request')
  const ambiguousResponse = await disconnect('unknown-request-id')
  assert.equal(ambiguousResponse.status, 400)
  assert.match((await ambiguousResponse.json()).message, /multiple active tickets/)
})

test('health endpoint responds with status ok', async (context) => {
  const service = createTestServer(context)
  service.httpServer.listen(0, '127.0.0.1')
  await once(service.httpServer, 'listening')
  const address = service.httpServer.address()

  context.after(async () => {
    await new Promise((resolve) => service.io.close(resolve))
  })

  const response = await fetch(`http://127.0.0.1:${address.port}/health`)
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { status: 'ok' })
})

test('SOS alerts persist per station and broadcast trigger and acknowledgment events', async (context) => {
  const recordsFilePath = path.join(os.tmpdir(), `jeevaraksha-sos-${randomUUID()}.json`)
  const service = createTestServer(context, recordsFilePath)
  service.httpServer.listen(0, '127.0.0.1')
  await once(service.httpServer, 'listening')
  const address = service.httpServer.address()
  const client = createClient(`http://127.0.0.1:${address.port}`, {
    transports: ['websocket'],
    reconnection: false,
  })
  context.after(async () => {
    client.disconnect()
    await new Promise((resolve) => service.io.close(resolve))
  })
  await new Promise((resolve, reject) => {
    client.once('connect', resolve)
    client.once('connect_error', reject)
  })
  const joined = nextEvent(client, 'station_records')
  client.emit('join_station', { localCode: '577201' })
  await joined

  const triggered = nextEvent(client, 'sos:triggered')
  const createdAt = new Date().toISOString()
  const createResponse = await fetch(`http://127.0.0.1:${address.port}/api/sos`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      id: 'sos-alert-one',
      stationCode: '577201',
      linemanName: 'Ravi Kumar',
      spotterName: 'Anita',
      feederId: 'Feeder 2',
      triggerType: 'FALL_IMPACT',
      latitude: 12.9716,
      longitude: 77.5946,
      createdAt,
    }),
  })
  assert.equal(createResponse.status, 200)
  const alert = (await createResponse.json()).alert
  assert.equal(alert.status, 'ACTIVE')
  assert.equal((await triggered).id, 'sos-alert-one')

  const acknowledged = nextEvent(client, 'sos:acknowledged')
  const acknowledgeResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/sos/sos-alert-one/acknowledge`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stationCode: '577201' }),
    }
  )
  assert.equal(acknowledgeResponse.status, 200)
  const acknowledgedAlert = (await acknowledgeResponse.json()).alert
  assert.equal(acknowledgedAlert.status, 'ACKNOWLEDGED')
  assert.ok(acknowledgedAlert.acknowledgedAt)
  assert.equal((await acknowledged).status, 'ACKNOWLEDGED')

  const stationResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/stations/577201`
  )
  const station = await stationResponse.json()
  assert.equal(station.sosAlerts.length, 1)
  assert.equal(station.sosAlerts[0].id, 'sos-alert-one')
  assert.equal(station.records.length, 0)
  const persisted = JSON.parse(fs.readFileSync(recordsFilePath, 'utf8'))
  assert.equal(persisted['577201'].sosAlerts[0].status, 'ACKNOWLEDGED')
  const restartedService = createJeevaServer({ recordsFilePath })
  assert.equal(
    restartedService.stationSosAlerts.get('577201')[0].status,
    'ACKNOWLEDGED'
  )
  await new Promise((resolve) => restartedService.io.close(resolve))
})

test('station-scoped SOS routes and Socket.IO fallback persist and broadcast alerts', async (context) => {
  const service = createTestServer(context)
  service.httpServer.listen(0, '127.0.0.1')
  await once(service.httpServer, 'listening')
  const address = service.httpServer.address()
  const client = createClient(`http://127.0.0.1:${address.port}`, {
    transports: ['websocket'],
    reconnection: false,
  })
  context.after(async () => {
    client.disconnect()
    await new Promise((resolve) => service.io.close(resolve))
  })
  await new Promise((resolve, reject) => {
    client.once('connect', resolve)
    client.once('connect_error', reject)
  })

  const initialRecords = nextEvent(client, 'station_records')
  client.emit('join_station', { localCode: '577202' })
  assert.deepEqual((await initialRecords).sosAlerts, [])

  const aliasTriggered = nextEvent(client, 'sos:triggered')
  const createdAt = new Date().toISOString()
  const createResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/stations/577202/sos`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        id: 'sos-alert-alias',
        stationCode: '577202',
        linemanName: 'Ravi Kumar',
        feederId: 'Feeder 1',
        triggerType: 'MANUAL_SOS',
        createdAt,
      }),
    }
  )
  assert.equal(createResponse.status, 200)
  assert.equal((await aliasTriggered).id, 'sos-alert-alias')

  const aliasAcknowledged = nextEvent(client, 'sos:acknowledged')
  const acknowledgeResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/stations/577202/sos/sos-alert-alias/acknowledge`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ stationCode: '577202' }),
    }
  )
  assert.equal(acknowledgeResponse.status, 200)
  assert.equal((await acknowledgeResponse.json()).alert.status, 'ACKNOWLEDGED')
  assert.equal((await aliasAcknowledged).status, 'ACKNOWLEDGED')

  const socketTriggered = nextEvent(client, 'sos:triggered')
  const socketResultPromise = new Promise((resolve, reject) => {
    const timeout = setTimeout(
      () => reject(new Error('Timed out waiting for sos:create acknowledgment.')),
      5000
    )
    client.emit(
      'sos:create',
      {
        id: 'sos-alert-socket',
        localCode: '577202',
        stationCode: '577202',
        linemanName: 'Ravi Kumar',
        feederId: 'Feeder 1',
        triggerType: 'FALL_IMPACT',
        createdAt: new Date().toISOString(),
      },
      (result) => {
        clearTimeout(timeout)
        resolve(result)
      }
    )
  })
  const [triggeredAlert, socketResult] = await Promise.all([
    socketTriggered,
    socketResultPromise,
  ])
  assert.equal(socketResult.ok, true, socketResult.message)
  assert.equal(socketResult.alert.id, 'sos-alert-socket')
  assert.equal(triggeredAlert.id, 'sos-alert-socket')

  const stationResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/stations/577202`
  )
  const station = await stationResponse.json()
  assert.equal(station.sosAlerts.length, 2)
  assert.equal(
    station.sosAlerts.find((alert) => alert.id === 'sos-alert-socket').status,
    'ACTIVE'
  )

  const joinedRecords = nextEvent(client, 'station_records')
  const joinedSosState = nextEvent(client, 'sos:state')
  client.emit('join_station', { localCode: '577202' })
  assert.equal((await joinedRecords).sosAlerts.length, 2)
  assert.equal((await joinedSosState).sosAlerts.length, 2)
})

test('unknown API routes return a JSON 404', async (context) => {
  const service = createTestServer(context)
  service.httpServer.listen(0, '127.0.0.1')
  await once(service.httpServer, 'listening')
  const address = service.httpServer.address()

  context.after(async () => {
    await new Promise((resolve) => service.io.close(resolve))
  })

  const response = await fetch(
    `http://127.0.0.1:${address.port}/api/records/577201/unknown`
  )
  assert.equal(response.status, 404)
  assert.match(response.headers.get('content-type') || '', /application\/json/)
  assert.deepEqual(await response.json(), { error: 'Not found' })
})

test('migrates legacy verified disconnects to the approved state', (context) => {
  const filePath = path.join(os.tmpdir(), `jeevaraksha-legacy-${randomUUID()}.json`)
  fs.writeFileSync(
    filePath,
    JSON.stringify({
      '577201': [
        {
          id: 'legacy-request',
          linemanName: 'Ramesh Kumar',
          feederLine: 'F12',
          issueMessage: 'Tree fallen on F12',
          requestedAt: '2026-12-03T00:00:00.000Z',
          status: 'DISCONNECTED_VERIFIED',
          disconnectProof: {
            photoBase64: 'data:image/jpeg;base64,dGVzdA==',
            photoUri: 'file:///legacy-proof.jpg',
            taggedMessage: 'Breaker opened',
            timestamp: '2026-12-03T00:01:00.000Z',
            powerHouseOperator: 'Suresh Patel',
            status: 'DISCONNECTED_VERIFIED',
          },
        },
      ],
    }),
    'utf8'
  )

  const service = createTestServer(context, filePath)
  const migratedRecord = service.stationRecords.get('577201')[0]
  assert.equal(migratedRecord.status, 'DISCONNECTED_APPROVED')
  assert.equal(migratedRecord.feederId, 'Feeder 1')
  assert.equal(migratedRecord.lockStatus, 'ACTIVE_LOCK')
  assert.equal(migratedRecord.disconnectProof.status, 'DISCONNECTED_APPROVED')
})

test('configures Socket.IO and enforces the 15 MB JSON request limit', async (context) => {
  const service = createTestServer(context)
  service.httpServer.listen(0, '127.0.0.1')
  await once(service.httpServer, 'listening')
  const address = service.httpServer.address()

  context.after(async () => {
    await new Promise((resolve) => service.io.close(resolve))
  })

  assert.equal(service.io.engine.opts.maxHttpBufferSize, 1e8)
  assert.equal(service.io.engine.opts.pingTimeout, 60000)
  assert.equal(service.io.engine.opts.pingInterval, 25000)
  assert.deepEqual(service.io.engine.opts.transports, ['polling', 'websocket'])
  assert.equal(service.io._opts.cors.origin, '*')

  const response = await fetch(`http://127.0.0.1:${address.port}/health`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ payload: 'x'.repeat(1_100_000) }),
  })
  assert.equal(response.status, 404)

  const oversizedResponse = await fetch(`http://127.0.0.1:${address.port}/health`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ payload: 'x'.repeat(16 * 1024 * 1024) }),
  })
  assert.equal(oversizedResponse.status, 413)
  assert.deepEqual(await oversizedResponse.json(), {
    error: 'Request body exceeds the 15 MB limit.',
  })
})

test('REST station routes sync records and accept photos larger than 8 MB', async (context) => {
  const service = createTestServer(context)
  service.httpServer.listen(0, '127.0.0.1')
  await once(service.httpServer, 'listening')
  const address = service.httpServer.address()
  const client = createClient(`http://127.0.0.1:${address.port}`, {
    transports: ['websocket'],
    reconnection: false,
  })

  context.after(async () => {
    client.disconnect()
    await new Promise((resolve) => service.io.close(resolve))
  })
  await new Promise((resolve, reject) => {
    client.once('connect', resolve)
    client.once('connect_error', reject)
  })

  const joined = nextEvent(client, 'station_records')
  client.emit('join_station', { localCode: '577201' })
  await joined

  const requestCreated = nextEvent(client, 'station_records')
  const createdResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/records/577201/request`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        requestId: 'rest-request',
        linemanName: 'Anita Rao',
        feederLine: 'F10',
        issueMessage: 'Branch near conductor',
        requestedAt: '2026-12-03T00:00:00.000Z',
      }),
    }
  )
  assert.equal(createdResponse.status, 200)
  assert.equal(recordsFromEvent(await requestCreated)[0].id, 'rest-request')

  const largePhoto = `data:image/jpeg;base64,${'a'.repeat(9 * 1024 * 1024)}`
  const disconnectBroadcast = nextEvent(client, 'station_records')
  const disconnectResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/records/577201/disconnect`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        requestId: 'rest-request',
        photoBase64: largePhoto,
        photoUri: 'file:///power-house-proof.jpg',
        taggedMessage: 'Breaker opened and tagged',
        timestamp: '2026-12-03T00:01:00.000Z',
        powerHouseOperator: 'Suresh Patel',
      }),
    }
  )
  assert.equal(disconnectResponse.status, 200)
  const disconnectedRecords = recordsFromEvent(await disconnectBroadcast)
  assert.equal(disconnectedRecords[0].status, 'DISCONNECTED_PENDING_APPROVAL')
  assert.equal(disconnectedRecords[0].disconnectProof.photoBase64, largePhoto)

  const rejectionBroadcast = nextEvent(client, 'station_records')
  const rejectionResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/records/577201/reject-disconnect`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        recordId: 'rest-request',
        rejectionReason: 'Image quality not satisfied',
        rejectedAt: '2026-12-03T00:01:30.000Z',
      }),
    }
  )
  assert.equal(rejectionResponse.status, 200)
  const rejectedRecords = recordsFromEvent(await rejectionBroadcast)
  assert.equal(rejectedRecords[0].status, 'DISCONNECT_REJECTED')
  assert.equal(rejectedRecords[0].rejectionReason, 'Image quality not satisfied')

  const reuploadResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/records/577201/disconnect`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        requestId: 'rest-request',
        photoBase64: 'data:image/jpeg;base64,bmV3IHBob3Rv',
        photoUri: 'file:///power-house-proof-retake.jpg',
        taggedMessage: 'Correct breaker opened',
        timestamp: '2026-12-03T00:02:00.000Z',
        powerHouseOperator: 'Suresh Patel',
      }),
    }
  )
  assert.equal(reuploadResponse.status, 200)
  const resentRecord = (await reuploadResponse.json()).records[0]
  assert.equal(resentRecord.status, 'DISCONNECTED_PENDING_APPROVAL')
  assert.equal(resentRecord.rejectionReason, undefined)
  assert.equal(resentRecord.rejectionHistory.length, 1)

  const approvalResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/records/577201/approve-disconnect`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ recordId: 'rest-request' }),
    }
  )
  assert.equal(approvalResponse.status, 200)
  assert.equal(
    (await approvalResponse.json()).records[0].status,
    'DISCONNECTED_APPROVED'
  )

  const completionResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/records/577201/complete`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        requestId: 'rest-request',
        photoBase64: 'data:image/jpeg;base64,dGVzdA==',
        photoUri: 'file:///lineman-proof.jpg',
        taggedMessage: 'Repair complete',
        timestamp: '2026-12-03T00:02:00.000Z',
      }),
    }
  )
  assert.equal(completionResponse.status, 200)

  const reenergizeResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/records/577201/reenergize`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ requestId: 'rest-request' }),
    }
  )
  assert.equal(reenergizeResponse.status, 200)

  const recordsResponse = await fetch(
    `http://127.0.0.1:${address.port}/api/records/577201`
  )
  const records = (await recordsResponse.json()).records
  assert.equal(records[0].status, 'REENERGIZED')
  assert.equal(records[0].completionProof.taggedMessage, 'Repair complete')
  assert.equal(records[0].rejectionHistory.length, 1)
})

test('rejects station codes that are not numeric strings', async (context) => {
  const service = createTestServer(context)
  service.httpServer.listen(0, '127.0.0.1')
  await once(service.httpServer, 'listening')
  const address = service.httpServer.address()
  const client = createClient(`http://127.0.0.1:${address.port}`, {
    transports: ['websocket'],
    reconnection: false,
  })

  context.after(async () => {
    client.disconnect()
    await new Promise((resolve) => service.io.close(resolve))
  })
  await new Promise((resolve, reject) => {
    client.once('connect', resolve)
    client.once('connect_error', reject)
  })

  const error = nextEvent(client, 'station_error')
  client.emit('join_station', { localCode: '57A201' })
  assert.match((await error).message, /digits only/)
})

test('records survive a backend restart and are returned newest first', async (context) => {
  const recordsFilePath = path.join(os.tmpdir(), `jeevaraksha-${randomUUID()}.json`)
  const firstService = createTestServer(context, recordsFilePath)
  firstService.httpServer.listen(0, '127.0.0.1')
  await once(firstService.httpServer, 'listening')
  const firstAddress = firstService.httpServer.address()
  const firstClient = createClient(`http://127.0.0.1:${firstAddress.port}`, {
    transports: ['websocket'],
    reconnection: false,
  })

  context.after(async () => {
    firstClient.disconnect()
    await new Promise((resolve) => firstService.io.close(resolve))
  })
  await new Promise((resolve, reject) => {
    firstClient.once('connect', resolve)
    firstClient.once('connect_error', reject)
  })

  const joined = nextEvent(firstClient, 'station_records')
  firstClient.emit('join_station', { localCode: '577201' })
  await joined
  const createdRecords = nextEvent(firstClient, 'station_records')
  firstClient.emit('create_request', {
    localCode: '577201',
    requestId: 'saved-request',
    linemanName: 'Ramesh Kumar',
    feederLine: 'F12',
    issueMessage: 'Tree fallen on F12',
    requestedAt: '2026-12-02T00:00:00.000Z',
  })
  await createdRecords

  const photoBase64 = `data:image/jpeg;base64,${Buffer.from('test image').toString('base64')}`
  const disconnectedRecords = nextEvent(firstClient, 'station_records')
  firstClient.emit('confirm_disconnect', {
    localCode: '577201',
    requestId: 'saved-request',
    photoBase64,
    photoUri: 'file:///power-house-proof.jpg',
    taggedMessage: 'Breaker opened and tagged',
    timestamp: '2026-12-02T00:01:00.000Z',
    powerHouseOperator: 'Suresh Patel',
  })
  await disconnectedRecords

  const approvedRecords = nextEvent(firstClient, 'station_records')
  firstClient.emit('approve_disconnect', {
    localCode: '577201',
    recordId: 'saved-request',
  })
  await approvedRecords

  const completedRecords = nextEvent(firstClient, 'station_records')
  firstClient.emit('confirm_completion', {
    localCode: '577201',
    requestId: 'saved-request',
    photoBase64,
    photoUri: 'file:///lineman-proof.jpg',
    taggedMessage: 'Repair complete',
    timestamp: '2026-12-02T00:02:00.000Z',
  })
  await completedRecords

  const reenergizedRecords = nextEvent(firstClient, 'station_records')
  firstClient.emit('reenergize_line', {
    localCode: '577201',
    requestId: 'saved-request',
  })
  await reenergizedRecords

  const newerRecords = nextEvent(firstClient, 'station_records')
  firstClient.emit('create_request', {
    localCode: '577201',
    requestId: 'newer-request',
    linemanName: 'Anita Rao',
    feederLine: 'F10',
    issueMessage: 'Branch near conductor',
    requestedAt: '2026-12-03T00:00:00.000Z',
  })
  await newerRecords
  firstClient.disconnect()
  await new Promise((resolve) => firstService.io.close(resolve))

  const secondService = createTestServer(context, recordsFilePath)
  secondService.httpServer.listen(0, '127.0.0.1')
  await once(secondService.httpServer, 'listening')
  const secondAddress = secondService.httpServer.address()
  const secondClient = createClient(`http://127.0.0.1:${secondAddress.port}`, {
    transports: ['websocket'],
    reconnection: false,
  })

  context.after(async () => {
    secondClient.disconnect()
    await new Promise((resolve) => secondService.io.close(resolve))
  })
  await new Promise((resolve, reject) => {
    secondClient.once('connect', resolve)
    secondClient.once('connect_error', reject)
  })

  const historicalRecords = nextEvent(secondClient, 'station_records')
  secondClient.emit('join_station', { localCode: '577201' })
  const records = (await historicalRecords).records
  assert.equal(records.length, 2)
  assert.equal(records[0].id, 'newer-request')
  assert.equal(records[0].dateLabel, 'Dec 3, 2026')
  assert.equal(records[1].id, 'saved-request')
  assert.equal(records[1].status, 'REENERGIZED')
  assert.equal(records[1].dateLabel, 'Dec 2, 2026')
  assert.equal(
    records[1].disconnectProof.photoBase64,
    photoBase64
  )
  assert.equal(
    records[1].completionProof.photoUri,
    'file:///lineman-proof.jpg'
  )
  assert.ok(records[1].reenergizedAt)
})
