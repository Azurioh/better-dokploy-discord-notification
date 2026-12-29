import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { OriginalMessage } from "@/features/activity/presentation/original-message";

const TEXT =
  "<script>window.activityMarker = true</script><b>שלום</b> [Lien](javascript:void(0))";

it("keeps raw text, bidirectional content and long lines inert in a disclosure", () => {
  const html = renderToStaticMarkup(
    <OriginalMessage
      original={{
        kind: "text",
        text: TEXT + "x".repeat(19_000),
        truncated: true,
      }}
      time="14:32"
    />,
  );
  expect(html).toContain("<details");
  expect(html).toContain('dir="auto"');
  expect(html).toContain("overflow-wrap:anywhere");
  expect(html).toContain(
    "&lt;script&gt;window.activityMarker = true&lt;/script&gt;",
  );
  expect(html).toContain("&lt;b&gt;שלום&lt;/b&gt;");
  expect(html).toContain("javascript:void(0)");
  expect(html).not.toContain("<script");
  expect(html).not.toContain("href=");
});

it("allows only HTTP and HTTPS links in embedded content", () => {
  const html = renderToStaticMarkup(
    <OriginalMessage
      original={{
        kind: "embed",
        message: {
          username: "Dokploy",
          content: "",
          allowed_mentions: { users: [], roles: [], parse: [] },
          embeds: [
            {
              title: "Test",
              description:
                "[Interdit](javascript:example) [Dokploy](https://dokploy.example.test/)",
              color: 0,
            },
          ],
        },
      }}
      time="14:32"
    />,
  );
  expect(html).toContain('href="https://dokploy.example.test/"');
  expect(html).not.toContain('href="javascript:');
});

it("explains messages created by the relay without an original disclosure", () => {
  const html = renderToStaticMarkup(
    <OriginalMessage original={{ kind: "relay" }} time="14:32" />,
  );
  expect(html).toContain("Relais a créé ce message");
  expect(html).not.toContain("<details");
});
