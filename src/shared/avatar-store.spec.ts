import { describe, expect, it } from "vitest";
import { useStorageReset } from "@dynamicagents/gates-core/testing";
import { gateWorker, testEnv } from "../../test/helpers/env.js";
import { OPTIONS } from "../../test/helpers/gate.js";
import { avatarStoreFor } from "./avatar-store.js";

useStorageReset();

const jpeg = (...bytes: number[]) => new Uint8Array(bytes);

describe("the avatar route", () => {
  const visit = (path: string) =>
    gateWorker.fetch(`${OPTIONS.publicOrigin}${path}`);

  it("serves a stored avatar with a long immutable cache", async () => {
    const data = jpeg(0xff, 0xd8, 0xff, 0xdb, 0x00, 0x43);
    const { key } = await avatarStoreFor(testEnv).putIcon(
      data,
      "image/jpeg",
      "admin"
    );

    const res = await visit(`/icons/admin/${key}.jpg`);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/jpeg");
    expect(res.headers.get("cache-control")).toBe(
      "public, max-age=31536000, s-maxage=31536000, immutable"
    );
    expect([...new Uint8Array(await res.arrayBuffer())]).toEqual([...data]);
  });

  it("is a 404 for a key nothing is stored under", async () => {
    const res = await visit("/icons/admin/deadbeefdeadbeef.jpg");
    expect(res.status).toBe(404);
    await res.body?.cancel();
  });

  // Only the exact shape an avatar has is one. A path with extra segments must
  // reach neither the store nor, though it ends like one, the built-ins' card.
  it.each([
    "/icons/admin/.well-known/agent-card.json",
    "/icons/admin/deadbeefdeadbeef.jpg/extra",
    "/icons/admin/nothex.jpg",
    "/icons/admin/deadbeefdeadbeef",
    "/icons/0/admin/deadbeefdeadbeef.jpg"
  ])("is not %s", async (path) => {
    const res = await visit(path);
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).not.toContain("application/json");
    await res.body?.cancel();
  });
});

describe("the avatars an agent keeps", () => {
  const store = () => avatarStoreFor(testEnv);
  const put = async (name: string, ...bytes: number[]) =>
    (await store().putIcon(jpeg(...bytes), "image/jpeg", name)).key;

  it("are its last two, so a cached URL outlives one change", async () => {
    const [first, second, third] = [
      await put("admin", 0x0a),
      await put("admin", 0x0b),
      await put("admin", 0x0c)
    ];
    expect(await store().getIcon("admin", first)).toBeNull();
    expect(await store().getIcon("admin", second)).not.toBeNull();
    expect(await store().getIcon("admin", third)).not.toBeNull();
  });

  it("count the same image once", async () => {
    const first = await put("admin", 0xff, 0xd8);
    expect(await put("admin", 0xff, 0xd8)).toBe(first);
    const other = await put("admin", 0x01);
    expect(await store().getIcon("admin", first)).not.toBeNull();
    expect(await store().getIcon("admin", other)).not.toBeNull();
  });

  it("are its own: another agent's neither evict them nor read them", async () => {
    const own = await put("admin", 0x10);
    await put("paint-agent", 0x11);
    await put("paint-agent", 0x12);
    const latest = await put("paint-agent", 0x13);
    expect(await store().getIcon("admin", own)).not.toBeNull();
    expect(await store().getIcon("paint-agent", latest)).not.toBeNull();
    expect(await store().getIcon("paint-agent", own)).toBeNull();
  });
});
