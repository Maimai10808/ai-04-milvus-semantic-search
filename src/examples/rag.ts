import { runWithMilvus } from "../infrastructure/milvus.js";

import {
  diaryRAGService,
} from "../modules/diary/diary.rag.js";

async function main(): Promise<void> {
  await runWithMilvus(async () => {
    const question =
      process.argv
        .slice(2)
        .filter((arg) => arg !== "--")
        .join(" ") ||
      "我最近做了什么让我感到快乐的事情？";

    console.log("Question:");
    console.log(question);

    const result = await diaryRAGService.answer(
      question,
      3,
    );

    console.log("\n========== Retrieved Sources ==========\n");

    for (const source of result.sources) {
      console.log(`ID: ${source.id}`);
      console.log(`Date: ${source.date}`);
      console.log(`Score: ${source.score.toFixed(4)}`);
      console.log(`Content: ${source.content}`);
      console.log("----------------------------------------");
    }

    console.log("\n========== AI Answer ==========\n");

    console.log(result.answer);
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
