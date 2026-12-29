import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  type getConnection,
  replaceIntakeAddress,
  revealIntakeAddress,
} from "@/features/intake/presentation/intake.functions";
import { connectionQuery } from "@/features/intake/presentation/intake.queries";

type CopyStatus =
  | { kind: "idle" | "pending" | "copied" | "failed" }
  | { kind: "manual"; address: string };

const TEXT = "text/plain";

async function copyWithClipboard(address: Promise<string>): Promise<boolean> {
  if (!navigator.clipboard || typeof ClipboardItem !== "function") {
    return false;
  }
  const contents = address.then((value) => new Blob([value], { type: TEXT }));
  // The promise can reject even if the browser denies clipboard access first.
  void contents.catch(() => undefined);
  try {
    await navigator.clipboard.write([new ClipboardItem({ [TEXT]: contents })]);
    return true;
  } catch {
    return false;
  }
}

/** Manages connection polling, deliberate address copying and replacement. */
export function useConnection(
  initialData: Awaited<ReturnType<typeof getConnection>> | undefined,
) {
  const client = useQueryClient();
  const connection = useQuery({ ...connectionQuery, initialData });
  const [copy, setCopy] = useState<CopyStatus>({ kind: "idle" });
  const replacement = useMutation({
    mutationFn: () => replaceIntakeAddress(),
    onSuccess: async () => {
      setCopy({ kind: "idle" });
      await client.invalidateQueries({ queryKey: connectionQuery.queryKey });
    },
  });

  async function copyAddress() {
    setCopy({ kind: "pending" });
    try {
      const address = revealIntakeAddress();
      const copied = await copyWithClipboard(address);
      if (copied) {
        setCopy({ kind: "copied" });
      } else {
        setCopy({ kind: "manual", address: await address });
      }
    } catch {
      setCopy({ kind: "failed" });
      void connection.refetch();
    }
  }

  return { connection, copy, copyAddress, replacement };
}
