import type { Diary } from "./diary.types.js";

/**
 * 实验用的原始日记。此时还没有向量。
 * updatedDiary 与 diary_001 使用同一个主键，用来观察“改正文必须重新向量化”。
 */

export const diaries: Diary[] = [
  {
    id: "diary_001",
    content:
      "今天天气很好，去公园散步了，心情愉快。看到了很多花开了，春天真美好。",
    date: "2026-01-10",
    mood: "happy",
    tags: ["生活", "散步"],
  },
  {
    id: "diary_002",
    content:
      "今天工作很忙，完成了一个重要的项目里程碑。团队合作很愉快，感觉很有成就感。",
    date: "2026-01-11",
    mood: "excited",
    tags: ["工作", "成就"],
  },
  {
    id: "diary_003",
    content:
      "周末和朋友去爬山，天气很好，心情也很放松。享受大自然的感觉真好。",
    date: "2026-01-12",
    mood: "relaxed",
    tags: ["户外", "朋友"],
  },
  {
    id: "diary_004",
    content:
      "今天学习了 Milvus 向量数据库，感觉很有意思。向量搜索技术真的很强大。",
    date: "2026-01-12",
    mood: "curious",
    tags: ["学习", "技术"],
  },
  {
    id: "diary_005",
    content:
      "晚上做了一顿丰盛的晚餐，尝试了新菜谱。家人都说很好吃，很有成就感。",
    date: "2026-01-13",
    mood: "proud",
    tags: ["美食", "家庭"],
  },
];

export const updatedDiary: Diary = {
  id: "diary_001",
  content:
    "今天下了一整天的雨，心情很糟糕。工作上遇到了很多困难，感觉压力很大。一个人在家，感觉特别孤独。",
  date: "2026-01-10",
  mood: "sad",
  tags: ["生活", "工作", "压力"],
};
