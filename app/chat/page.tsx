'use client'

import { AIMessage, AIStep, Chunk, CustomToolEndMessage, ExecuteStepMessage, LineChartMessage, Message, TitleTextMessage, UserMessage } from '@/app/lib/types'
import { useEffect, useRef, useState } from 'react'
import AIMessageChunk from '../../components/ai-message'


export default function ChatPage() {
    const [messages, setMessages] = useState<Message[]>([])
    const [inputText, setInputText] = useState('总结过去一年智能业务部餐饮行业的销量')
    const [isLoading, setIsLoading] = useState(false)
    const messagesEndRef = useRef<HTMLDivElement>(null)
    const abortControllerRef = useRef<AbortController | null>(null)
    const currentAIStepRef = useRef<AIStep>("start_plan")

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
            isUser: true
        }

        setMessages(prev => [...prev, userMessage])
        setInputText('')
        setIsLoading(true)

        // Create assistant message placeholder
        const assistantMessage: AIMessage = {
            id: (Date.now() + 1).toString(),
            content: [{
                title: "正在理解问题生成计划",
                state: "pending",
                type: "title"
            }],
            isUser: false,
            timestamp: new Date()
        }
        setMessages(prev => [...prev, assistantMessage])

        try {
            // Cancel previous request if exists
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
                signal: abortControllerRef.current.signal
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
                    // console.log(chunk_str)
                    const chunk: Chunk = JSON.parse(chunk_str.trim())
                    setMessages(prev => {
                        return prev.map(msg => {
                            if (msg.id !== assistantMessage.id) return msg
                            const aiMsg = msg as AIMessage
                            const contentParts = [...aiMsg.content]
                            if (chunk.event === "messages" && chunk.node == "agent") {


                                const lastIndex = contentParts.length - 1

                                if (lastIndex < 0) {
                                    const newStreamPart = { type: "stream" as const, content: chunk.message.content }
                                    return { ...aiMsg, content: [newStreamPart] }
                                }

                                const lastPart = contentParts[lastIndex]

                                if (lastPart.type != "stream") {
                                    const newStreamPart = { type: "stream" as const, content: chunk.message.content }
                                    return { ...aiMsg, content: [...contentParts, newStreamPart] }
                                }

                                const updatedStreamPart = { ...lastPart, content: lastPart.content + chunk.message.content }
                                const newContent = [...contentParts]
                                newContent[lastIndex] = updatedStreamPart
                                return { ...aiMsg, content: newContent }
                            }


                            // if (chunk.event === "custom" && chunk.message.event === "plan_step_end") {
                            //     return {
                            //         ...msg,
                            //         content: chunk.message.plan.map(plan => {
                            //             return {
                            //                 title: plan,
                            //                 state: "inqueue",
                            //                 type: "title_text",
                            //                 text: ""
                            //             }
                            //         }),
                            //     }
                            // }

                            if (chunk.event === "custom") {
                                const contentParts = [...aiMsg.content]
                                if (chunk.message.event === "execute_step_start") {
                                    return {
                                        ...aiMsg,
                                        content: [...contentParts, {
                                            type: "title_text",
                                            title: chunk.message.task,
                                            state: "pending",
                                            text: ""
                                        }]
                                    }
                                }
                                if (chunk.message.event === "execute_step_end") {
                                    const titleTextPart = contentParts.find(part => part.type === "title_text" && part.title === (chunk.message as ExecuteStepMessage).task)
                                    if (titleTextPart) {
                                        (titleTextPart as TitleTextMessage).state = "done"
                                    }
                                    return {
                                        ...aiMsg,
                                        content: [...contentParts]
                                    }
                                }

                                if (chunk.message.event === "tool_end") {
                                    const toolEndMessage = chunk.message as CustomToolEndMessage
                                    if (toolEndMessage.tool === "draw_smoothed_line_chart") {
                                        const _chart = contentParts.find(part => part.type === "line_chart" && part.id === toolEndMessage.tool_call_id)
                                        if (_chart) {
                                            const chart = _chart as LineChartMessage
                                            chart.state = "done"
                                            chart.x = toolEndMessage.data.x
                                            chart.y = toolEndMessage.data.y
                                        }
                                    }
                                }



                            }

                            if (chunk.event === "start_tool_call") {
                                const charts: LineChartMessage[] = []

                                console.log(chunk)
                                chunk.message.tool_call_chunks.forEach(({ name, id }) => {
                                    if (name === "draw_smoothed_line_chart") {
                                        charts.push({
                                            id,
                                            type: "line_chart",
                                            x: [],
                                            y: [],
                                            state: "pending"
                                        })
                                    }
                                })
                                return {
                                    ...aiMsg,
                                    content: [...contentParts, ...charts]
                                }
                            }

                            // if (chunk.event === "updates") {
                            //     const chart = contentParts.find(part => part.type === "line_chart" && part.id === chunk.tool_call_id)
                            //     if (chart) {
                            //         (chart as LineChartMessage).state = "done"
                            //     }
                            // }





                            return msg
                        })
                    })
                } catch (error) {
                    console.error("Error parsing chunk:", error, chunk_str)
                }
            }

            while (true) {
                const { done, value } = await reader.read()
                if (done) break
                buffer += decoder.decode(value, { stream: true })

                let lastNewline = buffer.lastIndexOf('\n')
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

            // Flush remaining buffered line (if any)
            const rest = buffer.trim()
            if (rest) {
                processChunk(rest)
            }

        } catch (error: any) {
            if (error.name === 'AbortError') {
                // Request was cancelled, remove the assistant message
                setMessages(prev => prev.filter(msg => msg.id !== assistantMessage.id))
            } else {
                // Show error message
                setMessages(prev => prev.map(msg =>
                    msg.id === assistantMessage.id
                        ? { ...msg, text: `Error: ${error.message}` }
                        : msg
                ))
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
        <div className="flex flex-col h-screen bg-gray-50">
            {/* Header */}
            <div className="bg-white border-b border-gray-200 px-6 py-4">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-xl font-semibold text-gray-900">AI Chat</h1>
                        <p className="text-sm text-gray-600">Powered by your backend AI service</p>
                    </div>
                    <a
                        href="/"
                        className="inline-flex items-center px-3 py-2 text-sm font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-100 rounded-md"
                    >
                        ← Back to Home
                    </a>
                </div>
            </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
                {messages.length === 0 && (
                    <div className="text-center text-gray-500 mt-20">
                        <div className="text-6xl mb-4">💬</div>
                        <p className="text-lg">Start a conversation</p>
                        <p className="text-sm">Type a message below to begin chatting</p>
                    </div>
                )}

                {messages.map((message) => (
                    <div
                        key={message.id}
                        className={`flex ${message.isUser ? 'justify-end' : 'justify-start'}`}
                    >
                        <div
                            className={`max-w-xs lg:max-w-md px-4 py-2 rounded-lg ${message.isUser
                                ? 'bg-blue-500 text-white'
                                : 'bg-white border border-gray-200 text-gray-900'
                                }`}
                        >
                            {message.isUser ? <p className="whitespace-pre-wrap">{message.text}</p> : <AIMessageChunk handleZoomShanghai={() => Promise.resolve()} message={message} />}
                            <p className={`text-xs mt-1 ${message.isUser ? 'text-blue-100' : 'text-gray-500'
                                }`}>
                                {message.timestamp.toLocaleTimeString()}
                            </p>
                        </div>
                    </div>
                ))}
                <div ref={messagesEndRef} />
            </div>

            {/* Input */}
            <div className="bg-white border-t border-gray-200 px-6 py-4">
                <div className="flex space-x-3">
                    <div className="flex-1">
                        <textarea
                            value={inputText}
                            onChange={(e) => setInputText(e.target.value)}
                            onKeyPress={handleKeyPress}
                            placeholder="Type your message..."
                            className="w-full px-3 py-2 border border-gray-300 rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                            rows={1}
                            disabled={isLoading}
                        />
                    </div>
                    <div className="flex space-x-2">
                        {isLoading ? (
                            <button
                                onClick={stopGeneration}
                                className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 focus:outline-none focus:ring-2 focus:ring-red-500"
                            >
                                Stop
                            </button>
                        ) : (
                            <button
                                onClick={sendMessage}
                                disabled={!inputText.trim()}
                                className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                Send
                            </button>
                        )}
                    </div>
                </div>
                <p className="text-xs text-gray-500 mt-2">
                    Press Enter to send, Shift+Enter for new line
                </p>
            </div>
        </div>
    )
} 