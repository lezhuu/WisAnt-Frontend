import { AIMessage, Chunk, CustomChunk, CustomPlanEndMessage, CustomToolEndMessage, ExecuteStepMessage, MessageChunk, StartToolCallChunk } from '@/app/lib/types'

export const isMessageChunk = (c: { event: string }): c is MessageChunk => c.event === 'messages'
export const isCustomChunk = (c: { event: string }): c is CustomChunk => c.event === 'custom'
export const isStartToolCallChunk = (c: { event: string }): c is StartToolCallChunk => c.event === 'start_tool_call'

export function handleMessageStream(aiMsg: AIMessage, chunk: MessageChunk): AIMessage | undefined {
    if (chunk.node !== 'agent') return undefined
    const contentParts = [...aiMsg.content]
    const lastIndex = contentParts.length - 1
    if (lastIndex < 0) {
        const newStreamPart = { type: 'stream' as const, content: chunk.message.content }
        return { ...aiMsg, content: [newStreamPart] }
    }
    const lastPart = contentParts[lastIndex]
    if (lastPart.type !== 'stream') {
        const newStreamPart = { type: 'stream' as const, content: chunk.message.content }
        return { ...aiMsg, content: [...contentParts, newStreamPart] }
    }
    const updatedStreamPart = { ...lastPart, content: lastPart.content + chunk.message.content }
    const newContent = [...contentParts]
    newContent[lastIndex] = updatedStreamPart
    return { ...aiMsg, content: newContent }
}


// =============== 注册式处理器（供更高层以 message.addTool / message.on 的方式使用） ===============
export type ChatEventName = 'execute_step_start' | 'execute_step_end' | 'plan_step_end'

type ChatEventMessageMap = {
    execute_step_start: ExecuteStepMessage
    execute_step_end: ExecuteStepMessage
    plan_step_end: CustomPlanEndMessage
}

type ToolStartHandler = (aiMsg: AIMessage, args: { id: string }, ctx: { toolCallIndexMap: Map<string, number> }) => AIMessage
type ToolEndHandler = (aiMsg: AIMessage, message: CustomToolEndMessage, ctx: { toolCallIndexMap: Map<string, number> }) => AIMessage

type ToolHandlers = {
    onStart?: ToolStartHandler
    onEnd?: ToolEndHandler
}

type CustomEventHandler = (aiMsg: AIMessage, chunk: CustomChunk) => AIMessage | undefined

export interface ChatMessageProcessor {
    addTool: (name: string, handlers: ToolHandlers) => void
    on: <E extends ChatEventName>(event: E, handler: (aiMsg: AIMessage, chunk: CustomChunk & { message: ChatEventMessageMap[E] }) => AIMessage | undefined) => void
    process: (aiMsg: AIMessage, chunk: Chunk, toolCallIndexMap: Map<string, number>) => AIMessage | undefined
}

export function createChatMessageProcessor(): ChatMessageProcessor {
    const toolNameToHandlers = new Map<string, ToolHandlers>()
    const customEventHandlers = new Map<ChatEventName, ((ai: AIMessage, chunk: CustomChunk) => AIMessage | undefined)[]>()

    const addTool = (name: string, handlers: ToolHandlers) => {
        toolNameToHandlers.set(name, handlers)
    }

    const on: ChatMessageProcessor['on'] = (event, handler) => {
        const list = customEventHandlers.get(event) ?? []
        list.push(handler as unknown as (ai: AIMessage, chunk: CustomChunk) => AIMessage | undefined)
        customEventHandlers.set(event, list)
    }

    const process: ChatMessageProcessor['process'] = (aiMsg, chunk, toolCallIndexMap) => {
        // 流消息（固定逻辑，通常不需要注册）
        if (isMessageChunk(chunk)) {
            return handleMessageStream(aiMsg, chunk)
        }

        // 工具开始：逐个 tool_call_chunk 触发对应工具的 onStart
        if (isStartToolCallChunk(chunk)) {
            let updated: AIMessage = aiMsg
            chunk.message.tool_call_chunks.forEach(({ name, id }) => {
                const handlers = toolNameToHandlers.get(name)
                if (handlers?.onStart) {
                    updated = handlers.onStart(updated, { id }, { toolCallIndexMap })
                } else {
                    // 默认行为：什么也不做，由调用方自行保证
                }
            })
            return updated === aiMsg ? undefined : updated
        }

        // 自定义事件：优先处理 tool_end（交由对应工具 onEnd），否则派发到注册的事件处理器
        if (isCustomChunk(chunk)) {
            if (chunk.message.event === 'tool_end') {
                const toolEndMessage = chunk.message as CustomToolEndMessage
                const handlers = toolNameToHandlers.get(toolEndMessage.tool)
                if (handlers?.onEnd) {
                    const updated = handlers.onEnd(aiMsg, toolEndMessage, { toolCallIndexMap })
                    return updated === aiMsg ? undefined : updated
                }
                return undefined
            }

            // 其他自定义事件：按事件名派发，可注册多个处理器，依次应用
            const eventName = chunk.message.event as ChatEventName
            const handlers = customEventHandlers.get(eventName) ?? []
            let updated: AIMessage | undefined
            for (const handler of handlers) {
                const result = handler(updated ?? aiMsg, chunk)
                if (result) updated = result
            }
            return updated
        }

        return undefined
    }

    return { addTool, on, process }
}

