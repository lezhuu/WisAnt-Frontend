import { AIMessage, DrawHeatMapData } from "@/app/lib/types"
import { CheckCircle2, Loader2 } from "lucide-react"
import { useEffect, useMemo } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import LineChart from "./line-chart"
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "./ui/accordion"
import { ScrollArea, ScrollBar } from "./ui/scroll-area"

interface AIMessageProps {
    message: AIMessage
    handleZoomShanghai: () => Promise<void>
    drawHeatMap: (data: DrawHeatMapData[], heat_data_column: string) => Promise<void>
}

export default function AIMessageChunk({ message, handleZoomShanghai, drawHeatMap }: AIMessageProps) {
    const markdownComponents = useMemo(() => ({
        h1: ({ node, ...props }: any) => <h1 className="mb-3 text-base md:text-lg font-semibold tracking-tight" {...props} />,
        h2: ({ node, ...props }: any) => <h2 className="mb-2 mt-4 text-[15px] md:text-base font-semibold" {...props} />,
        h3: ({ node, ...props }: any) => <h3 className="mb-1 mt-3 text-[14px] font-semibold" {...props} />,
        p: ({ node, ...props }: any) => <p className="mb-3 text-background/85" {...props} />,
        strong: ({ node, ...props }: any) => <strong className="font-semibold text-background" {...props} />,
        ul: ({ node, ...props }: any) => <ul className="my-3 ml-5 list-disc space-y-1 marker:text-background/50" {...props} />,
        ol: ({ node, ...props }: any) => <ol className="my-3 ml-5 list-decimal space-y-1 marker:text-background/50" {...props} />,
        li: ({ node, ...props }: any) => <li className="leading-7" {...props} />,
        blockquote: ({ node, ...props }: any) => <blockquote className="my-3 border-l-2 pl-3 text-background/80" {...props} />,
        a: ({ node, ...props }: any) => <a className="text-sky-500 underline underline-offset-2 hover:text-sky-400" {...props} />,
        code: ({ node, inline, ...props }: any) => <code className="rounded bg-black/10 px-1.5 py-0.5 text-[12px]" {...props} />,
        table: ({ node, ...props }: any) => (
            <ScrollArea className="w-full" type="auto">
                <div className="min-w-full overflow-x-auto">
                    <table className="w-full min-w-[640px] text-left text-[13px]" {...props} />
                </div>
                <ScrollBar orientation="horizontal" />
            </ScrollArea>
        ),
        th: ({ node, ...props }: any) => <th className="border-b border-white/10 px-3 py-2 font-medium" {...props} />,
        td: ({ node, ...props }: any) => <td className="border-b border-white/5 px-3 py-2" {...props} />,
    }), [])

    return <div className="w-full  rounded-2xl  md:p-3">
        <div className="space-y-4">
            {message.content.map((part, index) => {
                if (part.type === "stream") {
                    // 提取开头连续的 <think></think> 思考文本，忽略空内容
                    const full = part.content ?? ""
                    const THINK_START = "<think>"
                    const THINK_END = "</think>"
                    type ThinkBlock = { text: string; incomplete: boolean }
                    const thinkBlocks: ThinkBlock[] = []
                    let remainder = full
                    let consumedAnyThink = false
                    while (true) {
                        const trimmed = remainder.trimStart()
                        if (!trimmed.startsWith(THINK_START)) {
                            if (consumedAnyThink) {
                                remainder = trimmed
                            }
                            break
                        }
                        consumedAnyThink = true
                        const endIndex = trimmed.indexOf(THINK_END)
                        if (endIndex >= 0) {
                            const inner = trimmed.slice(THINK_START.length, endIndex)
                            if (inner.trim().length > 0) {
                                thinkBlocks.push({ text: inner, incomplete: false })
                            }
                            remainder = trimmed.slice(endIndex + THINK_END.length)
                        } else {
                            const inner = trimmed.slice(THINK_START.length)
                            if (inner.trim().length > 0) {
                                thinkBlocks.push({ text: inner, incomplete: true })
                            }
                            remainder = ""
                            break
                        }
                    }
                    const hasThinkAtStart = thinkBlocks.length > 0
                    const mainText = remainder.replace(/<\/?think>/g, "")

                    return (
                        <div key={index} className="text-[13px] md:text-[14px] leading-7 text-background/90 space-y-2">
                            {hasThinkAtStart && (
                                <Accordion type="single" collapsible className="rounded-md border border-white/10 bg-black/5">
                                    {thinkBlocks.map((tb, i) => (
                                        <AccordionItem key={`thought-${i}`} value={`thought-${i}`}>
                                            <AccordionTrigger className="px-3 text-background/80 hover:no-underline">
                                                {thinkBlocks.length === 1 ? "思考过程" : `思考过程 ${i + 1}`}{tb.incomplete ? "（未完成）" : ""}
                                            </AccordionTrigger>
                                            <AccordionContent className="px-3">
                                                <div className="whitespace-pre-wrap text-[12px] leading-6 text-background/80">{tb.text}</div>
                                            </AccordionContent>
                                        </AccordionItem>
                                    ))}
                                </Accordion>
                            )}

                            {mainText && (
                                <ReactMarkdown
                                    remarkPlugins={[remarkGfm]}
                                    components={markdownComponents as any}
                                >
                                    {mainText}
                                </ReactMarkdown>
                            )}
                        </div>
                    )
                }
                if (part.type === "title_text") {
                    const isDone = part.state === 'done'
                    const textData = part.text
                    const textLines = Array.isArray(textData) ? textData : (textData != null ? [textData] : [])
                    const hasText = textLines.some(line => String(line).trim().length > 0)
                    return (
                        <div key={index} className=" border border-white/10 bg-black/10">
                            <Accordion type="single" collapsible>
                                <AccordionItem value={`title-text-${index}`}>
                                    <AccordionTrigger className="px-3 hover:no-underline" hideChevron={!hasText || !isDone} disabled={!hasText || !isDone}>
                                        <div className="relative flex w-full items-center gap-3">
                                            <div className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md ring-1 ${isDone ? 'bg-emerald-500/10 ring-emerald-500/30' : 'bg-amber-500/10 ring-amber-500/30'}`}>
                                                {isDone ? (
                                                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                                                ) : (
                                                    <Loader2 className="h-4 w-4 text-amber-400 animate-spin" />
                                                )}
                                            </div>
                                            <div className={`flex-1 leading-6 ${isDone ? 'text-background/95' : 'shiny-text'}`}>{part.title}</div>
                                        </div>
                                    </AccordionTrigger>
                                    {hasText && (
                                        <AccordionContent className="px-3">
                                            {textLines.length > 1 ? (
                                                <ul className="my-1 ml-5 list-disc space-y-1 marker:text-background/50 text-[13px] leading-7 text-background/90">
                                                    {textLines.map((line, i) => (
                                                        <li key={i} className="whitespace-pre-wrap">{line}</li>
                                                    ))}
                                                </ul>
                                            ) : (
                                                <div className="text-[13px] leading-7 text-background/90 whitespace-pre-wrap">{textLines[0]}</div>
                                            )}
                                        </AccordionContent>
                                    )}
                                </AccordionItem>
                            </Accordion>
                        </div>
                    )
                }
                if (part.type === "title") {
                    const isDone = part.state === 'done'
                    return (
                        <div
                            key={index}
                            className="group relative flex items-start gap-3 rounded-xl  p-3 "
                        >
                            <div className={`mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md ring-1 ${isDone ? 'bg-emerald-500/10 ring-emerald-500/30' : 'bg-amber-500/10 ring-amber-500/30'}`}>
                                {isDone ? (
                                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                                ) : (
                                    <Loader2 className="h-4 w-4 text-amber-400 animate-spin" />
                                )}
                            </div>
                            <div className={`flex-1 leading-6 ${isDone ? 'text-background/95' : 'shiny-text'}`}>{part.title}</div>
                            <div aria-hidden className="pointer-events-none absolute inset-0 -z-10  [box-shadow:inset_0_0_0_1px_rgba(44,198,255,0.15)]" />
                            <div aria-hidden className="absolute left-0 top-0 h-full w-[2px] rounded-l-xl bg-sky-400/60" />
                        </div>
                    )
                }

                if (part.type === "line_chart") {
                    return (
                        <div key={index} className="rounded-xl border border-white/10 bg-black/10 p-2">
                            <LineChart data={part} />
                        </div>
                    )
                }

                if (part.type === "heat_map" && part.state === "done") {
                    return (
                        <div key={index}>
                            <HeatMapDataFetcher heatmap_data_id={part.data?.heatmap_data_id} heat_data_column={part.data?.heat_data_column} drawHeatMap={drawHeatMap} />
                        </div>
                    )
                }
            })}
        </div>
    </div>
}

function HeatMapDataFetcher({ heatmap_data_id, heat_data_column, drawHeatMap }: { heatmap_data_id?: string, heat_data_column: string, drawHeatMap: (data: DrawHeatMapData[], heat_data_column: string) => Promise<void> }) {
    useEffect(() => {
        if (!heatmap_data_id) return

        let aborted = false
            ; (async () => {
                try {
                    const res = await fetch('/api/sales_data', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ heatmap_data_id })
                    })
                    const data = await res.json().catch(() => ({}))
                    if (!aborted) {
                        drawHeatMap(data, heat_data_column)
                    }
                } catch (e) {
                    if (!aborted) {
                        console.error('postsql error:', e)
                    }
                }
            })()

        return () => {
            aborted = true
        }
    }, [heatmap_data_id])

    return null
}