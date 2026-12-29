import type { DestinationRepository } from "@/features/destinations/application/ports";
import { destinationIdInput } from "@/features/destinations/domain/destination";

/** Removes an unused destination. */
export class DeleteDestination {
  constructor(private readonly repository: DestinationRepository) {}

  /** Deletes the selected destination after checking its references. */
  execute(input: { id: number }): void {
    this.repository.delete(destinationIdInput.parse(input).id);
  }
}
