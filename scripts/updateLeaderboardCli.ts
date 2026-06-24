import { updateLeaderboard } from "./updateLeaderboard";

updateLeaderboard().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
