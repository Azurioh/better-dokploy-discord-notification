import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { withDataDirectory } from "@/shared/testing/test-database.server";

const GUIDE = readFileSync("README.md", "utf8");
const [, updateSection, backupSection] = GUIDE.split(
  /^## (?:Update|Back up and restore|Known limits)$/m,
);
const [update] = commandsIn(updateSection);
const [backup, restore, restart] = commandsIn(backupSection);

function commandsIn(section: string): string[] {
  return Array.from(
    section.matchAll(/```sh\n([\s\S]*?)```/g),
    ([, commands]) => commands,
  );
}
// Model named volume reuse and container mounts while tar runs on real directories.
const VOLUME_FIXTURE = String.raw`
docker() {
  case "$1" in
    volume)
      if [ "$#" -eq 2 ]; then
        basename "$(mktemp -d ./restored.XXXXXX)"
      else
        mkdir -p "$3"
        printf '%s\n' "$3"
      fi
      ;;
    container)
      test "$2" = "inspect" && test "$3" = "--format" || return 1
      test "$4" = '{{range .Mounts}}{{if and (eq .Type "volume") (eq .Destination "/data")}}{{.Name}}{{end}}{{end}}' || return 1
      printf '%s\n' "$active_volume"
      ;;
    stop) test -n "$active_volume" && running=no ;;
    start) test -n "$active_volume" && running=yes ;;
    rm) test "$running" = no && active_volume= ;;
    run)
      shift
      detached=no
      volume=
      while [ "$#" -gt 0 ] && [ "$1" != "relais:local" ]; do
        case "$1" in
          --detach) detached=yes; shift ;;
          --name|--publish|--env-file|--env) shift 2 ;;
          --volumes-from)
            test "$2" = "relais:ro" && test "$running" = no || return 1
            volume=$active_volume
            shift 2
            ;;
          --mount) volume=$(printf '%s\n' "$2" | cut -d, -f2 | cut -d= -f2); shift 2 ;;
          --rm|--interactive) shift ;;
          *) return 1 ;;
        esac
      done
      shift
      if [ "$#" -gt 0 ]; then
        test "$1 $2 $3" = "tar -C /data" || return 1
        shift 3
        tar -C "$volume" "$@"
      else
        test "$detached" = yes && test -d "$volume" || return 1
        active_volume=$volume
        running=yes
      fi
      ;;
    *) return 1 ;;
  esac
}
mkdir relais-data
active_volume=relais-data
running=yes
printf '%s\n' original > "$active_volume/before-restore"
`;

it("backs up the active volume including a marker added after restoration", async () => {
  await withDataDirectory((cwd) => {
    const script = [
      VOLUME_FIXTURE,
      backup,
      restore,
      restart,
      'printf "%s\\n" restored > "$active_volume/after-restore"',
      "restored_volume=$active_volume",
      update,
      'test "$active_volume" = "$restored_volume"',
      backup,
      "tar -tzf relais-data.tar.gz",
    ].join("\n");
    const listing = execFileSync("sh", ["-ec", script], {
      cwd,
      encoding: "utf8",
    });
    expect(listing.split("\n")).toEqual(
      expect.arrayContaining(["./before-restore", "./after-restore"]),
    );
  });
});

it("restores each archive into a new empty volume", async () => {
  await withDataDirectory((cwd) => {
    const script = [
      VOLUME_FIXTURE,
      backup,
      restore,
      restart,
      "first_volume=$active_volume",
      'touch "$first_volume/first-restore-only"',
      restore,
      restart,
      'test "$active_volume" != "$first_volume"',
      'test -f "$active_volume/before-restore"',
      'test ! -e "$active_volume/first-restore-only"',
    ].join("\n");
    expect(() => execFileSync("sh", ["-ec", script], { cwd })).not.toThrow();
  });
});
