# 项目验证报告

验证日期：2026-12-05。命令都在项目根目录执行。没有提交或推送远程仓库。

## 实际运行环境

| 项目 | 结果 |
| --- | --- |
| 操作系统 | darwin |
| Node.js | v24.5.0 |
| pnpm | 12.3.4 |
| Milvus 容器 | `milvus-standalone`，镜像 `milvusdb/milvus:v3.0.7`，状态 healthy |
| Milvus 地址 | `localhost:19530` |
| 健康检查 | `curl http://localhost:9091/healthz` 返回 `OK` |
| etcd | `milvus-etcd`，镜像 `quay.io/coreos/etcd:v3.5.25`，healthy |
| MinIO | `milvus-minio`，镜像 `milvusdb/minio:RELEASE.2024-12-18T13-15-44Z`，端口 `9000-9001` |
| Attu | `docker ps` 中没有 Attu 容器 |
| 实验集合 | `.env` 未设置 `MILVUS_COLLECTION`，因此使用默认值 `ai_diary_ts` |
| 模型 | `OPENAI_BASE_URL` 为百炼兼容模式；Chat Model 为 `qwen-plus`；Embedding Model 为 `text-embedding-v3`；`VECTOR_DIM=1024` |
| API Key | `.env` 中已配置。本文档不记录 Key 的内容 |

## 实际依赖版本

`pnpm list --depth 0`：

| 包 | 版本 | 作用 |
| --- | --- | --- |
| `@zilliz/milvus2-sdk-node` | 3.0.11 | Milvus 客户端。包声明的推荐服务版本是 v3.0.6 |
| `@langchain/openai` | 1.8.6 | OpenAI 兼容的 Embedding 与 Chat。要求 Node.js `>=22` |
| `@langchain/core` | 1.5.2 | 消息类型。代码直接导入它，所以列为直接依赖 |
| `zod` | 4.6.7 | 环境变量和返回行校验 |
| `dotenv` | 18.0.10 | 加载 `.env` |
| `typescript` | 7.0.2 | `pnpm check` 与 `pnpm build` |
| `tsx` | 4.23.15 | 直接运行 TypeScript |
| `@types/node` | 24.19.4 | `process` 等 Node 类型 |

SDK 3.0.11 对 Milvus v3.0.7 没有出现协议不兼容。创建集合、索引、加载、upsert、query、search、delete 和关闭连接都实际完成。没有为了追新而升级整套依赖。

## 审查范围

审查并实际运行了：

- `package.json`、`pnpm-lock.yaml`、`tsconfig.json`、`.env` 的键是否存在。
- `src/config`、`src/infrastructure`、`src/modules/diary`、`src/examples` 的全部 TypeScript。
- SDK 3.0.11 类型定义和 `listIndexes`、`search`、`query`、`insert`、`loadCollection` 的实现。
- LangChain `OpenAIEmbeddings` 对 `dimensions` 的传参方式。
- 本地 Milvus 上的初始化、写入、标量查询、语义检索、更新、删除、恢复和 RAG。

没有审查或修改其他 Collection、Database 和 Docker 数据卷。

## 发现的问题

### P0 — `package.json` 没有依赖，锁文件也没有项目包

根因：`package.json` 只剩脚本。`pnpm-lock.yaml` 被拼成两段，项目 importer 是空的。`node_modules` 里的 `@zilliz`、`@langchain`、`@types` 目录存在但没有符号链接。虚拟仓库 `.pnpm` 里仍留着之前安装过的包。

影响：`pnpm check`、`pnpm build` 和全部实验都无法开始。

修复：按虚拟仓库里已经存在的版本写回直接依赖，再执行 `pnpm install`。安装结果是 145 个包全部 reused，没有改成另一套主版本。

修改文件：`package.json`、`pnpm-lock.yaml`。

### P0 — TypeScript 配置不能检查 Node ESM 项目

根因：`types` 是空数组，`@types/node` 不会进入编译，`process` 无法识别。没有 `rootDir` 和 `outDir`，`tsc` 会把 JavaScript 生成到源码旁边。模板里的 `jsx: react-jsx` 和这个 Node 项目无关。

修复：`module` 与 `moduleResolution` 明确为 `NodeNext`，`types` 为 `["node"]`，输出目录为 `dist`，`include` 只含 `src`。本地导入继续使用 `.js` 后缀。

修改文件：`tsconfig.json`。

### P0 — 接上 SDK 类型后，插入数据不能通过类型检查

第一次 `pnpm check` 的实际错误：

```text
src/modules/diary/diary.repository.ts
Type 'DiaryEntity[]' is not assignable to type 'RowData[]'.
Index signature for type 'string' is missing in type 'DiaryEntity'.
```

根因：SDK 的 `data` 要求 `RowData`，也就是带字符串索引签名的行。`DiaryEntity` 是明确字段的接口。

修复：`toRow()` 按 Schema 显式构造 `id`、`vector`、`content`、`date`、`mood`、`tags`。没有使用 `as any`、`@ts-ignore` 或关闭严格检查。

另外，`noUncheckedIndexedAccess` 使 `vectors[index]` 成为 `number[] | undefined`。`toEntities()` 在写回前检查缺失向量。这个收窄是按编译选项补上的；第一次失败日志里还没出现它，是因为当时已经先写了检查。

修改文件：`src/modules/diary/diary.repository.ts`、`src/modules/diary/diary.service.ts`。

### P1 — 索引是否存在的判断读错了字段

根因：SDK 3.0.11 的 `listIndexes()` 返回 `{ status, indexes: string[] }`。实现是先 `describeIndex()`，再把 `index_descriptions[].index_name` 放进 `indexes`。原代码读取 `index_names`。这个字段不存在，可选链得到 `undefined`，于是每次都会继续 `createIndex()`。

依据来自已安装的 `dist/milvus/grpc/MilvusIndex.js` 和 `ListIndexResponse`。修复后的重复初始化已经运行成功。没有再把旧代码重新跑一遍去制造一次“索引已存在”的失败。

集合尚无索引时，`DescribeIndex` 可能返回 `IndexNotExist`。修复后把这个状态看成“索引列表为空”，而不是程序错误。

修改文件：`src/modules/diary/diary.schema.ts`、`src/infrastructure/milvus.ts`。

### P1 — 检索失败会被当成没有结果

根因：SDK 的 `search()` 在 `status.error_code` 不是成功时返回空的 `results`，不一定抛异常。`query`、`insert`、`upsert`、`delete` 和 `createCollection` 也会把业务状态放在返回值里。

实际复现：临时脚本对非法表达式 `mood ==` 做查询和检索。查询直接由状态检查抛出 `IllegalArgument`。检索的原始返回是同一个 `IllegalArgument`，并且 `results.length` 为 0；`assertMilvusSuccess()` 随后抛出，没有把这次失败交给 RAG 当成“没有日记”。临时脚本已删除。

修改文件：`src/infrastructure/milvus.ts`、`src/modules/diary/diary.repository.ts`、`src/modules/diary/diary.schema.ts`。

### P1 — 已有集合的维度没有核对

根因：`hasCollection()` 为真时直接返回。如果旧集合的 `dim` 不是 1024，后面的插入只会得到更难读的 Schema 错误。

修复：集合已存在时 `describeCollection()`，要求 `vector.dim` 等于 `VECTOR_DIM`。本次实际 Schema 是 1024，检查通过。

修改文件：`src/modules/diary/diary.schema.ts`。

### P2 — 标量实验、更新对比和删除回读不完整

原实验只有语义查询。精确查询、更新后的语义变化、删除后的回读都无法靠现有脚本独立观察。

修复：

- 新增 `src/examples/scalar.ts` 和 `pnpm run scalar`。
- Repository 增加 `findMany()`、`findByMood()` 和 `count()`。这些函数不调用模型。
- `update.ts` 在更新前后各做一次语义检索。
- `delete.ts` 打印删除前后的回读和 `delete_cnt`。
- `query.ts` 支持 `--limit` 和 `--mood`，并忽略 pnpm 传进来的单独 `--`。

### P2 — RAG 把检索上下文之外的日历细节说成事实

第一次 RAG 问答时，家人和朋友的问题得到了正确的日记内容，但模型补充了错误的星期几。提示词随后增加了一条：可以引用日记中的日期，不要补充星期几或未记录的人名。按最终提示词重新执行了全部 RAG 问题，最终回答不再写星期几。

修改文件：`src/modules/diary/diary.rag.ts`。

### P3 — 记录但不要求在本次落地

- RAG 没有使用 `minScore`。超范围问题仍会带回低分日记。
- 没有重排、混合检索、文档切分和多用户隔离。
- 没有引入测试框架。实验脚本本身就是可重复的观察入口。
- upsert 响应同时给出 `insert_cnt`、`delete_cnt` 和 `upsert_cnt`。实体数以 `count()` 为准。

## 修改的文件

| 文件 | 变化 |
| --- | --- |
| `package.json` | 恢复依赖和 `scalar` 脚本 |
| `pnpm-lock.yaml` | 由 `pnpm install` 重新生成 |
| `tsconfig.json` | NodeNext、Node 类型、`dist` 输出 |
| `.env.example` | 新增，不含真实 Key |
| `src/config/env.ts` | 补充配置为什么要提前校验 |
| `src/infrastructure/milvus.ts` | 状态检查和连接关闭 |
| `src/infrastructure/ai.ts` | 向量维度和数量检查，错误信息指明配置项 |
| `src/modules/diary/diary.types.ts` | 说明 COSINE 分数方向 |
| `src/modules/diary/diary.schema.ts` | 幂等索引、维度核对、Strong |
| `src/modules/diary/diary.data.ts` | 说明更新样本与 `diary_001` 共用主键 |
| `src/modules/diary/diary.repository.ts` | 状态检查、标量查询、`RowData` 映射 |
| `src/modules/diary/diary.service.ts` | 向量下标收窄；标量查询不经过模型 |
| `src/modules/diary/diary.rag.ts` | 区分 RAG 和 Agent；收紧回答边界 |
| `src/examples/init.ts` | 说明初始化不调用模型 |
| `src/examples/insert.ts` | 打印实体数 |
| `src/examples/query.ts` | Top-K、心情过滤、忽略 `--` |
| `src/examples/scalar.ts` | 新增 |
| `src/examples/update.ts` | 更新前后的语义对比 |
| `src/examples/delete.ts` | 删除前后的回读 |
| `src/examples/rag.ts` | 忽略单独的 `--` |
| `docs/MILVUS_LEARNING_GUIDE.md` | 新增 |
| `docs/PROJECT_VALIDATION_REPORT.md` | 新增 |

`.env` 没有修改。源码、日志摘录和文档中没有写入 API Key。没有 `as any`、`@ts-ignore` 或 `ts-nocheck`。

## 实际执行的命令

环境检查：

```bash
node -v
pnpm -v
docker ps
curl http://localhost:9091/healthz
pnpm install
```

静态检查和初始化：

```bash
pnpm check
pnpm build
pnpm run init
node dist/examples/init.js
pnpm run init
```

数据与检索：

```bash
pnpm run insert
pnpm run insert
pnpm run scalar
pnpm run query "我最近有哪些户外活动？"
pnpm run query "最近有哪些值得骄傲的事情？"
pnpm run query "关于学习技术的日记"
pnpm run query "我最近做过什么美食？"
pnpm run query -- --limit 1 "我最近有哪些户外活动？"
pnpm run query -- --mood relaxed "我最近有哪些户外活动？"
pnpm run update
pnpm run delete single
pnpm run delete batch
pnpm run delete mood
pnpm run query "我最近做过什么美食？"
pnpm run insert
pnpm run scalar
```

RAG 按最终提示词执行：

```bash
pnpm run rag "我最近做了什么让我感到快乐的事情？"
pnpm run rag "我最近学习了哪些技术？"
pnpm run rag "最近有哪些与家人和朋友有关的事情？"
pnpm run rag "我最近有没有去火星旅行？"
```

最终再次确认编译产物：

```bash
pnpm check
pnpm build
node dist/examples/scalar.js
node dist/examples/query.js "关于学习技术的日记"
```

另外用一次临时脚本读取了 `describeCollection()` 和 `describeIndex()`，并发送了非法表达式。脚本不在仓库里。

## 实际测试结果

| Test Case | Expected Result | Actual Result | Status |
| --- | --- | --- | --- |
| TypeScript Check | 无类型错误 | 修复后 `pnpm check` 退出码 0。修复前 `DiaryEntity` 不能赋给 `RowData` | PASS |
| Build | 编译成功 | `tsc` 输出到 `dist`，最终再次成功 | PASS |
| ESM 两种运行方式 | `tsx` 与编译后的 `node` 都能解析 `.js` 导入 | `init`、`scalar`、`query` 的 `dist` 产物运行成功，学习技术查询的三条结果与 `tsx` 一致 | PASS |
| Milvus Connection | 连接成功 | 日志为 `Milvus connected: localhost:19530`。各脚本执行完回到 shell，退出码 0 | PASS |
| Collection Init | 初始化成功 | 创建 `ai_diary_ts`，一致性 `Strong`。字段含 1024 维 `FloatVector` 和 `Array` 元素为 `VarChar` 的 `tags`。索引 `diary_vector_index` 为 FLAT / COSINE，状态 `Finished`，随后 load | PASS |
| Idempotent Init | 重复执行成功 | 编译后的 `node dist/examples/init.js` 和再次 `pnpm run init` 都提示集合与索引已存在，并成功 load | PASS |
| Insert | 数据写入成功 | 两次 upsert 的主键都是 `diary_001` 到 `diary_005`，`count()` 两次都是 5 | PASS |
| Scalar Query | 精确查询成功 | `diary_001` 返回公园散步原文；缺失 id 返回 `null`；`happy` 1 条；`2026-01-12` 2 条；标签“技术”为 `diary_004`；心情和日期组合为 `diary_004` | PASS |
| Vector Search | 语义检索成功 | 见下方检索表。Top-1 与问题语义一致，分数随模型实际返回，没有写死预期分数 | PASS |
| Filtered Search / Top-K | 参数生效 | `--limit 1` 只返回 `diary_003`，分数 0.6918。`--mood relaxed` 只返回这一篇，公园散步被过滤 | PASS |
| Update | 数据和向量一起更新 | 更新前 `diary_001` 为公园散步 / `happy`。更新后正文、`sad` 和标签已变。公园查询分数从 0.8231 降到 0.4500，排名从第 1 变成第 3。雨天查询中它以 0.9069 回到第 1 | PASS |
| Delete | 只删除本集合中的目标实体 | `single` 删除 1 条，`diary_005` 变为 `null`，count 4。`batch` 删除 2 条，count 2。`mood` 删除更新后的 `sad` 日记 1 条，count 1。之后的美食检索只剩 `diary_004`，分数 0.4406，没有 `diary_005` | PASS |
| Delete 不调用模型 | 删除链路不向量化 | 调用链没有进入 `ai.ts`。删除日志中没有生成向量的日志 | PASS |
| 失败不当成空结果 | 非法检索要报错 | 非法表达式的 search 原始 `results` 长度为 0，状态为 `IllegalArgument`；项目代码抛出 `Milvus search failed` | PASS |
| RAG | 完整链路正常 | 四次回答都带 sources，进程正常退出。对照见下方 | PASS |
| 实验数据恢复 | 回到初始五篇日记 | 删除后执行 `pnpm run insert`，count 为 5。`diary_001` 恢复为公园散步、`happy`、标签“生活/散步”。最终 `scalar` 和编译后的语义查询仍能读到这批数据 | PASS |
| Attu 界面 | 能看到集合和实体变化 | 当前 Docker 没有 Attu 容器，没有打开界面 | BLOCKED |

### 语义检索的实际 Top-3

分数是 `text-embedding-v3` 与当前 Milvus 数据的一次真实结果，不是代码里的常量。

| 查询 | 第 1 条 | 第 2 条 | 第 3 条 |
| --- | --- | --- | --- |
| 我最近有哪些户外活动？ | `diary_003` 爬山 0.6918 | `diary_001` 公园散步 0.5795 | `diary_002` 工作 0.5334 |
| 最近有哪些值得骄傲的事情？ | `diary_002` 项目里程碑 0.6637 | `diary_005` 做晚餐 0.5763 | `diary_004` 学习 Milvus 0.5170 |
| 关于学习技术的日记 | `diary_004` 0.6176 | `diary_002` 0.5043 | `diary_005` 0.4731 |
| 我最近做过什么美食？ | `diary_005` 0.6795 | `diary_003` 0.4786 | `diary_002` 0.4713 |

第三条经常只是剩下的比较接近的日记。这正是 Top-K 和相关性之间的差别。

### RAG 的实际对照

| 问题 | 检索到的主要来源 | 回答是否站得住 |
| --- | --- | --- |
| 我最近做了什么让我感到快乐的事情？ | `diary_002` 0.6315，`diary_005` 0.6185，`diary_003` 0.5978 | 回答分别引用 1 月 11 日的项目、1 月 12 日爬山和 1 月 13 日晚餐，没有写星期几 |
| 我最近学习了哪些技术？ | `diary_004` 0.6412，另两篇约 0.51 | 回答只把 Milvus 当作学过的技术，并说明其他日记没有提到新技术 |
| 最近有哪些与家人和朋友有关的事情？ | `diary_005` 0.5950，`diary_002` 0.5666，`diary_003` 0.5484 | 回答采用晚餐和爬山。工作团队合作被检索到了，但没有被说成家人 |
| 我最近有没有去火星旅行？ | `diary_003` 0.4782，`diary_002` 0.4518，`diary_004` 0.4288 | 回答明确写日记中没有相关记录，没有编造火星旅行 |

快乐问题的 Top-3 没有包含公园散步。回答也没有凭空补上它。这说明 RAG 只能看见本次检索结果，看不见集合里的其他实体。

## 未完成的测试

| 项目 | 原因 |
| --- | --- |
| Attu 中观察实体变化 | 环境里没有运行 Attu 容器。Milvus、etcd 和 MinIO 是健康的，集合内容已通过 SDK 核对 |
| 自动化测试框架中的断言 | 项目目标是学习脚本，没有新增测试框架。上面的结果来自直接运行脚本 |
| 其他 Collection 或数据卷的破坏性测试 | 明确排除。删除只使用 `ai_diary_ts` 的过滤表达式 |

没有因为缺少 Key 而跳过模型测试。Key 已配置，Embedding 和 Chat Model 调用都实际返回。

## 剩余风险

- 超范围问题的回答在说明没有火星记录之后，把本次检索到的 1 月 11 日和 12 日说得像全部日记。集合里还有 1 月 10 日和 13 日，只是这次没进 Top-3。模型可能把检索子集说成全集。
- RAG 不设相似度阈值。只要集合非空，Top-K 通常不会空，低分文档仍会进入 Prompt。
- System Message 不能可靠挡住提示注入。它只要求模型把日记当数据。
- 向量只编码正文。只存在于标签、不存在于正文的信息，语义检索可能找不到。
- FLAT 和 Strong 适合这 5 篇日记，不适合直接搬到大数据量或高并发读取。
- upsert 返回的三个计数字段都可能是 `5`。监控如果误用 `delete_cnt`，会产生错误告警。
- 更换 Embedding Model 或 `VECTOR_DIM` 后，旧集合会被维度检查拦住。需要只删除 `ai_diary_ts` 再重新初始化和写入，不能在一套旧向量上混入新模型。

## 后续优化建议

这些建议没有在本次实现：

1. 给 RAG 增加可观察的低分提示，而不是先写死一个阈值。
2. 长日记要先切块，再决定每块保留哪些标量。
3. 如果引入 MySQL，用 Outbox 和稳定主键同步 Milvus，不要在请求里同步双写。
4. 需要关键词与语义同时生效时，再考虑混合检索和重排。
5. 多用户数据至少要加所有者和过滤条件，然后再谈权限认证。
