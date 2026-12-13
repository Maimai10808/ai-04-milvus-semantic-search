import { runWithMilvus } from "../infrastructure/milvus.js";

import { diaryService } from "../modules/diary/diary.service.js";

/**
 * 标量查询不把文本变成向量，因此不会调用 Embedding Model。
 * 它回答的是“字段值是否相等”，不是“这句话像不像”。
 */
async function main(): Promise<void> {
  await runWithMilvus(async () => {
    const total = await diaryService.count();

    console.log(`Entity count: ${total}`);

    console.log("\n--- findById: diary_001 ---");
    console.dir(await diaryService.findById("diary_001"), {
      depth: null,
    });

    console.log("\n--- findById: missing ---");
    console.dir(await diaryService.findById("diary_missing"), {
      depth: null,
    });

    console.log("\n--- mood == happy ---");
    console.table(await diaryService.findByMood("happy"));

    console.log("\n--- date == 2026-01-12 ---");
    console.table(
      await diaryService.queryByFilter(`date == "2026-01-12"`),
    );

    console.log('\n--- ARRAY_CONTAINS(tags, "技术") ---');
    console.table(
      await diaryService.queryByFilter(
        `ARRAY_CONTAINS(tags, "技术")`,
      ),
    );

    console.log("\n--- mood == curious AND date == 2026-01-12 ---");
    console.table(
      await diaryService.queryByFilter(
        `mood == "curious" and date == "2026-01-12"`,
      ),
    );
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
