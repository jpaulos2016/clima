import type { RouteWaypoint } from '../types';

interface FitFieldDef {
  defNum: number;
  size: number;
  baseType: number;
}

interface FitMesgDef {
  globalMesgNum: number;
  littleEndian: boolean;
  fields: FitFieldDef[];
  devFields: FitFieldDef[];
}

const SEMICIRCLES_TO_DEGREES = 180 / 2147483648;
const INVALID_SINT32 = 0x7fffffff;
const INVALID_UINT16 = 0xffff;
const INVALID_UINT32 = 0xffffffff;

function readFieldValue(
  view: DataView,
  offset: number,
  size: number,
  baseType: number,
  littleEndian: boolean,
): number | string | null {
  const typeNum = baseType & 0x1f;
  try {
    switch (typeNum) {
      case 0: // enum (uint8)
      case 2: // uint8
      case 10: // uint8z
        if (size === 1) return view.getUint8(offset);
        return null;
      case 1: // sint8
        if (size === 1) return view.getInt8(offset);
        return null;
      case 3: // sint16
        if (size === 2) return view.getInt16(offset, littleEndian);
        return null;
      case 4: // uint16
      case 11: // uint16z
        if (size === 2) return view.getUint16(offset, littleEndian);
        return null;
      case 5: // sint32
        if (size === 4) return view.getInt32(offset, littleEndian);
        return null;
      case 6: // uint32
      case 12: // uint32z
        if (size === 4) return view.getUint32(offset, littleEndian);
        return null;
      case 7: {
        // UTF-8 null-terminated string
        const bytes = new Uint8Array(view.buffer, view.byteOffset + offset, size);
        let end = bytes.indexOf(0);
        if (end === -1) end = bytes.length;
        if (end === 0) return null;
        return new TextDecoder('utf-8').decode(bytes.subarray(0, end)).trim();
      }
      case 8: // float32
        if (size === 4) return view.getFloat32(offset, littleEndian);
        return null;
      case 9: // float64
        if (size === 8) return view.getFloat64(offset, littleEndian);
        return null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}

export function parseFitBuffer(
  buffer: ArrayBuffer,
  fallbackName = 'Rota importada (FIT)',
): { name: string; waypoints: RouteWaypoint[] } {
  if (buffer.byteLength < 14) {
    throw new Error('Arquivo .FIT muito curto ou inválido.');
  }

  const view = new DataView(buffer);
  const headerSize = view.getUint8(0);
  if (headerSize < 12 || headerSize > buffer.byteLength) {
    throw new Error('Cabeçalho .FIT inválido.');
  }

  // Verify ".FIT" ASCII signature at bytes 8..11
  const sig = String.fromCharCode(
    view.getUint8(8),
    view.getUint8(9),
    view.getUint8(10),
    view.getUint8(11),
  );
  if (sig !== '.FIT') {
    throw new Error('Este arquivo não possui a assinatura binária .FIT (Garmin/ANT+).');
  }

  const dataSize = view.getUint32(4, true);
  const endOffset = Math.min(buffer.byteLength, headerSize + dataSize);
  let offset = headerSize;

  const definitions = new Map<number, FitMesgDef>();
  const rawPoints: RouteWaypoint[] = [];
  let courseName = '';

  while (offset < endOffset) {
    const recordHeader = view.getUint8(offset++);
    const isCompressedTs = (recordHeader & 0x80) !== 0;

    let localMesgNum: number;
    let isDefinition = false;
    let hasDevFields = false;

    if (isCompressedTs) {
      localMesgNum = (recordHeader >> 5) & 0x03;
    } else {
      isDefinition = (recordHeader & 0x40) !== 0;
      hasDevFields = (recordHeader & 0x20) !== 0;
      localMesgNum = recordHeader & 0x0f;
    }

    if (isDefinition) {
      if (offset + 5 > endOffset) break;
      offset += 1; // reserved byte
      const architecture = view.getUint8(offset++);
      const littleEndian = architecture === 0;
      const globalMesgNum = view.getUint16(offset, littleEndian);
      offset += 2;
      const numFields = view.getUint8(offset++);

      if (offset + numFields * 3 > endOffset) break;
      const fields: FitFieldDef[] = [];
      for (let i = 0; i < numFields; i++) {
        const defNum = view.getUint8(offset++);
        const size = view.getUint8(offset++);
        const baseType = view.getUint8(offset++);
        fields.push({ defNum, size, baseType });
      }

      const devFields: FitFieldDef[] = [];
      if (hasDevFields) {
        if (offset >= endOffset) break;
        const numDevFields = view.getUint8(offset++);
        if (offset + numDevFields * 3 > endOffset) break;
        for (let i = 0; i < numDevFields; i++) {
          const defNum = view.getUint8(offset++);
          const size = view.getUint8(offset++);
          const devDataIdx = view.getUint8(offset++);
          devFields.push({ defNum, size, baseType: devDataIdx });
        }
      }

      definitions.set(localMesgNum, { globalMesgNum, littleEndian, fields, devFields });
    } else {
      const def = definitions.get(localMesgNum);
      if (!def) {
        // Cannot advance safely without the local message definition
        break;
      }

      let lat: number | null = null;
      let lng: number | null = null;
      let alt: number | null = null;
      let enhancedAlt: number | null = null;
      let foundCourseName: string | null = null;

      for (const field of def.fields) {
        if (offset + field.size > endOffset) {
          offset = endOffset;
          break;
        }

        // Message 20 = record (track point)
        if (def.globalMesgNum === 20) {
          if (field.defNum === 0 && field.size === 4) {
            const raw = view.getInt32(offset, def.littleEndian);
            if (raw !== INVALID_SINT32) lat = raw * SEMICIRCLES_TO_DEGREES;
          } else if (field.defNum === 1 && field.size === 4) {
            const raw = view.getInt32(offset, def.littleEndian);
            if (raw !== INVALID_SINT32) lng = raw * SEMICIRCLES_TO_DEGREES;
          } else if (field.defNum === 2 && field.size === 2) {
            const raw = view.getUint16(offset, def.littleEndian);
            if (raw !== INVALID_UINT16) alt = raw / 5 - 500;
          } else if (field.defNum === 78 && field.size === 4) {
            const raw = view.getUint32(offset, def.littleEndian);
            if (raw !== INVALID_UINT32) enhancedAlt = raw / 5 - 500;
          }
        } else if (def.globalMesgNum === 31 && field.defNum === 5) {
          // Message 31 = course (name)
          const val = readFieldValue(view, offset, field.size, field.baseType, def.littleEndian);
          if (typeof val === 'string' && val.length > 0) foundCourseName = val;
        }

        offset += field.size;
      }

      for (const devField of def.devFields) {
        offset += devField.size;
      }

      if (foundCourseName && !courseName) {
        courseName = foundCourseName;
      }

      if (
        def.globalMesgNum === 20 &&
        lat !== null &&
        lng !== null &&
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        lat >= -90 &&
        lat <= 90 &&
        lng >= -180 &&
        lng <= 180 &&
        !(Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001)
      ) {
        const finalAlt = enhancedAlt ?? alt;
        rawPoints.push({
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          elevation:
            finalAlt !== null && Number.isFinite(finalAlt) && finalAlt > -500 && finalAlt < 9000
              ? Math.round(finalAlt)
              : undefined,
        });
      }
    }
  }

  if (rawPoints.length < 2) {
    throw new Error('O arquivo .FIT não contém pontos GPS válidos suficientes (mínimo 2).');
  }

  const maxPoints = 120;
  let waypoints = rawPoints;
  if (rawPoints.length > maxPoints) {
    const step = (rawPoints.length - 1) / (maxPoints - 1);
    waypoints = [];
    for (let i = 0; i < maxPoints; i++) {
      waypoints.push(rawPoints[Math.round(i * step)]);
    }
  }

  return {
    name: courseName || fallbackName,
    waypoints,
  };
}

export async function parseRouteFile(file: File): Promise<{ name: string; waypoints: RouteWaypoint[]; format: 'FIT' | 'GPX' }> {
  const lower = file.name.toLowerCase();
  const baseName = file.name.replace(/\.(gpx|fit|xml)$/i, '').trim() || 'Rota importada';

  if (lower.endsWith('.fit')) {
    const buffer = await file.arrayBuffer();
    const parsed = parseFitBuffer(buffer, baseName);
    return { ...parsed, format: 'FIT' };
  }

  if (lower.endsWith('.gpx') || lower.endsWith('.xml')) {
    const { parseGpxFile } = await import('./gpx');
    const text = await file.text();
    const parsed = parseGpxFile(text);
    return { ...parsed, name: parsed.name || baseName, format: 'GPX' };
  }

  // Fallback sniff by binary header ".FIT"
  const buffer = await file.arrayBuffer();
  if (buffer.byteLength >= 12) {
    const view = new DataView(buffer);
    const sig = String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11));
    if (sig === '.FIT') {
      const parsed = parseFitBuffer(buffer, baseName);
      return { ...parsed, format: 'FIT' };
    }
  }

  throw new Error('Formato não suportado. Envie um arquivo .FIT ou .GPX.');
}
