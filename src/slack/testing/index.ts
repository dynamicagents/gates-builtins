/**
 * `@dynamicagents/gates-builtins/slack/testing`: what a Slack gate's specs drive its
 * built-ins with, on a scripted model and a stubbed Slack. A subpath of its own so it
 * cannot enter a runtime graph.
 */
export * from "../../shared/testing/index.js";
export { stubSlack, type SlackPost, type SlackStub } from "./slack.js";
