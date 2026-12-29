import type { RuleReader } from "@/features/rules/application/ports";

/** Lists saved rules and their destination and mention labels. */
export class ListRules {
  constructor(private readonly reader: RuleReader) {}

  /** Returns the rule list and current fallback destination. */
  execute() {
    return {
      rules: this.reader.listRules(),
      destinations: this.reader.listDestinations(),
      people: this.reader.listPeople(),
      defaultDestinationId: this.reader.findDefaultDestination(),
    };
  }
}
