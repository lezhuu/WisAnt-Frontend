'use client'

import { useEffect, useRef, useState } from 'react'



interface UserMessage {
    id: string
    text: string
    timestamp: Date
}

interface AIMessage {
    id: string
    text: string
    timestamp: Date
}

interface StreamMessage {
    content: string
}

interface CustomMessage {
    event: "plan_step_start" | ""
    input?: string
}

interface MessageChunk {
    event: "messages",
    message: StreamMessage
    node: string
}

interface CustomChunk {
    event: "custom",
    content: string
}

type Chunk = MessageChunk | CustomChunk

export default function ChatPage() {
    const [messages, setMessages] = useState<Message[]>([])
    const [inputText, setInputText] = useState('')
    const [isLoading, setIsLoading] = useState(false)
    const messagesEndRef = useRef<HTMLDivElement>(null)
    const abortControllerRef = useRef<AbortController | null>(null)

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
    }

    useEffect(() => {
        scrollToBottom()
    }, [messages])

    const sendMessage = async () => {
        if (!inputText.trim() || isLoading) return

        const userMessage: Message = {
            id: Date.now().toString(),
            text: inputText.trim(),
            isUser: true,
            timestamp: new Date()
        }

        setMessages(prev => [...prev, userMessage])
        setInputText('')
        setIsLoading(true)

        // Create assistant message placeholder
        const assistantMessage: Message = {
            id: (Date.now() + 1).toString(),
            text: '',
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
                    const chunk: Chunk = JSON.parse(chunk_str.trim())
                    console.log("Chunk:", chunk)
                    if (chunk.event === "messages" && chunk.node == "agent") {
                        setMessages(prev => prev.map(msg =>
                            msg.id === assistantMessage.id
                                ? { ...msg, text: msg.text + chunk.message.content }
                                : msg
                        ))
                    }
                    else if (chunk.event === "custom") {
                        console.log("Custom chunk:", chunk)
                    }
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
                            <p className="whitespace-pre-wrap">{message.text}</p>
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