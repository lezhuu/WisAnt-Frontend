import { AIMessage } from "@/app/lib/types"
import { useEffect } from "react"
import ReactMarkdown from "react-markdown"
import remarkGfm from "remark-gfm"
import LineChart from "./line-chart"

interface AIMessageProps {
    message: AIMessage
    handleZoomShanghai: () => Promise<void>
}

export default function AIMessageChunk({ message, handleZoomShanghai }: AIMessageProps) {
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
                    return (
                        <div key={index} className="flex items-start gap-3 rounded-xl border border-white/10 bg-black/10 p-3">
                            <span className={`inline-flex h-6 shrink-0 items-center rounded-full px-2 text-[12px] font-medium ring-1 ${part.state === 'done' ? 'bg-emerald-500/10 text-emerald-400 ring-emerald-500/30' : 'bg-amber-500/10 text-amber-400 ring-amber-500/30'}`}>
                                {part.state}
                            </span>
                            <div className={`pt-0.5 ${part.state === 'pending' ? 'shiny-text' : 'text-background/95'}`}>{part.title}</div>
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
                            <HeatMapSqlFetcher sql={part.data?.sql} />
                        </div>
                    )
                }
            })}
        </div>
    </div>
}

function HeatMapSqlFetcher({ sql }: { sql?: string }) {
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
                        console.log('postsql result:', data)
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