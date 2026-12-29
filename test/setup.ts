import { beforeEach } from "vitest";
import { clearJwksCache } from "@dynamicagents/gates-core/testing";
// Installs the gate in the spec's isolate, as loading the entry module does in
// every isolate of a deployed one.
import "./worker.js";

// A spec file shares one isolate across its cases, so without this one case's keys
// would answer the next. Storage is the exception: wiping it costs real time, so a
// spec that touches it calls `useStorageReset()` itself.
beforeEach(() => clearJwksCache());
