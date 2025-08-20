export type Message = UserMessage | AIMessage

export interface UserMessage {
    id: string
    text: string
    isUser: true
    timestamp: Date
}

export interface AIMessage {
    id: string
    content: (StreamMessage | TitleMessage | TitleTextMessage | LineChartMessage | HeatMapMessage)[]
    isUser: false
    timestamp: Date
}

export interface StreamMessage {
    type: "stream"
    content: string
}

export interface TitleMessage {
    type: "title"
    title: string
    state: "done" | "pending"
}

export interface TitleTextMessage {
    type: "title_text"
    title: string
    state: "done" | "pending" | "inqueue"
    text: string | string[]
}

export interface LineChartMessage {
    type: "line_chart"
    id: string,
    x: string[]
    y: number[]
    x_label: string
    y_label: string
    state: "done" | "pending"
}

export interface HeatMapMessage {
    type: "heat_map"
    id: string,
    data: any
    state: "done" | "pending"
}

export interface MessageChunk {
    event: "messages",
    message: StreamMessage
    node: string
}

export interface CustomPlanEndMessage {
    event: "plan_step_end",
    plan: string[]
}
export interface CustomToolEndMessage {
    event: "tool_end",
    tool: string,
    tool_call_id: string,
    data: any
}

export interface ExecuteStepMessage {
    event: "execute_step_start" | "execute_step_end",
    task: string
}

export interface CustomChunk {
    event: "custom",
    content: string
    message: CustomPlanEndMessage | ExecuteStepMessage | CustomToolEndMessage
}

export interface UpdatesChunk {
    event: "updates",

}

export interface StartToolCallChunk {
    event: "start_tool_call",
    message: {
        tool_call_chunks: {
            name: string
            id: string
        }[]
    }
}

export interface ToolCallEndMessage {
    event: "tool_call_end",
    data: any
}

export type AIStep = "start_plan" | "message"

export type Chunk = MessageChunk | CustomChunk | UpdatesChunk | StartToolCallChunk


export interface DrawHeatMapData {
    geo_index: string
    industry: string
    age_rank: "<20" | "20-40" | ">=40"
    gender: "M" | "F"
    year_month: string
    sales_amount: number
    district_name: string
    trade_count: number
    customer_count: number
}
