'use client'

import { cn } from '@/lib/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip'

export interface TimelineItem {
    year_month: string
}

export interface TimelineProps {
    items: TimelineItem[]
    activeIndex: number
    onChange: (index: number) => void
    className?: string
}

export default function Timeline({ items, activeIndex, onChange, className }: TimelineProps) {
    const total = items.length
    const progressPct = (total > 1 && activeIndex >= 0) ? (activeIndex / (total - 1)) * 100 : 0

    const handlePrev = (): void => {
        if (activeIndex <= 0) return
        onChange(activeIndex - 1)
    }

    const handleNext = (): void => {
        if (activeIndex >= total - 1) return
        onChange(activeIndex + 1)
    }

    if (total === 0) return null

    return (
        <div className={cn('flex items-center gap-2', className)}>
            <button
                onClick={handlePrev}
                className="rounded-md   px-2 py-1 text-xs "
                aria-label="上一项"
            >
                <img src="/images/switch-left.png" alt="prev" className="h-4 w-4" />
            </button>
            <div className="w-[50vw] overflow-x-auto">
                <div className="flex items-center rounded-md w-full relative justify-between">
                    <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-3 bg-white/10 rounded-md -z-10 "></div>
                    <div
                        className="absolute left-0 top-1/2 -translate-y-1/2 h-3 bg-sky-500/35 rounded-md -z-10 transition-all duration-300"
                        style={{ width: `${progressPct}%` }}
                    />

                    {items.map((g, idx) => (
                        <Tooltip key={`${g.year_month}-${idx}`}>
                            <TooltipTrigger asChild>
                                <button
                                    onClick={() => onChange(idx)}
                                    className={`flex flex-col items-center gap-1 group h-5 w-5 justify-center`}
                                    aria-label={`${g.year_month}`}
                                >
                                    <span
                                        className={cn(
                                            `h-2 w-2 rounded-full transition-all duration-300`,
                                            idx === activeIndex ? 'bg-white h-4 w-4 border-sky-300 border-1' : 'bg-white/40 group-hover:bg-white/70'
                                        )}
                                    />
                                </button>
                            </TooltipTrigger>
                            <TooltipContent sideOffset={8}>
                                {g.year_month}
                            </TooltipContent>
                        </Tooltip>
                    ))}
                </div>
            </div>
            <button
                onClick={handleNext}
                className="rounded-md  px-2 py-1 text-xs "
                aria-label="下一项"
            >
                <img src="/images/switch-right.png" alt="next" className="h-4 w-4" />
            </button>
        </div>
    )
}

