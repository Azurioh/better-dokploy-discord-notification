import { createServerFn } from "@tanstack/react-start";
import { getContainer } from "@/app/container.server";
import { requireSession } from "@/app/require-session";
import {
  personIdInput,
  personInput,
  updatePersonInput,
} from "@/features/people/domain/person";

/** Lists the people and roles available to the owner. */
export const listPeople = createServerFn({ method: "GET" })
  .middleware([requireSession])
  .handler(() => getContainer().listPeople.execute());

/** Adds a person or role. */
export const addPerson = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .validator(personInput)
  .handler(({ data }) => getContainer().addPerson.execute(data));

/** Updates an existing person or role. */
export const updatePerson = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .validator(updatePersonInput)
  .handler(({ data }) => getContainer().updatePerson.execute(data));

/** Deletes an unused person or role. */
export const deletePerson = createServerFn({ method: "POST" })
  .middleware([requireSession])
  .validator(personIdInput)
  .handler(({ data }) => getContainer().deletePerson.execute(data));
