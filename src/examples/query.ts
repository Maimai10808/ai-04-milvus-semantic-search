import { runWithMilvus } from "../infrastructure/milvus.js";

import {
  diaryService,
} from "../modules/diary/diary.service.js";

import type { Mood } from "../modules/diary/diary.types.js";

const MOODS = [
  "happy",
  "excited",
  "relaxed",
  "curious",
  "proud",
  "sad",
] as const;

function parseArgs(argv: string[]): {
  query: string;
  mood?: Mood;
  limit: number;
} {
  const words: string[] = [];
  let mood: Mood | undefined;
  let limit = 3;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];

    if (arg === "--mood") {
      const value = argv[index + 1];
      index += 1;

      if (!value || !MOODS.includes(value as Mood)) {
        throw new Error(
          `--mood must be one of: ${MOODS.join(", ")}`,
        );
      }

      mood = value as Mood;
      continue;
    }

    if (arg === "--limit") {
      const value = Number(argv[index + 1]);
      index += 1;

      if (!Number.isInteger(value) || value < 1) {
        throw new Error("--limit must be a positive integer");
      }

      limit = value;
      continue;
    }

    if (arg === "--") {
      continue;
    }

    if (arg) {
      words.push(arg);
    }
  }

  return {
    query: words.join(" ") || "我想看看关于户外活动的日记",
    limit,
    ...(mood ? { mood } : {}),
  };
}

async function main(): Promise<void> {
  await runWithMilvus(async () => {
    const { query, mood, limit } = parseArgs(process.argv.slice(2));

    console.log(`Query: ${query}`);
    console.log(`Top-K: ${limit}`);

    if (mood) {
      console.log(`Mood filter: ${mood}`);
    }

    const results = await diaryService.search(query, {
      limit,
      ...(mood ? { mood } : {}),
    });

    console.table(
      results.map((diary) => ({
        id: diary.id,
        date: diary.date,
        mood: diary.mood,
        score: diary.score.toFixed(4),
        content: diary.content,
      })),
    );
  });
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
