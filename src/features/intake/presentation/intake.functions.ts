import { createServerFn } from "@tanstack/react-start";
import { getContainer } from "@/app/container.server";
import { requireSession } from "@/app/require-session";

/** Reads the authenticated owner's masked connection state. */
export const getConnection = createServerFn({ method: "GET" })
  .middleware([requireSession])
  .handler(() => getContainer().getConnection.execute());

/** Reveals the address to the authenticated owner on request. */
export const revealIntakeAddress = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .handler(() => getContainer().revealIntakeAddress.execute());

/** Replaces the address for the authenticated owner. */
export const replaceIntakeAddress = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .handler(() => getContainer().replaceIntakeAddress.execute());
