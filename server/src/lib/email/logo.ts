/**
 * The logo as a PNG inside the mail: mail programs do not show SVG, and a link
 * to this server would stay empty for everyone outside the network.
 */
export const LOGO_CID = 'logo@controlsphere'

/** 56 pixels at 144 DPI, so it is 28 points wide even where width and height are ignored (Apple Mail). */
const PNG_BASE64 =
  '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'

export const logoAttachment = {
  filename: 'controlsphere.png',
  content: Buffer.from(PNG_BASE64, 'base64'),
  contentType: 'image/png',
  contentDisposition: 'inline' as const,
  cid: LOGO_CID,
}
