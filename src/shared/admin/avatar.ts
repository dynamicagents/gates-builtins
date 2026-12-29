import {
  gatewayLogFields,
  type AiEnv,
  type GatewayCorrelation
} from "@dynamicagents/agents-harnesses/think/model";
import type { AvatarFormat } from "../avatar-store.js";
import type { AvatarModel } from "../config.js";

/** What makes the avatars of a gate that names no `avatarModel`. */
const DEFAULT_AVATAR_MODEL: AvatarModel = {
  id: "openai/gpt-image-2.6-flare",
  input: { size: "1024x1024", quality: "medium", output_format: "jpeg" }
};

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
 * Generate an avatar, as the avatar store keeps it.
 *
 * `AI.run` is the one call that takes any model in Cloudflare's catalog, and what pays
 * for it is what pays for the chat models: a key stored on the gateway, or else the
 * account's credits. The call carries the same log fields as theirs.
 */
export async function generateAvatar(
  env: AiEnv,
  prompt: string,
  correlation: GatewayCorrelation,
  { id, input }: AvatarModel = DEFAULT_AVATAR_MODEL
): Promise<{ data: Uint8Array<ArrayBuffer>; contentType: AvatarFormat }> {
  const reply = await env.AI.run(
    id,
    { ...input, prompt },
    { gateway: { id: "default", ...gatewayLogFields(correlation) } }
  );
  const image = imageOf(reply);
  if (!image) throw new Error(`${id} answered with no image`);

  const data = image.startsWith("https:")
    ? await download(image)
    : Uint8Array.from(atob(image.replace(/^data:[^,]*,/, "")), (c) =>
        c.charCodeAt(0)
      );
  const contentType = formatOf(data);
  if (!contentType) {
    throw new Error(`${id} made something other than a JPEG, PNG or WebP`);
  }
  return { data, contentType };
}

/** The image behind a link, taken at once, because the link may not last. */
async function download(url: string): Promise<Uint8Array<ArrayBuffer>> {
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`the image was made but not downloaded: ${res.status}`);
  }
  return new Uint8Array(await res.arrayBuffer());
}

/**
 * The `image` a model answered with: a link to it, or the image itself in base64.
 * Cloudflare's schemas have it at the top of the reply, and its examples inside
 * `result`, so either is read.
 */
function imageOf(reply: Record<string, unknown>): string | undefined {
  const { image } = (reply.result ?? reply) as { image?: unknown };
  return typeof image === "string" && image !== "" ? image : undefined;
}

/**
 * Which format an image is in, by its first bytes, or `undefined` for one that can't be
 * an avatar. The gate serves avatars from its own address, so nothing a browser would
 * run, an SVG with a script in it say, may pass as one, whatever it is labelled.
 */
function formatOf(data: Uint8Array): AvatarFormat | undefined {
  const head = String.fromCharCode(...data.subarray(0, 12));
  if (head.startsWith("\xff\xd8\xff")) return "image/jpeg";
  if (head.startsWith("\x89PNG\r\n\x1a\n")) return "image/png";
  if (/^RIFF[^]{4}WEBP$/.test(head)) return "image/webp";
  return undefined;
}
