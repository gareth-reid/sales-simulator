import Anthropic from "@anthropic-ai/sdk";

// Server-side only. The key is read from ANTHROPIC_API_KEY in the environment
// (.env.local) and is never sent to the browser.
export function getClient(): Anthropic {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    throw new Error(
      "ANTHROPIC_API_KEY is not set. Copy .env.local.example to .env.local and add your key."
    );
  }
  return new Anthropic({ apiKey });
}

export function getModel(): string {
  return process.env.ANTHROPIC_MODEL || "claude-opus-5";
}

// Call Claude and get back JSON constrained to `schema` (structured outputs).
// Retries once on an empty/truncated/malformed response, and surfaces a clear
// message instead of a raw parse error, so a one-off model hiccup doesn't turn
// into an opaque 500.
export async function structuredCall<T>(opts: {
  system: string;
  user: string;
  schema: Record<string, unknown>;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
}): Promise<T> {
  const client = getClient();
  let lastError = "The model did not return a usable response.";

  for (let attempt = 0; attempt < 2; attempt++) {
    const response = await client.messages.create({
      model: getModel(),
      max_tokens: opts.maxTokens ?? 4000,
      output_config: {
        effort: opts.effort ?? "low",
        format: { type: "json_schema", schema: opts.schema },
      },
      system: opts.system,
      messages: [{ role: "user", content: opts.user }],
    } as Anthropic.MessageCreateParamsNonStreaming);

    if (response.stop_reason === "refusal") {
      throw new Error("The model declined to respond to this request.");
    }

    const textBlock = response.content.find((b) => b.type === "text");
    if (!textBlock || textBlock.type !== "text") {
      lastError = "The model returned no text content.";
      continue; // retry
    }

    try {
      return JSON.parse(textBlock.text) as T;
    } catch {
      lastError =
        response.stop_reason === "max_tokens"
          ? "The response was cut off before it finished (token limit)."
          : "The model returned malformed output.";
      // retry
    }
  }

  throw new Error(`${lastError} Please try again.`);
}
