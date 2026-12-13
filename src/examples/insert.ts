import { runWithMilvus } from "../infrastructure/milvus.js";

import { diaries } from "../modules/diary/diary.data.js";

import {
  diaryService,
} from "../modules/diary/diary.service.js";

async function main(): Promise<void> {
  await runWithMilvus(async () => {
    console.log("Generating diary embeddings...");

    const result = await diaryService.saveMany(diaries);
    const total = await diaryService.count();

    console.dir(result, {
      depth: null,
    });

    console.log(`✓ Upserted ${diaries.length} diaries`);
    console.log(`✓ Collection entity count: ${total}`);
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
