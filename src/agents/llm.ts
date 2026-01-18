import { ChatOpenAI } from "@langchain/openai";

/**
 * Default LLM factory for this repo.
 *
 * We route all chat completions through DashScope's OpenAI-compatible endpoint
 * and use Qwen as the default model.
 *
 * Required env:
 * - DASHSCOPE_API_KEY
 *
 * Optional env:
 * - DASHSCOPE_BASE_URL (defaults to DashScope compatible-mode)
 * - DEFAULT_LLM_MODEL (defaults to "qwen3-max")
 */
const DEFAULT_DASHSCOPE_BASE_URL =
  process.env.DASHSCOPE_BASE_URL ??
  "https://dashscope.aliyuncs.com/compatible-mode/v1";

const DEFAULT_LLM_MODEL = process.env.DEFAULT_LLM_MODEL ?? "qwen3-max";

function requireDashScopeApiKey(): string {
  const key = process.env.DASHSCOPE_API_KEY;
  if (!key) {
    throw new Error(
      "Missing DASHSCOPE_API_KEY. Set it in your environment (.env) to use Qwen via DashScope compatible-mode.",
    );
  }
  return key;
}

/**
 * Create a ChatOpenAI model configured for DashScope (Qwen).
 *
 * Notes:
 * - We always provide apiKey + baseURL explicitly so the repo does not
 *   accidentally use OPENAI_API_KEY.
 * - Pass any ChatOpenAI constructor fields via `overrides` (temperature, streaming, etc.).
 */
export function getDefaultChatModel(
  overrides: Record<string, unknown> & { model?: string } = {},
) {
  return new ChatOpenAI({
    ...(overrides as any),
    model: overrides.model ?? DEFAULT_LLM_MODEL,
    apiKey: requireDashScopeApiKey(),
    configuration: {
      baseURL: DEFAULT_DASHSCOPE_BASE_URL,
    },
  });
}

