import { DurableObject } from "cloudflare:workers";
import type { BuiltinsEnv } from "./env.js";

/** An avatar stored in this object's key-value storage. */
interface StoredIcon {
  contentType: string;
  data: Uint8Array<ArrayBuffer>;
}

/** Keep the current + previous avatar so in-flight cached URLs don't 404. */
const ICON_KEEP = 2;

/**
 * Storage keys, namespaced by the owning agent's `name` (a stable, URL-safe
 * slug, the admin's being just `"admin"`). Every agent gets its own byte blobs and
 * prune index, so an agent's avatars can never evict another's.
 */
function iconKey(name: string, hash: string): string {
  return `icon:${name}:${hash}`;
}
function iconIndexKey(name: string): string {
  return `icon:${name}:index`;
}
/** Avatars are immutable per content-hash key; cache for a year (new image = new URL). */
const ICON_CACHE_CONTROL =
  "public, max-age=31536000, s-maxage=31536000, immutable";
/** `/icons/{name}/{key}.{ext}`, where the key is {@link AvatarStore.putIcon}'s hash. */
const ICON_PATH = /^\/icons\/([a-z0-9_-]+)\/([a-f0-9]{16})\.[a-z0-9]+$/;

/** The formats an avatar may be in, with the extension each is served under. */
const EXTENSIONS = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp"
} as const;

export type AvatarFormat = keyof typeof EXTENSIONS;

/** Where the avatar stored as `name`'s under `key` is served. */
export function iconPath(
  name: string,
  key: string,
  format: AvatarFormat
): string {
  return `/icons/${name}/${key}.${EXTENSIONS[format]}`;
}

/** Whether a path is an avatar's, in that exact shape and no other. */
export function isIconPath(pathname: string): boolean {
  return ICON_PATH.test(pathname);
}

/**
 * The avatars the admin agent generates, in one instance ({@link AVATAR_STORE}),
 * served back over `/icons/…` so the platform can fetch an agent's `iconUrl`.
 *
 * Keep the instance name and the key layout as they are: changing either orphans
 * every avatar URL a deployed gate's registry holds.
 */
export class AvatarStore extends DurableObject<BuiltinsEnv> {
  /**
   * Persist an avatar under `name`, keyed by its content hash, prune that
   * agent's index to the last {@link ICON_KEEP}, and return the key. A
   * regenerated image gets a new key and so a new URL.
   */
  async putIcon(
    data: Uint8Array<ArrayBuffer>,
    contentType: string,
    name: string
  ): Promise<{ key: string; contentType: string }> {
    const digest = await crypto.subtle.digest("SHA-256", data);
    const key = [...new Uint8Array(digest)]
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 16);

    const icon: StoredIcon = { contentType, data };
    await this.ctx.storage.put(iconKey(name, key), icon);

    const indexKey = iconIndexKey(name);
    const index = (await this.ctx.storage.get<string[]>(indexKey)) ?? [];
    const next = [...index.filter((k) => k !== key), key];
    while (next.length > ICON_KEEP) {
      const stale = next.shift();
      if (stale) await this.ctx.storage.delete(iconKey(name, stale));
    }
    await this.ctx.storage.put(indexKey, next);

    return { key, contentType };
  }

  /** Read an agent's avatar by its content-hash key (null when unknown/pruned). */
  async getIcon(name: string, key: string): Promise<StoredIcon | null> {
    const icon = await this.ctx.storage.get<StoredIcon>(iconKey(name, key));
    return icon ?? null;
  }

  /** Serve `/icons/{name}/{key}`; anything else is not here. */
  async fetch(request: Request): Promise<Response> {
    const match = new URL(request.url).pathname.match(ICON_PATH);
    if (request.method !== "GET" || !match) {
      return new Response("not found", { status: 404 });
    }
    const icon = await this.getIcon(match[1], match[2]);
    if (!icon) return new Response("not found", { status: 404 });
    return new Response(icon.data, {
      headers: {
        "content-type": icon.contentType,
        "cache-control": ICON_CACHE_CONTROL
      }
    });
  }
}

/** The one avatar store's instance name: it holds every agent's, keyed by agent inside. */
const AVATAR_STORE = "avatars";

/** The avatar store. */
export function avatarStoreFor(env: BuiltinsEnv) {
  return env.AvatarStore.get(env.AvatarStore.idFromName(AVATAR_STORE));
}
