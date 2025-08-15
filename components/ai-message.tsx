import { AIMessage, DrawHeatMapData } from "@/app/lib/types"
import { CheckCircle2, Loader2 } from "lucide-react"
import { useEffect } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import LineChart from "./line-chart"

interface AIMessageProps {
    message: AIMessage
    handleZoomShanghai: () => Promise<void>
    drawHeatMap: (data: DrawHeatMapData[]) => Promise<void>
}

export default function AIMessageChunk({ message, handleZoomShanghai, drawHeatMap }: AIMessageProps) {
    return <div className="w-full  rounded-2xl  md:p-3">
        <div className="space-y-4">
            {message.content.map((part, index) => {
                if (part.type === "stream") {
                    return (
                        <div key={index} className="text-[13px] md:text-[14px] leading-7 text-background/90">
                            <ReactMarkdown
                                remarkPlugins={[remarkGfm]}
                                components={{
                                    h1: ({ node, ...props }) => <h1 className="mb-3 text-base md:text-lg font-semibold tracking-tight" {...props} />,
                                    h2: ({ node, ...props }) => <h2 className="mb-2 mt-4 text-[15px] md:text-base font-semibold" {...props} />,
                                    h3: ({ node, ...props }) => <h3 className="mb-1 mt-3 text-[14px] font-semibold" {...props} />,
                                    p: ({ node, ...props }) => <p className="mb-3 text-background/85" {...props} />,
                                    strong: ({ node, ...props }) => <strong className="font-semibold text-background" {...props} />,
                                    ul: ({ node, ...props }) => <ul className="my-3 ml-5 list-disc space-y-1 marker:text-background/50" {...props} />,
                                    ol: ({ node, ...props }) => <ol className="my-3 ml-5 list-decimal space-y-1 marker:text-background/50" {...props} />,
                                    li: ({ node, ...props }) => <li className="leading-7" {...props} />,
                                    blockquote: ({ node, ...props }) => <blockquote className="my-3 border-l-2 pl-3 text-background/80" {...props} />,
                                    a: ({ node, ...props }) => <a className="text-sky-500 underline underline-offset-2 hover:text-sky-400" {...props} />,
                                    code: ({ node, inline, ...props }: any) => inline ? (
                                        <code className="rounded bg-black/10 px-1.5 py-0.5 text-[12px]" {...props} />
                                    ) : (
                                        <code className="block w-full overflow-auto rounded-xl bg-black/20 p-3 text-[12px]" {...props} />
                                    ),
                                    table: ({ node, ...props }) => <table className="w-full text-left text-[13px]" {...props} />,
                                    th: ({ node, ...props }) => <th className="border-b border-white/10 px-3 py-2 font-medium" {...props} />,
                                    td: ({ node, ...props }) => <td className="border-b border-white/5 px-3 py-2" {...props} />,
                                }}
                            >
                                {part.content}
                            </ReactMarkdown>
                        </div>
                    )
                }
                if (part.type === "title_text") {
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
                if (part.type === "title") {
                    return (
                        <div key={index} className=" font-semibold tracking-tight text-background">
                            {part.title}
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
                            <HeatMapSqlFetcher sql={part.data?.sql} drawHeatMap={drawHeatMap} />
                        </div>
                    )
                }
            })}
        </div>
    </div>
}

function HeatMapSqlFetcher({ sql, drawHeatMap }: { sql?: string, drawHeatMap: (data: DrawHeatMapData[]) => Promise<void> }) {
    useEffect(() => {
        if (!sql || typeof sql !== "string" || sql.trim().length === 0) return

        let aborted = false
            ; (async () => {
                try {
                    const res = await fetch('/api/postsql', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ sql })
                    })
                    const data = await res.json().catch(() => ({}))
                    if (!aborted) {
                        drawHeatMap(data)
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
    }, [sql])

    return null
}