'use client'
import { addShanghaiH3, bindShanghaiHover, loadAndCenterShanghai, loadChina } from '@/app/lib/utils';
import ChatWidget from '@/components/chat-widget';
import maplibregl from 'maplibre-gl';
import MapboxDraw from 'maplibre-gl-draw';
import { useEffect, useRef } from 'react';

export default function ChinaMap() {
    const mapRef = useRef<HTMLDivElement>(null);
    const mapInstRef = useRef<maplibregl.Map | null>(null);
    const shanghaiGeoRef = useRef<any | null>(null);
    const shHoverBoundRef = useRef(false);
    const hoveredIdRef = useRef<string | number | null>(null);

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
        // zoomCenterShanghai(shanghaiGeoRef.current, mapInstRef.current);
    };

    return (
        <div className="relative h-screen w-screen overflow-hidden bg-[#06121c]">
            <div ref={mapRef} className="absolute inset-0" />
            <ChatWidget handleZoomShanghai={handleZoomShanghai} />
            <div className="absolute right-4 top-4 z-10 flex gap-2">
                <button
                    onClick={handleZoomShanghai}
                    className="rounded-md border border-cyan-400/40 bg-cyan-400/15 px-3 py-1.5 text-xs text-cyan-100 hover:bg-cyan-400/25"
                >
                    聚焦上海
                </button>
                <button
                    onClick={() => mapInstRef.current && addShanghaiH3(mapInstRef.current, 8)}
                    className="rounded-md border border-amber-400/40 bg-amber-400/15 px-3 py-1.5 text-xs text-amber-100 hover:bg-amber-400/25"
                >
                    覆盖H3(7)
                </button>
            </div>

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
        </div>
    );
}