import { timingSafeEqual } from "node:crypto";
import { INTAKE_SECRET_PURPOSE } from "@/app/boot.server";
import { getConfig } from "@/app/config.server";
import { AbandonWaiting } from "@/features/activity/application/abandon-waiting.use-case";
import { GetMessageDetail } from "@/features/activity/application/get-message-detail.use-case";
import { ListActivity } from "@/features/activity/application/list-activity.use-case";
import { abandonWaiting } from "@/features/activity/infrastructure/drizzle-abandon-waiting.server";
import { DrizzleActivityReader } from "@/features/activity/infrastructure/drizzle-activity.reader.server";
import { CheckSession } from "@/features/auth/application/check-session.use-case";
import { LogIn } from "@/features/auth/application/log-in.use-case";
import { LogOut } from "@/features/auth/application/log-out.use-case";
import { DrizzleAuthRepository } from "@/features/auth/infrastructure/drizzle-auth.repository.server";
import { scryptPasswordHasher } from "@/features/auth/infrastructure/scrypt-password-hasher.server";
import { AddDestination } from "@/features/destinations/application/add-destination.use-case";
import { DeleteDestination } from "@/features/destinations/application/delete-destination.use-case";
import { ListDestinations } from "@/features/destinations/application/list-destinations.use-case";
import { TestDestination } from "@/features/destinations/application/test-destination.use-case";
import { UpdateDestination } from "@/features/destinations/application/update-destination.use-case";
import { DestinationError } from "@/features/destinations/domain/errors";
import { DrizzleDestinationRepository } from "@/features/destinations/infrastructure/drizzle-destination.repository.server";
import { GetConnection } from "@/features/intake/application/get-connection.use-case";
import { ReceiveMessage } from "@/features/intake/application/receive-message.use-case";
import { ReplaceIntakeAddress } from "@/features/intake/application/replace-intake-address.use-case";
import { RevealIntakeAddress } from "@/features/intake/application/reveal-intake-address.use-case";
import { DrizzleIntakeRepository } from "@/features/intake/infrastructure/drizzle-intake.repository.server";
import {
  AddPerson,
  DeletePerson,
  ListPeople,
  UpdatePerson,
} from "@/features/people/application/manage-people.use-cases";
import { DrizzlePersonRepository } from "@/features/people/infrastructure/drizzle-person.repository.server";
import { ResendDelivery } from "@/features/relay/application/resend-delivery.use-case";
import { DrizzleDeliveryRepository } from "@/features/relay/infrastructure/drizzle-delivery.repository.server";
import { DeleteRule } from "@/features/rules/application/delete-rule.use-case";
import { GetRuleEditor } from "@/features/rules/application/get-rule-editor.use-case";
import { ListRules } from "@/features/rules/application/list-rules.use-case";
import type { RuleTestTransport } from "@/features/rules/application/ports";
import { SaveRule } from "@/features/rules/application/save-rule.use-case";
import { SendRuleTest } from "@/features/rules/application/send-rule-test.use-case";
import { SetDefaultDestination } from "@/features/rules/application/set-default-destination.use-case";
import { ToggleRule } from "@/features/rules/application/toggle-rule.use-case";
import { DrizzleRuleRepository } from "@/features/rules/infrastructure/drizzle-rule.repository.server";
import { DrizzleRuleReader } from "@/features/rules/infrastructure/drizzle-rule-reader.server";
import { openDatabase } from "@/shared/db/database.server";
import { ControlledDiscordGateway } from "@/shared/discord/controlled-discord-gateway.server";
import { identifyDestinationToken } from "@/shared/discord/destination-token.server";
import type { FailureCode } from "@/shared/discord/discord-gateway";
import { failureMessages } from "@/shared/discord/failure-messages";
import { HttpDiscordGateway } from "@/shared/discord/http-discord-gateway.server";
import { systemClock } from "@/shared/providers/clock";
import { hashToken, randomToken } from "@/shared/providers/random.server";

import {
  createSecretBox,
  SecretDecryptionError,
} from "@/shared/security/secret-box.server";

function matchesDigest({
  expected,
  actual,
}: {
  expected: string;
  actual: string;
}) {
  const storedDigest = Buffer.from(expected, "hex");
  const presentedDigest = Buffer.from(actual, "hex");
  return (
    storedDigest.length === presentedDigest.length &&
    timingSafeEqual(storedDigest, presentedDigest)
  );
}

function isFailureCode(code: string): code is FailureCode {
  return Object.hasOwn(failureMessages, code);
}

function toDate(timestamp: number): Date {
  return new Date(timestamp);
}

function createContainer() {
  const config = getConfig();
  const database = openDatabase(config.DATA_DIR);
  const activity = {
    sendingPaused: config.SENDING_PAUSED,
    reader: new DrizzleActivityReader(database.db),
    clock: systemClock,
    timeZone: config.TZ,
  };
  const repository = new DrizzleAuthRepository(database.db);
  const dependencies = {
    repository,
    hasher: scryptPasswordHasher,
    tokens: { create: randomToken, digest: hashToken },
    clock: systemClock,
  };
  const intakeRepository = new DrizzleIntakeRepository(database.db);
  const box = createSecretBox(config.APP_SECRET);
  const destinationRepository = new DrizzleDestinationRepository(database.db);
  const personRepository = new DrizzlePersonRepository(database.db);
  const ruleReader = new DrizzleRuleReader({ db: database.db, toDate });
  const ruleRepository = new DrizzleRuleRepository(database.db);
  const destinationDependencies = {
    repository: destinationRepository,
    gateway: new ControlledDiscordGateway({
      db: database.db,
      clock: systemClock,
      transport: new HttpDiscordGateway(),
      sendingPaused: config.SENDING_PAUSED,
      identifyCredential: (credential) =>
        identifyDestinationToken({ credential, decrypt: box.decrypt }),
    }),
    secrets: box,
    clock: systemClock,
  };
  const ruleTestTransport: RuleTestTransport = {
    async send({ id, message }) {
      const { gateway } = destinationDependencies;
      const test = new TestDestination({
        ...destinationDependencies,
        gateway: {
          inspect: (address) => gateway.inspect(address),
          send: ({ address }) => gateway.send({ address, message }),
        },
      });
      try {
        return await test.execute({ id });
      } catch (error) {
        if (error instanceof DestinationError) {
          const { code } = error;
          if (code === "destination_not_found" || isFailureCode(code)) {
            return { status: "failed", code };
          }
        }
        throw error;
      }
    },
  };
  const address = {
    repository: intakeRepository,
    origin: config.APP_URL,
    open(value: string) {
      try {
        return box.decrypt({ value, purpose: INTAKE_SECRET_PURPOSE });
      } catch (error) {
        if (error instanceof SecretDecryptionError) {
          return null;
        }
        throw error;
      }
    },
  };
  return {
    database,
    listActivity: new ListActivity(activity),
    abandonWaiting: new AbandonWaiting({
      ...activity,
      abandon: (now) => abandonWaiting({ db: database.db, now }),
    }),
    getMessageDetail: new GetMessageDetail(activity),
    resendDelivery: new ResendDelivery({
      sendingPaused: config.SENDING_PAUSED,
      repository: new DrizzleDeliveryRepository(database.db, (credential) =>
        identifyDestinationToken({ credential, decrypt: box.decrypt }),
      ),
      clock: systemClock,
    }),
    getRuleEditor: new GetRuleEditor({
      reader: ruleReader,
      clock: systemClock,
      toDate,
      timeZone: config.TZ,
    }),
    listRules: new ListRules(ruleReader),
    sendRuleTest: new SendRuleTest({
      reader: ruleReader,
      transport: ruleTestTransport,
      toDate,
      timeZone: config.TZ,
    }),
    saveRule: new SaveRule({ repository: ruleRepository, clock: systemClock }),
    deleteRule: new DeleteRule(ruleRepository),
    toggleRule: new ToggleRule({
      repository: ruleRepository,
      clock: systemClock,
    }),
    setDefaultDestination: new SetDefaultDestination(ruleRepository),
    addPerson: new AddPerson({
      repository: personRepository,
      clock: systemClock,
    }),
    updatePerson: new UpdatePerson(personRepository),
    deletePerson: new DeletePerson(personRepository),
    listPeople: new ListPeople(personRepository),
    addDestination: new AddDestination(destinationDependencies),
    updateDestination: new UpdateDestination(destinationDependencies),
    deleteDestination: new DeleteDestination(destinationRepository),
    testDestination: new TestDestination(destinationDependencies),
    listDestinations: new ListDestinations({
      repository: destinationRepository,
      timeZone: config.TZ,
    }),
    checkSession: new CheckSession(dependencies),
    logIn: new LogIn(dependencies),
    logOut: new LogOut(dependencies),
    receiveMessage: new ReceiveMessage({
      repository: intakeRepository,
      clock: systemClock,
      digest: hashToken,
      matches: matchesDigest,
    }),
    getConnection: new GetConnection({
      ...address,
      timeZone: config.TZ,
      clock: systemClock,
    }),
    revealIntakeAddress: new RevealIntakeAddress(address),
    replaceIntakeAddress: new ReplaceIntakeAddress({
      repository: intakeRepository,
      create: randomToken,
      digest: hashToken,
      seal: (value) => box.encrypt({ value, purpose: INTAKE_SECRET_PURPOSE }),
    }),
  };
}

let container: ReturnType<typeof createContainer> | undefined;

/** Opens the SSR bundle's connection on first use and assembles use cases. */
export function getContainer() {
  container ??= createContainer();
  return container;
}
