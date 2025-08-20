import { polygonToCells } from 'h3-js';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_RESOLUTION = 6;

function parseResolutionFromArgs(argv) {
    const args = Array.isArray(argv) ? argv.slice(2) : [];
    const tryParse = (val) => {
        const n = Number.parseInt(String(val), 10);
        if (Number.isFinite(n) && n >= 0 && n <= 15) return n;
        return undefined;
    };
    for (let i = 0; i < args.length; i += 1) {
        const a = args[i];
        if (a === '-r' || a === '--res' || a === '--resolution') {
            const v = args[i + 1];
            const parsed = tryParse(v);
            if (parsed !== undefined) return parsed;
        }
        if (a.startsWith('-r=') || a.startsWith('--res=') || a.startsWith('--resolution=')) {
            const [, v] = a.split('=');
            const parsed = tryParse(v);
            if (parsed !== undefined) return parsed;
        }
        // Allow bare number arg
        const asNum = tryParse(a);
        if (asNum !== undefined) return asNum;
    }
    return DEFAULT_RESOLUTION;
}

function readShanghaiGeoJSON() {
    const geojsonPath = path.resolve(__dirname, '../public/geo-data/310000_full.json');
    const text = fs.readFileSync(geojsonPath, 'utf-8');
    return JSON.parse(text);
}

function featureToPolygons(feature) {
    const geometry = feature.geometry;
    if (!geometry) return [];
    if (geometry.type === 'Polygon') {
        return [geometry.coordinates];
    }
    if (geometry.type === 'MultiPolygon') {
        return geometry.coordinates;
    }
    return [];
}

function computeDistrictH3(feature, resolution = 6) {
    const polygons = featureToPolygons(feature);
    const hset = new Set();
    for (const poly of polygons) {
        // h3-js expects GeoJSON ring format when isGeoJson=true
        const cells = polygonToCells(poly, resolution, true);
        for (const h of cells) hset.add(h);
    }
    return Array.from(hset);
}

function main() {
    const resolution = parseResolutionFromArgs(process.argv);
    const gj = readShanghaiGeoJSON();
    const features = Array.isArray(gj.features) ? gj.features : [];
    // Aggregate by district/county name, excluding top-level municipality entries
    const nameToSet = new Map();
    for (const f of features) {
        const rawName = f?.properties?.NAME ?? f?.properties?.name ?? f?.properties?.Name ?? f.id ?? 'UNKNOWN';
        const name = String(rawName).trim();
        // Prefer explicit level check when available, fallback to name suffix
        const level = f?.properties?.level;
        const isDistrictLevel = level === 'district';
        const isDistrictName = name.endsWith('区') || name.endsWith('县') || name.endsWith('新区');
        const isDistrict = isDistrictLevel || isDistrictName;
        if (!isDistrict || name === '上海市') continue;
        const cells = computeDistrictH3(f, resolution);
        if (cells.length === 0) continue;
        if (!nameToSet.has(name)) nameToSet.set(name, new Set());
        const set = nameToSet.get(name);
        for (const h of cells) set.add(h);
    }

    // Build sorted result
    const districts = Array.from(nameToSet.entries())
        .map(([name, set]) => ({ name, h3: Array.from(set) }))
        .sort((a, b) => a.name.localeCompare(b.name, 'zh-Hans-CN'));

    // Ensure output directory
    const outDir = path.resolve(__dirname, './output');
    fs.mkdirSync(outDir, { recursive: true });

    // // Write JSON and TXT files
    // const jsonPath = path.join(outDir, `shanghai-h3-res${resolution}.json`);
    // const txtPath = path.join(outDir, `shanghai-h3-res${resolution}.txt`);
    // fs.writeFileSync(jsonPath, JSON.stringify(districts, null, 2), 'utf-8');
    // const txt = districts
    //     .map((d) => `## ${d.name} (count=${d.h3.length})\n${d.h3.join(',')}`)
    //     .join('\n\n');
    // fs.writeFileSync(txtPath, txt, 'utf-8');

    // Build and write h3Index -> district name mapping
    const h3ToDistrict = {};
    for (const d of districts) {
        for (const h of d.h3) {
            if (h3ToDistrict[h] === undefined) {
                h3ToDistrict[h] = d.name;
            }
        }
    }
    const mapPath = path.join(outDir, `shanghai-h3-index-to-district-res${resolution}.json`);
    fs.writeFileSync(mapPath, JSON.stringify(h3ToDistrict, null, 2), 'utf-8');

    // // Print concise summary and detailed lists to console
    // console.log(`# Shanghai districts H3 (res=${resolution}). District count: ${districts.length}`);
    // for (const d of districts) {
    //     console.log(`\n## ${d.name} (count=${d.h3.length})`);
    //     console.log(d.h3.join(','));
    // }
    // console.log(`\nWritten to: ${path.relative(process.cwd(), jsonPath)} and ${path.relative(process.cwd(), txtPath)}`);
    // console.log(`Mapping written to: ${path.relative(process.cwd(), mapPath)}`);
}

main();

