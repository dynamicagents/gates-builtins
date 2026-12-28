import type { BuiltinsEnv } from "../env.js";
import { BuiltinHost } from "../host.js";

/**
 * The admin's task host, whose tasks run on `AdminIdentity`. One instance, named
 * by the caller scope agents-core composes from the gate's origin and the identity
 * key the gate mints (`{origin}#admin`).
 */
export class AdminHost extends BuiltinHost {
  protected readonly hostBinding: keyof BuiltinsEnv = "AdminHost";
  protected readonly stepAgentBinding: keyof BuiltinsEnv = "AdminIdentity";
}
