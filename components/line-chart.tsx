import { LineChartMessage } from "@/app/lib/types";
import {
    CartesianGrid,
    LabelList,
    Line,
    LineChart as RechartsLineChart,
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
    if (data.state === "pending") {
        return <Skeleton className="h-[200px] w-full rounded-md" />
    }
    if (data.state === "done") {
        const points = data.x.map((x, i) => ({ x, y: data.y[i] ?? 0 }))
        return (
            <ChartContainer
                className="w-full h-[200px] rounded-md  p-2"
                config={{ series: { label: "值", color: "hsl(var(--chart-1))" } }}
            >
                <RechartsLineChart data={points} margin={{ left: 0, right: 20, top: 28, bottom: 0 }} width={250} height={200}>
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
                        width={36}
                        tickFormatter={(v: number) => formatCompactNumber(Number(v))}
                    />
                    <ChartTooltip content={<ChartTooltipContent />} wrapperStyle={{ pointerEvents: 'auto' }} />
                    {/* glow line */}
                    <Line
                        type="monotone"
                        dataKey="y"
                        stroke="url(#lineGradient)"
                        strokeWidth={1}
                        dot={false}
                        isAnimationActive={true}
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
                        isAnimationActive={true}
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
                                        {formatCompactNumber(Number(value))}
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
}