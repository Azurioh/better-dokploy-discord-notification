import type { ActivityReader } from "@/features/activity/application/ports";
import { MessageNotFoundError } from "@/features/activity/domain/errors";
import type { Clock } from "@/shared/providers/clock";

/** Retrieves the safe message detail projection for the owner. */
export class GetMessageDetail {
  constructor(
    private readonly dependencies: {
      reader: ActivityReader;
      clock: Clock;
      timeZone: string;
    },
  ) {}

  /** Gets a message and its history, or throws when the ID is unknown. */
  execute(id: number) {
    const { reader, clock, timeZone } = this.dependencies;
    const detail = reader.findMessage(id);
    if (!detail) {
      throw new MessageNotFoundError();
    }
    return { ...detail, timeZone, now: clock.now() };
  }
}
