import * as Print from 'expo-print'
import * as Sharing from 'expo-sharing'
import type { SafetyProof, StationRecord } from '../types/grid'
import type { SOSAlert } from '../types/sos'

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }
    return entities[character]
  })

const formatProof = (title: string, proof?: SafetyProof) => {
  if (!proof) {
    return `<section><strong>${title}:</strong> Not submitted</section>`
  }

  const photoUri =
    (typeof proof.photoBase64 === 'string' && proof.photoBase64) ||
    (typeof proof.photoUri === 'string' && proof.photoUri)
  const photo = photoUri
    ? `<img src="${escapeHtml(photoUri)}" alt="${title}" style="display:block;width:180px;height:auto;max-height:160px;object-fit:contain;margin:8px 0;" />`
    : ''
  const taggedMessage =
    typeof proof.taggedMessage === 'string'
      ? proof.taggedMessage
      : 'No confirmation message'
  const proofTimestamp =
    typeof proof.timestamp === 'string' &&
    !Number.isNaN(Date.parse(proof.timestamp))
      ? new Date(proof.timestamp).toLocaleString()
      : 'Timestamp unavailable'

  return `
    <section style="width:48%;vertical-align:top;padding:8px;border:1px solid #CBD5E1;">
      <strong>${title}</strong>
      ${photo}
      <p>${escapeHtml(taggedMessage)}</p>
      <p>${escapeHtml(proofTimestamp)}</p>
    </section>
  `
}

const formatRejectionHistory = (record: StationRecord) => {
  const history =
    record.rejectionHistory?.length
      ? record.rejectionHistory
      : record.rejectionReason
        ? [
            {
              reason: record.rejectionReason,
              rejectedAt: record.rejectedAt || '',
            },
          ]
        : []
  if (!history.length) return ''

  const entries = history
    .map((rejection) => {
      const reason =
        typeof rejection.reason === 'string'
          ? rejection.reason
          : 'No reason provided'
      const rejectedAt =
        typeof rejection.rejectedAt === 'string' &&
        !Number.isNaN(Date.parse(rejection.rejectedAt))
          ? new Date(rejection.rejectedAt).toLocaleString()
          : 'Timestamp unavailable'
      return `<li><strong>Reason:</strong> ${escapeHtml(reason)} <strong>Rejected:</strong> ${escapeHtml(rejectedAt)}</li>`
    })
    .join('')
  return `<section><strong>Disconnect photo rejection history</strong><ul>${entries}</ul></section>`
}

export const generatePdfReport = async (
  records: StationRecord[],
  localCode: string,
  operatorName: string,
  sosAlerts: SOSAlert[] = []
) => {
  const rows = records.length
    ? records
        .map((record) => {
          const dateLabel =
            record.dateLabel ||
            new Date(record.requestedAt).toLocaleDateString()
          const recordOperator =
            record.disconnectProof?.powerHouseOperator || operatorName
          const rejectionHistory = formatRejectionHistory(record)
          const feederLine =
            typeof record.feederLine === 'string' ? record.feederLine : 'Unknown'
          const linemanName =
            typeof record.linemanName === 'string' && record.linemanName.trim()
              ? record.linemanName
              : 'Line Man'
          const feederId =
            typeof record.feederId === 'string' && record.feederId.trim()
              ? record.feederId
              : 'Feeder 1'
          const lockStatus =
            record.lockStatus === 'ACTIVE_LOCK'
              ? 'Active Lock'
              : record.lockStatus === 'RELEASED' ||
                  (!record.lockStatus &&
                    ['WORK_COMPLETED', 'REENERGIZED'].includes(record.status))
                ? 'Released'
                : record.lockStatus === 'PENDING_LOCK' ||
                    !record.lockStatus
                  ? record.status === 'DISCONNECTED_APPROVED'
                    ? 'Active Lock'
                    : 'Pending Lock'
                  : 'Pending Lock'
          const issueMessage =
            typeof record.issueMessage === 'string'
              ? record.issueMessage
              : 'No issue description'
          const status =
            typeof record.status === 'string' ? record.status : 'Unknown'
          const requestedAt =
            typeof record.requestedAt === 'string' &&
            !Number.isNaN(Date.parse(record.requestedAt))
              ? new Date(record.requestedAt).toLocaleString()
              : 'Timestamp unavailable'

          return `
            <article style="page-break-inside:avoid;border-bottom:1px solid #CBD5E1;padding:12px 0;">
              <h3>Line Number: ${escapeHtml(feederLine)} · ${escapeHtml(dateLabel)}</h3>
              <p><strong>Feeder ID:</strong> ${escapeHtml(feederId)}
                &nbsp; <strong>Lineman:</strong> ${escapeHtml(linemanName)}
                &nbsp; <strong>Operator:</strong> ${escapeHtml(recordOperator)}</p>
              <p><strong>Issue:</strong> ${escapeHtml(issueMessage)}</p>
              <p><strong>Status:</strong> ${escapeHtml(status)}
                &nbsp; <strong>LOTO Lock/Released:</strong> ${escapeHtml(lockStatus)}
                &nbsp; <strong>Requested:</strong>
                ${escapeHtml(requestedAt)}</p>
              ${
                record.reenergizedAt
                  ? `<p><strong>Re-energized:</strong> ${escapeHtml(
                      new Date(record.reenergizedAt).toLocaleString()
                    )}</p>`
                  : ''
              }
              <table style="width:100%;border-collapse:collapse;">
                <tr>
                  <td style="width:50%;vertical-align:top;">
                    ${formatProof('Power House Disconnect Photo', record.disconnectProof)}
                  </td>
                  <td style="width:50%;vertical-align:top;">
                    ${formatProof('Lineman Completion Photo', record.completionProof)}
                  </td>
                </tr>
              </table>
              ${rejectionHistory}
            </article>
          `
        })
        .join('')
    : '<p>No safety records available.</p>'

  const html = `
    <html>
      <body style="font-family:Arial,sans-serif;padding:20px;color:#0F172A;">
        <h2 style="color:#F59E0B;">Jeeva Raksha Station Audit Report</h2>
        <p><strong>Station Local Code:</strong> ${escapeHtml(localCode)}</p>
        <p><strong>Operator:</strong> ${escapeHtml(operatorName)}</p>
        <p><strong>Generated:</strong> ${escapeHtml(new Date().toLocaleString())}</p>
        <h3>Record Summary</h3>
        ${rows}
        <h3>Emergency SOS Alerts</h3>
        ${
          sosAlerts.length
            ? sosAlerts
                .map((alert) => {
                  const reason =
                    alert.triggerType === 'FALL_IMPACT'
                      ? 'Fall Impact Detected'
                      : alert.triggerType === 'TIMER_OVERDUE'
                        ? 'Work Timer Overdue'
                        : 'Manual/Spotter SOS'
                  const location =
                    alert.latitude !== undefined && alert.longitude !== undefined
                      ? `${alert.latitude.toFixed(6)}, ${alert.longitude.toFixed(6)}`
                      : 'Unavailable'
                  return `<article style="page-break-inside:avoid;border-bottom:1px solid #CBD5E1;padding:12px 0;">
                    <h4>${escapeHtml(alert.linemanName)} · ${escapeHtml(reason)}</h4>
                    <p><strong>Spotter:</strong> ${escapeHtml(alert.spotterName || 'Not provided')}
                      &nbsp; <strong>Feeder ID:</strong> ${escapeHtml(alert.feederId)}</p>
                    <p><strong>Status:</strong> ${escapeHtml(alert.status)}
                      &nbsp; <strong>Created:</strong> ${escapeHtml(new Date(alert.createdAt).toLocaleString())}</p>
                    <p><strong>GPS:</strong> ${escapeHtml(location)}</p>
                    ${
                      alert.acknowledgedAt
                        ? `<p><strong>Acknowledged:</strong> ${escapeHtml(
                            new Date(alert.acknowledgedAt).toLocaleString()
                          )}</p>`
                        : ''
                    }
                  </article>`
                })
                .join('')
            : '<p>No SOS alerts available.</p>'
        }
        <p style="margin-top:30px;font-size:12px;color:#64748B;">
          Generated by Jeeva Raksha - Electrical Lineman Safety System
        </p>
      </body>
    </html>
  `

  const { uri } = await Print.printToFileAsync({ html })
  await Sharing.shareAsync(uri, {
    mimeType: 'application/pdf',
  })
}
