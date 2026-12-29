import { createFileRoute, notFound } from "@tanstack/react-router";
import { getMessageDetail } from "@/features/activity/presentation/activity.functions";
import { MessagePage } from "@/features/activity/presentation/message-page";
import { useMessageDetail } from "@/features/activity/presentation/use-message-detail";

const MESSAGE_ID = /^[1-9][0-9]*$/;

/** Opens the authenticated detail of a received message. */
export const Route = createFileRoute("/_app/messages/$messageId")({
  loader: async ({ params }) => {
    const id = Number(params.messageId);
    if (!MESSAGE_ID.test(params.messageId) || !Number.isSafeInteger(id)) {
      throw notFound();
    }
    const initial = await getMessageDetail({ data: { id } }).catch(
      (error: unknown) => {
        if (
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "message_not_found"
        ) {
          throw notFound();
        }
        return undefined;
      },
    );
    return { id, initial };
  },
  component: MessageScreen,
  head: () => ({ meta: [{ title: "Détail d’un message" }] }),
});

function MessageScreen() {
  const { id, initial } = Route.useLoaderData();
  const model = useMessageDetail({ id, initial });
  return <MessagePage model={model} />;
}
