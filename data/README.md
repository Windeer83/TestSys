# 题库与解析维护

题库共 2548 题：电力交易 1196 题，碳管理 8 章 1352 题。原题的 ID、题干、选项文字和答案保留；选项为“正确 / 错误”的 396 道题在页面归类为判断题。

电力交易源文件名覆盖 001—1200，但缺少 `power-0200`、`power-0350`、`power-0352`、`power-0757`。未用新编题替补这些原题号。

| 来源文件及内容 | 可获取数据 |
| --- | --- |
| `source/电力交易官方_题库_*.json`，12 个文件 | 1196 道电力交易原题、原答案 |
| `source/carbon_management_chapter1_questions.json` 至 `chapter8_questions.json` | 1352 道碳管理原题、原答案及已有解析 |
| `explanations-power-*.json` | 电力题逐题解析、计算过程、原题辨析及部分官方来源 |
| `explanations-carbon-reviewed.json` | 碳题术语、核算公式及原题辨析补充 |
| `bank-audit.json` | 各文件 SHA-256、题量、解析覆盖、题型及辨析题 ID |

解析为字符串，或 `{ "note": "解析", "sources": [{"title":"来源","url":"https://..."}], "verification": "question_issue" }`。`verification` 可省略；`question_issue` 用于答案冲突或题干缺损等明确影响判分的情况。原答案仍展示供核对，辨析题不判对错、不纳入模拟测试。

构建发布题库：

```sh
python scripts/prepare-bank.py --require-complete
```

该命令检查 ID 唯一性、选项及答案对应关系、解析 ID 与题库匹配及逐题解析完整性，生成 `bank.json` 和 `bank-audit.json`。同一个 ID 不能在不同解析文件重复定义。不要直接手改生成的 `bank.json`；应更新来源或对应解析文件后重建。

政策题保留题干所引版本与原题库口径。2025 年底发布的[《电力中长期市场基本规则》](https://zfxxgk.ndrc.gov.cn/wap/iteminfo.jsp?id=20581)已替代 2020 年规则及 2024 年绿电专章；历史规则题用于理解原考试材料。碳题中的历史统计、预测及政策目标保留教材时间范围。

本次核查包含全部题目的结构及解析覆盖检查、逐题补写电力题解析、碳管理各章抽查及重点概念复核。碳题既有解析仍以用户提供教材题库为来源，未将抽查标为全量事实核验。
