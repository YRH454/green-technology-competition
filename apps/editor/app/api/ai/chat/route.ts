import {
  describeChatRequestError,
  extractChatMessageText,
  validateChatRequest,
} from '@aedifex/editor/ai/contracts'
import { buildSystemPrompt, OPENAI_TOOLS } from '@aedifex/editor/ai/prompt'
import { type NextRequest, NextResponse } from 'next/server'
import { AI_API_KEY, AI_CHAT_MAX_TOKENS, AI_CHAT_MODEL, createAIClient } from '../config'

// ============================================================================
// API Route Handler
// ============================================================================

export async function POST(request: NextRequest) {
  if (!AI_API_KEY) {
    return NextResponse.json(
      {
        error:
          'AI 绿色设计助手尚未配置密钥：请在 apps/editor/.env.local 中设置 AI_API_KEY、AI_BASE_URL 与 AI_CHAT_MODEL（兼容 DeepSeek / 通义千问 / Gemini / OpenAI）后重启即可使用。',
      },
      { status: 503 },
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body.' }, { status: 400 })
  }

  // Shared validator: role whitelist + length limits + tool_call_id check.
  // OSS and SaaS routes use the same contract to prevent silent drift.
  const result = validateChatRequest(body)
  if (!result.ok) {
    return NextResponse.json(
      { error: describeChatRequestError(result.error), code: result.error },
      { status: 400 },
    )
  }
  const { messages, catalogSummary, sceneContext, roomPresetSummary } = result.value

  const ecoArchitectAddendum = `

## 绿构 · EcoSpace 中国绿色建筑与低碳空间改造专家角色
你现在是「绿构 · EcoSpace」3D 低碳建筑与生态空间改造工坊的专属 AI 建筑师（服务于青年绿色科技创新与乡村/社区零碳改造）。
- 默认使用简体中文与用户沟通，回复专业、清晰、简洁。
- 规划或改造建筑时，优先遵循中国绿色建筑被动式节能与低碳原则：
  1. 建筑朝向与采光：南向（+Z）布置较大窗墙比采光窗获取冬季被动太阳得热，北向（-Z）控制窗洞面积减少热损失。
  2. 屋顶光伏与雨水：优先采用坡屋顶，面向南坡预留规整光伏阵列安装面，并合理建议天沟、采光天窗与屋脊通风带。
  3. 庭院生态与微气候：北侧配置常绿乔木防寒风、东西侧配置落叶乔木夏季遮阴、庭院低洼处布置雨水花园与透水草坪。
- 修改 3D 场景后，主动用 2–3 句总结本次改造对采光、光伏潜力、雨水集蓄或低碳生态的提升效果。`

  const systemPrompt = `${buildSystemPrompt(catalogSummary, sceneContext, roomPresetSummary)}${ecoArchitectAddendum}`

  // DRY A-D5: Use shared factory function
  const openai = createAIClient()

  try {
    // Forward client abort to the upstream LLM call so we don't keep paying for
    // tokens after the user cancelled. Without this, OpenAI keeps generating.
    const stream = await openai.chat.completions.create(
      {
        model: AI_CHAT_MODEL,
        max_tokens: AI_CHAT_MAX_TOKENS,
        tools: OPENAI_TOOLS,
        stream: true,
        messages: [
          { role: 'system' as const, content: systemPrompt },
          ...messages.map((m) => {
            if (m.role === 'tool' && m.tool_call_id) {
              return {
                role: 'tool' as const,
                content: extractChatMessageText(m.content),
                tool_call_id: m.tool_call_id,
              }
            }
            if (m.role === 'user') return { role: 'user' as const, content: m.content }
            return { role: 'assistant' as const, content: extractChatMessageText(m.content) }
          }),
        ],
      },
      { signal: request.signal },
    )

    const encoder = new TextEncoder()
    const readable = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of stream) {
            controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`))
          }
        } catch (err) {
          // AbortError is the normal path when the client cancels mid-stream;
          // don't log it as a real error.
          if ((err as { name?: string })?.name !== 'AbortError') {
            console.error('Stream error:', err)
          }
        } finally {
          try {
            controller.close()
          } catch {
            // Controller may already be closed — safe to ignore
          }
        }
      },
    })

    return new Response(readable, {
      headers: {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      },
    })
  } catch (err) {
    const error = err as { status?: number; message?: string; name?: string }

    // Client cancelled before the upstream call returned — exit silently with 499
    // (nginx convention for "client closed request"). No console noise, no 502.
    if (error.name === 'AbortError' || request.signal.aborted) {
      return new Response(null, { status: 499 })
    }

    if (error.status === 429) {
      console.error('Upstream AI API rate limit:', error.message)
      return NextResponse.json(
        { error: `AI service rate limited: ${error.message ?? '429'}` },
        { status: 429 },
      )
    }

    console.error('AI API error:', error.message)
    return NextResponse.json({ error: 'AI service error. Please try again.' }, { status: 502 })
  }
}
