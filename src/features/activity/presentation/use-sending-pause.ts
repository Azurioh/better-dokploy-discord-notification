import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { abandonActivityWaiting } from "@/features/activity/presentation/activity.functions";

/** Manages confirmation and reconciliation of paused work. */
export function useSendingPause() {
  const [confirming, setConfirming] = useState(false);
  const client = useQueryClient();
  const abandon = useMutation({
    mutationFn: () => abandonActivityWaiting(),
    onSuccess: async () => {
      setConfirming(false);
      await Promise.all([
        client.invalidateQueries({ queryKey: ["activity"] }),
        client.invalidateQueries({ queryKey: ["message-detail"] }),
      ]);
    },
  });
  return { confirming, setConfirming, abandon };
}
