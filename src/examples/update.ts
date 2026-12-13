import { runWithMilvus } from "../infrastructure/milvus.js";

import { updatedDiary } from "../modules/diary/diary.data.js";

import { diaryService } from "../modules/diary/diary.service.js";

async function printSearch(title: string, query: string): Promise<void> {
  const results = await diaryService.search(query, {
    limit: 3,
  });

  console.log(`\n${title}`);
  console.log(`Query: ${query}`);
  console.table(
    results.map((diary) => ({
      id: diary.id,
      score: diary.score.toFixed(4),
      mood: diary.mood,
      content: diary.content,
    })),
  );
}

async function main(): Promise<void> {
  await runWithMilvus(async () => {
    const before = await diaryService.findById(updatedDiary.id);

    console.log("Before update:");
    console.dir(before, { depth: null });

    await printSearch(
      "Search before update",
      "去公园散步，看到花开了",
    );

    const result = await diaryService.update(updatedDiary);

    console.log("\nUpdate result:");
    console.dir(
      {
        status: result.status,
        upsert_cnt: result.upsert_cnt,
      },
      { depth: null },
    );

    const after = await diaryService.findById(updatedDiary.id);

    console.log("\nAfter update:");
    console.dir(after, { depth: null });

    await printSearch(
      "Search after update",
      "去公园散步，看到花开了",
    );
    await printSearch(
      "Search for the new meaning",
      "下雨天心情很糟糕，感到孤独和压力",
    );
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
