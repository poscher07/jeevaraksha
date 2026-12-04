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
  const created = (await createdRecords).records[0]
  assert.equal(created.id, 'request-1')
  assert.equal(created.status, 'REQUESTED')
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
  const disconnected = (await disconnectedRecords).records[0]
  assert.equal(disconnected.status, 'DISCONNECTED_VERIFIED')
  assert.equal(disconnected.disconnectProof.powerHouseOperator, 'Suresh Patel')
  assert.equal(disconnected.disconnectProof.photoUri, 'file:///power-house-proof.jpg')

  const completedRecords = nextEvent(client, 'station_records')
  client.emit('confirm_completion', {
    localCode: '577201',
    requestId: 'request-1',
    photoBase64,
    photoUri: 'file:///lineman-proof.jpg',
    taggedMessage: 'Repair complete',
    timestamp: '2026-12-03T00:02:00.000Z',
  })
  const completed = (await completedRecords).records[0]
  assert.equal(completed.status, 'WORK_COMPLETED')
  assert.equal(completed.completionProof.taggedMessage, 'Repair complete')
  assert.equal(completed.completionProof.photoUri, 'file:///lineman-proof.jpg')

  const reenergizedRecords = nextEvent(client, 'station_records')
  client.emit('reenergize_line', { localCode: '577201', requestId: 'request-1' })
  const reenergized = (await reenergizedRecords).records[0]
  assert.equal(reenergized.status, 'REENERGIZED')
  assert.ok(reenergized.reenergizedAt)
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

test('configures mobile-friendly Socket.IO and accepts larger JSON requests', async (context) => {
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
  assert.equal((await requestCreated).records[0].id, 'rest-request')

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
  const disconnectedRecords = (await disconnectBroadcast).records
  assert.equal(disconnectedRecords[0].disconnectProof.photoBase64, largePhoto)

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
