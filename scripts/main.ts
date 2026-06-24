import { updateLeaderboard } from "./updateLeaderboard";

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

async function main(): Promise<void> {
  console.log("Updating sweep data...");

  await updateLeaderboard();

  console.log("Sweep data update complete.");
}
