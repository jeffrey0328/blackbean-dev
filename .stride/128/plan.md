# 128 内置的 opencode 技能改名为 BlackBean

- 决定（用户）：显示名和标识都改；扩展定制技能一起改名为 Extend BlackBean。
- 做法：标识 `opencode` 改为 `blackbean`，接口参考路径改为 `skill://blackbean/`；源文件名保持 `opencode.md`，便于合并上游；版本 1.2.7。
- 检查：技能相关单元测试、类型检查；源码命令行在隔离目录、模拟模型下实读新路径。
