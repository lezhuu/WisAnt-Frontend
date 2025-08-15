'use client'
import { bindShanghaiHover, drawHeatMapOneRow, fitChinaToLeftArea, fitShanghaiToLeftArea, loadAndCenterShanghai, loadChina } from '@/app/lib/utils';
import ChatWidget from '@/components/chat-widget';
import {
    HoverCard,
    HoverCardContent
} from "@/components/ui/hover-card";
import { cn } from '@/lib/utils';
import maplibregl from 'maplibre-gl';
import MapboxDraw from 'maplibre-gl-draw';
import { useEffect, useRef, useState } from 'react';
import { DrawHeatMapData } from '../lib/types';

export default function ChinaMap() {
    const mapRef = useRef<HTMLDivElement>(null);
    const mapInstRef = useRef<maplibregl.Map | null>(null);
    const shanghaiGeoRef = useRef<any | null>(null);
    const shHoverBoundRef = useRef(false);
    const heatHoverBoundRef = useRef(false);
    const [hoverInfo, setHoverInfo] = useState<{
        x: number;
        y: number;
        lng: number;
        lat: number;
        value?: DrawHeatMapData[];
        year?: number;
        month?: number;
        h3?: string;
    } | null>(null);
    const hoveredIdRef = useRef<string | number | null>(null);
    const [timeline, setTimeline] = useState<{ year: number; month: number; rows: DrawHeatMapData[] }[]>([]);
    const [activeIndex, setActiveIndex] = useState<number>(-1);
    const [isChatDocked, setIsChatDocked] = useState<boolean>(false);
    const [heatRange, setHeatRange] = useState<{ min: number; max: number } | null>(null);

    useEffect(() => {
        const darkBlankStyle: maplibregl.StyleSpecification = {
            version: 8,
            sources: {},
            // 使用包含 CJK 的 glyphs，保证中文可显示
            glyphs: 'https://fonts.openmaptiles.org/{fontstack}/{range}.pbf',
            layers: [
                {
                    id: 'background',
                    type: 'background',
                    paint: { 'background-color': '#06121c' },
                },
            ],
        } as const;

        const map = new maplibregl.Map({
            container: mapRef.current!,
            style: darkBlankStyle,
            center: [104.0, 35.0],
            zoom: 3.5,
        });
        mapInstRef.current = map;

        const draw = new MapboxDraw({ displayControlsDefault: false, controls: { polygon: true, line_string: true, point: true, trash: true } });
        map.addControl(new maplibregl.NavigationControl(), 'top-right');
        map.addControl(draw as unknown as maplibregl.IControl, 'top-right');

        map.on('load', async () => {
            await loadChina(map)
            // // 绑定热力图 hover（在首次加载时即可绑定，图层不存在时不会显示）
            // ensureHeatmapHoverBound(map)
        });

        return () => map.remove();
    }, []);

    const ensureShanghaiHoverBound = (map: maplibregl.Map): void => {
        if (shHoverBoundRef.current) return;
        bindShanghaiHover(
            map,
            () => hoveredIdRef.current,
            (id) => { hoveredIdRef.current = id },
            { layerId: 'shanghai-fill', sourceId: 'shanghai' }
        );
        shHoverBoundRef.current = true;
    };

    const handleZoomShanghai = async (): Promise<void> => {
        if (!mapInstRef.current) return;
        await loadAndCenterShanghai(mapInstRef.current);
        ensureShanghaiHoverBound(mapInstRef.current);
        if (isChatDocked) {
            await fitShanghaiToLeftArea(mapInstRef.current, { rightPanelVw: 30, rightMarginPx: 16, basePaddingPx: 40, durationMs: 500, maxZoom: 8.8 });
        }
        // zoomCenterShanghai(shanghaiGeoRef.current, mapInstRef.current);
    };

    const ensureHeatmapHoverBound = (map: maplibregl.Map): void => {
        if (heatHoverBoundRef.current) return;
        const getHeatmapLayerIds = (): string[] => {
            const id = 'heatmap-h3-8-fill';
            return map.getLayer(id) ? [id] : [];
        };

        map.on('mousemove', (e: maplibregl.MapMouseEvent) => {
            const layerIds = getHeatmapLayerIds();
            if (layerIds.length === 0) {
                map.getCanvas().style.cursor = '';
                setHoverInfo(null);
                return;
            }
            const features = map.queryRenderedFeatures(e.point, { layers: layerIds });
            if (!features || features.length === 0) {
                map.getCanvas().style.cursor = '';
                setHoverInfo(null);
                return;
            }
            map.getCanvas().style.cursor = 'pointer';
            const f: any = features[0];
            const props = f?.properties || {};
            const h3 = props.h3 as string | undefined;
            const value = JSON.parse(props.value) as DrawHeatMapData[];
            setHoverInfo({
                x: (e.point as any).x,
                y: (e.point as any).y,
                lng: e.lngLat.lng,
                lat: e.lngLat.lat,
                value,
                h3,
            });
        });

        heatHoverBoundRef.current = true;
    };

    const drawHeatMap = async (data: DrawHeatMapData[]): Promise<void> => {
        if (!mapInstRef.current) return;
        if (!Array.isArray(data) || data.length === 0) return;
        await handleZoomShanghai();

        // 1) 按 (year, month) 分组并按时间排序
        const groupMap = new Map<string, { year: number; month: number; rows: DrawHeatMapData[] }>();
        for (const row of data) {
            if (typeof row?.year !== 'number' || typeof row?.month !== 'number') continue;
            const key = `${row.year}-${row.month}`;
            const g = groupMap.get(key) || { year: row.year, month: row.month, rows: [] };
            g.rows.push(row);
            groupMap.set(key, g);
        }
        const groups = Array.from(groupMap.values()).sort((a, b) => a.year === b.year ? a.month - b.month : a.year - b.year);
        if (groups.length === 0) return;

        setTimeline(groups);
        const lastIndex = groups.length - 1;
        setActiveIndex(lastIndex);
        const last = groups[lastIndex];
        const range = drawHeatMapOneRow(last.rows, last.year, last.month, mapInstRef.current, { padForRightPanel: isChatDocked ? { rightPanelVw: 30, rightMarginPx: 16, basePaddingPx: 40 } : undefined });
        if (range) setHeatRange({ min: range.minValue, max: range.maxValue });
        // 确保 hover 可用（如果首次绑定时尚未有图层，这里再次确保）
        ensureHeatmapHoverBound(mapInstRef.current);
    }

    return (
        <div className="relative h-screen w-screen overflow-hidden bg-[#06121c]">
            <div ref={mapRef} className="absolute inset-0" />
            {/* 顶部左侧 Logo 与品牌名 */}
            <div className="absolute left-6 top-6 z-30 flex items-center gap-3 select-none">
                <img src="/images/logo.png" alt="Granula logo" className="h-8 w-8" />
                <span className="text-white/90 text-xl font-semibold tracking-wide">Granula</span>
            </div>

            <ChatWidget
                handleZoomShanghai={handleZoomShanghai}
                drawHeatMap={drawHeatMap}
                onDocked={() => {
                    setIsChatDocked(true);
                    if (mapInstRef.current) {
                        fitChinaToLeftArea(mapInstRef.current, { rightPanelVw: 30, rightMarginPx: 16, basePaddingPx: 40, durationMs: 500, maxZoom: 4.8 })
                    }
                }}
            />
            {timeline.length > 0 && (
                <div className="absolute bottom-6 left-[7vw] z-10">
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => {
                                if (activeIndex <= 0) return;
                                const idx = activeIndex - 1;
                                setActiveIndex(idx);
                                const g = timeline[idx];
                                if (mapInstRef.current) {
                                    const r = drawHeatMapOneRow(g.rows, g.year, g.month, mapInstRef.current, { animate: true, durationMs: 700, padForRightPanel: isChatDocked ? { rightPanelVw: 30, rightMarginPx: 16, basePaddingPx: 40 } : undefined });
                                    if (r) setHeatRange({ min: r.minValue, max: r.maxValue });
                                }
                            }}
                            className="rounded-md   px-2 py-1 text-xs "
                        >
                            <img src="/images/switch-left.png" alt="prev" className="h-4 w-4" />
                        </button>
                        <div className="w-[50vw] overflow-x-auto">
                            <div className="flex items-center rounded-md w-full relative justify-between">
                                <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-3 bg-white/10 rounded-md -z-10 "></div>
                                <div
                                    className="absolute left-0 top-1/2 -translate-y-1/2 h-3 bg-sky-500/35 rounded-md -z-10 transition-all duration-300"
                                    style={{ width: `${(timeline.length > 1 && activeIndex >= 0) ? (activeIndex / (timeline.length - 1)) * 100 : 0}%` }}
                                />

                                {timeline.map((g, idx) => (
                                    <button
                                        key={`${g.year}-${g.month}-${idx}`}
                                        onClick={() => {
                                            setActiveIndex(idx);
                                            if (mapInstRef.current) {
                                                const r = drawHeatMapOneRow(g.rows, g.year, g.month, mapInstRef.current, { animate: true, durationMs: 700, padForRightPanel: isChatDocked ? { rightPanelVw: 30, rightMarginPx: 16, basePaddingPx: 40 } : undefined });
                                                if (r) setHeatRange({ min: r.minValue, max: r.maxValue });
                                            }
                                        }}
                                        className={`flex flex-col items-center gap-1 group h-5 w-5 justify-center`}
                                        title={`${g.year}-${String(g.month).padStart(2, '0')}`}
                                    >
                                        <span
                                            className={cn(
                                                `h-2 w-2 rounded-full transition-all duration-300`,
                                                idx === activeIndex ? 'bg-white h-4 w-4 border-sky-300 border-1' : 'bg-white/40 group-hover:bg-white/70'
                                            )}
                                        />
                                        {/* <span className={`text-[10px] ${idx === activeIndex ? 'text-amber-200' : 'text-white/60'}`}>
                                            {g.year}.{String(g.month).padStart(2, '0')}
                                        </span> */}
                                    </button>
                                ))}
                            </div>
                        </div>
                        <button
                            onClick={() => {
                                if (activeIndex >= timeline.length - 1) return;
                                const idx = activeIndex + 1;
                                setActiveIndex(idx);
                                const g = timeline[idx];
                                if (mapInstRef.current) {
                                    const r = drawHeatMapOneRow(g.rows, g.year, g.month, mapInstRef.current, { animate: true, durationMs: 700, padForRightPanel: isChatDocked ? { rightPanelVw: 30, rightMarginPx: 16, basePaddingPx: 40 } : undefined });
                                    if (r) setHeatRange({ min: r.minValue, max: r.maxValue });
                                }
                            }}
                            className="rounded-md  px-2 py-1 text-xs "
                        >
                            <img src="/images/switch-right.png" alt="next" className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            )}

            {/* 左下角热力图图例 */}
            {heatRange && (
                <div className="absolute left-6 bottom-6 z-20 select-none">
                    <div className="flex items-end">
                        {/* 纵向颜色条 */}
                        <div className="h-40 w-2 rounded-sm "
                            style={{
                                background: 'linear-gradient(to bottom, #C00000, #FFC000 33%, #FFFF00 66%, #92D050)'
                            }}
                        />
                        {/* 刻度与数值（与颜色条严格对齐：顶/中/底） */}
                        <div className="relative h-40 w-20 text-[12px] text-white/80">
                            <div className="absolute left-0 top-0 flex items-center gap-2">
                                <span className="inline-block h-[1px] w-2 bg-white/60" />
                                <span>{Math.round(heatRange.max).toLocaleString()}</span>
                            </div>
                            <div className="absolute left-0 top-1/2 -translate-y-1/2 flex items-center gap-2">
                                <span className="inline-block h-[1px] w-2 bg-white/60" />
                                <span>{Math.round((heatRange.min + heatRange.max) / 2).toLocaleString()}</span>
                            </div>
                            <div className="absolute left-0 bottom-0 flex items-center gap-2">
                                <span className="inline-block h-[1px] w-2 bg-white/60" />
                                <span>{Math.round(heatRange.min).toLocaleString()}</span>
                            </div>
                        </div>
                    </div>
                    <div className="mt-1 text-[12px] text-white/70">销售额</div>
                </div>
            )}

            {/* 科技蓝光圈 */}
            <div
                aria-hidden
                className="pointer-events-none absolute inset-0 [background-image:radial-gradient(60%_45%_at_50%_40%,rgba(0,180,255,0.18),transparent_70%)]"
            />
            {/* 网格 */}
            <div
                aria-hidden
                className="pointer-events-none absolute inset-0 opacity-25 [background-image:repeating-linear-gradient(0deg,transparent_0,transparent_23px,rgba(255,255,255,0.06)_24px,transparent_25px),repeating-linear-gradient(90deg,transparent_0,transparent_23px,rgba(255,255,255,0.06)_24px,transparent_25px)]"
            />
            {/* 暗角 */}
            <div aria-hidden className="pointer-events-none absolute inset-0 [box-shadow:inset_0_0_180px_80px_rgba(0,0,0,0.9)]" />

            {/* hover card (基于鼠标位置绝对定位) */}
            <HoverCard open={Boolean(hoverInfo)}>
                {hoverInfo && (
                    <HoverCardContent
                        className="absolute z-20 bg-sky-950/40 text-white border border-sky-500/30 backdrop-blur-md pointer-events-none"
                        style={{ left: hoverInfo.x + 12, top: hoverInfo.y + 12, minWidth: 180 }}
                    >
                        {(() => {
                            const rows = hoverInfo.value ?? [];
                            let salesSum = 0;
                            let customerSum = 0;
                            let tradeSum = 0;
                            let ageLt20 = 0;
                            let age20_40 = 0;
                            let ageGte40 = 0;
                            let male = 0;
                            let female = 0;
                            for (const r of rows) {
                                salesSum += Number(r.sales_amount) || 0;
                                customerSum += Number(r.customer_count) || 0;
                                tradeSum += Number(r.trade_count) || 0;
                                const age = (r.age_rank || '').toString();
                                const cust = Number(r.customer_count) || 0;
                                if (age === "<20") ageLt20 += cust;
                                else if (age === ">=40") ageGte40 += cust;
                                else if (age === "20-40") age20_40 += cust;
                                const g = (r.gender || '').toString().toUpperCase();
                                if (g === 'M') male += cust;
                                else if (g === 'F') female += cust;
                            }
                            const pct = (n: number, d: number): number => (d > 0 ? Math.round((n * 100) / d) : 0);
                            const pLt20 = pct(ageLt20, ageLt20 + age20_40 + ageGte40);
                            const p2040 = pct(age20_40, ageLt20 + age20_40 + ageGte40);
                            const pGte40 = pct(ageGte40, ageLt20 + age20_40 + ageGte40);
                            const pMale = pct(male, male + female);
                            const pFemale = pct(female, male + female);
                            return (
                                <div className="space-y-2 text-[12px]">
                                    <div className="text-sky-200/90">年龄：</div>
                                    <div className="pl-3 space-y-1">
                                        <div className="flex justify-between"><span className="opacity-90">&lt;20</span><span>{pLt20}%</span></div>
                                        <div className="flex justify-between"><span className="opacity-90">20-40</span><span>{p2040}%</span></div>
                                        <div className="flex justify-between"><span className="opacity-90">&gt;=40</span><span>{pGte40}%</span></div>
                                    </div>
                                    <div className="text-sky-200/90 mt-2">性别：</div>
                                    <div className="pl-3 space-y-1">
                                        <div className="flex justify-between"><span className="opacity-90">男</span><span>{pMale}%</span></div>
                                        <div className="flex justify-between"><span className="opacity-90">女</span><span>{pFemale}%</span></div>
                                    </div>
                                    <div className="text-sky-200/90 mt-2">销售额：</div>
                                    <div className="pl-3">{salesSum.toLocaleString()}</div>
                                    <div className="text-sky-200/90 mt-2">客户数：</div>
                                    <div className="pl-3">{customerSum.toLocaleString()}</div>
                                    <div className="text-sky-200/90 mt-2">交易数：</div>
                                    <div className="pl-3">{tradeSum.toLocaleString()}</div>
                                </div>
                            );
                        })()}
                    </HoverCardContent>
                )}
            </HoverCard>
        </div>
    );
}