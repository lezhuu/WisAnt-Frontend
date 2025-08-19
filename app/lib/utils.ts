'use client'
import { cellsToMultiPolygon, cellToLatLng, polygonToCells } from 'h3-js'
import maplibregl from 'maplibre-gl'
import { DrawHeatMapData } from './types'

export async function loadChina(map: maplibregl.Map): Promise<void> {
    // 世界陆地
    if (!map.getSource('world-land')) {
        const worldLand = await fetch('/geo-data/ne_50m_land.geojson').then(r => r.json())
        map.addSource('world-land', { type: 'geojson', data: worldLand })
        map.addLayer({ id: 'world-land-fill', type: 'fill', source: 'world-land', paint: { 'fill-color': '#0a2030', 'fill-opacity': 0.99 } })
    }

    // 中国边界
    let chinaData: any = null
    if (!map.getSource('china')) {
        const china = await fetch('/geo-data/100000_full.json').then(r => r.json())
        chinaData = china
        map.addSource('china', { type: 'geojson', data: china })
        map.addLayer({ id: 'china-fill', type: 'fill', source: 'china', paint: { 'fill-color': '#0b2b46', 'fill-opacity': 0.6 } })
        map.addLayer({ id: 'china-province-border', type: 'line', source: 'china', paint: { 'line-color': '#1f9bd2', 'line-width': 0.8, 'line-opacity': 0.7 } })
    }

    if (!map.getSource('china-national')) {
        const chinaNational = await fetch('/geo-data/100000.json').then(r => r.json())
        map.addSource('china-national', { type: 'geojson', data: chinaNational })
        map.addLayer({ id: 'china-outer-glow', type: 'line', source: 'china-national', paint: { 'line-color': '#6bdcff', 'line-width': 14, 'line-opacity': 0.12, 'line-blur': 6 } })
        map.addLayer({ id: 'china-mid-glow', type: 'line', source: 'china-national', paint: { 'line-color': '#6bdcff', 'line-width': 9, 'line-opacity': 0.18, 'line-blur': 4 } })
        map.addLayer({ id: 'china-border-glow', type: 'line', source: 'china-national', paint: { 'line-color': '#6bdcff', 'line-width': 6, 'line-opacity': 0.22, 'line-blur': 2 } })
        map.addLayer({ id: 'china-shadow', type: 'line', source: 'china-national', paint: { 'line-color': '#001623', 'line-width': 6, 'line-opacity': 0.35, 'line-blur': 2, 'line-translate': [2, 2] } })
        map.addLayer({ id: 'china-border', type: 'line', source: 'china-national', paint: { 'line-color': '#8fe3ff', 'line-width': 1.6 } })
    }

    // 居中到中国范围
    try {
        let data: any = chinaData
        if (!data) {
            const chinaSrc = map.getSource('china') as maplibregl.GeoJSONSource | undefined
            if (chinaSrc && (chinaSrc as any)._data) data = (chinaSrc as any)._data
        }
        if (data) {
            const bounds = new maplibregl.LngLatBounds()
            const extend = (coords: any): void => {
                if (typeof coords?.[0] === 'number') bounds.extend(coords as [number, number])
                else if (Array.isArray(coords)) coords.forEach(extend)
            }
            if (data.type === 'FeatureCollection') data.features.forEach((f: any) => extend(f.geometry.coordinates))
            else if (data.type === 'Feature') extend(data.geometry.coordinates)
            else extend(data.coordinates)
            if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 40 })
        }
    } catch {
        // no-op
    }
}

export async function loadAndCenterShanghai(map: maplibregl.Map): Promise<void> {
    const res = await fetch('/geo-data/310000_full.json')
    const shanghai = await res.json()
    if (!map.getSource('shanghai')) {
        map.addSource('shanghai', { type: 'geojson', data: shanghai, promoteId: 'adcode' })
    }
    const ensureLayer = (id: string, layer: any, beforeId?: string) => {
        if (!map.getLayer(id)) map.addLayer({ id, ...layer }, beforeId as any)
    }
    ensureLayer('shanghai-fill', { type: 'fill', source: 'shanghai', paint: { 'fill-color': '#0c3d5a', 'fill-opacity': 0.8 } })
    // ensureLayer('shanghai-outer-glow', { type: 'line', source: 'shanghai', paint: { 'line-color': '#00f3ff', 'line-width': 16, 'line-opacity': 0.22, 'line-blur': 8 } })
    // ensureLayer('shanghai-hover-fill', { type: 'fill', source: 'shanghai', paint: { 'fill-color': '#18c7ff', 'fill-opacity': ['case', ['boolean', ['feature-state', 'hover'], false], 0.25, 0] } }, 'shanghai-outer-glow')
    ensureLayer('shanghai-mid-glow', { type: 'line', source: 'shanghai', paint: { 'line-color': '#00f3ff', 'line-width': 11, 'line-opacity': 0.28, 'line-blur': 5 } })
    ensureLayer('shanghai-border-glow', { type: 'line', source: 'shanghai', paint: { 'line-color': '#00f3ff', 'line-width': 8, 'line-opacity': 0.35, 'line-blur': 2 } })
    ensureLayer('shanghai-shadow', { type: 'line', source: 'shanghai', paint: { 'line-color': '#001623', 'line-width': 8, 'line-opacity': 0.4, 'line-blur': 2, 'line-translate': [2, 2] } })
    ensureLayer('shanghai-border', { type: 'line', source: 'shanghai', paint: { 'line-color': '#7ce8ff', 'line-width': 2 } })

    // hover 交互由调用方在 page 层绑定，避免在工具函数内持有状态

    // 若热力图层已存在，在上海边界线加载完成后，确保其在上海边界线之上
    try {
        if (map.getLayer('heatmap-h3-8-fill')) map.moveLayer('heatmap-h3-8-fill')
    } catch { /* no-op */ }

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

/**
 * 在对话框停靠到右侧时，将中国区域 fitBounds 到左侧空白区域内，避免被遮挡。
 */
export function fitChinaToLeftArea(
    map: maplibregl.Map,
    options?: { rightPanelVw?: number; rightMarginPx?: number; basePaddingPx?: number; durationMs?: number; maxZoom?: number }
): void {
    try {
        const rightPanelVw = options?.rightPanelVw ?? 30; // ChatWidget 停靠宽度 30vw
        const rightMarginPx = options?.rightMarginPx ?? 16; // right-4
        const basePadding = options?.basePaddingPx ?? 40;
        const duration = options?.durationMs ?? 600;
        const maxZoom = options?.maxZoom ?? 5.5;

        const containerWidth = (map.getContainer() as HTMLElement).clientWidth || window.innerWidth;
        const rightPanelPx = Math.round((rightPanelVw / 100) * containerWidth) + rightMarginPx;

        // 优先从现有 source 读取数据，避免重复网络请求
        const chinaSrc = map.getSource('china') as maplibregl.GeoJSONSource | undefined;
        const data: any = chinaSrc && (chinaSrc as any)._data ? (chinaSrc as any)._data : null;

        if (data) {
            const bounds = new maplibregl.LngLatBounds();
            const extend = (coords: any): void => {
                if (typeof coords?.[0] === 'number') bounds.extend(coords as [number, number]);
                else if (Array.isArray(coords)) coords.forEach(extend);
            };
            if (data.type === 'FeatureCollection') data.features.forEach((f: any) => extend(f.geometry.coordinates));
            else if (data.type === 'Feature') extend(data.geometry.coordinates);
            else extend(data.coordinates);

            if (!bounds.isEmpty()) {
                map.fitBounds(bounds, {
                    padding: { left: basePadding, right: basePadding + rightPanelPx, top: basePadding, bottom: basePadding } as any,
                    duration,
                    maxZoom,
                    easing: (t: number) => 1 - Math.pow(1 - t, 3),
                } as any);
                return;
            }
        }

        // 兜底：若暂不可取到中国数据，则以当前中心进行右移偏移，腾出右侧空间
        const halfPanel = Math.round(rightPanelPx / 2);
        map.easeTo({ center: map.getCenter(), duration, offset: [halfPanel, 0] as any } as any);
    } catch {
        // no-op
    }
}

/**
 * 在对话框停靠到右侧时，将上海区域 fitBounds 到左侧空白区域内，避免被遮挡。
 */
export async function fitShanghaiToLeftArea(
    map: maplibregl.Map,
    options?: { rightPanelVw?: number; rightMarginPx?: number; basePaddingPx?: number; durationMs?: number; maxZoom?: number }
): Promise<void> {
    try {
        const rightPanelVw = options?.rightPanelVw ?? 30;
        const rightMarginPx = options?.rightMarginPx ?? 16;
        const basePadding = options?.basePaddingPx ?? 40;
        const duration = options?.durationMs ?? 600;
        const maxZoom = options?.maxZoom ?? 9.5;

        const containerWidth = (map.getContainer() as HTMLElement).clientWidth || window.innerWidth;
        const rightPanelPx = Math.round((rightPanelVw / 100) * containerWidth) + rightMarginPx;

        // 优先从现有 source 读取数据
        let shanghai: any = undefined;
        const src = map.getSource('shanghai') as maplibregl.GeoJSONSource | undefined;
        if (src && (src as any)._data) {
            shanghai = (src as any)._data;
        } else {
            const res = await fetch('/geo-data/310000_full.json');
            shanghai = await res.json();
        }

        const bounds = new maplibregl.LngLatBounds();
        const extend = (coords: any): void => {
            if (typeof coords?.[0] === 'number') bounds.extend(coords as [number, number]);
            else if (Array.isArray(coords)) coords.forEach(extend);
        };
        if (shanghai?.type === 'FeatureCollection') shanghai.features.forEach((f: any) => extend(f.geometry.coordinates));
        else if (shanghai?.type === 'Feature') extend(shanghai.geometry.coordinates);
        else if (shanghai) extend(shanghai.coordinates);

        if (!bounds.isEmpty()) {
            map.fitBounds(bounds, {
                padding: { left: basePadding, right: basePadding + rightPanelPx, top: basePadding, bottom: basePadding } as any,
                duration,
                maxZoom,
                easing: (t: number) => 1 - Math.pow(1 - t, 3),
            } as any);
            return;
        }

        const halfPanel = Math.round(rightPanelPx / 2);
        map.easeTo({ center: map.getCenter(), duration, offset: [halfPanel, 0] as any } as any);
    } catch {
        // no-op
    }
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

/**
 * 在给定 H3 单元中心位置绘制经过该点的纬线与经线。
 * 线段范围限定为当前视窗的左右/上下边界，避免整幅世界线段带来的视觉干扰。
 */
export function drawLatLonLinesAtH3Center(
    map: maplibregl.Map,
    h3Index: string,
    options?: { color?: string; width?: number; dash?: number[] }
): void {
    try {
        const [lat, lng] = cellToLatLng(h3Index)
        const bounds = map.getBounds()
        let west = bounds.getWest()
        let east = bounds.getEast()
        const south = bounds.getSouth()
        const north = bounds.getNorth()

        // 调整东西边界，使得中心经度在 [west, east] 区间内，处理世界复制/经度换算
        const normalizeLonWindow = (w: number, e: number, lon: number): { w: number; e: number } => {
            let ww = w
            let ee = e
            while (lon < ww) { ww -= 360; ee -= 360 }
            while (lon > ee) { ww += 360; ee += 360 }
            return { w: ww, e: ee }
        }
        const adj = normalizeLonWindow(west, east, lng)
        west = adj.w
        east = adj.e

        const sourceId = 'h3-center-latlon'
        const src = map.getSource(sourceId) as maplibregl.GeoJSONSource | undefined
        const existing = (src && (src as any)._data) ? (src as any)._data : { type: 'FeatureCollection', features: [] }
        const features: any[] = Array.isArray(existing.features) ? [...existing.features] : []

        // 构造唯一键，避免重复添加
        const toKey = (kind: 'parallel' | 'meridian', centerLat: number, centerLng: number): string => {
            return `${kind}:${centerLat.toFixed(12)},${centerLng.toFixed(12)}`
        }
        const existKeys = new Set<string>()
        for (const f of features) {
            const kind = f?.properties?.kind
            const cLat = f?.properties?.centerLat
            const cLng = f?.properties?.centerLng
            if ((kind === 'parallel' || kind === 'meridian') && typeof cLat === 'number' && typeof cLng === 'number') {
                existKeys.add(toKey(kind, cLat, cLng))
            }
        }

        const newParallel = {
            type: 'Feature',
            properties: { kind: 'parallel', lat, centerLat: lat, centerLng: lng },
            geometry: { type: 'LineString', coordinates: [[west, lat], [lng, lat], [east, lat]] }
        }
        const newMeridian = {
            type: 'Feature',
            properties: { kind: 'meridian', lng, centerLat: lat, centerLng: lng },
            geometry: { type: 'LineString', coordinates: [[lng, south], [lng, lat], [lng, north]] }
        }

        if (!existKeys.has(toKey('parallel', lat, lng))) features.push(newParallel)
        if (!existKeys.has(toKey('meridian', lat, lng))) features.push(newMeridian)

        const collection = { type: 'FeatureCollection', features } as any
        if (src) (src as maplibregl.GeoJSONSource).setData(collection)
        else map.addSource(sourceId, { type: 'geojson', data: collection })

        const layerId = 'h3-center-latlon-line'
        const color = options?.color ?? '#00f3ff'
        const width = options?.width ?? 2
        const dash = options?.dash
        if (!map.getLayer(layerId)) {
            map.addLayer({
                id: layerId,
                type: 'line',
                source: sourceId,
                layout: { 'line-cap': 'round', 'line-join': 'round' } as any,
                paint: {
                    'line-color': color,
                    'line-width': width,
                    'line-opacity': 0.9,
                    ...(dash ? { 'line-dasharray': dash } : {})
                } as any
            }, (map.getLayer('shanghai-border') ? 'shanghai-border' : undefined) as any)
        } else {
            map.setPaintProperty(layerId, 'line-color', color as any)
            map.setPaintProperty(layerId, 'line-width', width as any)
            map.setPaintProperty(layerId, 'line-opacity', 0.9 as any)
            if (dash) map.setPaintProperty(layerId, 'line-dasharray', dash as any)
        }
    } catch {
        // no-op
    }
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
        shanghai = await fetch('/geo-data/310000_full.json').then(r => r.json())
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

export function drawHeatMapOneRow(
    data: DrawHeatMapData[],
    year: number,
    month: number,
    map: maplibregl.Map,
    options?: { animate?: boolean; durationMs?: number; padForRightPanel?: { rightPanelVw?: number; rightMarginPx?: number; basePaddingPx?: number } }
): { minValue: number; maxValue: number } | null {
    // 2) 聚合：按 geo_index 汇总 value（优先 sales_amount，其次 trade_count，再次 customer_count）

    const valueByH3 = new Map<string, DrawHeatMapData[]>();
    for (const r of data) {
        const h3 = r.geo_index;
        valueByH3.set(h3, (valueByH3.get(h3) || []).concat(r));
    }
    if (valueByH3.size === 0) return null;

    // 3) 生成 GeoJSON Feature 集合
    let minValue = Infinity;
    let maxValue = -Infinity;
    const features: any[] = [];
    valueByH3.forEach((value, h3) => {
        const sales_amount = value.reduce((acc, curr) => acc + curr.sales_amount, 0);
        if (!Number.isFinite(sales_amount)) return;
        if (sales_amount < minValue) minValue = sales_amount;
        if (sales_amount > maxValue) maxValue = sales_amount;
        const poly = cellsToMultiPolygon([h3], true)[0][0];
        features.push({
            type: 'Feature',
            properties: { h3, value, year, month, sales_amount },
            geometry: { type: 'Polygon', coordinates: [poly] },
        });
    });



    // const s = "603698088959279103";
    // const n = BigInt(s);
    // const mask32 = BigInt("0xffffffff");
    // const lower = Number(n & mask32);
    // const upper = Number((n >> BigInt(32)) & mask32);
    // console.log(JSON.stringify({ lower, upper }))
    // const h3Hex = decimalToH3Hex('603698088959279103')
    // const [lat, lng] = cellToLatLng([lower, upper])
    // const h3 = latLngToCell(lat, lng, 6)
    // const splitH3 = splitLongToH3Index(lower, upper)
    // drawLatLonLinesAtH3Center(map, "863098207ffffff", { dash: [2, 2] })
    // console.log(h3, lat, lng, lower, upper, splitH3)


    if (!Number.isFinite(minValue) || !Number.isFinite(maxValue)) return null;
    if (minValue === maxValue) {
        minValue = 0;
    }

    const duration = options?.animate === false ? 0 : (options?.durationMs ?? 600)
    const sourceId = 'heatmap-h3-8'
    const layerId = 'heatmap-h3-8-fill'
    const baseOpacity = 0.8

    // 更新/添加数据源
    const collection = { type: 'FeatureCollection', features } as any
    if (map.getSource(sourceId)) {
        (map.getSource(sourceId) as maplibregl.GeoJSONSource).setData(collection)
    } else {
        map.addSource(sourceId, { type: 'geojson', data: collection })
    }

    // 颜色表达式
    const mid1Val = minValue + (maxValue - minValue) / 3
    const mid2Val = minValue + (maxValue - minValue) * (2 / 3)
    const fillColorExpr = [
        'interpolate', ['linear'], ['get', 'sales_amount'],
        minValue, '#92D050',
        mid1Val, '#FFFF00',
        mid2Val, '#FFC000',
        maxValue, '#C00000'
    ] as any


    // 确保图层存在
    if (!map.getLayer(layerId)) {
        map.addLayer({
            id: layerId,
            type: 'fill',
            source: sourceId,
            paint: {
                'fill-color': fillColorExpr,
                'fill-opacity': 0,
                'fill-outline-color': '#2be2ff',
                'fill-color-transition': { duration, delay: 0 },
                'fill-opacity-transition': { duration, delay: 0 }

            } as any
        })
    } else {
        map.setPaintProperty(layerId, 'fill-color', fillColorExpr)
        map.setPaintProperty(layerId, 'fill-outline-color', '#2be2ff')
    }

    // 保证热力图层在上海边界线之上（moveLayer 不传 beforeId 表示移动到最上层）
    try {
        if (map.getLayer('shanghai-border')) map.moveLayer(layerId)
    } catch { /* no-op */ }

    map.setPaintProperty(layerId, 'fill-opacity', baseOpacity as any)

    try {
        const bounds = new maplibregl.LngLatBounds();
        for (const f of features) {
            const coords = f.geometry.coordinates[0] as number[][];
            for (const c of coords) bounds.extend(c as [number, number]);
        }
        if (!bounds.isEmpty()) {
            const basePadding = options?.padForRightPanel?.basePaddingPx ?? 40;
            const panel = options?.padForRightPanel;
            let padding: any = basePadding;
            if (panel) {
                const rightPanelVw = panel.rightPanelVw ?? 30;
                const rightMarginPx = panel.rightMarginPx ?? 16;
                const containerWidth = (map.getContainer() as HTMLElement).clientWidth || window.innerWidth;
                const rightPanelPx = Math.round((rightPanelVw / 100) * containerWidth) + rightMarginPx;
                padding = { left: basePadding, right: basePadding + rightPanelPx, top: basePadding, bottom: basePadding } as any;
            }
            map.fitBounds(bounds, {
                padding,
                maxZoom: 10,
                duration,
                easing: (t: number) => 1 - Math.pow(1 - t, 3),
            } as any);
        }
    } catch { /* no-op */ }

    return { minValue, maxValue }
}

// 十进制（字符串或 BigInt）→ h3 十六进制字符串（小写、无 0x）
export function decimalToH3Hex(decimalIndex: string | bigint): string {
    const big = typeof decimalIndex === 'bigint' ? decimalIndex : BigInt(decimalIndex)
    const hex = big.toString(16).toLowerCase()
    // H3 索引的惯用表示长度为 15 位，不足时左侧补 0
    return hex.length < 15 ? hex.padStart(15, '0') : hex
}

// h3 十六进制字符串（无 0x）→ 十进制字符串
export function h3HexToDecimal(hexIndex: string): string {
    const normalized = hexIndex.startsWith('0x') ? hexIndex.slice(2) : hexIndex
    return BigInt('0x' + normalized.toLowerCase()).toString(10)
}