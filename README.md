# Milvus 日记向量检索

[Engineering Lab](https://github.com/Maimai10808/engineering-lab) · AI-04 · `ai-04-milvus-semantic-search`

[学习指南](docs/MILVUS_LEARNING_GUIDE.md) · [实验记录](docs/PROJECT_VALIDATION_REPORT.md) · [数据访问层](src/modules/diary/diary.repository.ts)

```sh
pnpm install --frozen-lockfile
pnpm run check
```

要做检索实验，按 [.env.example](.env.example) 创建本机 `.env`。配置 Milvus 地址、独立的集合名和与 Embedding 模型匹配的向量维度。调用模型时填写 `OPENAI_API_KEY`。

在独立集合中依次运行 `pnpm run init` 和 `pnpm run insert`，然后用 `pnpm run query -- 今天学到了什么` 查看相似条目。初始化和写入会修改数据库。
