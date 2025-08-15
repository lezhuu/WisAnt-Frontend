'use client'

import { AIMessage, AIStep, Chunk, CustomToolEndMessage, DrawHeatMapData, ExecuteStepMessage, HeatMapMessage, LineChartMessage, Message, TitleTextMessage, UserMessage } from '@/app/lib/types'
import { ArrowUp, Square } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import AIMessageChunk from './ai-message'


export interface ChatWidgetProps {
    handleZoomShanghai: () => Promise<void>
    drawHeatMap: (data: DrawHeatMapData[]) => Promise<void>
    onDocked?: () => void
}

export default function ChatWidget({ handleZoomShanghai, drawHeatMap, onDocked }: ChatWidgetProps) {
    const [messages, setMessages] = useState<Message[]>([])
    const [inputText, setInputText] = useState('总结过去一年智能业务部餐饮行业的销量')
    const [isLoading, setIsLoading] = useState(false)
    const [isDocked, setIsDocked] = useState(false)
    const messagesEndRef = useRef<HTMLDivElement>(null)
    const abortControllerRef = useRef<AbortController | null>(null)
    const currentAIStepRef = useRef<AIStep>('start_plan')

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }

    useEffect(() => {
        scrollToBottom()
    }, [messages])

    const sendMessage = async () => {
        if (!inputText.trim() || isLoading) return

        // 首次发送时，将居中的对话框通过 View Transitions 平滑移动到右侧停靠
        if (!isDocked) {
            try {
                const anyDoc = document as any
                if (typeof anyDoc?.startViewTransition === 'function') {
                    anyDoc.startViewTransition(() => {
                        setIsDocked(true)
                        onDocked?.()
                    })
                } else {
                    setIsDocked(true)
                    onDocked?.()
                }
            } catch (_) {
                setIsDocked(true)
                onDocked?.()
            }
        }

        const userMessage: UserMessage = {
            id: Date.now().toString(),
            text: inputText.trim(),
            timestamp: new Date(),
            isUser: true,
        }

        setMessages((prev) => [...prev, userMessage])
        setInputText('')
        setIsLoading(true)

        const assistantMessage: AIMessage = {
            id: (Date.now() + 1).toString(),
            content: [
                {
                    title: '正在生成计划',
                    state: 'pending',
                    type: 'title',
                },
            ],
            isUser: false,
            timestamp: new Date(),
        }
        setMessages((prev) => [...prev, assistantMessage])

        try {
            if (abortControllerRef.current) {
                abortControllerRef.current.abort()
            }

            abortControllerRef.current = new AbortController()

            const response = await fetch('/api/chat', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ text: inputText.trim() }),
                signal: abortControllerRef.current.signal,
            })

            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`)
            }

            if (!response.body) {
                throw new Error('No response body')
            }

            const reader = response.body.getReader()
            const decoder = new TextDecoder()
            let buffer = ''

            const processChunk = (chunk_str: string) => {
                try {
                    const chunk: Chunk = JSON.parse(chunk_str.trim())
                    setMessages((prev) => {
                        return prev.map((msg) => {
                            if (msg.id !== assistantMessage.id) return msg
                            const aiMsg = msg as AIMessage
                            const contentParts = [...aiMsg.content]
                            if (chunk.event === 'messages' && chunk.node == 'agent') {
                                const lastIndex = contentParts.length - 1
                                if (lastIndex < 0) {
                                    const newStreamPart = { type: 'stream' as const, content: chunk.message.content }
                                    return { ...aiMsg, content: [newStreamPart] }
                                }
                                const lastPart = contentParts[lastIndex]
                                if (lastPart.type != 'stream') {
                                    const newStreamPart = { type: 'stream' as const, content: chunk.message.content }
                                    return { ...aiMsg, content: [...contentParts, newStreamPart] }
                                }
                                const updatedStreamPart = { ...lastPart, content: lastPart.content + chunk.message.content }
                                const newContent = [...contentParts]
                                newContent[lastIndex] = updatedStreamPart
                                return { ...aiMsg, content: newContent }
                            }

                            if (chunk.event === 'custom') {
                                const contentParts = [...aiMsg.content]
                                if (chunk.message.event === 'execute_step_start') {
                                    return {
                                        ...aiMsg,
                                        content: [
                                            ...contentParts,
                                            {
                                                type: 'title_text',
                                                title: chunk.message.task,
                                                state: 'pending',
                                                text: '',
                                            },
                                        ],
                                    }
                                }
                                if (chunk.message.event === 'execute_step_end') {
                                    const titleTextPart = contentParts.find(
                                        (part) => part.type === 'title_text' && part.title === (chunk.message as ExecuteStepMessage).task,
                                    )
                                    if (titleTextPart) {
                                        ; (titleTextPart as TitleTextMessage).state = 'done'
                                    }
                                    return {
                                        ...aiMsg,
                                        content: [...contentParts],
                                    }
                                }

                                if (chunk.message.event === 'tool_end') {
                                    const toolEndMessage = chunk.message as CustomToolEndMessage
                                    if (toolEndMessage.tool === 'draw_smoothed_line_chart') {
                                        const _chart = contentParts.find(
                                            (part) => part.type === 'line_chart' && part.id === toolEndMessage.tool_call_id,
                                        )
                                        if (_chart) {
                                            const chart = _chart as LineChartMessage
                                            chart.state = 'done'
                                            chart.x = toolEndMessage.data.x
                                            chart.y = toolEndMessage.data.y
                                            chart.x_label = toolEndMessage.data.x_label
                                            chart.y_label = toolEndMessage.data.y_label

                                        }
                                    }
                                    if (toolEndMessage.tool === 'draw_detail_heatmap') {
                                        const _chart = contentParts.find(
                                            (part) => part.type === 'heat_map' && part.id === toolEndMessage.tool_call_id,
                                        )
                                        if (_chart) {
                                            const chart = _chart as HeatMapMessage
                                            chart.state = 'done'
                                            chart.data = toolEndMessage.data
                                        }
                                    }
                                }
                            }

                            if (chunk.event === 'start_tool_call') {
                                const charts: (LineChartMessage | HeatMapMessage)[] = []
                                chunk.message.tool_call_chunks.forEach(({ name, id }) => {
                                    if (name === 'draw_smoothed_line_chart') {
                                        charts.push({
                                            id,
                                            type: 'line_chart',
                                            x: [],
                                            y: [],
                                            x_label: "",
                                            y_label: "",
                                            state: 'pending',
                                        })
                                    }
                                    if (name === "draw_detail_heatmap") {
                                        charts.push({
                                            id,
                                            type: 'heat_map',
                                            data: [],
                                            state: 'pending',
                                        })
                                    }
                                })
                                return {
                                    ...aiMsg,
                                    content: [...contentParts, ...charts],
                                }
                            }

                            return msg
                        })
                    })
                } catch (error) {
                    console.error('Error parsing chunk:', error, chunk_str)
                }
            }

            while (true) {
                const { done, value } = await reader.read()
                if (done) break
                buffer += decoder.decode(value, { stream: true })

                const lastNewline = buffer.lastIndexOf('\n')
                if (lastNewline !== -1) {
                    const complete = buffer.slice(0, lastNewline)
                    buffer = buffer.slice(lastNewline + 1)
                    const lines = complete.split('\n')
                    for (const line of lines) {
                        const trimmed = line.trim()
                        if (!trimmed) continue
                        processChunk(trimmed)
                    }
                }
            }

            const rest = buffer.trim()
            if (rest) {
                processChunk(rest)
            }
        } catch (error: any) {
            if (error.name === 'AbortError') {
                setMessages((prev) => prev.filter((msg) => msg.id !== assistantMessage.id))
            } else {
                setMessages((prev) =>
                    prev.map((msg) => (msg.id === assistantMessage.id ? { ...msg, text: `Error: ${error.message}` } : msg)),
                )
            }
        } finally {
            setIsLoading(false)
            abortControllerRef.current = null
        }
    }

    const handleKeyPress = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            sendMessage()
        }
    }

    const stopGeneration = () => {
        if (abortControllerRef.current) {
            abortControllerRef.current.abort()
            setIsLoading(false)
        }
    }

    const wrapperPositionClass = isDocked
        ? 'fixed right-4 top-4 w-[30vw] h-[95vh]'
        : 'fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[60vw] max-w-[980px] min-w-[720px] h-[38vh] min-h-[260px]'
    const wrapperSkinClass = isDocked
        ? 'border-white/10 bg-[#0b1a24]/80 backdrop-blur'
        : ''

    return (
        <div className={`${wrapperPositionClass} ${wrapperSkinClass} z-20 rounded-2xl shadow-xl flex flex-col overflow-hidden text-white/90 [view-transition-name:chat-panel]`}>
            {isDocked ? (
                <>
                    <div className="flex-1 overflow-y-auto px-4 py-3 space-y-3 custom-scrollbar">
                        {messages.length === 0 && (
                            <div className="text-center text-white/60 mt-12">
                                <div className="text-5xl mb-3">💬</div>
                                <p className="text-sm">开始输入以发起对话</p>
                            </div>
                        )}

                        {messages.map((message) => (
                            message.isUser ? (
                                <div key={message.id} className="flex justify-end items-start gap-2">
                                    <div className={`max-w-[95%] px-3 py-2 rounded-lg bg-blue-500 text-white`}>
                                        <p className="whitespace-pre-wrap text-sm">{message.text}</p>
                                        <p className={`text-[10px] mt-1 text-blue-100`}>
                                            {message.timestamp.toLocaleTimeString()}
                                        </p>
                                    </div>
                                    <img src="/images/logo.png" alt="logo" className="h-6 w-6 rounded-full shadow" />
                                </div>
                            ) : (
                                <div key={message.id} className="flex justify-start">
                                    <div className={`max-w-[95%] px-3 py-2 rounded-lg bg-white/5 text-white`}>
                                        <AIMessageChunk message={message} handleZoomShanghai={handleZoomShanghai} drawHeatMap={drawHeatMap} />
                                        <p className={`text-[10px] mt-1 text-white/50`}>
                                            {message.timestamp.toLocaleTimeString()}
                                        </p>
                                    </div>
                                </div>
                            )
                        ))}
                        <div ref={messagesEndRef} />
                    </div>

                    <div className="p-3">
                        <div className="flex gap-2 items-end relative">
                            <textarea
                                value={inputText}
                                onChange={(e) => setInputText(e.target.value)}
                                onKeyPress={handleKeyPress}
                                placeholder="输入并按 Enter 发送，Shift+Enter 换行"
                                className="w-full px-4 py-2 border border-white/20  text-white/90 placeholder:text-white/40 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                                rows={4}
                                disabled={isLoading}
                            />
                            {isLoading ? (
                                <button
                                    onClick={stopGeneration}
                                    disabled={isLoading || !inputText.trim()}
                                    className="absolute right-3 bottom-3 h-5 w-5 p-1 rounded-full bg-sky-500 hover:bg-sky-400 text-foreground flex items-center justify-center disabled:opacity-50"
                                    aria-label="发送"
                                >
                                    <Square />
                                </button>
                            ) : (
                                <button
                                    onClick={sendMessage}
                                    disabled={isLoading || !inputText.trim()}
                                    className="absolute right-3 bottom-3 h-5 w-5 p-1 rounded-full bg-sky-500 hover:bg-sky-400 text-foreground flex items-center justify-center disabled:opacity-50"
                                    aria-label="发送"
                                >
                                    <ArrowUp />
                                </button>
                            )}
                        </div>
                    </div>
                </>
            ) : (
                <div className="flex-1 px-8 flex flex-col items-center justify-center gap-16">
                    <div className="text-center  text-2xl font-semibold tracking-wide">
                        您好，有什么可以帮到您?
                    </div>
                    <div className="w-[45vw]">
                        <div className="relative rounded-2xl border border-white/30 bg-white/5 backdrop-blur p-4 pr-14">
                            <textarea
                                value={inputText}
                                onChange={(e) => setInputText(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        e.preventDefault()
                                        sendMessage()
                                    }
                                }}
                                placeholder="请输入您的问题..."
                                className="w-full h-[15vh] bg-transparent resize-none outline-none text-white/90 placeholder:text-white/60 text-base"
                                disabled={isLoading}
                            />
                            <button
                                onClick={sendMessage}
                                disabled={isLoading || !inputText.trim()}
                                className="absolute right-3 bottom-3 h-5 w-5 p-1 rounded-full bg-sky-500 hover:bg-sky-400 text-foreground flex items-center justify-center disabled:opacity-50"
                                aria-label="发送"
                            >
                                <ArrowUp />
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    )
}

