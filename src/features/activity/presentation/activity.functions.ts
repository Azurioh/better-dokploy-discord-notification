import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { getContainer } from "@/app/container.server";
import { requireSession } from "@/app/require-session";

const ID = z.int().positive();

/** Returns a safe cursor page of activity for the authenticated owner. */
export const listActivity = createServerFn({ method: "GET" })
  .middleware([requireSession])
  .validator(z.object({ failuresOnly: z.boolean(), before: ID.nullable() }))
  .handler(({ data }) => getContainer().listActivity.execute(data));

/** Returns a safe detail of a message and its stored delivery history. */
export const getMessageDetail = createServerFn({ method: "GET" })
  .middleware([requireSession])
  .validator(z.object({ id: ID }))
  .handler(({ data }) => getContainer().getMessageDetail.execute(data.id));

/** Requeues an existing failed delivery for the authenticated owner. */
export const resendActivityDelivery = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .validator(
    z.object({
      id: ID,
      recipientConfirmation: z
        .string()
        .regex(/^[a-f0-9]{64}$/)
        .optional(),
    }),
  )
  .handler(({ data }) => getContainer().resendDelivery.execute(data));

/** Discards restored work while the authenticated owner reconciles the queue. */
export const abandonActivityWaiting = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .handler(() => getContainer().abandonWaiting.execute());
