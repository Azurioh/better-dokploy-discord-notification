import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";
import {
  type getMessageDetail,
  resendActivityDelivery,
} from "@/features/activity/presentation/activity.functions";
import { messageDetailQuery } from "@/features/activity/presentation/activity.queries";

/** Supplies the message and its current dispatch state. */
export function useMessageDetail(input: {
  id: number;
  initial: Awaited<ReturnType<typeof getMessageDetail>> | undefined;
}) {
  const options = messageDetailQuery(input.id);
  const client = useQueryClient();
  const busy = useRef(false);
  const query = useQuery({
    ...options,
    initialData: input.initial,
  });
  type ResendInput = { id: number; recipientConfirmation?: string };
  const resend = useMutation({
    mutationFn: (data: ResendInput) => resendActivityDelivery({ data }),
    onSuccess: async (_, { id }) => {
      await client.cancelQueries({ queryKey: options.queryKey });
      client.setQueryData(options.queryKey, (detail) => {
        if (!detail) {
          return detail;
        }
        return {
          ...detail,
          deliveries: detail.deliveries.map((delivery) =>
            delivery.id === id && delivery.status === "failed"
              ? {
                  ...delivery,
                  status: "pending" as const,
                  nextAttemptAt: null,
                  failureCode: null,
                }
              : delivery,
          ),
        };
      });
    },
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: options.queryKey }),
        client.invalidateQueries({ queryKey: ["activity"] }),
      ]);
    },
  });

  async function submitResend(input: ResendInput) {
    if (busy.current) {
      return;
    }
    busy.current = true;
    try {
      await resend.mutateAsync(input);
    } catch {
      // The mutation exposes the failure to the affected delivery.
    } finally {
      busy.current = false;
    }
  }

  return {
    query,
    submitResend,
    resendPending: resend.isPending,
    resendingId: resend.variables?.id,
    resendError: resend.error,
  };
}
