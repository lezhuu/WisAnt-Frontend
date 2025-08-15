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
    text: string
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
    year: number
    month: number
    week: number
    sales_amount: number
    trade_count: number
    customer_count: number
}

// {
//     "age_rank": ">=40",
//     "customer_count": 32,
//     "gender": "M",
//     "geo_index": "86309b82fffffff",
//     "industry": "智能业务部餐饮行业",
//     "month": 7,
//     "sales_amount": 80106,
//     "trade_count": 597,
//     "year": 2024
// }

// "COMMENT ON COLUMN public.mock_data.geo_index IS 'H3 区块索引'",
// "COMMENT ON COLUMN public.mock_data.industry IS '行业名称：加油服务、智能业务部餐饮行业、游戏行业'",
// "COMMENT ON COLUMN public.mock_data.age_rank IS '年龄段：1-3'",
// "COMMENT ON COLUMN public.mock_data.gender IS '性别：M/F'",
// "COMMENT ON COLUMN public.mock_data.year IS '年'",
// "COMMENT ON COLUMN public.mock_data.month IS '月'",
// "COMMENT ON COLUMN public.mock_data.week IS '周'",
// "COMMENT ON COLUMN public.mock_data.sales_amount IS '销售金额（整数）'",
// "COMMENT ON COLUMN public.mock_data.trade_count IS '交易笔数'",
// "COMMENT ON COLUMN public.mock_data.customer_count IS '客户数'",