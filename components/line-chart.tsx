"use client"
import { LineChartMessage } from "@/app/lib/types";
import { useEffect, useRef } from "react";
import {
    Area,
    CartesianGrid,
    LabelList,
    AreaChart as RechartsAreaChart,
    XAxis,
    YAxis,
} from "recharts";
import {
    ChartContainer,
    ChartTooltip,
    ChartTooltipContent,
} from "./ui/chart";
import { Skeleton } from "./ui/skeleton";

export interface LineChartProps {
    data: LineChartMessage
}

function toFixedNoZeros(value: number, digits: number = 2): string {
    let s = value.toFixed(digits)
    if (s.includes('.')) {
        while (s.endsWith('0')) s = s.slice(0, -1)
        if (s.endsWith('.')) s = s.slice(0, -1)
    }
    return s
}

function formatCompactNumber(value: number): string {
    const sign = value < 0 ? '-' : ''
    const abs = Math.abs(value)
    if (abs >= 1_000_000_000) return `${sign}${toFixedNoZeros(abs / 1_000_000_000)}B`
    if (abs >= 1_000_000) return `${sign}${toFixedNoZeros(abs / 1_000_000)}M`
    if (abs >= 10_000) return `${sign}${toFixedNoZeros(abs / 10_000)}W`
    if (abs >= 1_000) return `${sign}${toFixedNoZeros(abs / 1_000)}K`
    return `${sign}${toFixedNoZeros(abs, 0)}`
}
export default function LineChart({ data }: LineChartProps) {
    const hasMountedRef = useRef(false)
    useEffect(() => {
        hasMountedRef.current = true
    }, [])
    const animateLabels = !hasMountedRef.current
    if (data.state === "pending") {
        return (
            <Skeleton
                className="h-[200px] w-full rounded-xl border border-[rgba(155,234,255,0.25)] shadow-[0_8px_24px_rgba(44,198,255,0.12)] bg-[radial-gradient(120%_80%_at_0%_0%,rgba(155,234,255,0.12)_0%,rgba(44,198,255,0.08)_35%,transparent_70%)]"
            />
        )
    }
    if (data.state === "done") {
        const points = data.x.map((x, i) => ({ x, y: data.y[i] ?? 0 }))
        return (
            <ChartContainer
                className="w-full h-[200px] rounded-md  p-2"
                config={{
                    series: { label: "值", color: "hsl(var(--chart-1))" },
                    y: { label: "值", color: "hsl(var(--chart-1))" }
                }}
            >
                <RechartsAreaChart data={points} margin={{ left: 0, right: 20, top: 28, bottom: 0 }} width={250} height={200}>
                    <defs>
                        <linearGradient id="lineGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#9beaff" />
                            <stop offset="100%" stopColor="#2cc6ff" />
                        </linearGradient>
                        <linearGradient id="areaGradient" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="#9beaff" stopOpacity={0.3} />
                            <stop offset="100%" stopColor="#2cc6ff" stopOpacity={0.05} />
                        </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} strokeDasharray="3 3" stroke="rgba(155,234,255,0.18)" />
                    <XAxis
                        dataKey="x"
                        tickLine={false}
                        axisLine={false}
                        tickMargin={8}
                        tick={{ fill: "rgba(191,234,255,0.85)" }}
                    />
                    <YAxis
                        tickLine={false}
                        axisLine={false}
                        tickMargin={8}
                        width={36}
                        tickFormatter={(v: number) => formatCompactNumber(Number(v))}
                    />
                    <ChartTooltip
                        cursor={{ stroke: 'rgba(44,198,255,0.35)', strokeDasharray: '3 3' }}
                        content={
                            <ChartTooltipContent
                                className="bg-[#06121c]/95 border-[rgba(155,234,255,0.25)] backdrop-blur-sm shadow-[0_8px_24px_rgba(44,198,255,0.12)]"
                                indicator="dot"
                                hideIndicator={false}
                                labelFormatter={(label: any) => String(label)}
                                formatter={(value: any, name: any, item: any) => {
                                    const color = 'rgba(44,198,255,0.9)'
                                    const displayName = name || '值'
                                    const displayValue = value
                                    return (
                                        <div className="flex w-full items-center justify-between leading-none">
                                            <div className="flex items-center gap-2">
                                                <span className="h-2.5 w-2.5 shrink-0 rounded-[2px]" style={{ backgroundColor: color }} />
                                                <span className="text-muted-foreground">{displayName}</span>
                                            </div>
                                            <span className="text-background font-mono font-medium tabular-nums">{displayValue}</span>
                                        </div>
                                    )
                                }}
                            />
                        }
                        wrapperStyle={{ pointerEvents: 'auto' }}
                    />
                    <Area
                        type="monotone"
                        dataKey="y"
                        name={data.y_label}
                        stroke="url(#lineGradient)"
                        fill="url(#areaGradient)"
                        strokeWidth={1}
                        dot={{ r: 3, stroke: "url(#lineGradient)", strokeWidth: 2, fill: "#ffffff" }}
                        activeDot={{ r: 5, stroke: "#ffffff", strokeWidth: 2, fill: "#3fe0ff" }}

                    >
                        <LabelList
                            dataKey="y"
                            position="top"
                            offset={6}
                            content={(props: any) => {
                                const { x, y, value, index } = props || {}
                                const delay = Math.min(((index ?? 0) as number) * 30, 600)
                                if (value === undefined || value === null) return null
                                return (
                                    <text x={x} y={(y ?? 0) - 8} fill="#bfeaff" fontSize={10} textAnchor="middle" className={animateLabels ? "chart-label-appear" : undefined} style={animateLabels ? { animationDelay: `${delay}ms` } : undefined}>
                                        {formatCompactNumber(Number(value))}
                                    </text>
                                )
                            }}
                        />
                    </Area>
                    {/* annotations */}
                    {/* <ReferenceDot x={points[maxIndex]?.x} y={points[maxIndex]?.y} r={0}>
                    <Label value="春节前高峰" position="top" offset={14} fill="#bfeaff" fontSize={12} />
                </ReferenceDot>
                <ReferenceDot x={points[minIndex]?.x} y={points[minIndex]?.y} r={0}>
                    <Label value="销售低谷" position="left" offset={14} fill="#bfeaff" fontSize={12} />
                </ReferenceDot> */}
                </RechartsAreaChart>
            </ChartContainer>
        )
    }
}