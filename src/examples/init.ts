import { runWithMilvus } from "../infrastructure/milvus.js";

import {
  initializeDiaryCollection,
} from "../modules/diary/diary.schema.js";

/**
 * 初始化只创建集合、索引并加载，不调用 Embedding Model。
 * 可以重复执行。
 */
async function main(): Promise<void> {
  await runWithMilvus(async () => {
    await initializeDiaryCollection();

    console.log("✓ Initialization completed");
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
