import { expect, it, onTestFinished } from "vitest";
import { OPTIONS, TEAM_ID } from "../../../test/helpers/gate.js";
import { stubSlack } from "./slack.js";

it("outlasts its case until every request is answered", () => {
  const realFetch = globalThis.fetch;
  let answered = false;
  // These run newest first, so this one after the stub's own.
  onTestFinished(() => {
    expect(answered).toBe(true);
    expect(globalThis.fetch).toBe(realFetch);
  });

  stubSlack({ origin: OPTIONS.publicOrigin, teamId: TEAM_ID });
  const { readable, writable } = new TransformStream();
  void fetch("https://slack.com/api/reactions.remove", {
    method: "POST",
    body: readable
  }).then(() => {
    answered = true;
  });
  // The case ends here, and the request once its body does.
  setTimeout(() => void writable.close(), 300);
});
