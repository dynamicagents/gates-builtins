import { createOpenAI } from "@ai-sdk/openai";
import {
  gatewayLogFields,
  type AiEnv,
  type GatewayCorrelation
} from "@dynamicagents/agents-harnesses/think/model";
import { createAI } from "agents/models/ai-sdk";
import { generateImage } from "ai";

/** OpenAI's text-to-image model avatars are made with, the fast one of its newest. */
const AVATAR_IMAGE_MODEL_ID = "gpt-image-2.6-flare";

/** The text-to-image prompt for an avatar of `subject`, with any art direction. */
export function avatarPrompt(
  platform: string,
  subject: string,
  instructions = ""
): string {
  return [
    `A clean, modern square ${platform} avatar for ${subject}`,
    instructions.trim(),
    "Flat vector style, bold simple shapes, centered composition, solid background, " +
      "no text, no lettering."
  ]
    .filter(Boolean)
    .join(" ");
}

/**
 * Generate an avatar: a JPEG, as the bytes the avatar store keeps.
 *
 * The call goes the way an `openai/…` chat model's does, through AI Gateway over the
 * `AI` binding and with the same log fields, so the same stored key or credits pay for
 * it. `apiKey` is a placeholder: the provider asks for one, and `vendorKey: "gateway"`
 * drops it before the request leaves the Worker.
 */
export async function generateAvatar(
  env: AiEnv,
  prompt: string,
  correlation: GatewayCorrelation
): Promise<Uint8Array<ArrayBuffer>> {
  const { image } = await generateImage({
    model: createAI({ binding: env.AI }).routed(
      createOpenAI({ apiKey: "unused" }).image(AVATAR_IMAGE_MODEL_ID),
      {
        id: "default",
        vendorKey: "gateway",
        ...gatewayLogFields(correlation)
      }
    ),
    prompt,
    // The model makes nothing much smaller than this, and people see an avatar at a
    // fraction of it, so the lowest quality is enough.
    size: "1024x1024",
    providerOptions: { openai: { quality: "low", outputFormat: "jpeg" } }
  });
  return new Uint8Array(image.uint8Array);
}
