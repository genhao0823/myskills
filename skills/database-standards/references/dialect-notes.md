# 常见数据库引擎方言与实践速查

本文件是 [SKILL.md](../SKILL.md) 的引擎补充，仅在确定项目使用对应数据库时按需查阅。

## 1. MySQL / MariaDB

- **存储引擎与字符集**：统一 `ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci`（MySQL 8.0+）或 `utf8mb4_unicode_ci`；禁止 `utf8`（3 字节残缺编码）和 `MyISAM`。
- **类型选择**：
  - 主键：`BIGINT UNSIGNED AUTO_INCREMENT`（或应用层有序 ID）
  - 时间：优先 `DATETIME`（或 `DATETIME(3)`/`DATETIME(6)`），避免 32 位 `TIMESTAMP` 的 2038 年上限
  - 布尔：`TINYINT(1)`
  - 金额：`DECIMAL(18,2)`（按业务精度定）
- **常见坑**：
  - 批量分页 `LIMIT offset, size` 在大 offset 时会回表扫描丢弃大量行，改用延迟关联或键集分页。
  - `VARCHAR` 长度按实际需求设限，注意联合索引字节上限与排序缓冲区内存占用。
  - 在线加索引/加列评估 `ALGORITHM=INPLACE/INSTANT` 与 `LOCK=NONE`，避免业务高峰锁全表。

## 2. PostgreSQL

- **命名与 Schema**：表名、列名、Schema 名统一全小写 `snake_case`（避免双引号区分大小写带来的麻烦）；按领域或权限边界合理使用非 `public` Schema 时，在连接与迁移配置中显式固定 `search_path`。
- **类型选择**：
  - 主键：`BIGINT GENERATED ALWAYS AS IDENTITY`（优先于旧式 `BIGSERIAL`）或 `UUID`
  - 时间：统一 **`TIMESTAMPTZ`**（`timestamp with time zone`），避免无时区 `TIMESTAMP` 造成跨时区歧义
  - 文本：直接用 `TEXT` + 必要长度 `CHECK` 约束，性能与 `VARCHAR(n)` 等价且改上限无需重建表
  - JSON：统一用 **`JSONB`**（二进制可索引），不用纯文本 `JSON`
  - 布尔：原生 `BOOLEAN`
- **常见坑**：
  - 生产建索引优先 `CREATE INDEX CONCURRENTLY`（注意不可放在普通事务块内，迁移工具需声明非事务执行）。
  - 频繁更新的大表关注 MVCC 膨胀与 `autovacuum` 配置；长事务会阻塞 `VACUUM` 回收死元组。
  - 软删除场景下可利用部分唯一索引（`CREATE UNIQUE INDEX ... WHERE deleted_at IS NULL`）优雅解决重名重建问题。

## 3. SQLite（嵌入式 / 客户端 / 桌面应用）

- **并发与持久化模式**：启动连接即显式开启 `PRAGMA journal_mode = WAL;`、`PRAGMA foreign_keys = ON;`、`PRAGMA busy_timeout = 5000;`。
- **类型与精度**：SQLite 具动态类型亲和性，金额建议存整数最小单位（分，`INTEGER`）或规范十进制文本，避免隐式转 IEEE 754 `REAL`；时间统一存 UTC ISO-8601 字符串或 Unix 毫秒整型（`INTEGER`）。
- **连接模型**：单写多读模型下收敛写入口（串行写队列或独立写连接），避免多线程并发开启写事务导致 `SQLITE_BUSY`。
- **文件路径**：运行时数据库文件放到平台可写数据目录，严禁写入只读安装包/程序目录。

## 4. Redis / KV 缓存（若项目使用）

- **命名与隔离**：Key 使用统一冒号分层前缀 `<app>:<domain>:<entity>:<id>`，禁止无前缀裸 Key。
- **过期与防雪崩**：非持久化元数据一律设显式 TTL，并在批量写入时加随机抖动，防止同时失效击穿底层数据库。
- **大 Key 与热 Key**：控制单个 Hash/List/Set/ZSet 元素数量与单 Value 体积；禁用生产环境 `KEYS *`（改用可控游标 `SCAN`）与无界 `SMEMBERS`/`HGETALL`。
- **缓存非真源**：缓存失效或重启后系统必须能从主库安全重建，不把不可重建的财务/状态真源仅存于纯内存缓存。

## 5. 搜索引擎（Elasticsearch / OpenSearch，若项目使用）

- **安全边界**：绝不匿名暴露管理端口与查询端点；开启认证与最小角色权限，禁止公网直连。
- **Mapping 与重建**：显式定义 Mapping 与分词器，关闭非预期字段自动动态映射；结构变更通过新索引 + Alias 原子切换实现零停机重建。
- **深度翻页与查询限制**：禁止超大 `from + size` 深分页（改用 `search_after`）；单次查询设置显式 `size` 上限与超时。
