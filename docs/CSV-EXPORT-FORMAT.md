# CSV export options

Set `controls.csv_format` for a single export. The delimiter accepts comma, semicolon or a tab. The encoding accepts `utf-8` and `utf-8-bom`. The default remains comma-separated UTF-8 without a byte order mark. The prefix counts toward the output budget. These options are per request and do not change saved views.

```json
{"controls":{"csv_format":{"delimiter":";","encoding":"utf-8-bom"}}}
```
