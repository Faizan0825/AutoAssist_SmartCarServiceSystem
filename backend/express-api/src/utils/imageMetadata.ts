/**
 * Photos and videos from a phone often contain the GPS position where they were taken. These helpers remove it,
 * because mechanics see the photos of a request before they are allowed to see the address.
 */

/** Keeps only the rotation from the EXIF data of a JPEG. */
function readOrientation(segment: Buffer): number {
  if (segment.toString('latin1', 0, 6) !== 'Exif\0\0') return 1;
  const tiff = segment.subarray(6);
  const little = tiff.toString('latin1', 0, 2) === 'II';
  const u16 = (at: number) => (little ? tiff.readUInt16LE(at) : tiff.readUInt16BE(at));
  const u32 = (at: number) => (little ? tiff.readUInt32LE(at) : tiff.readUInt32BE(at));
  try {
    const start = u32(4);
    for (let i = 0; i < u16(start); i++) {
      const entry = start + 2 + i * 12;
      if (u16(entry) === 0x0112) return u16(entry + 8);
    }
  } catch {
    // Damaged EXIF data: treat the photo as not rotated
  }
  return 1;
}

function orientationSegment(orientation: number): Buffer {
  const tiff = Buffer.from('4d4d002a00000008000101120003000000010000000000000000', 'hex');
  tiff.writeUInt16BE(orientation, 18);
  const body = Buffer.concat([Buffer.from('Exif\0\0', 'latin1'), tiff]);
  const header = Buffer.from([0xff, 0xe1, 0, 0]);
  header.writeUInt16BE(body.length + 2, 2);
  return Buffer.concat([header, body]);
}

/** Position just after the end marker, starting at the first scan. */
function endOfPicture(data: Buffer, scanStart: number): number {
  let at = scanStart;
  while (at + 1 < data.length) {
    if (data[at] !== 0xff) at++;
    else if (data[at + 1] === 0xd9) return at + 2;
    // Escaped bytes, restart markers and padding belong to the compressed data
    else if (data[at + 1] === 0 || data[at + 1] === 0xff || (data[at + 1] >= 0xd0 && data[at + 1] <= 0xd7)) at++;
    else at += 2 + data.readUInt16BE(at + 2);
  }
  return data.length;
}

export function cleanJpeg(data: Buffer): Buffer {
  const parts: Buffer[] = [];
  let orientation = 1;
  let at = 2;
  while (at + 4 <= data.length && data[at] === 0xff) {
    const marker = data[at + 1];
    if (marker === 0xda) break; // the picture itself starts here
    const end = at + 2 + data.readUInt16BE(at + 2);
    if (marker === 0xe1 && orientation === 1) orientation = readOrientation(data.subarray(at + 4, end));
    // Application data (except the JFIF header and colour information) and comments are dropped
    const isColour = marker === 0xee || (marker === 0xe2 && data.toString('latin1', at + 4, at + 15) === 'ICC_PROFILE');
    const isMetadata = (marker >= 0xe1 && marker <= 0xef && !isColour) || marker === 0xfe;
    if (!isMetadata) parts.push(data.subarray(at, end));
    at = end;
  }
  const rotation = orientation > 1 && orientation <= 8 ? [orientationSegment(orientation)] : [];
  // Some phones append a second picture or a video, with metadata of its own
  return Buffer.concat([data.subarray(0, 2), ...rotation, ...parts, data.subarray(at, endOfPicture(data, at))]);
}

export function cleanPng(data: Buffer): Buffer {
  const parts = [data.subarray(0, 8)];
  let at = 8;
  while (at + 12 <= data.length) {
    const end = at + 12 + data.readUInt32BE(at);
    const type = data.toString('latin1', at + 4, at + 8);
    if (!['eXIf', 'tEXt', 'zTXt', 'iTXt'].includes(type)) parts.push(data.subarray(at, end));
    at = end;
    if (type === 'IEND') break;
  }
  return Buffer.concat(parts);
}

/** Phones write the place into videos as text such as +31.5204+074.3587/. */
export function cleanVideo(data: Buffer): Buffer {
  const result = Buffer.from(data);
  const pattern = /[+-]\d{2}\.\d{2,}[+-]\d{2,3}\.\d{2,}/g;
  for (const match of data.toString('latin1').matchAll(pattern)) {
    result.write(match[0].replace(/\d/g, '0'), match.index, 'latin1');
  }
  return result;
}
