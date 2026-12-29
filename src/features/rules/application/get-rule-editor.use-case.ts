import type { RuleReader } from "@/features/rules/application/ports";
import { RuleError } from "@/features/rules/domain/errors";
import type { Clock } from "@/shared/providers/clock";

/** Loads configuration choices and sample messages for the authenticated editor. */
export class GetRuleEditor {
  constructor(
    private readonly dependencies: {
      reader: RuleReader;
      clock: Clock;
      toDate: (timestamp: number) => Date;
      timeZone: string;
    },
  ) {}

  /** Returns a saved rule or the data needed to create one. */
  execute({ id }: { id?: number }) {
    const { reader, clock, toDate, timeZone } = this.dependencies;
    const saved = id === undefined ? null : reader.findRule(id);
    if (id !== undefined && !saved) {
      throw new RuleError("rule_not_found");
    }
    return {
      saved,
      destinations: reader.listDestinations(),
      people: reader.listPeople(),
      choices: reader.conditionChoices(),
      recent: reader.recentMessages(),
      samples: reader.previewMessages(),
      now: toDate(clock.now()),
      timeZone,
    };
  }
}

/** Represents serializable data used by the rule editor. */
export type RuleEditorData = ReturnType<GetRuleEditor["execute"]>;
