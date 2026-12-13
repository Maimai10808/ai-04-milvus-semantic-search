import { runWithMilvus } from "../infrastructure/milvus.js";

import { diaryService } from "../modules/diary/diary.service.js";

async function main(): Promise<void> {
  const mode = process.argv[2];

  await runWithMilvus(async () => {
    switch (mode) {
      case "single": {
        const id = "diary_005";

        console.log("Before:", await diaryService.findById(id));

        const result = await diaryService.deleteById(id);

        console.log("Single delete:");
        console.dir(
          {
            status: result.status,
            delete_cnt: result.delete_cnt,
          },
          { depth: null },
        );
        console.log("After:", await diaryService.findById(id));
        console.log("Entity count:", await diaryService.count());

        break;
      }

      case "batch": {
        const ids = ["diary_002", "diary_003"];

        console.log(
          "Before:",
          await diaryService.queryByFilter(
            `id in ["diary_002", "diary_003"]`,
          ),
        );

        const result = await diaryService.deleteByIds(ids);

        if (!result) {
          throw new Error("Batch delete returned no result");
        }

        console.log("Batch delete:");
        console.dir(
          {
            status: result.status,
            delete_cnt: result.delete_cnt,
          },
          { depth: null },
        );
        console.log(
          "After:",
          await diaryService.queryByFilter(
            `id in ["diary_002", "diary_003"]`,
          ),
        );
        console.log("Entity count:", await diaryService.count());

        break;
      }

      case "mood": {
        console.log("Before:", await diaryService.findByMood("sad"));

        const result = await diaryService.deleteByMood("sad");

        console.log("Conditional delete:");
        console.dir(
          {
            status: result.status,
            delete_cnt: result.delete_cnt,
          },
          { depth: null },
        );
        console.log("After:", await diaryService.findByMood("sad"));
        console.log("Entity count:", await diaryService.count());

        break;
      }

      default: {
        console.log(`
Available commands:

pnpm run delete single
pnpm run delete batch
pnpm run delete mood
`);

        break;
      }
    }
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
