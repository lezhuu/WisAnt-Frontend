'use client'

import { AIMessage, AIStep, Chunk, CustomToolEndMessage, ExecuteStepMessage, HeatMapMessage, LineChartMessage, Message, TitleTextMessage, UserMessage } from '@/app/lib/types'
import { useEffect, useRef, useState } from 'react'
import AIMessageChunk from './ai-message'


export interface ChatWidgetProps {
    handleZoomShanghai: () => Promise<void>
}

export default function ChatWidget({ handleZoomShanghai }: ChatWidgetProps) {
    const [messages, setMessages] = useState<Message[]>([])
    const [inputText, setInputText] = useState('总结过去一年智能业务部餐饮行业的销量')
    const [isLoading, setIsLoading] = useState(false)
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
                    title: '正在理解问题生成计划',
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

    return (
        <div className="fixed right-4 top-4 z-20 w-[420px] h-[95vh] rounded-2xl border border-white/10 bg-[#0b1a24]/80 backdrop-blur shadow-xl flex flex-col overflow-hidden text-white/90">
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
                            <img src="/logo.png" alt="logo" className="h-6 w-6 rounded-full shadow" />
                        </div>
                    ) : (
                        <div key={message.id} className="flex justify-start">
                            <div className={`max-w-[95%] px-3 py-2 rounded-lg bg-white/5 text-white`}>
                                <AIMessageChunk message={message} handleZoomShanghai={handleZoomShanghai} />
                                <p className={`text-[10px] mt-1 text-white/50`}>
                                    {message.timestamp.toLocaleTimeString()}
                                </p>
                            </div>
                        </div>
                    )
                ))}
                <div ref={messagesEndRef} />
            </div>

            <div className="border-t border-white/10 bg-white/5 p-3">
                <div className="flex gap-2 items-end">
                    <textarea
                        value={inputText}
                        onChange={(e) => setInputText(e.target.value)}
                        onKeyPress={handleKeyPress}
                        placeholder="输入并按 Enter 发送，Shift+Enter 换行"
                        className="w-full px-3 py-2 border border-white/20 bg-white/5 text-white/90 placeholder:text-white/40 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
                        rows={2}
                        disabled={isLoading}
                    />
                    {isLoading ? (
                        <button
                            onClick={stopGeneration}
                            className="shrink-0 px-3 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 focus:outline-none focus:ring-2 focus:ring-red-500 text-sm"
                        >
                            停止
                        </button>
                    ) : (
                        <button
                            onClick={sendMessage}
                            disabled={!inputText.trim()}
                            className="shrink-0 px-3 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-sm"
                        >
                            发送
                        </button>
                    )}
                </div>
            </div>
        </div>
    )
}

