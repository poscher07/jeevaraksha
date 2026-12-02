const assert = require('node:assert/strict')
const { once } = require('node:events')
const test = require('node:test')
const { io: createClient } = require('socket.io-client')
const { createJeevaServer } = require('./server')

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
  const service = createJeevaServer()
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

  const photoBase64 = Buffer.from('test image').toString('base64')
  const disconnectedRecords = nextEvent(client, 'station_records')
  client.emit('confirm_disconnect', {
    localCode: '577201',
    requestId: 'request-1',
    photoBase64,
    taggedMessage: 'Breaker opened and tagged',
    timestamp: '2026-12-03T00:01:00.000Z',
    powerHouseOperator: 'Suresh Patel',
  })
  const disconnected = (await disconnectedRecords).records[0]
  assert.equal(disconnected.status, 'DISCONNECTED_VERIFIED')
  assert.equal(disconnected.disconnectProof.powerHouseOperator, 'Suresh Patel')

  const completedRecords = nextEvent(client, 'station_records')
  client.emit('confirm_completion', {
    localCode: '577201',
    requestId: 'request-1',
    photoBase64,
    taggedMessage: 'Repair complete',
    timestamp: '2026-12-03T00:02:00.000Z',
  })
  const completed = (await completedRecords).records[0]
  assert.equal(completed.status, 'WORK_COMPLETED')
  assert.equal(completed.completionProof.taggedMessage, 'Repair complete')

  const reenergizedRecords = nextEvent(client, 'station_records')
  client.emit('reenergize_line', { localCode: '577201', requestId: 'request-1' })
  const reenergized = (await reenergizedRecords).records[0]
  assert.equal(reenergized.status, 'REENERGIZED')
  assert.ok(reenergized.reenergizedAt)
})

test('health endpoint responds with status ok', async (context) => {
  const service = createJeevaServer()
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

test('rejects station codes that are not numeric strings', async (context) => {
  const service = createJeevaServer()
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
