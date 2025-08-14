'use client'
import { cellsToMultiPolygon, polygonToCells } from 'h3-js'
import maplibregl from 'maplibre-gl'

export async function loadChina(map: maplibregl.Map): Promise<void> {
    // 世界陆地
    if (!map.getSource('world-land')) {
        const worldLand = await fetch('https://geojson.xyz/naturalearth-3.3.0/ne_50m_land.geojson').then(r => r.json())
        map.addSource('world-land', { type: 'geojson', data: worldLand })
        map.addLayer({ id: 'world-land-fill', type: 'fill', source: 'world-land', paint: { 'fill-color': '#0a2030', 'fill-opacity': 0.7 } })
    }

    // 中国边界
    if (!map.getSource('china')) {
        const china = await fetch('https://geo.datav.aliyun.com/areas_v3/bound/100000_full.json').then(r => r.json())
        map.addSource('china', { type: 'geojson', data: china })
        map.addLayer({ id: 'china-fill', type: 'fill', source: 'china', paint: { 'fill-color': '#0b2b46', 'fill-opacity': 0.6 } })
        map.addLayer({ id: 'china-province-border', type: 'line', source: 'china', paint: { 'line-color': '#1f9bd2', 'line-width': 0.8, 'line-opacity': 0.7 } })
    }

    if (!map.getSource('china-national')) {
        const chinaNational = await fetch('https://geo.datav.aliyun.com/areas_v3/bound/100000.json').then(r => r.json())
        map.addSource('china-national', { type: 'geojson', data: chinaNational })
        map.addLayer({ id: 'china-outer-glow', type: 'line', source: 'china-national', paint: { 'line-color': '#6bdcff', 'line-width': 14, 'line-opacity': 0.12, 'line-blur': 6 } })
        map.addLayer({ id: 'china-mid-glow', type: 'line', source: 'china-national', paint: { 'line-color': '#6bdcff', 'line-width': 9, 'line-opacity': 0.18, 'line-blur': 4 } })
        map.addLayer({ id: 'china-border-glow', type: 'line', source: 'china-national', paint: { 'line-color': '#6bdcff', 'line-width': 6, 'line-opacity': 0.22, 'line-blur': 2 } })
        map.addLayer({ id: 'china-shadow', type: 'line', source: 'china-national', paint: { 'line-color': '#001623', 'line-width': 6, 'line-opacity': 0.35, 'line-blur': 2, 'line-translate': [2, 2] } })
        map.addLayer({ id: 'china-border', type: 'line', source: 'china-national', paint: { 'line-color': '#8fe3ff', 'line-width': 1.6 } })
    }
}

export async function loadAndCenterShanghai(map: maplibregl.Map): Promise<void> {
    const res = await fetch('https://geo.datav.aliyun.com/areas_v3/bound/310000_full.json')
    const shanghai = await res.json()
    if (!map.getSource('shanghai')) {
        map.addSource('shanghai', { type: 'geojson', data: shanghai, promoteId: 'adcode' })
    }
    const ensureLayer = (id: string, layer: any, beforeId?: string) => {
        if (!map.getLayer(id)) map.addLayer({ id, ...layer }, beforeId as any)
    }
    ensureLayer('shanghai-fill', { type: 'fill', source: 'shanghai', paint: { 'fill-color': '#0c3d5a', 'fill-opacity': 0.8 } })
    ensureLayer('shanghai-outer-glow', { type: 'line', source: 'shanghai', paint: { 'line-color': '#00f3ff', 'line-width': 16, 'line-opacity': 0.22, 'line-blur': 8 } })
    ensureLayer('shanghai-hover-fill', { type: 'fill', source: 'shanghai', paint: { 'fill-color': '#18c7ff', 'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.25, 0] } }, 'shanghai-outer-glow')
    ensureLayer('shanghai-mid-glow', { type: 'line', source: 'shanghai', paint: { 'line-color': '#00f3ff', 'line-width': 11, 'line-opacity': 0.28, 'line-blur': 5 } })
    ensureLayer('shanghai-border-glow', { type: 'line', source: 'shanghai', paint: { 'line-color': '#00f3ff', 'line-width': 8, 'line-opacity': 0.35, 'line-blur': 2 } })
    ensureLayer('shanghai-shadow', { type: 'line', source: 'shanghai', paint: { 'line-color': '#001623', 'line-width': 8, 'line-opacity': 0.4, 'line-blur': 2, 'line-translate': [2, 2] } })
    ensureLayer('shanghai-border', { type: 'line', source: 'shanghai', paint: { 'line-color': '#7ce8ff', 'line-width': 2 } })

    // hover 交互由调用方在 page 层绑定，避免在工具函数内持有状态

    // 去重区名标注
    if (!map.getSource('sh-labels')) {
        const groups = new Map<string, maplibregl.LngLatBounds>()
        const getName = (p: any): string => p?.name || p?.name_zh || p?.NAME || p?.fullname || ''
        const extendBounds = (b: maplibregl.LngLatBounds, coords: any): void => {
            if (typeof coords[0] === 'number') b.extend(coords as [number, number])
            else coords.forEach((c: any) => extendBounds(b, c))
        }
        shanghai.features.forEach((f: any) => {
            const name = getName(f.properties)
            if (!name) return
            const b = groups.get(name) || new maplibregl.LngLatBounds()
            extendBounds(b, f.geometry.coordinates)
            groups.set(name, b)
        })
        const features: any[] = []
        groups.forEach((b, name) => {
            const c = b.getCenter()
            features.push({ type: 'Feature', properties: { name }, geometry: { type: 'Point', coordinates: [c.lng, c.lat] } })
        })
        map.addSource('sh-labels', { type: 'geojson', data: { type: 'FeatureCollection', features } })
        map.addLayer({
            id: 'sh-labels', type: 'symbol', source: 'sh-labels',
            layout: { 'text-field': ['get', 'name'], 'text-size': ['interpolate', ['linear'], ['zoom'], 4, 10, 8, 14], 'text-font': ['Noto Sans Regular'], 'text-allow-overlap': false, 'text-offset': [0, 0.3] },
            paint: { 'text-color': '#bff2ff', 'text-halo-color': '#001a2b', 'text-halo-width': 1.6, 'text-halo-blur': 0.4 },
        })
    }

    // 缩放到上海范围
    const bounds = new maplibregl.LngLatBounds()
    const extend = (coords: any): void => { if (typeof coords[0] === 'number') bounds.extend(coords as [number, number]); else coords.forEach(extend) }
    if (shanghai.type === 'FeatureCollection') shanghai.features.forEach((f: any) => extend(f.geometry.coordinates))
    else if (shanghai.type === 'Feature') extend(shanghai.geometry.coordinates)
    else extend(shanghai.coordinates)
    map.fitBounds(bounds, { padding: 40 })
}

export function bindShanghaiHover(
    map: maplibregl.Map,
    getHoveredId: () => string | number | null,
    setHoveredId: (id: string | number | null) => void,
    options?: { layerId?: string; sourceId?: string }
): void {
    const layerId = options?.layerId ?? 'shanghai-fill'
    const sourceId = options?.sourceId ?? 'shanghai'

    map.on('mouseenter', layerId, () => {
        map.getCanvas().style.cursor = 'pointer'
    })

    map.on('mouseleave', layerId, () => {
        map.getCanvas().style.cursor = ''
        const prev = getHoveredId()
        if (prev !== null) {
            map.setFeatureState({ source: sourceId, id: prev }, { hover: false })
            setHoveredId(null)
        }
    })

    map.on('mousemove', layerId, (e: any) => {
        const feature = e?.features && e.features[0]
        const id = feature?.id as string | number | undefined
        if (id === undefined) return

        const prev = getHoveredId()
        if (prev !== null && prev !== id) {
            map.setFeatureState({ source: sourceId, id: prev }, { hover: false })
        }
        setHoveredId(id)
        map.setFeatureState({ source: sourceId, id }, { hover: true })
    })
}

export async function addShanghaiH3(
    map: maplibregl.Map,
    resolution = 10,
    cellColor?: (h3Index: string, index: number) => string
): Promise<void> {
    // 获取上海多边形（若未加载）
    let shanghai: any
    const src = map.getSource('shanghai') as maplibregl.GeoJSONSource | undefined
    if (src && (src as any)._data) {
        shanghai = (src as any)._data
    } else {
        shanghai = await fetch('https://geo.datav.aliyun.com/areas_v3/bound/310000_full.json').then(r => r.json())
    }

    // 生成 H3 cell 集合（输入需要经纬度为 [lat,lng]）
    const polygonsLatLng: any[] = []
    const pushRings = (rings: any[]) => {
        const main = rings[0].map((p: number[]) => [p[1], p[0]])
        const holes = rings.slice(1).map((ring: any[]) => ring.map(p => [p[1], p[0]]))
        polygonsLatLng.push([main, ...holes])
    }
    if (shanghai.type === 'FeatureCollection') shanghai.features.forEach((f: any) => f.geometry.type === 'Polygon' ? pushRings(f.geometry.coordinates) : f.geometry.coordinates.forEach(pushRings))
    else if (shanghai.type === 'Feature') shanghai.geometry.type === 'Polygon' ? pushRings(shanghai.geometry.coordinates) : shanghai.geometry.coordinates.forEach(pushRings)
    else shanghai.type === 'Polygon' ? pushRings(shanghai.coordinates) : shanghai.coordinates.forEach(pushRings)

    const cells = new Set<string>()
    polygonsLatLng.forEach(poly => {
        polygonToCells(poly, resolution).forEach((h: string) => cells.add(h))
    })


    // 为每个 H3 单元创建独立的 Polygon，支持自定义颜色
    const features: any[] = []
    Array.from(cells).forEach((h, i) => {
        const poly = cellsToMultiPolygon([h], true)[0][0]
        features.push({
            type: 'Feature',
            properties: { h3: h, color: cellColor ? cellColor(h, i) : '#1bd1ff' },
            geometry: { type: 'Polygon', coordinates: [poly] },
        })
    })

    const sourceId = `shanghai-h3-${resolution}`
    if (map.getSource(sourceId)) {
        (map.getSource(sourceId) as maplibregl.GeoJSONSource).setData({ type: 'FeatureCollection', features })
    } else {
        map.addSource(sourceId, { type: 'geojson', data: { type: 'FeatureCollection', features } })
    }
    const layerId = `shanghai-h3-fill-${resolution}`
    if (!map.getLayer(layerId)) {
        map.addLayer({
            id: layerId,
            type: 'fill',
            source: sourceId,
            paint: {
                'fill-color': ['coalesce', ['get', 'color'], '#1bd1ff'],
                'fill-opacity': 0.35,
                'fill-outline-color': '#2be2ff'
            }
        }, map.getLayer('shanghai-border') ? 'shanghai-border' : undefined)
    }
}

export function zoomCenterShanghai(shanghai: any, map: maplibregl.Map): void {
    const bounds = new maplibregl.LngLatBounds()
    const extend = (coords: any): void => { if (typeof coords[0] === 'number') bounds.extend(coords as [number, number]); else coords.forEach(extend) }
    if (shanghai.type === 'FeatureCollection') shanghai.features.forEach((f: any) => extend(f.geometry.coordinates))
    else if (shanghai.type === 'Feature') extend(shanghai.geometry.coordinates)
    else extend(shanghai.coordinates)
    map.fitBounds(bounds, { padding: 40 })
} 