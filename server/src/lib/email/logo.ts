/**
 * The logo as a PNG inside the mail: mail programs do not show SVG, and a link
 * to this server would stay empty for everyone outside the network.
 */
export const LOGO_CID = 'logo@controlsphere'

const PNG_BASE64 =
  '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'

export const logoAttachment = {
  filename: 'controlsphere.png',
  content: Buffer.from(PNG_BASE64, 'base64'),
  contentType: 'image/png',
  contentDisposition: 'inline' as const,
  cid: LOGO_CID,
}
