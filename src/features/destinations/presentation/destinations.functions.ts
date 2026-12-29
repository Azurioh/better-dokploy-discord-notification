import { createServerFn } from "@tanstack/react-start";
import { getContainer } from "@/app/container.server";
import { requireSession } from "@/app/require-session";
import {
  addDestinationInput,
  destinationIdInput,
  updateDestinationInput,
} from "@/features/destinations/domain/destination";

/** Lists public summaries of the owner's destinations. */
export const listDestinations = createServerFn({ method: "GET" })
  .middleware([requireSession])
  .handler(() => getContainer().listDestinations.execute());

/** Verifies and adds a destination. */
export const addDestination = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .validator(addDestinationInput)
  .handler(({ data }) => getContainer().addDestination.execute(data));

/** Edits a destination and tests any replacement address. */
export const updateDestination = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .validator(updateDestinationInput)
  .handler(({ data }) => getContainer().updateDestination.execute(data));

/** Removes an unused destination. */
export const deleteDestination = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .validator(destinationIdInput)
  .handler(({ data }) => getContainer().deleteDestination.execute(data));

/** Sends one direct test message. */
export const testDestination = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .validator(destinationIdInput)
  .handler(({ data }) => getContainer().testDestination.execute(data));
