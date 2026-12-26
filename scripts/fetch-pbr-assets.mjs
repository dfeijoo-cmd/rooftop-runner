#!/usr/bin/env node
/**
 * Reproducible CC0 PBR & HDRI asset fetcher for Rooftop Runner.
 * Queries the public Poly Haven API (https://api.polyhaven.com/) to download:
 *   - 1 photographic HDRI sky dome -> public/assets/env/sky.hdr (2k/1k .hdr)
 *   - 4 real 1k JPEG PBR texture sets (Diffuse, nor_gl, Rough) ->
 *       public/assets/textures/{asphalt,concrete,metal,brick}/{diff,nor,rough}.jpg
 *
 * Every file is validated (> 10 KB, valid binary header, textures <= 1 MB each,
 * total public/assets/ payload < 15 MB) so the APK stays fast and 100% offline.
 */

import { mkdir, writeFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const ASSETS_DIR = path.join(ROOT_DIR, 'public', 'assets');

const API_BASE = 'https://api.polyhaven.com';
const REQUEST_HEADERS = {
  'User-Agent': 'rooftop-runner-pbr-fetcher/1.0 (CC0 offline asset pack)'
};

const MIN_FILE_BYTES = 10 * 1024; // 10 KB
const MAX_TEXTURE_BYTES = 1024 * 1024; // 1 MB per texture JPEG
const MAX_TOTAL_BYTES = 15 * 1024 * 1024; // 15 MB total budget

const HDRI_CANDIDATES = [
  'kloofendal_48d_partly_cloudy_puresky',
  'industrial_sunset_02_puresky',
  'evening_road_01_puresky',
  'belfast_sunset_puresky'
];

const TEXTURE_SLOTS = [
  {
    slot: 'asphalt',
    preferred: ['asphalt_04', 'asphalt_06', 'asphalt_03', 'asphalt_02'],
    keywords: ['asphalt']
  },
  {
    slot: 'concrete',
    preferred: ['concrete_floor_02', 'concrete_wall_004', 'concrete_floor_worn_001', 'concrete_pavement'],
    keywords: ['concrete_floor', 'concrete_wall', 'concrete']
  },
  {
    slot: 'metal',
    preferred: ['metal_plate', 'corrugated_iron_02', 'metal_plate_02', 'corrugated_iron_03'],
    keywords: ['metal_plate', 'corrugated_iron', 'metal']
  },
  {
    slot: 'brick',
    preferred: ['brown_brick_02', 'brick_wall_001', 'red_brick_03', 'red_brick'],
    keywords: ['brown_brick', 'dark_brick', 'brick_wall', 'red_brick', 'brick']
  }
];

async function fetchJson(url) {
  const res = await fetch(url, { headers: REQUEST_HEADERS });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} fetching ${url}`);
  }
  return res.json();
}

function isLikelyHtml(buf) {
  const prefix = buf.subarray(0, 64).toString('utf8').trimStart().toLowerCase();
  return prefix.startsWith('<!doctype') || prefix.startsWith('<html') || prefix.startsWith('<head');
}

function validateHeader(buf, kind, filePath) {
  if (buf.length <= MIN_FILE_BYTES) {
    throw new Error(`File too small (${buf.length} bytes <= ${MIN_FILE_BYTES}): ${filePath}`);
  }
  if (isLikelyHtml(buf)) {
    throw new Error(`Received HTML error payload instead of binary asset: ${filePath}`);
  }
  if (kind === 'hdr') {
    const sig = buf.subarray(0, 12).toString('ascii');
    if (!sig.startsWith('#?RADIANCE') && !sig.startsWith('#?RGBE')) {
      throw new Error(`Invalid Radiance HDR header (${JSON.stringify(sig)}) in ${filePath}`);
    }
  } else if (kind === 'jpg') {
    if (buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) {
      throw new Error(`Invalid JPEG header in ${filePath}`);
    }
    if (buf.length > MAX_TEXTURE_BYTES) {
      throw new Error(`Texture exceeds 1 MB (${buf.length} bytes): ${filePath}`);
    }
  }
}

async function downloadBinary(url, outPath, kind) {
  const res = await fetch(url, { headers: REQUEST_HEADERS });
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} downloading ${url}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  validateHeader(buf, kind, outPath);
  await mkdir(path.dirname(outPath), { recursive: true });
  await writeFile(outPath, buf);
  return buf.length;
}

async function selectAndDownloadHdri(hdriCatalog) {
  const catalogIds = Object.keys(hdriCatalog);
  const dynamicFallbacks = catalogIds.filter((id) => {
    const cats = hdriCatalog[id]?.categories ?? [];
    return cats.includes('skies') && (cats.includes('sunrise-sunset') || cats.includes('partly cloudy'));
  });
  const candidates = [...new Set([...HDRI_CANDIDATES, ...dynamicFallbacks])].filter(
    (id) => Boolean(hdriCatalog[id])
  );

  for (const id of candidates) {
    const files = await fetchJson(`${API_BASE}/files/${id}`);
    const entry2k = files?.hdri?.['2k']?.hdr;
    const entry1k = files?.hdri?.['1k']?.hdr;
    const chosen =
      entry2k && entry2k.url && entry2k.size <= 6.5 * 1024 * 1024
        ? { res: '2k', ...entry2k }
        : entry1k && entry1k.url
          ? { res: '1k', ...entry1k }
          : null;

    if (!chosen) continue;

    const outPath = path.join(ASSETS_DIR, 'env', 'sky.hdr');
    const bytes = await downloadBinary(chosen.url, outPath, 'hdr');
    return { id, res: chosen.res, bytes, outPath };
  }

  throw new Error('Could not find a valid Poly Haven HDRI (.hdr) in 1k/2k resolution.');
}

async function selectAndDownloadTextureSlot(slotDef, textureCatalog) {
  const catalogIds = Object.keys(textureCatalog);
  const dynamicMatches = catalogIds.filter((id) =>
    slotDef.keywords.some((kw) => id.toLowerCase().includes(kw))
  );
  const candidates = [...new Set([...slotDef.preferred, ...dynamicMatches])].filter(
    (id) => Boolean(textureCatalog[id])
  );

  for (const id of candidates) {
    const files = await fetchJson(`${API_BASE}/files/${id}`);
    const diff = files?.Diffuse?.['1k']?.jpg;
    const nor = files?.nor_gl?.['1k']?.jpg;
    const rough = files?.Rough?.['1k']?.jpg;

    if (!diff?.url || !nor?.url || !rough?.url) continue;
    if (
      diff.size > MAX_TEXTURE_BYTES ||
      nor.size > MAX_TEXTURE_BYTES ||
      rough.size > MAX_TEXTURE_BYTES
    ) {
      continue;
    }

    const slotDir = path.join(ASSETS_DIR, 'textures', slotDef.slot);
    const [diffBytes, norBytes, roughBytes] = await Promise.all([
      downloadBinary(diff.url, path.join(slotDir, 'diff.jpg'), 'jpg'),
      downloadBinary(nor.url, path.join(slotDir, 'nor.jpg'), 'jpg'),
      downloadBinary(rough.url, path.join(slotDir, 'rough.jpg'), 'jpg')
    ]);

    return {
      slot: slotDef.slot,
      id,
      files: {
        'diff.jpg': diffBytes,
        'nor.jpg': norBytes,
        'rough.jpg': roughBytes
      },
      totalBytes: diffBytes + norBytes + roughBytes
    };
  }

  throw new Error(`No valid <=1MB 1k PBR texture set found on Poly Haven for slot "${slotDef.slot}".`);
}

function formatSize(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

async function main() {
  console.log('Querying Poly Haven CC0 catalogs...');
  const [hdriCatalog, textureCatalog] = await Promise.all([
    fetchJson(`${API_BASE}/assets?t=hdris`),
    fetchJson(`${API_BASE}/assets?t=textures`)
  ]);

  const hdri = await selectAndDownloadHdri(hdriCatalog);
  console.log(`[HDRI]     ${hdri.id} (${hdri.res}) -> public/assets/env/sky.hdr (${formatSize(hdri.bytes)})`);

  let totalBytes = hdri.bytes;
  for (const slotDef of TEXTURE_SLOTS) {
    const result = await selectAndDownloadTextureSlot(slotDef, textureCatalog);
    totalBytes += result.totalBytes;
    const summary = Object.entries(result.files)
      .map(([name, sz]) => `${name}=${formatSize(sz)}`)
      .join(', ');
    console.log(`[TEXTURE]  ${result.slot.padEnd(8)} <- ${result.id} (${summary})`);
  }

  // Sanity stat check on sky.hdr
  const skyStat = await stat(hdri.outPath);
  if (skyStat.size <= MIN_FILE_BYTES) {
    throw new Error('sky.hdr failed final stat validation.');
  }
  if (totalBytes > MAX_TOTAL_BYTES) {
    throw new Error(
      `Total downloaded asset pack (${formatSize(totalBytes)}) exceeds budget (${formatSize(MAX_TOTAL_BYTES)}).`
    );
  }

  console.log(`\nDone! Total CC0 asset pack size: ${formatSize(totalBytes)} (budget < 15.00 MB).`);
}

main().catch((err) => {
  console.error('Asset fetch failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
