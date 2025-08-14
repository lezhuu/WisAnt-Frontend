'use client'
import {
    ChartContainer,
    ChartTooltip,
    ChartTooltipContent,
} from "@/components/ui/chart";
import { useEffect, useState } from "react";
import {
    CartesianGrid,
    LabelList,
    Line,
    LineChart as RechartsLineChart,
    XAxis,
    YAxis
} from "recharts";

export default function TestPage() {
    const [animate, setAnimate] = useState(false)
    useEffect(() => {
        const flagKey = "test-chart:first-animate";
        if (typeof window !== "undefined" && !sessionStorage.getItem(flagKey)) {
            setAnimate(true)
            const timeoutId = setTimeout(() => {
                setAnimate(false)
                sessionStorage.setItem(flagKey, "1")
            }, 1200)
            return () => clearTimeout(timeoutId)
        }
    }, [])
    const x = [
        "2024-07",
        "2024-08",
        "2024-09",
        "2024-10",
        "2024-11",
        "2024-12",
        "2025-01",
        "2025-02",
        "2025-03",
        "2025-04"
    ]
    const y = [
        3988615,
        11939275,
        15211887,
        10453075,
        13769860,
        15645318,
        14306129,
        11888656,
        15174261,
        11202943
    ]
    // 归一化到 0-100，配合发光线与数值标签显示
    const minY = Math.min(...y)
    const maxY = Math.max(...y)
    const range = Math.max(1, maxY - minY)
    // const normalized = y.map((v) => Number((((v - minY) / range) * 100).toFixed(2)))
    const points = x.map((x, i) => ({ x, y: y[i] ?? 0 }))
    const maxIndex = points.reduce((m, p, i, arr) => (p.y > arr[m].y ? i : m), 0)
    const minIndex = points.reduce((m, p, i, arr) => (p.y < arr[m].y ? i : m), 0)
    return (
        <ChartContainer
            className="w-[500px] h-[200px] rounded-md  p-2"
            config={{ series: { label: "值", color: "hsl(var(--chart-1))" } }}
        >
            <RechartsLineChart data={points} margin={{ left: 40, right: 12, top: 28, bottom: 12 }} width={250} height={200}>
                <defs>
                    <linearGradient id="lineGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#9beaff" />
                        <stop offset="100%" stopColor="#2cc6ff" />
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
                    width={30}
                    tick={{ fill: "rgba(191,234,255,0.85)" }}
                    domain={[0, 100]}
                    ticks={[0, 25, 50, 75, 100]}
                />
                <ChartTooltip content={<ChartTooltipContent />} />
                {/* glow line */}
                <Line
                    type="monotone"
                    dataKey="y"
                    stroke="url(#lineGradient)"
                    strokeWidth={1}
                    dot={false}
                    isAnimationActive={animate}
                    animationBegin={200}
                    animationDuration={1000}
                    animationEasing="ease"
                    opacity={0.25}
                    strokeLinecap="round"
                />
                {/* main line */}
                <Line
                    type="monotone"
                    dataKey="y"
                    stroke="url(#lineGradient)"
                    strokeWidth={1}
                    dot={{ r: 3, stroke: "url(#lineGradient)", strokeWidth: 2, fill: "#ffffff" }}
                    activeDot={{ r: 5, stroke: "#ffffff", strokeWidth: 2, fill: "#3fe0ff" }}
                    isAnimationActive={animate}
                    animationBegin={200}
                    animationDuration={1000}
                    animationEasing="ease"
                    strokeLinecap="round"
                >
                    <LabelList
                        dataKey="y"
                        position="top"
                        offset={6}
                        content={(props: any) => {
                            const { x, y, value } = props || {}
                            if (value === undefined || value === null) return null
                            return (
                                <text x={x} y={(y ?? 0) - 8} fill="#bfeaff" fontSize={10} textAnchor="middle">
                                    {Number(value).toFixed(2)}
                                </text>
                            )
                        }}
                    />
                </Line>
                {/* annotations */}
                {/* <ReferenceDot x={points[maxIndex]?.x} y={points[maxIndex]?.y} r={0}>
                    <Label value="春节前高峰" position="top" offset={14} fill="#bfeaff" fontSize={12} />
                </ReferenceDot>
                <ReferenceDot x={points[minIndex]?.x} y={points[minIndex]?.y} r={0}>
                    <Label value="销售低谷" position="left" offset={14} fill="#bfeaff" fontSize={12} />
                </ReferenceDot> */}
            </RechartsLineChart>
        </ChartContainer>
    )
}