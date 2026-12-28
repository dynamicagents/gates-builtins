/**
 * The Workers AI text-to-image model avatars are made with: FLUX.2 [klein] 9B, which
 * returns a base64-encoded JPEG in `{ image }`.
 */
const AVATAR_IMAGE_MODEL_ID = "@cf/black-forest-labs/flux-2-klein-9b";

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

/** Generate an avatar with Workers AI: a JPEG, as the bytes the avatar store keeps. */
export async function generateAvatar(
  ai: Ai,
  prompt: string
): Promise<Uint8Array<ArrayBuffer>> {
  // FLUX.2 klein takes a multipart form input (not plain JSON). FormData doesn't
  // expose its serialized body or boundary, so we run it through a Response to get the
  // body stream + the Content-Type header (with boundary) the model needs to parse the
  // fields. 512×512 is the size Slack recommends; no adapter has needed another.
  //
  // NB: this call deliberately does NOT route through the AI Gateway. The gateway can't
  // carry a binary multipart body over the `AI` binding: it rejects a
  // ReadableStream and JSON-serializes an ArrayBuffer body to `{}` ("Invalid input").
  // Chat calls go through the gateway because their inputs are plain JSON.
  const form = new FormData();
  form.append("prompt", prompt);
  form.append("width", "512");
  form.append("height", "512");
  const formResponse = new Response(form);

  // The `Ai` binding overloads don't cover this model id, so cast at the call.
  const res = (await ai.run(
    AVATAR_IMAGE_MODEL_ID as Parameters<Ai["run"]>[0],
    {
      multipart: {
        body: formResponse.body,
        contentType: formResponse.headers.get("content-type")
      }
    } as Parameters<Ai["run"]>[1]
  )) as { image?: string };

  if (!res?.image) {
    throw new Error("image model returned no image data");
  }
  const binary = atob(res.image);
  const data = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) data[i] = binary.charCodeAt(i);
  return data;
}
