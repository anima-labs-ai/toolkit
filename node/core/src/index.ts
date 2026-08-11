/**
 * @anima-labs/toolkit-core
 *
 * Framework-agnostic Anima operations shared by the Anima toolkit packages.
 */

import { Anima } from "@anima-labs/sdk";

export * from "./operations.js";

export function getClient(apiKey?: string): Anima {
	return new Anima({ apiKey: apiKey ?? process.env.ANIMA_API_KEY });
}
