/** Native Dokploy payload fixtures with fictional service data. */
export const DOKPLOY_PAYLOADS = {
  test: {
    embeds: [
      {
        title: "> `🤚` - Test Notification",
        description: "> Hi, From Dokploy 👋",
        color: 15988724,
      },
    ],
  },
  deployment_success: {
    embeds: [
      {
        title: "> `✅` Build Successes",
        color: 5763719,
        fields: [
          {
            name: "`🛠️` Project",
            value: "my-project",
            inline: true,
          },
          {
            name: "`⚙️` Application",
            value: "api",
            inline: true,
          },
          {
            name: "`🌍` Environment",
            value: "production",
            inline: true,
          },
          {
            name: "`❔` Type",
            value: "application",
            inline: true,
          },
          {
            name: "`📅` Date",
            value: "<t:1798539300:D>",
            inline: true,
          },
          {
            name: "`⌚` Time",
            value: "<t:1798539300:t>",
            inline: true,
          },
          {
            name: "`❓` Type",
            value: "Successful",
            inline: true,
          },
          {
            name: "`🧷` Build Link",
            value:
              "[Click here to access build link](https://dokploy.example.com/project/pRoJ123?environmentId=eNv456&service=aPp789&tab=deployments)",
          },
        ],
        timestamp: "2026-12-29T10:15:00.000Z",
        footer: {
          text: "Dokploy Build Notification",
        },
      },
    ],
  },
  deployment_failure: {
    embeds: [
      {
        title: "> `⚠️` Build Failed",
        color: 15548997,
        fields: [
          {
            name: "`🛠️` Project",
            value: "my-project",
            inline: true,
          },
          {
            name: "`⚙️` Application",
            value: "api",
            inline: true,
          },
          {
            name: "`❔` Type",
            value: "application",
            inline: true,
          },
          {
            name: "`📅` Date",
            value: "<t:1798539300:D>",
            inline: true,
          },
          {
            name: "`⌚` Time",
            value: "<t:1798539300:t>",
            inline: true,
          },
          {
            name: "`❓` Type",
            value: "Failed",
            inline: true,
          },
          {
            name: "`⚠️` Error Message",
            value: "```npm ERR! code ELIFECYCLE\nnpm ERR! errno 1```",
          },
          {
            name: "`🧷` Build Link",
            value:
              "[Click here to access build link](https://dokploy.example.com/project/pRoJ123?environmentId=eNv456&service=aPp789&tab=deployments)",
          },
        ],
        timestamp: "2026-12-29T10:15:00.000Z",
        footer: {
          text: "Dokploy Build Notification",
        },
      },
    ],
  },
  database_backup_success: {
    embeds: [
      {
        title: "> `✅` Database Backup Successful",
        color: 5763719,
        fields: [
          {
            name: "`🛠️` Project",
            value: "my-project",
            inline: true,
          },
          {
            name: "`⚙️` Application",
            value: "my-postgres",
            inline: true,
          },
          {
            name: "`❔` Database",
            value: "postgres",
            inline: true,
          },
          {
            name: "`📂` Database Name",
            value: "appdb",
            inline: true,
          },
          {
            name: "`📅` Date",
            value: "<t:1798539300:D>",
            inline: true,
          },
          {
            name: "`⌚` Time",
            value: "<t:1798539300:t>",
            inline: true,
          },
          {
            name: "`❓` Type",
            value: "Successful",
            inline: true,
          },
        ],
        timestamp: "2026-12-29T10:15:00.000Z",
        footer: {
          text: "Dokploy Database Backup Notification",
        },
      },
    ],
  },
  database_backup_failure: {
    embeds: [
      {
        title: "> `❌` Database Backup Failed",
        color: 15548997,
        fields: [
          {
            name: "`🛠️` Project",
            value: "my-project",
            inline: true,
          },
          {
            name: "`⚙️` Application",
            value: "my-postgres",
            inline: true,
          },
          {
            name: "`❔` Database",
            value: "postgres",
            inline: true,
          },
          {
            name: "`📂` Database Name",
            value: "appdb",
            inline: true,
          },
          {
            name: "`📅` Date",
            value: "<t:1798539300:D>",
            inline: true,
          },
          {
            name: "`⌚` Time",
            value: "<t:1798539300:t>",
            inline: true,
          },
          {
            name: "`❓` Type",
            value: "Failed",
            inline: true,
          },
          {
            name: "`⚠️` Error Message",
            value: "```Command execution failed: exit code 1```",
          },
        ],
        timestamp: "2026-12-29T10:15:00.000Z",
        footer: {
          text: "Dokploy Database Backup Notification",
        },
      },
    ],
  },
  volume_backup_success: {
    embeds: [
      {
        title: "> `✅` Volume Backup Successful",
        color: 5763719,
        fields: [
          {
            name: "`🛠️` Project",
            value: "my-project",
            inline: true,
          },
          {
            name: "`⚙️` Application",
            value: "nightly-uploads",
            inline: true,
          },
          {
            name: "`💾` Volume Name",
            value: "uploads_data",
            inline: true,
          },
          {
            name: "`🔧` Service Type",
            value: "application",
            inline: true,
          },
          {
            name: "`📅` Date",
            value: "<t:1798539300:D>",
            inline: true,
          },
          {
            name: "`⌚` Time",
            value: "<t:1798539300:t>",
            inline: true,
          },
          {
            name: "`❓` Type",
            value: "Successful",
            inline: true,
          },
        ],
        timestamp: "2026-12-29T10:15:00.000Z",
        footer: {
          text: "Dokploy Volume Backup Notification",
        },
      },
    ],
  },
  volume_backup_failure: {
    embeds: [
      {
        title: "> `❌` Volume Backup Failed",
        color: 15548997,
        fields: [
          {
            name: "`🛠️` Project",
            value: "my-project",
            inline: true,
          },
          {
            name: "`⚙️` Application",
            value: "nightly-uploads",
            inline: true,
          },
          {
            name: "`💾` Volume Name",
            value: "uploads_data",
            inline: true,
          },
          {
            name: "`🔧` Service Type",
            value: "application",
            inline: true,
          },
          {
            name: "`📅` Date",
            value: "<t:1798539300:D>",
            inline: true,
          },
          {
            name: "`⌚` Time",
            value: "<t:1798539300:t>",
            inline: true,
          },
          {
            name: "`❓` Type",
            value: "Failed",
            inline: true,
          },
          {
            name: "`⚠️` Error Message",
            value: "```Command execution failed: exit code 1```",
          },
        ],
        timestamp: "2026-12-29T10:15:00.000Z",
        footer: {
          text: "Dokploy Volume Backup Notification",
        },
      },
    ],
  },
  dokploy_backup_success: {
    embeds: [
      {
        title: "> `✅` Dokploy Backup Successful",
        color: 5763719,
        fields: [
          {
            name: "`📦` Backup Type",
            value: "Complete Dokploy Instance",
            inline: true,
          },
          {
            name: "`💾` Backup Size",
            value: "12.40 MB (13002342 bytes)",
            inline: true,
          },
          {
            name: "`📅` Date",
            value: "<t:1798539300:D>",
            inline: true,
          },
          {
            name: "`⌚` Time",
            value: "<t:1798539300:t>",
            inline: true,
          },
          {
            name: "`❓` Status",
            value: "Successful",
            inline: true,
          },
        ],
        timestamp: "2026-12-29T10:15:00.000Z",
        footer: {
          text: "Dokploy Instance Backup Notification",
        },
      },
    ],
  },
  dokploy_backup_failure: {
    embeds: [
      {
        title: "> `❌` Dokploy Backup Failed",
        color: 15548997,
        fields: [
          {
            name: "`📦` Backup Type",
            value: "Complete Dokploy Instance",
            inline: true,
          },
          {
            name: "`💾` Backup Size",
            value: "Unknown size",
            inline: true,
          },
          {
            name: "`📅` Date",
            value: "<t:1798539300:D>",
            inline: true,
          },
          {
            name: "`⌚` Time",
            value: "<t:1798539300:t>",
            inline: true,
          },
          {
            name: "`❓` Status",
            value: "Failed",
            inline: true,
          },
          {
            name: "`⚠️` Error Message",
            value: "```upload failed```",
          },
        ],
        timestamp: "2026-12-29T10:15:00.000Z",
        footer: {
          text: "Dokploy Instance Backup Notification",
        },
      },
    ],
  },
  docker_cleanup: {
    embeds: [
      {
        title: "> `✅` Docker Cleanup",
        color: 5763719,
        fields: [
          {
            name: "`📅` Date",
            value: "<t:1798539300:D>",
            inline: true,
          },
          {
            name: "`⌚` Time",
            value: "<t:1798539300:t>",
            inline: true,
          },
          {
            name: "`❓` Type",
            value: "Successful",
            inline: true,
          },
          {
            name: "`📜` Message",
            value: "```Docker cleanup for dokploy```",
          },
        ],
        timestamp: "2026-12-29T10:15:00.000Z",
        footer: {
          text: "Dokploy Docker Cleanup Notification",
        },
      },
    ],
  },
  dokploy_restart: {
    embeds: [
      {
        title: "> `✅` Dokploy Server Restarted",
        color: 5763719,
        fields: [
          {
            name: "`📅` Date",
            value: "<t:1798539300:D>",
            inline: true,
          },
          {
            name: "`⌚` Time",
            value: "<t:1798539300:t>",
            inline: true,
          },
          {
            name: "`❓` Type",
            value: "Successful",
            inline: true,
          },
        ],
        timestamp: "2026-12-29T10:15:00.000Z",
        footer: {
          text: "Dokploy Restart Notification",
        },
      },
    ],
  },
  server_threshold: {
    embeds: [
      {
        title: "> `⚠️` Server CPU Alert",
        color: 16711680,
        fields: [
          {
            name: "`🏷️` Server Name",
            value: "Dokploy",
            inline: true,
          },
          {
            name: "`📅` Date",
            value: "<t:1798539300:D>",
            inline: true,
          },
          {
            name: "`⌚` Time",
            value: "<t:1798539300:t>",
            inline: true,
          },
          {
            name: "🔲 Type",
            value: "CPU",
            inline: true,
          },
          {
            name: "📊 Current Value",
            value: "93.41%",
            inline: true,
          },
          {
            name: "⚠️ Threshold",
            value: "90.00%",
            inline: true,
          },
          {
            name: "`📜` Message",
            value: "```CPU usage (93.41%) exceeded threshold (90.00%)```",
          },
        ],
        timestamp: "2026-12-29T10:15:00.000Z",
        footer: {
          text: "Dokploy Server Monitoring Alert",
        },
      },
    ],
  },
};

type Payload = (typeof DOKPLOY_PAYLOADS)[keyof typeof DOKPLOY_PAYLOADS];
const FIELD_DECORATION = /^\x60[^\x60]+\x60 |^[^A-Za-z]+/;

/**
 * Recreates the payload with Dokploy decoration turned off.
 * @param payload A sample native notification.
 * @returns A copy with plain field names and titles without a quote prefix.
 */
export function withoutDecoration(payload: Payload) {
  return {
    ...payload,
    embeds: payload.embeds.map((embed) => ({
      ...embed,
      title: embed.title.replace(/^> /, ""),
      ...("fields" in embed
        ? {
            fields: embed.fields.map((field) => ({
              ...field,
              name: field.name.replace(FIELD_DECORATION, ""),
            })),
          }
        : {}),
    })),
  };
}
